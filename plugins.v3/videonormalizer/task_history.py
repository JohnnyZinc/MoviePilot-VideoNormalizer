"""Read-only task views. The SQLite search index is disposable, never a second history."""
import re
import sqlite3
import time
import uuid
from collections import Counter
from threading import Lock

from .tasks import ACTIVE

_EPISODE = re.compile(r"\b(S\d+)E\d+\b", re.I | re.ASCII)


def exception_count(items):
    """Match nameDiff.compareEpisodes on the effective files, including legacy tasks."""
    groups = {}
    for item in items:
        if item["folder"] or item["state"] == "failed":
            continue
        directory, _, name = item["path"].rpartition("/")
        episode = _EPISODE.search(name)
        if episode:
            group = groups.setdefault((directory, episode[1].upper()), Counter())
            group[_EPISODE.sub("{季集}", name, count=1)] += 1
    return sum(sum(counts.values()) - max(counts.values()) for counts in groups.values())


def allowed(job, user):
    if not job.get("storage"):
        return True
    if user is None:
        return False
    if not getattr(user, "is_superuser", False):
        from .cloud_tasks import check_scope
        try:
            for row in job["items"]:
                check_scope(job["storage"], row["path"], False)
        except ValueError:
            return False
    return True


def bounds(page, page_size, total):
    size = max(1, min(100, int(page_size)))
    pages = max(1, (total + size - 1) // size)
    current = max(1, min(pages, int(page)))
    return dict(page=current, pages=pages, page_size=size, total=total)


class TaskHistory:
    def __init__(self):
        self.lock = Lock()
        self.db = sqlite3.connect(":memory:", check_same_thread=False)
        self.db.execute("""CREATE TABLE cards (
            id TEXT PRIMARY KEY, pos INTEGER, cloud INTEGER, active INTEGER, pending INTEGER,
            completed INTEGER, live INTEGER, terms TEXT)""")
        self.db.execute("CREATE INDEX by_position ON cards(pos)")
        self.db.execute("CREATE TEMP TABLE permitted (id TEXT PRIMARY KEY)")
        self.jobs = {}
        self.revisions = {}
        self.row_versions = {}
        self.positions = {}
        self.dirty = {True, False}

    def close(self):
        with self.lock:
            self.db.close()

    def invalidate(self, cloud):
        with self.lock:
            self.dirty.add(cloud)

    def read(self, queue, user, **params):
        # MP may unload a plugin on a different thread. Keep the connection
        # and the request's temporary permission set scoped to one reader.
        with self.lock:
            self._sync(queue)
            return self._query(user, **params)

    def _sync(self, queue):
        # Local paths and 115 IDs shadow earlier operations independently. Only
        # rebuild an affected group when its membership or effective paths change.
        updates = {}
        removed = set()
        for cloud in (False, True):
            rebuild = cloud in self.dirty
            if not rebuild and not any(j["state"] in ("running", "queued") and
                                       bool(j.get("storage")) == cloud for j in queue.jobs.values()):
                continue
            fresh = queue.listing(cloud=cloud, active_only=not rebuild)
            updates.update((job["id"], job) for job in fresh)
            if rebuild:
                removed.update(k for k, job in self.jobs.items()
                               if bool(job.get("storage")) == cloud and k not in updates)
        if not updates and not removed:
            self.dirty.clear()
            return
        positions = self.positions
        if self.dirty:
            current = (self.jobs.keys() | updates.keys()) - removed
            ids = [key for key in reversed(queue.jobs) if key in current]
            # listing() keeps insertion order for legacy operations with the same timestamp.
            local = updates if False in self.dirty else self.positions
            ids.extend(k for k in local if k in current and k not in queue.jobs)
            positions = {key: pos for pos, key in enumerate(ids)}
        changed = {}
        versions = {}
        with self.db:
            if self.dirty:
                self.db.executemany("DELETE FROM cards WHERE id=?", ((k,) for k in removed))
                self.db.executemany("UPDATE cards SET pos=? WHERE id=?",
                    ((pos, k) for k, pos in positions.items() if k in self.positions and self.positions[k] != pos))
            for key, job in updates.items():
                if job["state"] not in ACTIVE:
                    job["exceptions"] = exception_count(job["items"])
                if job == self.jobs.get(key):
                    continue
                old = self.jobs.get(key)
                if old is None or len(old["items"]) != len(job["items"]):
                    # An expanded client needs a fresh baseline after a scan or restart.
                    changed[key] = uuid.uuid4().hex[:16] + ".1"
                    versions[key] = [1] * len(job["items"])
                else:
                    prefix, number = self.revisions[key].split(".")
                    number = int(number) + 1
                    changed[key] = f"{prefix}.{number}"
                    versions[key] = [v if a == b else number for v, a, b in
                                     zip(self.row_versions[key], old["items"], job["items"])]
                state = job["state"]
                terms = [job["title"]]
                for row in job["items"]:
                    terms.extend(row.get(k) or "" for k in ("path", "original", "error"))
                self.db.execute("INSERT OR REPLACE INTO cards VALUES (?,?,?,?,?,?,?,?)", (
                    key, positions[key], bool(job.get("storage")), state in ACTIVE,
                    bool(job["pending"]) or state == "interrupted", state in ("completed", "resolved"),
                    state in ("running", "queued"), "\n".join(terms).casefold()))
        for key in removed:
            del self.jobs[key], self.revisions[key], self.row_versions[key]
        self.jobs.update(updates)
        self.revisions.update(changed)
        self.row_versions.update(versions)
        self.positions = positions
        self.dirty.clear()

    def _scope(self, user):
        if user is None:
            return "cloud=0"
        if getattr(user, "is_superuser", False):
            return "1"
        # Re-evaluate MP's current grants even if the task data hasn't changed.
        with self.db:
            self.db.execute("DELETE FROM permitted")
            self.db.executemany("INSERT INTO permitted VALUES (?)",
                ((key,) for key, job in self.jobs.items() if job.get("storage") and allowed(job, user)))
        return "(cloud=0 OR id IN permitted)"

    def _card(self, key):
        job = self.jobs[key]
        card = {k: v for k, v in job.items() if k not in ("items", "stats")}
        card["revision"] = self.revisions[key]
        if "progress" in card:
            # Date offsets between the browser and NAS must not affect a countdown.
            # Add the time after revision comparison, never to the indexed job.
            card["progress"] = dict(card["progress"], server_time=time.time())
        if job.get("stale_selection"):
            card["can_reconcile"] = len(job["items"]) == 1 and job["items"][0]["folder"]
        return card

    def _query(self, user, *, page=1, page_size=20, status="all", q="", focus="", detail="", known=""):
        if detail:
            job = self.jobs.get(detail)
            if job is None or not allowed(job, user):
                raise ValueError("任务已更新或不可见，请刷新记录")
            revision = self.revisions[detail]
            if known == revision:
                return dict(unchanged=True)
            card = self._card(detail)
            prefix, current = revision.split(".")
            previous, _, stamp = known.partition(".")
            if previous == prefix and stamp.isdecimal() and len(stamp) <= 16 and 0 < int(stamp) < int(current):
                since = int(stamp)
                patch = [[i, job["items"][i]] for i, v in enumerate(self.row_versions[detail]) if v > since]
                return dict(item=card, patch=patch)
            return dict(item=dict(card, items=job["items"]))
        where = self._scope(user)
        totals = self.db.execute(f"""SELECT count(*), sum(active), sum(pending), sum(completed), max(live)
                                     FROM cards WHERE {where}""").fetchone()
        counts = dict(zip(("all", "active", "pending", "completed"), (n or 0 for n in totals)))
        if status not in counts:
            raise ValueError("无效的任务状态")
        if status != "all":
            where += " AND " + status
        params = []
        if q.strip():
            where += " AND instr(terms, ?) > 0"
            params.append(q.strip().casefold())
        query = " FROM cards WHERE " + where
        total = self.db.execute("SELECT count(*)" + query, params).fetchone()[0]
        result = bounds(page, page_size, total)
        size = result["page_size"]
        if focus:
            target = self.db.execute("SELECT pos" + query + " AND id=?", (*params, focus)).fetchone()
            if target:
                before = self.db.execute("SELECT count(*)" + query + " AND pos<?", (*params, target[0]))
                result["page"] = before.fetchone()[0] // size + 1
        rows = self.db.execute("SELECT id" + query + " ORDER BY pos LIMIT ? OFFSET ?",
                               (*params, size, (result["page"] - 1) * size))
        order = [key for key, in rows]
        result.update(counts=counts, polling=bool(totals[-1]))
        if known and known == ",".join(self.revisions[key] for key in order):
            return dict(result, unchanged=True, items=[])
        cached = set(known.split(","))
        items = [self._card(key) for key in order if self.revisions[key] not in cached]
        return dict(result, order=order, items=items)
