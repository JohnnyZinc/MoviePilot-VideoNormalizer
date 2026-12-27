"""History, stream cache and local scanning through the plugin interfaces."""
import types
from pathlib import Path

import pytest

from mp_fixture import _local_queue, _native_action, drive, plugin


def _local_history(api, count=23):
    api.save_data(plugin.HISTORY_KEY, [
        dict(id=f"f{i}", operation_id=f"op{i}", status="completed", ts=f"2026-01-{i:02}T10:00:00",
             title=f"电影{i}", new_path=f"/Film/{i}.mkv", new_name=f"{i}.mkv",
             original_name=f"Original_{i}.mkv") for i in range(1, count + 1)])


def test_history_page_search_focus_and_detail(tmp_path):
    import asyncio
    api, _ = _local_queue(tmp_path)
    _local_history(api)

    def get(**params):
        response = asyncio.run(api.api_tasks(**params))
        assert response["success"], response
        return response["data"]

    page = get(page=2)
    assert page["counts"] == dict(all=23, completed=23, active=0, pending=0)
    assert page["pages"] == 2 and page["total"] == 23
    assert [j["id"] for j in page["items"]] == ["op3", "op2", "op1"]
    assert all("items" not in j and "original" not in j for j in page["items"])
    assert get(page=1, focus="op2")["page"] == 2
    assert get(page=4, status="completed", q="original_2.")["order"] == ["op2"]
    assert get(page=1, q="Original%")["total"] == 0
    assert get(page=1, status="active")["items"] == []
    assert get(detail="op2")["item"]["items"][0]["path"] == "/Film/2.mkv"
    assert len(get()["items"]) == 23  # older clients keep the unpaged contract


def test_history_updates_only_changed_tasks_and_clears_removed_rows(drive):
    import asyncio
    api = drive.api
    _local_history(api, 3)
    user = types.SimpleNamespace(is_superuser=True)

    async def view(**params):
        result = await api.api_tasks(user, page=1, **params)
        assert result["success"], result
        return result["data"]

    async def check():
        first = await view()
        assert not first["polling"]
        known = ",".join(j["revision"] for j in first["items"])
        assert (await view(known=known))["items"] == []
        submitted = await _native_action(drive, mode="direct", items=[drive.add("/Film.mkv", 1)])
        key = submitted["data"]["id"]
        update = await view(known=known)
        assert update["polling"] and update["counts"]["active"] == 1
        assert [j["id"] for j in update["items"]] == [key]
        queued = update["items"][0]["revision"]
        detail = (await view(detail=key))["item"]
        assert detail["items"][0]["fileid"] == "1"
        assert (await view(detail=key, known=detail["revision"]))["unchanged"]
        await api._queue().worker
        updated = await view(known=known + "," + queued)
        assert not updated["polling"] and updated["counts"]["completed"] == 4
        assert [j["state"] for j in updated["items"]] == ["completed"]
        assert updated["items"][0]["revision"] != queued
        cleared = await view(status="active", known=queued)
        assert cleared["items"] == cleared["order"] == []
        deleted = await api.api_task(plugin.task_mod.Payload(action="forget", id="f2", operation_id="op2"))
        assert deleted["success"], deleted
        remaining = await view(known=known + "," + updated["items"][0]["revision"])
        assert remaining["order"] == [key, "op3", "op1"] and remaining["items"] == []
        assert not (await api.api_tasks(user, detail="op2"))["success"]

    asyncio.run(check())


def test_history_rechecks_permissions_for_counts_search_and_details(drive, monkeypatch):
    import asyncio
    api = drive.api
    _local_history(api, 2)
    user = types.SimpleNamespace(is_superuser=True)

    async def check():
        film = await drive.run(mode="direct", items=[drive.add("/Hidden.mkv", 8)])
        key = film["id"]
        page = (await api.api_tasks(user, page=1))["data"]
        assert page["counts"]["all"] == 3
        known = page["items"][0]["revision"]
        assert (await api.api_tasks(user, detail=key))["success"]
        user.is_superuser = False
        hidden = await api.api_tasks(user, page=1, focus=key, known=known, q="Hidden")
        assert hidden["success"] and not hidden["data"]["order"]
        assert hidden["data"]["counts"]["all"] == 2
        assert not (await api.api_tasks(user, detail=key, known=known))["success"]
        assert not (await api.api_tasks(None, detail=key))["success"]
        monkeypatch.setattr(drive.mod, "check_scope", lambda *args: None)
        assert (await api.api_tasks(user, page=1, q="HIDDEN"))["data"]["order"] == [key]
        assert (await api.api_tasks(user, detail=key))["success"]

    asyncio.run(check())


