"""Live queue status and safe retry behavior through MoviePilot's public API."""
import asyncio
import json
import time
from types import SimpleNamespace

import pytest

from mp_fixture import _native_action, drive, plugin


async def card(api, **params):
    response = await api.api_tasks(SimpleNamespace(is_superuser=True), page=1, **params)
    assert response["success"], response
    return response["data"]["items"][0]


async def waiting(api, reason):
    async def check():
        while True:
            item = await card(api)
            if item.get("progress", {}).get("wait", {}).get("reason") == reason:
                return item
            assert item["state"] in ("running", "queued"), item
            await asyncio.sleep(0.005)
    return await asyncio.wait_for(check(), 2)


def test_progress_retries_read_and_rechecks_source_before_write(drive, monkeypatch):
    original = drive.get_file_item_strict
    paths = []

    def lookup(storage, path):
        paths.append(path.name)
        if len(paths) == 2:
            raise TimeoutError("SECRET")
        return original(storage, path)

    monkeypatch.setattr(drive, "get_file_item_strict", lookup)
    monkeypatch.setattr(drive.mod, "READ_BACKOFF", (0.10, 0.10), raising=False)

    async def check():
        q = drive.api._queue()
        await _native_action(drive, mode="direct", items=[drive.add("/A.mkv", 1)])
        item = await waiting(drive.api, "network")
        wait = item["progress"]["wait"]
        assert wait["attempt"] == 1 and wait["limit"] == 2
        assert wait["until"] >= item["progress"]["server_time"]
        assert "SECRET" not in json.dumps(item) and not drive.calls
        delta = await drive.api.api_tasks(SimpleNamespace(is_superuser=True),
                                          page=1, known=item["revision"])
        assert delta["data"]["unchanged"] and not delta["data"]["items"]
        await asyncio.wait_for(q.worker, 2)
        assert paths[0] == paths[2] == "A.mkv"
        assert len(drive.calls) == 1 and len(drive.notices) == 1
        done = await card(drive.api)
        assert done["state"] == "completed" and "progress" not in done
    asyncio.run(check())


def simulated_probe(drive, monkeypatch, fetch):
    mod = drive.mod.cloud_probe
    monkeypatch.setattr(mod, "cache", mod.ProbeCache())
    monkeypatch.setattr(mod, "INTERVAL", 0)
    monkeypatch.setattr(mod, "fetch", fetch)
    monkeypatch.setattr(drive.mod, "READ_BACKOFF", (0.01, 0.01))


@pytest.mark.parametrize("reason", ["network", "rate_limit"])
def test_progress_probe_retries_only_after_cooldown(drive, monkeypatch, reason):
    calls = []

    def fetch(key):
        calls.append(time.monotonic())
        if len(calls) == 1:
            raise drive.mod.cloud_probe.ProbeFailure("稍后再试", 0.12, retry=reason)
        return dict(ok=True, video_format="1080p", video_codec="H265")

    simulated_probe(drive, monkeypatch, fetch)

    async def check():
        await _native_action(drive, mode="direct", items=[drive.add("/A.mkv", 1)])
        job = await waiting(drive.api, reason)
        assert job["progress"]["wait"]["attempt"] == 1
        assert len(calls) == 1 and not drive.calls
        await asyncio.wait_for(drive.api._queue().worker, 2)
        assert len(calls) == 2 and calls[1] - calls[0] >= 0.115
        assert (await card(drive.api))["state"] == "completed"
        assert len(drive.calls) == len(drive.notices) == 1
    asyncio.run(check())


@pytest.mark.parametrize("action", ["pause", "cancel"])
def test_progress_interrupt_wait_does_not_retry_or_write(drive, monkeypatch, action):
    attempts = []

    def fetch(key):
        attempts.append(key[2])
        raise TimeoutError("SECRET")

    simulated_probe(drive, monkeypatch, fetch)

    async def check():
        q = drive.api._queue()
        await _native_action(drive, mode="direct", items=[drive.add("/A.mkv", 1)])
        item = await waiting(drive.api, "network")
        wait = item["progress"]["wait"]
        assert 55 < wait["until"] - item["progress"]["server_time"] <= 60
        q.control(item["id"], action)
        await asyncio.wait_for(q.worker, 0.8)
        if action == "pause":
            paused = await card(drive.api)
            assert paused["state"] == "paused" and not paused.get("progress", {}).get("wait")
            q.control(item["id"], "resume")
            await waiting(drive.api, "network")
            q.control(item["id"], "cancel")
            await asyncio.wait_for(q.worker, 0.8)
        assert q.jobs[item["id"]]["state"] == "cancelled" and not q.cloud_holds()
        assert attempts == ["1"] and not drive.calls
        assert "SECRET" not in json.dumps([q.jobs, drive.notices])
    asyncio.run(check())


