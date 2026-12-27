"""Transient state of the queue's single worker. Never serialize clocks to SQLite."""
import asyncio
from collections import deque
from pathlib import Path
from time import monotonic, time


class TaskProgress:
    def __init__(self):
        self.stage = "prepare"
        self.wait = None
        self.wake = asyncio.Event()
        self.scanned = self.found = 0
        self.interval = 0
        self.checks = deque(maxlen=12)
        self.writes = deque(maxlen=12)
        self.cadence = deque(maxlen=12)
        self.last_write = None
        self.started = None

    def begin(self, stage, next_write=0):
        self.stage = stage
        self.started = monotonic()
        self.anchor = time()
        self.spacing = max(0, next_write - self.started)

    def probe_complete(self, row, result, cached=False):
        self.stage = "recognize"
        if result and result.get("ok") and result.get("video_format") and result.get("video_codec"):
            row["probe_status"] = "cached" if cached else "measured"

    def sample(self, row):
        if self.started is None:
            self.last_write = None
            return
        end = monotonic()
        duration = end - self.started
        if self.stage in ("probe", "recognize"):
            self.checks.append(duration)
        elif row["state"] == "ok":
            self.writes.append(duration)
            if self.last_write is not None:
                self.cadence.append(end - self.last_write)
            self.last_write = end
        else:
            self.last_write = None
        self.started = None

    def estimate(self, remaining, pending, planned):
        # Reuse a fixed anchor until the next item. Polling must not change the
        # revision, and time spent paused, busy or retrying is not a speed sample.
        if self.started is None:
            return None
        if self.stage in ("probe", "recognize", "folder"):
            if len(self.checks) < 2:
                return None
            return (self.anchor + remaining * sum(self.checks) / len(self.checks)
                    + max(0, planned - 1) * self.interval)
        if self.stage not in ("check", "write", "verify") or not pending:
            return None
        if not self.writes and not (self.spacing or self.interval and pending > 1):
            return None
        duration = sum(self.writes) / len(self.writes) if self.writes else 0
        # A full cycle includes the provider gap, checking both paths and
        # verifying the result. For the current item only the residual gap is due.
        cycle = sum(self.cadence) / len(self.cadence) if self.cadence else duration
        return self.anchor + self.spacing + duration + (pending - 1) * max(self.interval, cycle)

    async def delay(self, seconds, reason=None, **details):
        if seconds <= 0:
            return
        if reason not in ("spacing", "probe_spacing"):
            self.started = None
        deadline = monotonic() + seconds
        self.wait = dict(reason=reason, until=time() + seconds, **details) if reason else None
        try:
            while seconds > 0 and not self.wake.is_set():
                try:
                    await asyncio.wait_for(self.wake.wait(), seconds)
                except asyncio.TimeoutError:
                    seconds = deadline - monotonic()
        finally:
            self.wait = None
            if reason == "spacing":
                self.started = monotonic()

    def snapshot(self, job, prepared):
        rows = job["rows"]
        files = [r for r in rows if not r["folder"]]
        # Count attempts separately from items already resolved during preparation.
        writes = [r for r in rows if r.get("target") and r["state"] != "same"
                  and r["target"] != Path(r["path"]).name]
        done = sum(r["state"] in ("ok", "failed", "cancelled") for r in writes)
        data = dict(files=len(files), probed=sum("probe_status" in r or "child" in r for r in files),
                    cached=sum(r.get("probe_status") == "cached" for r in files),
                    recognized=sum("child" in r for r in files), write_total=len(writes), write_done=done)
        if job["state"] != "running":
            return dict(data, stage=job["state"])
        data["stage"] = self.stage
        if self.stage == "scan":
            data.update(scanned=self.scanned, found=self.found)
        if self.wait:
            data["wait"] = self.wait.copy()
        remaining = sum("target" not in r and r["state"] == "pending" for r in files)
        planned = len(writes)
        if remaining and prepared:
            planned += round(remaining * len(writes) / prepared)
        eta = self.estimate(remaining, len(writes) - done, planned)
        if eta is not None:
            data["eta_at"] = eta
        return data
