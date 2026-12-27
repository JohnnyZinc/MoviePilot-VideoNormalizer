"""Select a 115 sampling strategy from the container, independently of the name."""
import asyncio
from types import SimpleNamespace

import pytest

from mp_fixture import _local_queue, drive, plugin

cp = plugin.cloud_probe
VIDEO = dict(ok=True, video_format="1080p", video_codec="H264", video_bit="8bit", fps=25)
URL = "https://example.invalid/video"


def box(tag, payload=b"", *, large=False):
    if large:
        return b"\0\0\0\1" + tag + (len(payload) + 16).to_bytes(8, "big") + payload
    return (len(payload) + 8).to_bytes(4, "big") + tag + payload


BRANDS = b"isom\0\0\2\0isomiso2avc1mp41"
FTYP = box(b"ftyp", BRANDS)
INDEX = box(b"moov", box(b"mvhd", bytes(96)))


def setup(monkeypatch, data, inspect):
    calls, samples = [], []
    monkeypatch.setattr(cp, "HEAD", 128)
    monkeypatch.setattr(cp, "TAIL", 64)
    monkeypatch.setattr(cp, "MP4_LIMIT", 512)
    monkeypatch.setattr(cp, "MATROSKA_LIMIT", 384)

    def read(url, start, end, size):
        assert url == URL and size == len(data) and 0 <= start <= end < size
        assert not calls or start >= calls[-1][1]
        assert len(calls) < 2
        calls.append((start, end + 1))
        return bytearray(data[start:end + 1])

    def probe(sample):
        samples.append(sample)
        return inspect(sample.read_bytes())

    monkeypatch.setattr(cp, "_read_range", read)
    monkeypatch.setattr(cp, "_inspect", probe)
    return calls, samples


@pytest.mark.parametrize("suffix", [".mkv", ".webm", ".mp4", ".ts", ".avi"])
@pytest.mark.parametrize("large", [False, True])
def test_mp4_real_structure_beats_extension_and_decoy_markers(monkeypatch, suffix, large):
    # The index follows mdat. Decoys inside the video are not top-level boxes.
    prefix = box(b"ftyp", BRANDS, large=large) + box(b"free")
    media = box(b"mdat", box(b"moov") + b"\x1a\x45\xdf\xa3" + bytes(1600), large=large)
    data = prefix + media + INDEX
    start = len(prefix) + len(media)
    expected = data[:128] + bytes(start - 128) + INDEX
    calls, samples = setup(monkeypatch, data, lambda buf: VIDEO if buf == expected else None)
    assert cp.sample_stream(URL, len(data), suffix) == VIDEO
    assert calls == [(0, 128), (start, len(data))]
    assert len(samples) == 1 and not samples[0].exists()


@pytest.mark.parametrize("prefix", [b"", box(b"wide"), box(b"free", bytes(16))])
def test_mislabeled_faststart_reads_forward_when_video_packet_is_missing(monkeypatch, prefix):
    initial = prefix + FTYP + INDEX
    data = initial + box(b"mdat", bytes(1500))
    partial = dict(VIDEO, video_bit=None)
    calls, samples = setup(monkeypatch, data, lambda buf: VIDEO if len(buf) > len(initial) else partial)
    assert cp.sample_stream(URL, len(data), ".mkv") == VIDEO
    assert calls == [(0, 128), (128, len(initial) + 128)]
    assert len(samples) == 2 and not samples[0].exists()


def test_mislabeled_matroska_does_not_seek_to_mp4_tail(monkeypatch):
    data = b"\x1a\x45\xdf\xa3" + FTYP + bytes(2000)
    calls, _ = setup(monkeypatch, data, lambda buf: VIDEO if buf == data[:384] else None)
    assert cp.sample_stream(URL, len(data), ".mp4") == VIDEO
    assert calls == [(0, 128), (128, 384)]


