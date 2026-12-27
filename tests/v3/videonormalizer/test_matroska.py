"""Exercise the 115 stream sampler with tiny, structurally valid EBML elements."""
import pytest

from mp_fixture import plugin


def element(tag, payload, width=None):
    n = len(payload)
    if width is None:
        width = next(w for w in range(1, 9) if n < (1 << (7 * w)) - 1)
    return bytes.fromhex(tag) + ((1 << (7 * width)) + n).to_bytes(width, "big") + payload


HEADER = element("1a45dfa3", element("4282", b"matroska"))
SEGMENT = bytes.fromhex("18538067")
LIVE = SEGMENT + bytes.fromhex("01ffffffffffffff")
INDEX = element("114d9b74", element("4dbb", b"position"))
INFO = element("1549a966", b"timebase")
TRACKS = element("1654ae6b", b"tracks")
CLUSTER = element("1f43b675", element("e7", b"\x00") + element("a3", b"frame"))
ATTACHMENT = element("1941a469", element("61a7", element("465c", CLUSTER + b"embedded" * 100)))
VIDEO = dict(ok=True, video_format="1080p", video_codec="H265", video_bit="10bit", fps=24)


def sampler(monkeypatch, data, inspect, head=128, limit=512):
    mod = plugin.cloud_probe
    calls, samples = [], []
    monkeypatch.setattr(mod, "HEAD", head)
    monkeypatch.setattr(mod, "MATROSKA_LIMIT", limit)

    def read(url, start, end, size):
        assert size == len(data) and 0 <= start <= end < size
        assert len(calls) < 2
        assert not calls or start >= calls[-1][1]
        calls.append((start, end + 1))
        assert sum(b - a for a, b in calls) <= limit
        return bytearray(data[start:end + 1])

    def run(path):
        samples.append(path)
        return inspect(path.read_bytes())

    monkeypatch.setattr(mod, "_read_range", read)
    monkeypatch.setattr(mod, "_inspect", run)
    return calls, samples


def test_skip_large_attachment_only_from_its_declared_boundary(monkeypatch):
    fake = element("ec", b"x" * 9)
    stream = INDEX + INFO + TRACKS + fake + ATTACHMENT + CLUSTER
    data = HEADER + element("18538067", stream, width=8)
    start = len(data) - len(CLUSTER)
    expected = HEADER + LIVE + INFO + TRACKS + CLUSTER
    calls, samples = sampler(monkeypatch, data, lambda buf: VIDEO if buf == expected else None)
    result = plugin.cloud_probe.sample_stream("https://example.invalid/file", len(data), ".mkv")
    assert result == VIDEO
    assert calls == [(0, 128), (start, len(data))]
    assert len(samples) == 1 and not samples[0].exists()


@pytest.mark.parametrize("container", ["matroska", "webm"])
@pytest.mark.parametrize("kind", ["1941a469", "ec"])
@pytest.mark.parametrize("tracks_first", [True, False])
def test_jump_keeps_tracks_and_bounds_live_segments(monkeypatch, container, kind, tracks_first):
    header = element("1a45dfa3", element("4282", container.encode()))
    padding = element(kind, (TRACKS + CLUSTER) * 18, width=8)
    pre = header + LIVE + INFO + (TRACKS if tracks_first else b"") + padding
    after = element("ec", b"pad") + (b"" if tracks_first else TRACKS)
    # Unknown-sized Cluster with a real Timestamp. The range can end within the first block.
    cluster = bytes.fromhex("1f43b675ff") + element("e7", b"\0") + element("a3", b"x" * 300)
    data = pre + after + cluster
    expected = header + LIVE + INFO + TRACKS + cluster[:128 - len(after)]
    calls, samples = sampler(monkeypatch, data, lambda buf: VIDEO if buf == expected else None)
    ext = ".mkv" if container == "matroska" else ".webm"
    assert plugin.cloud_probe.sample_stream("https://example.invalid/", len(data), ext) == VIDEO
    assert calls == [(0, 128), (len(pre), len(pre) + 128)]
    assert not samples[-1].exists()


def test_jump_does_not_cross_into_another_segment(monkeypatch):
    first = HEADER + element("18538067", INFO + TRACKS + ATTACHMENT + CLUSTER)
    data = first + LIVE + INFO + TRACKS + CLUSTER
    expected = HEADER + LIVE + INFO + TRACKS + CLUSTER
    calls, _ = sampler(monkeypatch, data, lambda buf: VIDEO if buf == expected else None)
    assert plugin.cloud_probe.sample_stream("https://example.invalid", len(data), ".mkv") == VIDEO
    assert calls[-1] == (len(first) - len(CLUSTER), len(first))


def test_jump_never_reaches_outside_the_read_budget(monkeypatch):
    pre = HEADER + LIVE + INFO + TRACKS + ATTACHMENT
    cluster = element("1f43b675", element("e7", b"\0") + element("a3", b"x" * 300))
    data = pre + cluster
    calls, _ = sampler(monkeypatch, data, lambda buf: VIDEO if buf.endswith(cluster[:40]) else None,
                       head=128, limit=168)
    assert plugin.cloud_probe.sample_stream("https://example.invalid", len(data), ".mkv") == VIDEO
    assert calls[-1] == (len(pre), len(pre) + 40)