@pytest.mark.parametrize("status", [401, 403, 429, 503])
def test_progress_http_status_classification(drive, monkeypatch, status):
    import sys
    from contextlib import nullcontext

    response = SimpleNamespace(status_code=status, headers={"Retry-After": "350"})
    monkeypatch.setitem(sys.modules, "requests", SimpleNamespace(get=lambda *a, **kw: nullcontext(response)))
    mod = drive.mod.cloud_probe
    with pytest.raises(mod.ProbeFailure) as err:
        mod._read_range("https://example.invalid/SECRET", 0, 1, 6)
    if status in (401, 403):
        assert not err.value.retry and err.value.delay == 300
    else:
        assert err.value.retry == ("rate_limit" if status == 429 else "network")
        assert err.value.delay >= 350
    assert "SECRET" not in str(err.value)


@pytest.mark.parametrize("failure", ["network", "auth", "permanent", "unknown"])
def test_progress_read_limits_and_permanent_failure(drive, monkeypatch, failure):
    calls = []

    def fetch(key):
        calls.append(key[2])
        if failure == "unknown":
            raise RuntimeError("SECRET")
        if failure == "auth":
            raise plugin.cloud_probe.ProbeFailure("HTTP 403", 300)
        if failure == "network":
            raise plugin.cloud_probe.ProbeFailure("暂时不可用", 0.01, retry="network")
        raise plugin.cloud_probe.ProbeFailure("无法识别封装")

    simulated_probe(drive, monkeypatch, fetch)

    async def check():
        item = await asyncio.wait_for(drive.run(mode="direct", items=[drive.add("/A.mkv", 1)]), 2)
        if failure == "permanent":
            assert item["state"] == "partial" and item["failed"] == 1
        else:
            assert item["state"] == "interrupted"
        if failure == "network":
            assert "重试 2 次" in item["message"]
        assert len(calls) == (3 if failure == "network" else 1)
        assert len(drive.notices) == 1 and not drive.calls
        assert "SECRET" not in json.dumps([item, drive.notices])
    asyncio.run(check())


def test_progress_tracks_cloud_stages_and_estimate_without_noops(drive, monkeypatch):
    snapshots = []
    actual_lookup = drive.get_file_item_strict
    original_rename = drive.rename_file
    q = drive.api._queue()

    def snapshot():
        snapshots.append(q.listing(cloud=True)[0])

    def lookup(storage, path):
        snapshot()
        return actual_lookup(storage, path)

    def rename(**kwargs):
        snapshot()
        return original_rename(**kwargs)

    async def preview(path, **kwargs):
        snapshots.append(await card(drive.api))
        result = await drive.preview(path, **kwargs)
        result["new_name"] = "A.mkv" if path.stem == "A" else path.stem + ".New.mkv"
        return result

    def read(key, **kwargs):
        snapshot()
        if key[1].endswith("/D.mkv"):
            return None, "缺少规格"
        return dict(ok=True, video_format="1080p", video_codec="H265"), "缓存"

    monkeypatch.setattr(drive, "get_file_item_strict", lookup)
    monkeypatch.setattr(drive, "rename_file", rename)
    monkeypatch.setattr(drive.api, "_preview_one", preview)
    monkeypatch.setattr(drive.mod.cloud_probe.cache, "read", read)
    monkeypatch.setattr(drive.mod, "WRITE_INTERVAL", 0.25)

    async def check():
        folder = drive.add("/One", 1, True)
        for n, letter in enumerate("ABCD"):
            drive.add(f"/One/{letter}.mkv", n + 2)
        await _native_action(drive, mode="direct", items=[folder])
        job = await waiting(drive.api, "spacing")
        p = job["progress"]
        assert p["files"] == 4 and p["probed"] == p["cached"] == p["recognized"] == 3
        assert job["same"] == job["success"] == 1
        assert p["write_done"] == 1 and p["write_total"] == 2
        assert p["eta_at"] >= p["wait"]["until"] - 0.02
        await asyncio.wait_for(q.worker, 2)
        phases = [s["progress"]["stage"] for s in snapshots]
        assert phases[0] == "scan"
        assert set(phases) >= {"probe", "recognize", "check", "write", "verify"}
        assert "eta_at" not in snapshots[0]["progress"]
        probes = [s["progress"] for s in snapshots if s["progress"]["stage"] == "probe"]
        assert probes[0]["probed"] == 0 and probes[2]["recognized"] == 2
        assert "eta_at" in probes[2]
        assert len(drive.calls) == 2
        assert "progress" not in (await card(drive.api))
        assert "probe_status" not in json.dumps(q.jobs)
    asyncio.run(check())


