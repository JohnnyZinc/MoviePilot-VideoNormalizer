"""A failed connection to one signed stream must not block its siblings."""
import asyncio
import json
import ssl
import sys
from contextlib import nullcontext
from io import BytesIO
from types import SimpleNamespace

import pytest

from mp_fixture import drive, plugin

cp = plugin.cloud_probe


class StreamSSL(ConnectionError):
    """Like requests.exceptions.SSLError, also a connection error."""


class RawSSL(Exception):
    pass


@pytest.fixture
def streams(drive, monkeypatch):
    monkeypatch.setattr(cp, "cache", cp.ProbeCache())
    monkeypatch.setattr(cp, "INTERVAL", 0)
    monkeypatch.setattr(cp, "_inspect", lambda sample: dict(
        ok=True, video_format="1080p", video_codec="H264", video_bit="8bit", fps=25))
    monkeypatch.setattr(drive, "get_file_stream_url",
                        lambda item: ("https://example.invalid/SECRET/" + item.fileid, {}), raising=False)
    monkeypatch.setitem(sys.modules, "app.chain.storage", SimpleNamespace(StorageChain=lambda: drive))
    calls = []

    def get(url, **opts):
        assert opts.get("verify", True) and not opts["allow_redirects"] and opts["stream"]
        calls.append(url.split("/")[-1])
        if len(calls) == 1:
            raise StreamSSL(url)
        return nullcontext(SimpleNamespace(status_code=206, headers={"Content-Range": "bytes 0-99/100"},
                                           raw=BytesIO(bytes(100))))

    monkeypatch.setitem(sys.modules, "requests", SimpleNamespace(
        get=get, exceptions=SimpleNamespace(SSLError=StreamSSL, ProxyError=PermissionError,
            Timeout=TimeoutError, ConnectionError=ConnectionError, ChunkedEncodingError=EOFError)))
    monkeypatch.setitem(sys.modules, "urllib3", SimpleNamespace(
        exceptions=SimpleNamespace(SSLError=RawSSL, TimeoutError=TimeoutError, ProtocolError=EOFError)))
    return calls


def test_stream_tls_background_skips_only_this_video_and_protects_parent(drive, streams):
    async def recognize(path, **kwargs):
        result = await drive.preview(path, **kwargs)
        episode = 1 if path.stem == "A" else 2
        result["recognized"]["episode"] = episode
        result["new_name"] = f"Show.S01E{episode:02d}.1080p.mkv"
        return result

    async def check():
        drive.api._preview_one = recognize
        root = drive.add("/Original", 1, True)
        drive.add("/Original/A.mkv", 2)
        drive.add("/Original/B.mkv", 3)
        job = await asyncio.wait_for(drive.run(mode="direct", items=[root]), 2)
        assert job["state"] == "partial" and job["failed"] == 2 and job["success"] == 1
        assert streams == ["2", "3"] and [fid for fid, _ in drive.calls] == ["3"]
        assert "/Original/A.mkv" in drive.files and "/Original" in drive.files
        assert not drive.api._queue().cloud_holds()
        saved = json.dumps([drive.api._queue().jobs, drive.notices], ensure_ascii=False)
        assert "HTTPS" in saved and "未按推断结果写入" in saved
        assert "SECRET" not in saved and "扫码" not in saved

        pending = [record for record in drive.records(job) if record["fileid"] != "3"]
        retry = await drive.run(mode="direct", records=pending)
        assert retry["success"] == 2 and retry["pending"] == 0
        assert streams == ["2", "3", "2"]
        assert [fid for fid, _ in drive.calls] == ["3", "2", "1"]
    asyncio.run(check())


def test_stream_tls_preview_next_file_and_later_retry_can_measure(drive, streams, monkeypatch):
    clock = [100.]
    waits = []

    def sleep(delay):
        waits.append(delay)
        clock[0] += delay

    monkeypatch.setattr(cp, "INTERVAL", 3)
    monkeypatch.setattr(cp, "monotonic", lambda: clock[0])
    monkeypatch.setattr(cp, "sleep", sleep)
    for fid in ("1", "2"):
        drive.add(f"/{fid}.mkv", fid)

    async def recognize(path, **opts):
        return {"warnings": [], "probe": opts["remote_probe"]}

    async def preview(fid):
        req = plugin.task_mod.Payload(storage="native", path=f"/{fid}.mkv", fileid=fid, size=100, mtime=2)
        response = await drive.api.api_cloud_probe(req, SimpleNamespace(is_superuser=True))
        assert response["success"] and "SECRET" not in json.dumps(response)
        return response["data"]

    async def check():
        drive.api._preview_one = recognize
        first = await preview("1")
        assert first["probe"] is None and "HTTPS" in first["cloud_status"]
        assert "仅按文件名推断" in first["warnings"][0] and "cloud_error" not in first
        assert (await preview("2"))["cloud_status"] == "实测"
        assert (await preview("1"))["cloud_status"] == "实测"
        assert (await preview("1"))["cloud_status"] == "缓存"
        assert streams == ["1", "2", "1"] and waits == [3, 3]
    asyncio.run(check())


@pytest.mark.parametrize("failure", [ssl.SSLCertVerificationError, RawSSL])
def test_stream_tls_in_supplemental_read_is_sanitized_and_local(streams, monkeypatch, failure):
    def read(_):
        raise failure("SECRET")

    response = SimpleNamespace(status_code=206, headers={"Content-Range": "bytes 80-99/100"},
                               raw=SimpleNamespace(read=read))
    monkeypatch.setattr(sys.modules["requests"], "get", lambda *a, **kw: nullcontext(response))
    with pytest.raises(cp.ProbeFailure) as error:
        cp._read_range("https://example.invalid/SECRET", 80, 99, 100)
    assert error.value.delay == 0 and error.value.retry is None
    assert "HTTPS" in str(error.value) and "SECRET" not in str(error.value)


@pytest.mark.parametrize("stage", ["metadata", "link", "message"])
def test_only_a_typed_tls_error_on_the_stream_is_local(drive, streams, monkeypatch, stage):
    def fail(*args, **kwargs):
        if stage == "message":
            raise RuntimeError("SSLError SECRET")
        raise StreamSSL("SECRET")

    drive.add("/A.mkv", 1)
    if stage == "message":
        monkeypatch.setattr(sys.modules["requests"], "get", fail)
    else:
        method = "get_file_item_strict" if stage == "metadata" else "get_file_stream_url"
        monkeypatch.setattr(drive, method, fail)
    with pytest.raises(cp.ProbeFailure) as error:
        cp.cache.read(("native", "/A.mkv", "1", 100, 2), background=True)
    assert error.value.delay > 0 and not error.value.retry
    assert "暂停" in str(error.value) and "SECRET" not in str(error.value) and not streams
