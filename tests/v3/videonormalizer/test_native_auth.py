"""MP native 115 can have a saved configuration but no usable authorization."""
import asyncio
import json
from types import SimpleNamespace

import pytest

from mp_fixture import _local_queue, _native_action, drive, plugin

U115 = "app.modules.filemanager.storages.u115"
NoCheckInException = type("NoCheckInException", (Exception,), {"__module__": U115})


def unavailable():
    raise RuntimeError("file lookup SECRET") from NoCheckInException("SECRET")


@pytest.mark.parametrize("kind", ["direct", "wrapped", "other_provider", "message", "context"])
def test_native_login_uses_only_provider_type_and_explicit_causes(kind, monkeypatch):
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "resolve_store", lambda _: True)

    def fetch(key):
        if kind == "direct":
            raise NoCheckInException("SECRET")
        if kind == "wrapped":
            unavailable()
        if kind == "other_provider":
            other = type("NoCheckInException", (Exception,), {"__module__": "app.other"})
            raise other("SECRET")
        if kind == "context":
            try:
                raise NoCheckInException("SECRET")
            except NoCheckInException:
                raise TimeoutError("SECRET")
        raise RuntimeError("NoCheckInException 请先扫码登录 SECRET")

    monkeypatch.setattr(mod, "fetch", fetch)
    result, message = mod.ProbeCache().read(("native", "/A.mkv", "1", 100, 2))
    assert result is None and "SECRET" not in message
    if kind in ("direct", "wrapped"):
        assert "授权" in message and "设定" in message and "扫码" in message
    else:
        assert "暂时不可用" in message and "扫码" not in message


def test_native_login_preview_is_read_only_and_scoped_to_one_store(tmp_path, monkeypatch):
    api, _ = _local_queue(tmp_path)
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "resolve_store", lambda _: True)
    monkeypatch.setattr(mod, "INTERVAL", 0)
    monkeypatch.setattr(mod, "cache", mod.ProbeCache())
    now = [123.0]
    monkeypatch.setattr(mod, "monotonic", lambda: now[0])
    calls = []

    def fetch(key):
        calls.append(key[0])
        if len(calls) == 1:
            unavailable()
        return dict(ok=True, video_format="1080p", video_codec="H265")

    async def recognize(self, meta):
        return dict(title="测试", year=2020, type="电视剧", tmdb_id=123)

    monkeypatch.setattr(mod, "fetch", fetch)
    monkeypatch.setattr(plugin.MediaChain, "async_recognize_media", recognize, raising=False)

    async def preview(storage, fid):
        req = plugin.task_mod.Payload(storage=storage, path="/Show.S01E02.mkv", fileid=fid,
                                      size=100, mtime=2, force=True)
        response = await api.api_cloud_probe(req, SimpleNamespace(is_superuser=True))
        assert response["success"] and "SECRET" not in json.dumps(response)
        return response["data"]

    async def check():
        first = await preview("native", "1")
        assert first.get("cloud_error") == "auth_required"
        assert "扫码" in first["warnings"][0] and "仅按文件名推断" in first["warnings"][0]
        assert not first.get("preview_token")
        assert (await preview("native", "2"))["cloud_error"] == "auth_required"
        assert (await preview("another", "1"))["cloud_status"] == "实测"
        assert calls == ["native", "another"]
        now[0] += 61
        ready = await preview("native", "1")
        assert ready["cloud_status"] == "实测" and "cloud_error" not in ready
        assert calls == ["native", "another", "native"]
    asyncio.run(check())


@pytest.mark.parametrize("phase", ["scan", "probe", "verify"])
def test_native_auth_halts_until_resume_and_never_repeats_a_write(drive, monkeypatch, phase):
    mod = drive.mod.cloud_probe
    monkeypatch.setattr(mod, "cache", mod.ProbeCache())
    monkeypatch.setattr(mod, "INTERVAL", 0)
    original = drive.get_file_item_strict
    offline = [True]
    attempts = []

    def fail():
        attempts.append(phase)
        unavailable()

    def lookup(storage, path):
        if offline[0] and (phase == "scan" or (phase == "verify" and drive.calls)):
            fail()
        return original(storage, path)

    def fetch(key):
        if phase == "probe" and offline[0]:
            fail()
        return dict(ok=True, video_format="1080p", video_codec="H265")

    monkeypatch.setattr(drive, "get_file_item_strict", lookup)
    monkeypatch.setattr(mod, "fetch", fetch)

    async def check():
        video = drive.add("/Film/A.mkv", 1)
        entry = drive.add("/Film", 2, True) if phase == "scan" else video
        result = await asyncio.wait_for(drive.run(mode="direct", items=[entry]), 2)
        q = drive.api._queue()
        assert result["state"] == "interrupted" and "扫码" in result["message"]
        assert len(attempts) == 1 and len(drive.calls) == int(phase == "verify")
        assert "SECRET" not in json.dumps([q.jobs, drive.notices])
        assert q.cloud_holds() == {"native": result["id"]}
        offline[0] = False
        q.control(result["id"], "resume")
        await asyncio.wait_for(q.worker, 2)
        assert q.jobs[result["id"]]["state"] == "completed"
        assert not q.cloud_holds()
        assert [item[0] for item in drive.calls] == (["1", "2"] if phase == "scan" else ["1"])
    asyncio.run(check())


def test_login_failure_during_stale_selection_keeps_success_and_reports_next_step(drive, monkeypatch):
    async def check():
        old = drive.add("/Film/A.mkv", 1)
        first = await drive.run(mode="direct", items=[old])
        monkeypatch.setattr(drive, "get_file_item_strict", lambda **kw: unavailable())
        response = await _native_action(drive, mode="direct", items=[old])
        assert not response["success"] and "扫码" in response["message"]
        assert "SECRET" not in json.dumps(response)
        assert drive.api._queue().listing() == [first]
        assert len(drive.calls) == 1
    asyncio.run(check())


def test_failed_authorization_keeps_cached_result_and_allows_explicit_resume(monkeypatch):
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "resolve_store", lambda store: True)
    monkeypatch.setattr(mod, "INTERVAL", 0)
    attempts = []

    def fetch(key):
        attempts.append(key[2])
        if len(attempts) == 2:
            unavailable()
        return dict(ok=True, video_codec="H265", video_format="1080p")

    monkeypatch.setattr(mod, "fetch", fetch)
    cache = mod.ProbeCache()
    first = ("native", "/A.mkv", "1", 100, 2)
    second = ("native", "/B.mkv", "2", 100, 2)
    result, source = cache.read(first)
    assert source == "实测"
    assert cache.read(first, force=True)[0] is None
    assert cache.read(first) == (result, "缓存")
    assert cache.read(second)[0] is None and attempts == ["1", "1"]
    assert cache.read(second, background=True)[1] == "实测"
    assert cache.read(first, force=True)[1] == "实测"
    assert attempts == ["1", "1", "2", "1"]