def test_progress_write_spacing_estimate_and_cancel(drive, monkeypatch):
    monkeypatch.setattr(drive.mod, "WRITE_INTERVAL", 5)

    async def check():
        q = drive.api._queue()
        items = [drive.add(f"/Set{n}/A.mkv", n) for n in range(1, 5)]
        await _native_action(drive, mode="direct", items=items)
        item = await waiting(drive.api, "spacing")
        p = item["progress"]
        assert p["write_done"] == 1 and p["write_total"] == 4
        assert 9.95 <= p["eta_at"] - p["wait"]["until"] < 11
        q.control(item["id"], "cancel")
        await asyncio.wait_for(q.worker, 0.8)
        assert len(drive.calls) == 1
        assert q.jobs[item["id"]]["state"] == "cancelled"
    asyncio.run(check())


def test_progress_rate_limit_survives_native_pause_and_next_job(drive, monkeypatch):
    calls = []
    original = drive.get_file_item_strict

    def first_limit(storage, path):
        calls.append(path.as_posix())
        if len(calls) == 1:
            error = ConnectionError("SECRET")
            error.response = SimpleNamespace(status_code=429, headers={})
            raise error
        return original(storage, path)

    monkeypatch.setattr(drive, "get_file_item_strict", first_limit)

    async def check():
        q = drive.api._queue()
        one = await _native_action(drive, mode="direct", items=[drive.add("/One", 1, True)])
        first = one["data"]["id"]
        job = await waiting(drive.api, "rate_limit")
        until = job["progress"]["wait"]["until"]
        assert until - job["progress"]["server_time"] > 290
        other = await _native_action(drive, mode="direct", items=[drive.add("/Two/A.mkv", 2)])
        q.control(first, "pause")
        job = await waiting(drive.api, "rate_limit")
        assert job["id"] == other["data"]["id"]
        assert abs(job["progress"]["wait"]["until"] - until) < 0.05
        assert not job["progress"]["wait"].get("attempt")
        q.control(job["id"], "cancel")
        await asyncio.wait_for(q.worker, 1)
        q.control(first, "resume")
        await asyncio.sleep(0.04)
        assert calls == ["/One"] and not drive.calls
        q.control(first, "cancel")
        await asyncio.wait_for(q.worker, 1)
        assert not q.cloud_holds()
    asyncio.run(check())


def test_progress_wait_for_preview_cooldown_preserves_both_retries(drive, monkeypatch):
    calls = []
    mod = drive.mod.cloud_probe

    def fetch(key):
        calls.append(key[2])
        if len(calls) < 4:
            raise mod.ProbeFailure("限流", 0.14 if len(calls) == 1 else 0.02, retry="rate_limit")
        return dict(ok=True, video_format="1080p", video_codec="H265")

    simulated_probe(drive, monkeypatch, fetch)

    async def check():
        # Manual preview exhausts no worker retry, nor does waiting on its cooldown.
        assert mod.cache.read(("native", "/Preview.mkv", "2", 100, 1)) == (None, "限流")
        await _native_action(drive, mode="direct", items=[drive.add("/A.mkv", 1)])
        item = await waiting(drive.api, "rate_limit")
        assert not item["progress"]["wait"].get("attempt")
        await asyncio.wait_for(drive.api._queue().worker, 2)
        assert calls == ["2", "1", "1", "1"] and len(drive.calls) == 1
    asyncio.run(check())