@pytest.mark.parametrize("prefix", [
    b"html" + FTYP, b"garbage" + FTYP, box(b"free", FTYP),
    box(b"ftyp"), box(b"ftyp", b"isom"), box(b"ftyp", BRANDS + b"!"),
    b"\0\0\0\4ftyp", b"\0\0\0\1ftyp" + (2**63).to_bytes(8, "big"),
    box(b"free") * 260 + FTYP,
])
def test_payload_or_malformed_box_never_authorizes_a_seek(monkeypatch, prefix):
    data = prefix + box(b"mdat", bytes(1700)) + INDEX
    calls, samples = setup(monkeypatch, data, lambda buf: None)
    with pytest.raises(cp.ProbeFailure, match="封装"):
        cp.sample_stream(URL, len(data), ".mkv")
    assert calls == [(0, 128)] and not samples[0].exists()


def test_full_small_file_is_not_reported_as_an_insufficient_range(monkeypatch):
    data = FTYP + box(b"mdat", b"sample")
    calls, _ = setup(monkeypatch, data, lambda buf: None)
    with pytest.raises(cp.ProbeFailure, match="完整文件"):
        cp.sample_stream(URL, len(data), ".mkv")
    assert calls == [(0, len(data))]


def test_mismatch_does_not_expand_original_matroska_budget(monkeypatch):
    data = FTYP + box(b"mdat", bytes(1600)) + box(b"moov", bytes(330))
    calls, _ = setup(monkeypatch, data, lambda buf: None)
    with pytest.raises(cp.ProbeFailure, match="MP4"):
        cp.sample_stream(URL, len(data), ".mkv")
    assert sum(end - start for start, end in calls) <= 384


def test_index_request_failure_keeps_the_rate_limit_and_never_tries_another_format(monkeypatch):
    data = FTYP + box(b"mdat", bytes(1600)) + INDEX
    calls, _ = setup(monkeypatch, data, lambda buf: None)
    read = cp._read_range
    limited = cp.ProbeFailure("HTTP 429", 333, "rate_limit")

    def read_index(*args):
        chunk = read(*args)
        if len(calls) == 2:
            raise limited
        return chunk

    monkeypatch.setattr(cp, "_read_range", read_index)
    with pytest.raises(cp.ProbeFailure) as error:
        cp.sample_stream(URL, len(data), ".mkv")
    assert error.value is limited and len(calls) == 2


@pytest.mark.parametrize("name, family", [
    ("mov,mp4,m4a,3gp,3g2,mj2", "mp4"), ("matroska,webm", "matroska"), ("avi", None),
])
def test_reported_container_is_from_measured_demuxer_only(monkeypatch, tmp_path, name, family):
    source = {"streams": [{"codec_type": "video", "codec_name": "h264", "width": 1920, "height": 1080}],
              "format": {"format_name": name, "filename": "https://example.invalid/SECRET"}}
    monkeypatch.setattr(cp.probe, "_run_ffprobe", lambda *args, **kwargs: (source, None))
    result = cp._inspect(tmp_path / "ignored.mkv")
    assert result.get("container") == family
    assert "SECRET" not in str(result)
    assert cp.probe_cache.measured(result).get("container") == family
    assert "container" not in cp.probe_cache.measured(dict(result, container="arbitrary input"))