def test_history_same_time_keeps_order_and_counts_exceptions_in_legacy_groups(tmp_path):
    import asyncio
    api, _ = _local_queue(tmp_path)
    data = []
    for key in ("one", "two", "three", "four"):
        for n in (1, 2, 3):
            name = f"Show.S01E{n:02}." + ("1080p" if n < 3 else "720p") + ".mkv"
            data.append(dict(id=f"{key}.{n}", status="completed", operation_id=key,
                             ts="2026-01-03T10:00:00", original_name="A.mkv",
                             new_name=name, new_path=f"/{key}/{name}"))
    api.save_data(plugin.HISTORY_KEY, data)
    page = asyncio.run(api.api_tasks(page=1, page_size=2))["data"]
    assert page["order"] == ["one", "two"]
    assert page["items"][0]["exceptions"] == 1
    assert asyncio.run(api.api_tasks(page=2, page_size=2))["data"]["order"] == ["three", "four"]


def test_history_legacy_endpoint_paging_and_limit_can_coexist(tmp_path):
    import asyncio
    api, _ = _local_queue(tmp_path)
    _local_history(api)
    page = asyncio.run(api.api_history(page=2, page_size=20))["data"]
    assert page["total"] == 23 and page["pages"] == 2
    assert [x["id"] for x in page["items"]] == ["f3", "f2", "f1"]
    search = asyncio.run(api.api_history(page=1, q="original_12."))["data"]
    assert [x["id"] for x in search["items"]] == ["f12"]
    legacy = asyncio.run(api.api_history(limit=2))["data"]
    assert legacy["total"] == 23 and [x["id"] for x in legacy["items"]] == ["f23", "f22"]


def test_history_expanded_job_only_sends_changed_file_details(drive):
    import asyncio
    api = drive.api
    user = types.SimpleNamespace(is_superuser=True)

    async def check():
        items = [drive.add(f"/Set{i}/Movie.mkv", i) for i in range(1, 6)]
        result = await _native_action(drive, mode="direct", items=items)
        key = result["data"]["id"]
        q = api._queue()
        q.control(key, "pause")
        previous = (await api.api_tasks(user, detail=key))["data"]["item"]
        assert len(previous["items"]) == 5
        q.control(key, "resume")
        delta = (await api.api_tasks(user, detail=key, known=previous["revision"]))["data"]
        assert delta["item"]["state"] == "queued"
        assert "items" not in delta["item"] and delta["patch"] == []
        await q.worker
        latest = (await api.api_tasks(user, detail=key))["data"]["item"]
        delta = (await api.api_tasks(user, detail=key, known=previous["revision"]))["data"]
        current = list(previous["items"])
        for index, row in delta["patch"]:
            current[index] = row
        assert current == latest["items"]
        api._rename_queue = plugin.task_mod.TaskQueue(api)
        fresh = (await api.api_tasks(user, detail=key, known=latest["revision"]))["data"]
        assert fresh["item"]["items"] == latest["items"]
    asyncio.run(check())


@pytest.mark.parametrize("entry", ["api_task", "api_preview", "api_preview_selected"])
def test_large_directory_stops_at_501_off_event_loop(tmp_path, monkeypatch, entry):
    import asyncio
    import os
    import threading
    from contextlib import contextmanager

    api, notices = _local_queue(tmp_path)
    root = tmp_path / "huge"
    root.mkdir()
    scanned = []
    original = os.scandir

    class File:
        def __init__(self, number):
            self.name = f"{number}.MKV"
            self.path = str(root / self.name)

        def is_dir(self, **kwargs):
            return False

        def is_file(self, **kwargs):
            return True

        def is_symlink(self):
            return False

    def stream():
        for number in range(502):
            scanned.append(threading.get_ident())
            yield File(number)

    @contextmanager
    def fake_scan(path):
        if path == root:
            yield stream()
        else:
            with original(path) as it:
                yield it

    async def check():
        main = threading.get_ident()
        payload = plugin.task_mod.Payload(path=str(root), paths=[str(root)], mode="direct")
        with monkeypatch.context() as patch:
            patch.setattr(os, "scandir", fake_scan)
            result = await getattr(api, entry)(payload)
            if entry == "api_preview":
                assert result["success"] and result["data"]["scanning"]
                async with asyncio.timeout(5):
                    while result["data"]["state"] == "running":
                        await asyncio.sleep(0.01)
                        result = await api.api_preview_job(result["data"]["job_id"])
                assert result["data"]["state"] == "error"
                assert not result["data"]["items"] and not result["data"]["folders"]
                assert "500" in result["data"]["error"]
            else:
                assert not result["success"] and "500" in result["message"]
        assert len(scanned) == 501 and main not in scanned
        assert not notices and not (await api.api_tasks(page=1))["data"]["items"]

    asyncio.run(check())