def test_progress_cancel_before_probe_throttle_expires(drive, monkeypatch):
    calls = []
    simulated_probe(drive, monkeypatch, lambda key: calls.append(key[2]))

    async def check():
        q = drive.api._queue()
        plugin.cloud_probe.cache.next_start = time.monotonic() + 0.6
        await _native_action(drive, mode="direct", items=[drive.add("/A.mkv", 1)])
        item = await waiting(drive.api, "probe_spacing")
        q.control(item["id"], "cancel")
        await asyncio.wait_for(q.worker, 0.4)
        assert not calls and not drive.calls and not q.cloud_holds()
        assert q.jobs[item["id"]]["state"] == "cancelled"
    asyncio.run(check())


def test_progress_lost_verification_is_never_retried_as_a_rename(drive, monkeypatch):
    original = drive.get_file_item_strict
    reads = []

    def lookup(storage, path):
        reads.append(path.name)
        if len(reads) == 3:
            raise ConnectionError("SECRET")
        return original(storage, path)

    monkeypatch.setattr(drive, "get_file_item_strict", lookup)
    monkeypatch.setattr(drive.mod, "READ_BACKOFF", (0.01, 0.01))

    async def check():
        q = drive.api._queue()
        drive.lost = True
        jobs = [(await _native_action(drive, mode="direct", items=[
            drive.add(f"/Set{i}/A.mkv", i)]))["data"]["id"] for i in (1, 2)]
        await q.worker
        assert [q.jobs[key]["state"] for key in jobs] == ["interrupted", "queued"]
        assert len(reads) == 3 and len(drive.calls) == 1
        assert "SECRET" not in json.dumps([q.jobs, drive.notices])
        assert q.cloud_holds() == {"native": jobs[0]}
        progress = q.listing()[1]["progress"]
        assert "wait" not in progress and "eta_at" not in progress
        q.control(jobs[0], "resume")
        await q.worker
        assert reads[3] == reads[2] and [fid for fid, name in drive.calls] == ["1", "2"]
        assert all(q.jobs[key]["state"] == "completed" for key in jobs)
        assert not q.cloud_holds()
    asyncio.run(check())


def test_progress_retry_never_touches_a_replacement(drive, monkeypatch):
    original = drive.get_file_item_strict
    calls = []

    def lookup(storage, path):
        calls.append(path.name)
        if len(calls) == 2:
            drive.add("/A.mkv", 99)
            raise TimeoutError("SECRET")
        return original(storage, path)

    monkeypatch.setattr(drive, "get_file_item_strict", lookup)
    monkeypatch.setattr(drive.mod, "READ_BACKOFF", (0.01, 0.01))

    async def check():
        result = await drive.run(mode="direct", items=[drive.add("/A.mkv", 1)])
        assert calls[2] == "A.mkv" and len(calls) == 3
        assert result["state"] == "partial" and result["failed"] == 1
        assert not drive.calls and drive.files["/A.mkv"].fileid == "99"
    asyncio.run(check())


def test_progress_local_probe_rename_and_restore(tmp_path, monkeypatch):
    from mp_fixture import _local_queue

    api, _ = _local_queue(tmp_path)
    video = tmp_path / "Demo.S01E01.mp4"
    video.write_bytes(b"demo")
    q = api._queue()
    snapshot = []

    def probe(path):
        snapshot.append(q.listing()[0]["progress"])
        return dict(ok=True, video_format="1080p", video_codec="H265", audio_codec="AAC")

    async def recognize(self, path, **kwargs):
        snapshot.append((await card(api))["progress"])
        return dict(media_info=dict(title="测试", year=2020, type="电视剧", tmdb_id=123),
                    meta_info=dict(begin_season=1, begin_episode=1))

    monkeypatch.setattr(plugin.MediaChain, "async_recognize_by_path", recognize, raising=False)
    monkeypatch.setattr(plugin.probe_mod, "probe_media", probe)
    rename, restore = api.api_rename, api.api_rollback

    async def capture_rename(payload):
        snapshot.append((await card(api))["progress"])
        return await rename(payload)

    async def capture_restore(payload):
        snapshot.append((await card(api))["progress"])
        return await restore(payload)

    monkeypatch.setattr(api, "api_rename", capture_rename)
    monkeypatch.setattr(api, "api_rollback", capture_restore)

    async def check():
        q.submit(dict(mode="direct", paths=[str(video)]))
        await q.worker
        assert not video.exists() and (await card(api))["success"] == 1
        q.submit(dict(mode="restore", records=api._load_history()))
        await q.worker
        assert video.read_bytes() == b"demo"
        assert [p["stage"] for p in snapshot] == ["probe", "recognize", "write", "write"]
        assert snapshot[1]["probed"] == snapshot[2]["recognized"] == 1
        assert snapshot[3]["probed"] == 0 and snapshot[3]["write_total"] == 1
        assert "probe_status" not in json.dumps(q.jobs)
        assert not q.listing()
    asyncio.run(check())