@pytest.mark.parametrize("suffix,family,warning", [
    (".mkv", "mp4", "MP4"), (".mp4", "matroska", "Matroska"),
    (".m4v", "mp4", None), (".webm", "matroska", None), (".mkv", None, None),
])
def test_preview_and_reopened_cache_explain_mismatch_without_renaming(
        tmp_path, monkeypatch, suffix, family, warning):
    api, _ = _local_queue(tmp_path)
    monkeypatch.setattr(cp, "resolve_store", lambda store: True)
    calls = []

    def fetch(key):
        calls.append(key)
        return dict(VIDEO, container=family) if family else VIDEO.copy()

    async def recognize(self, meta):
        return dict(title="测试", year=2020, type="电视剧", tmdb_id=123)

    monkeypatch.setattr(cp, "fetch", fetch)
    monkeypatch.setattr(plugin.MediaChain, "async_recognize_media", recognize, raising=False)
    path = "/Show.S01E02" + suffix
    body = dict(storage="native", path=path, fileid="3", size=1000, mtime=1234)
    for status in ("实测", "缓存"):
        monkeypatch.setattr(cp, "cache", cp.ProbeCache())
        response = asyncio.run(api.api_cloud_probe(plugin.task_mod.Payload(**body),
                                                    SimpleNamespace(is_superuser=True)))
        assert response["success"]
        item = response["data"]
        assert item["cloud_status"] == status and not item["preview_token"]
        assert item["old_name"].endswith(suffix) and item["new_name"].endswith(suffix)
        mismatch = [w for w in item["warnings"] if "封装" in w]
        if warning:
            assert len(mismatch) == 1 and warning in mismatch[0] and suffix in mismatch[0]
        else:
            assert not mismatch
    assert len(calls) == 1


def test_retry_mislabeled_batch_preserves_successful_siblings_and_extension(drive, monkeypatch):
    """Replay a 66-video, two-folder job in the in-memory MP adapter."""
    async def recognize(path, **kwargs):
        result = await drive.preview(path, **kwargs)
        episode = int(path.stem)
        season = 2 if path.suffix == ".mp4" else 1
        result["recognized"].update(episode=episode, season=season)
        result["new_name"] = f"Show.S{season:02d}E{episode:02d}.1080p{path.suffix}"
        return result

    async def check():
        drive.api._preview_one = recognize
        root = drive.add("/Original", 100, True)
        drive.add("/Original/Season 02", 101, True)
        for n in range(1, 67):
            path = f"/Original/Season 02/{n}.mp4" if n > 49 else f"/Original/{n}.mkv"
            drive.add(path, n)
        with monkeypatch.context() as patch:
            def previous(key, **kwargs):
                if int(key[2]) <= 37:
                    return None, "有限分段不足以识别视频规格"
                return VIDEO.copy(), "实测"

            patch.setattr(cp.cache, "read", previous)
            first = await drive.run(mode="direct", items=[root])
        assert first["total"] == 68 and first["success"] == 30 and first["pending"] == 38
        assert len(drive.calls) == 30
        done = {fid for fid, _ in drive.calls}
        drive.api._rename_queue = plugin.task_mod.TaskQueue(drive.api)
        failed = [r for r in drive.records(first) if r["fileid"] not in done]
        assert len(failed) == 38

        # The correct MP4 offset must be used for every retry despite the .mkv suffix.
        data = FTYP + box(b"mdat", bytes(1600)) + INDEX
        monkeypatch.setattr(cp, "HEAD", 128)
        calls = []

        def read(url, start, end, size):
            assert size == len(data)
            calls.append((start, end + 1))
            return bytearray(data[start:end + 1])

        monkeypatch.setattr(cp, "_read_range", read)
        monkeypatch.setattr(cp, "_inspect", lambda f: dict(VIDEO, container="mp4")
                            if f.read_bytes().endswith(INDEX) else None)

        def probe(key, **kwargs):
            assert key[2] not in done and key[1].endswith(".mkv")
            return cp.sample_stream(URL, len(data), ".mkv"), "实测"

        monkeypatch.setattr(cp.cache, "read", probe)
        retry = await drive.run(mode="direct", records=failed)
        assert retry["pending"] == 0 and retry["success"] == 38
        assert calls == [(0, 128), (len(data) - len(INDEX), len(data))] * 37
        assert len({fid for fid, _ in drive.calls}) == len(drive.calls) == 68
        assert drive.calls[-1][0] == "100"
        assert all(name.endswith(".mkv") for _, name in drive.calls[30:-1])
        assert all(item["path"] in drive.files for j in drive.api._queue().listing() for item in j["items"])
    asyncio.run(check())