@pytest.mark.parametrize("bad_tail", [
    b"\x00" + CLUSTER, b"\x01" + CLUSTER, TRACKS + CLUSTER, INFO + CLUSTER,
    bytes.fromhex("1f43b67580"), bytes.fromhex("1f43b67588") + b"\x01",
    element("1254c367", CLUSTER), bytes.fromhex("ecff") + CLUSTER, element("ec", b"") * 130 + CLUSTER,
])
def test_attachment_followed_by_invalid_data_does_not_probe_guessed_packets(monkeypatch, bad_tail):
    pre = HEADER + LIVE + INFO + TRACKS + ATTACHMENT
    data = pre + bad_tail
    calls, samples = sampler(monkeypatch, data, lambda buf: None)
    with pytest.raises(plugin.cloud_probe.ProbeFailure, match="仍无法确认"):
        plugin.cloud_probe.sample_stream("https://example.invalid", len(data), ".mkv")
    assert len(calls) == 2 and calls[-1][0] == len(pre)
    assert not samples


@pytest.mark.parametrize("stream", [
    bytes.fromhex("1941a469ff"),  # An attachment cannot have unknown size.
    bytes.fromhex("1941a46901fffffffffffffe"),  # Beyond file end.
    b"\x00" + ATTACHMENT, bytes.fromhex("1f43b675ff") + ATTACHMENT,
    element("1254c367", ATTACHMENT),  # Never scan a payload for another element ID.
    CLUSTER + ATTACHMENT, element("ec", b"") * 130 + ATTACHMENT,
])
def test_invalid_or_nested_attachment_preserves_linear_fallback(monkeypatch, stream):
    data = (HEADER + LIVE + INFO + TRACKS + stream + CLUSTER).ljust(1200, b"\0")
    calls, _ = sampler(monkeypatch, data, lambda buf: VIDEO if buf == data[:512] else None)
    assert plugin.cloud_probe.sample_stream("https://example.invalid", len(data), ".mkv") == VIDEO
    assert calls == [(0, 128), (128, 512)]


def test_medium_attachment_preserves_previous_sample_coverage(monkeypatch):
    # A shorter jump must not discard packets that used to fit in the 16 MiB window.
    pre = HEADER + LIVE + INFO + TRACKS + element("1941a469", b"x" * 135)
    cluster = element("1f43b675", element("a3", b"x" * 580))
    needed = 512 - len(pre)
    data = pre + cluster
    calls, _ = sampler(monkeypatch, data, lambda buf: VIDEO if buf.endswith(cluster[:needed]) else None)
    assert plugin.cloud_probe.sample_stream("https://example.invalid", len(data), ".mkv") == VIDEO
    assert calls == [(0, 128), (len(pre), 512)]


def test_large_file_skips_attachment_without_reading_the_gap(monkeypatch):
    """Reproduce the failing file's offsets without allocating a 9.6 GiB fixture."""
    mod = plugin.cloud_probe
    total = 9837 * 1024**2
    metadata = HEADER + LIVE + INDEX + INFO + TRACKS
    # The top-level Attachments element begins at 7409 and uses a four-byte size.
    pad = element("ec", bytes(7409 - len(metadata) - 3), width=2)
    marker = bytes.fromhex("1941a469") + ((1 << 28) + 49_656_433).to_bytes(4, "big")
    first = metadata + pad + marker + CLUSTER  # A decoy inside the attachment.
    cluster_pos = 49_663_850
    window = 4 * 1024**2
    cluster = bytes.fromhex("1f43b675ff") + element("e7", b"\0") + element("a3", b"packet")
    requested, inspected = [], []

    def read(url, start, end, size):
        assert size == total and end + 1 == start + window
        assert start == (0 if not requested else cluster_pos)
        requested.append((start, end + 1))
        return bytearray(first if not start else cluster).ljust(window, b"\0")

    def inspect(path):
        inspected.append(path)
        compact = HEADER + LIVE + INFO + TRACKS
        assert path.stat().st_size == len(compact) + window
        with path.open("rb") as sample:
            assert sample.read(len(compact) + len(cluster)) == compact + cluster
        return VIDEO

    monkeypatch.setattr(mod, "_read_range", read)
    monkeypatch.setattr(mod, "_inspect", inspect)
    assert mod.sample_stream("https://example.invalid", total, ".mkv") == VIDEO
    assert requested == [(0, window), (cluster_pos, cluster_pos + window)]
    assert len(inspected) == 1 and not inspected[0].exists()


def test_large_void_followed_by_complete_attachment(monkeypatch):
    pre = HEADER + LIVE + INFO + TRACKS + element("ec", b"x" * 640)
    data = pre + element("1941a469", element("61a7", CLUSTER)) + CLUSTER
    expected = HEADER + LIVE + INFO + TRACKS + CLUSTER
    calls, _ = sampler(monkeypatch, data, lambda buf: VIDEO if buf == expected else None)
    assert plugin.cloud_probe.sample_stream("https://example.invalid", len(data), ".mkv") == VIDEO
    assert calls == [(0, 128), (len(pre), len(data))]


def test_jump_propagates_rate_limit_without_another_request(monkeypatch, tmp_path):
    mod = plugin.cloud_probe
    data = HEADER + LIVE + INFO + TRACKS + ATTACHMENT + CLUSTER
    monkeypatch.setattr(mod, "HEAD", 128)
    monkeypatch.setattr(mod, "MATROSKA_LIMIT", 512)
    monkeypatch.setattr("tempfile.tempdir", str(tmp_path))
    error = mod.ProbeFailure("HTTP 429", 301, "rate_limit")
    calls = []

    def read(url, start, end, size):
        calls.append(start)
        if start:
            raise error
        return bytearray(data[:end + 1])

    monkeypatch.setattr(mod, "_read_range", read)
    monkeypatch.setattr(mod, "_inspect", lambda path: pytest.fail("No media blocks yet"))
    with pytest.raises(mod.ProbeFailure) as exc:
        mod.sample_stream("https://example.invalid", len(data), ".mkv")
    assert exc.value is error and calls == [0, len(data) - len(CLUSTER)]
    assert not list(tmp_path.iterdir())