def test_local_concurrent_submit_while_scanning_skips_duplicate(tmp_path):
    import asyncio
    api, notices = _local_queue(tmp_path)
    root = tmp_path / "Film"
    root.mkdir()
    for file in ("2.mkv", "1.mkv", "poster.jpg"):
        (root / file).write_bytes(b"test")

    async def check():
        payload = plugin.task_mod.Payload(mode="direct", paths=[str(root)])
        first, second = await asyncio.gather(api.api_task(payload), api.api_task(payload))
        assert first["success"] and first["data"]["total"] == 3
        assert second["success"] and second["data"] == dict(id=None, total=0, skipped=1)
        q = api._queue()
        key = first["data"]["id"]
        q.control(key, "pause")
        await q.worker
        view = await api.api_tasks(detail=key)
        assert [Path(r["path"]).name for r in view["data"]["item"]["items"]] == ["1.mkv","2.mkv","Film"]
        assert not notices
    asyncio.run(check())


def test_local_stop_during_scan_cannot_restart_queue(tmp_path, monkeypatch):
    import asyncio
    import os
    import threading
    api, notices = _local_queue(tmp_path)
    root = tmp_path / "Film"
    root.mkdir()
    (root / "1.mkv").write_bytes(b"test")
    started = threading.Event()
    release = threading.Event()
    original = os.scandir

    def scan(path):
        if path == root:
            started.set()
            assert release.wait(4)
        return original(path)

    async def check():
        with monkeypatch.context() as patch:
            patch.setattr(os, "scandir", scan)
            task = asyncio.create_task(api.api_task(plugin.task_mod.Payload(mode="direct", paths=[str(root)])))
            assert await asyncio.to_thread(started.wait, 3)
            api.stop_service()
            release.set()
            result = await task
        assert not result["success"] and "停止" in result["message"]
        assert not notices and not (await api.api_tasks(page=1))["data"]["items"]
    asyncio.run(check())


def test_native_probe_persists_measured_specs_across_restart(tmp_path, monkeypatch):
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "resolve_store", lambda store: store in ("native", "other"))
    monkeypatch.setattr(mod, "INTERVAL", 0)
    values = iter(["1080p","2160p","720p","480p","576p"])
    def sample(key):
        return dict(ok=True, video_format=next(values), video_codec="H265",
                    audio_tracks=[dict(codec="AAC", selected_for_naming=True, url="https://secret")],
                    strm_url="https://secret", filename="private.mkv", authorization="private")
    monkeypatch.setattr(mod, "fetch", sample)
    path = tmp_path / "cache.sqlite3"
    key = ("native", "/private.mkv", "123456789012345678901", 1000, 100.5)
    first = mod.ProbeCache(path)
    assert first.read(key)[1] == "实测"
    second = mod.ProbeCache(path)
    renamed = ("native", "/Renamed.mkv", *key[2:])
    cached, status = second.read(renamed)
    assert status == "缓存" and cached["video_format"] == "1080p"
    assert cached["audio_tracks"] == [dict(codec="AAC", selected_for_naming=True)]
    assert "strm_url" not in cached and "authorization" not in cached and "filename" not in cached
    assert second.read(renamed, force=True)[0]["video_format"] == "2160p"
    assert mod.ProbeCache(path).read(key)[0]["video_format"] == "2160p"
    assert second.read(("other", *key[1:]))[0]["video_format"] == "720p"
    assert second.read((*key[:-1], 100.75))[0]["video_format"] == "480p"
    assert second.read((*key[:-2], 2000, 100.5))[0]["video_format"] == "576p"


def test_native_probe_force_api_refresh_updates_next_preview(tmp_path, monkeypatch):
    import asyncio
    mod = plugin.cloud_probe
    api, _ = _local_queue(tmp_path)
    monkeypatch.setattr(mod, "cache", mod.ProbeCache())
    monkeypatch.setattr(mod, "resolve_store", lambda store: True)
    monkeypatch.setattr(mod, "INTERVAL", 0)
    formats = iter(["1080p", "2160p"])
    monkeypatch.setattr(mod, "fetch", lambda key: dict(ok=True, video_format=next(formats), video_codec="H265"))

    async def recognize(self, meta):
        return dict(title="测试", year=2020, type="电视剧", tmdb_id=123)
    monkeypatch.setattr(plugin.MediaChain, "async_recognize_media", recognize, raising=False)

    def preview(**params):
        body = dict(storage="native", path="/Show.S01E02.mkv", fileid="123", size=999, mtime=123)
        return asyncio.run(api.api_cloud_probe(plugin.task_mod.Payload(**body, **params)))

    assert preview()["data"]["cloud_status"] == "实测"
    monkeypatch.setattr(mod, "cache", mod.ProbeCache())
    assert preview()["data"]["cloud_status"] == "缓存"
    assert not preview(force="true")["success"]
    assert preview(force=True)["data"]["cloud_status"] == "实测"
    latest = preview()["data"]
    assert latest["cloud_status"] == "缓存" and "2160p" in latest["new_name"]
    assert not latest["preview_token"]