def test_progress_estimate_uses_actual_write_cadence_and_freezes_between_steps(monkeypatch):
    """5 s between sends + 1.5 s of validation per file => 6.5 s, even if the UI polls."""
    import importlib
    clock = [100.]
    timing = importlib.import_module(plugin.__name__ + ".task_progress")
    monkeypatch.setattr(timing, "monotonic", lambda: clock[0])
    monkeypatch.setattr(timing, "time", lambda: clock[0])
    progress = timing.TaskProgress()
    progress.interval = 5
    rows = [dict(path=f"/{i}.mkv", folder=False, target=f"{i}.new.mkv", state="pending") for i in range(6)]
    job = dict(rows=rows, state="running")
    for i in range(2):
        progress.begin("check")
        clock[0] += 1.5
        rows[i]["state"] = "ok"
        progress.sample(rows[i])
        if not i:
            clock[0] += 5
    progress.begin("check", next_write=clock[0]+5)
    first = progress.snapshot(job, 6)
    assert first["eta_at"] == pytest.approx(clock[0] + 4 * 6.5)
    clock[0] += 1
    assert first == progress.snapshot(job, 6)
    job["state"] = "paused"
    assert "eta_at" not in progress.snapshot(job, 6)


def test_progress_retries_explicit_network_cause_from_mp_without_exposing_wrapped_error(drive, monkeypatch):
    original = drive.list_files
    calls = []

    class StorageQueryError(Exception):
        pass

    def scan(**kwargs):
        calls.append(1)
        if len(calls) == 1:
            raise StorageQueryError("PRIVATE") from TimeoutError("SECRET")
        return original(**kwargs)

    monkeypatch.setattr(drive, "list_files", scan)
    monkeypatch.setattr(drive.mod, "READ_BACKOFF", (0.01, 0.01))

    async def check():
        folder = drive.add("/Original", 1, True)
        drive.add("/Original/A.mkv", 2)
        result = await drive.run(mode="direct", items=[folder])
        assert result["state"] == "completed" and calls == [1, 1]
        assert [fid for fid, name in drive.calls] == ["2", "1"]
        for value in ("PRIVATE", "SECRET"):
            assert value not in json.dumps([result, drive.notices])
    asyncio.run(check())


def test_progress_probe_prefers_strict_identity_and_rejects_missing_without_cooldown(drive, monkeypatch):
    import sys

    class Chain:
        def get_file_item_strict(self, storage, path):
            assert storage == "native" and path.name == "A.mkv"
            return None

        def get_file_item(self, **kwargs):
            pytest.fail("ordinary MP lookup swallows provider errors")

        def get_file_stream_url(self, item):
            pytest.fail("no stream request for a missing source")

    monkeypatch.setitem(sys.modules, "app.chain.storage", SimpleNamespace(StorageChain=Chain))
    mod = drive.mod.cloud_probe
    cache = mod.ProbeCache()
    result, message = cache.read(("native", "/A.mkv", "1", 100, 2), background=True)
    assert not result and "已变化" in message and cache.cooldown <= time.monotonic()


def test_progress_background_probe_busy_does_not_wait_on_thread_lock(drive, monkeypatch):
    calls = []
    simulated_probe(drive, monkeypatch, lambda key: calls.append(key[2]))
    cache = plugin.cloud_probe.cache
    monkeypatch.setattr(plugin.cloud_probe, "LOCK_TIMEOUT", 4)

    async def check():
        q = drive.api._queue()
        with cache.lock:
            await _native_action(drive, mode="direct", items=[drive.add("/A.mkv", 1)])
            async def busy():
                while True:
                    item = await card(drive.api)
                    if item["progress"]["stage"] == "busy":
                        return item
                    await asyncio.sleep(0.01)
            item = await asyncio.wait_for(busy(), 0.8)
            q.control(item["id"], "cancel")
            await asyncio.wait_for(q.worker, 0.5)
        assert not drive.calls and not calls and not q.cloud_holds()
    asyncio.run(check())