def test_native_probe_cache_isolation_expiry_and_unavailable_disk(tmp_path, monkeypatch):
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "resolve_store", lambda store: True)
    monkeypatch.setattr(mod, "INTERVAL", 0)
    now = [1000]
    monkeypatch.setattr(mod.probe_cache.time, "time", lambda: now[0])
    monkeypatch.setattr(mod.probe_cache, "MAX_ENTRIES", 2)
    monkeypatch.setattr(mod, "fetch", lambda key: dict(ok=True, video_format="720p", video_codec="H264"))
    db = tmp_path / "test.sqlite3"
    first = ("native", "/Film.mkv", "1", 3000, 100)
    other = ("native", "/Elsewhere.mkv", "1", 3000, 100)
    assert mod.ProbeCache(db).read(first, restricted=True)[1] == "实测"
    assert mod.ProbeCache(db).read(first, restricted=True)[1] == "缓存"
    assert mod.ProbeCache(db).read(other, restricted=True)[1] == "实测"
    assert mod.ProbeCache(db).read(first)[1] == "实测"
    assert mod.ProbeCache(db).read(first, restricted=True)[1] == "实测"  # oldest evicted
    now[0] += mod.probe_cache.LIFETIME
    assert mod.ProbeCache(db).read(first, restricted=True)[1] == "实测"
    db.write_bytes(b"broken cache")
    assert mod.ProbeCache(db).read(first)[1] == "实测"
    assert mod.ProbeCache(tmp_path / "missing" / "x.db").read(first)[1] == "实测"


def test_history_reload_from_service_thread_and_fresh_revisions(tmp_path):
    import asyncio
    api, _ = _local_queue(tmp_path)
    _local_history(api, 2)
    async def check():
        first = (await api.api_tasks(page=1))["data"]
        await asyncio.to_thread(api.stop_service)
        page = await api.api_tasks(page=1, known=",".join(j["revision"] for j in first["items"]))
        assert page["success"] and page["data"]["order"] == ["op2", "op1"]
        assert len(page["data"]["items"]) == 2
    asyncio.run(check())


def test_history_route_honors_page_and_ignores_client_supplied_user(drive):
    import asyncio
    api = drive.api
    _local_history(api, 4)

    async def check():
        await drive.run(mode="direct", items=[drive.add("/Hidden.mkv", 8)])
        handler = next(route["endpoint"] for route in api.get_api() if route["path"] == "/tasks")
        response = await handler(types.SimpleNamespace(query_params={
            "page": "2", "page_size": "2", "status": "completed", "user": "admin", "is_superuser": "true"}))
        assert response["success"], response
        assert response["data"]["order"] == ["op2", "op1"]
        assert response["data"]["counts"]["all"] == 4
        assert not (await api.api_tasks(page=-2, status="pending OR 1"))["success"]
        limited = (await api.api_tasks(page="912", page_size="9000"))["data"]
        assert limited["page_size"] == 100 and limited["page"] == 1
    asyncio.run(check())


def test_native_probe_failed_force_does_not_replace_verified_cache_or_bypass_cooldown(tmp_path, monkeypatch):
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "resolve_store", lambda store: True)
    monkeypatch.setattr(mod, "INTERVAL", 0)
    cache = mod.ProbeCache(tmp_path / "probe.db")
    key = ("native", "/source.mp4", "1", 2048, 90)
    attempts = []
    def sample(key):
        attempts.append(key[2])
        if len(attempts) > 1:
            raise mod.ProbeFailure("限流", 300)
        return dict(ok=True, video_format="2160p", video_codec="H265")
    monkeypatch.setattr(mod, "fetch", sample)
    assert cache.read(key)[1] == "实测"
    assert cache.read(key, force=True) == (None, "限流")
    assert "暂停" in cache.read(key, force=True)[1]
    assert attempts == ["1","1"]
    assert mod.ProbeCache(tmp_path / "probe.db").read(key)[1] == "缓存"
