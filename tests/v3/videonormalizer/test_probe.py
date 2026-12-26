"""Offline unit tests for plugins.v3/videonormalizer/probe.py.

The ffprobe JSON fixtures below are trimmed copies of real ffprobe output taken
inside the MoviePilot container from actual library .strm files:
  * 宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm
  * 独行月球(2022)-2160p-WEB-DL-HDR10-HEVC 10bit-DTS 5.1 3Audios-QHstudIo.strm
  * 孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC.strm
"""

from __future__ import annotations

import importlib.util
import json
import subprocess
import uuid
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[3]
PROBE_PATH = ROOT / "plugins.v3" / "videonormalizer" / "probe.py"


def _load_probe():
    spec = importlib.util.spec_from_file_location("videonormalizer_probe_test", PROBE_PATH)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


probe = _load_probe()


@pytest.fixture
def workfile():
    """Return unique file paths inside the test directory and clean them up.

    The default tmp_path directory factory is denied by this Windows sandbox;
    plain files in the already-writable test directory work fine.
    """

    created: list[Path] = []

    def make(name: str) -> Path:
        path = Path(__file__).parent / f"__vn_probe_{uuid.uuid4().hex[:10]}_{name}"
        created.append(path)
        return path

    yield make
    for path in created:
        try:
            path.unlink()
        except FileNotFoundError:
            pass


# ---------------------------------------------------------------------------
# Fixture builders
# ---------------------------------------------------------------------------


def _video(**overrides):
    stream = {
        "index": 0,
        "codec_type": "video",
        "codec_name": "hevc",
        "codec_long_name": "H.265 / HEVC (High Efficiency Video Coding)",
        "profile": "Main 10",
        "width": 1920,
        "height": 1080,
        "pix_fmt": "yuv420p10le",
        "avg_frame_rate": "24/1",
        "r_frame_rate": "24/1",
        "disposition": {"default": 1, "attached_pic": 0},
    }
    stream.update(overrides)
    return stream


def _audio(codec="ac3", channels=6, layout="5.1(side)", default=1, **overrides):
    stream = {
        "index": 1,
        "codec_type": "audio",
        "codec_name": codec,
        "channels": channels,
        "channel_layout": layout,
        "disposition": {"default": default},
        "tags": {},
    }
    stream.update(overrides)
    return stream


def _doc(*streams):
    return {"streams": list(streams), "format": {"format_name": "matroska,webm"}}


def _real_1080p_3audio():
    """Trimmed real 宝贝计划(2006) fixture: 1080p HEVC 10bit, AC3 3Audios."""

    return _doc(
        _video(
            index=0,
            codec_name="hevc",
            profile="Main 10",
            width=1920,
            height=1080,
            pix_fmt="yuv420p10le",
            avg_frame_rate="24/1",
            r_frame_rate="24/1",
            tags={"language": "chi", "title": "槿年压制"},
        ),
        _audio(
            index=1,
            codec_name="ac3",
            channels=6,
            channel_layout="5.1(side)",
            default=1,
            tags={"language": "chi", "title": "国语"},
        ),
        _audio(
            index=2,
            codec_name="dts",
            profile="DTS",
            channels=6,
            channel_layout="5.1(side)",
            default=0,
            tags={"language": "chi", "title": "粤语"},
        ),
        _audio(
            index=3,
            codec_name="ac3",
            channels=2,
            channel_layout="stereo",
            default=0,
            tags={"language": "chi", "title": "导评"},
        ),
    )


def _real_2160p_hdr10_3audio():
    """Trimmed real 独行月球(2022) fixture incl. an attached cover video stream."""

    return _doc(
        _video(
            index=0,
            codec_name="hevc",
            profile="Main 10",
            width=3840,
            height=2160,
            pix_fmt="yuv420p10le",
            avg_frame_rate="24/1",
            r_frame_rate="24/1",
            color_transfer="smpte2084",
            color_primaries="bt2020",
            color_space="bt2020nc",
            codec_tag_string="hev1",
        ),
        _audio(
            index=1,
            codec_name="dts",
            profile="DTS",
            channels=6,
            channel_layout="5.1(side)",
            default=1,
            tags={"language": "chi", "name": "DTS5.1"},
        ),
        _audio(
            index=2,
            codec_name="eac3",
            channels=6,
            channel_layout="5.1(side)",
            default=1,
            tags={"language": "chi", "name": "DDP5.1"},
        ),
        _audio(
            index=3,
            codec_name="aac",
            profile="LC",
            channels=2,
            channel_layout="stereo",
            default=1,
            tags={"language": "chi", "name": "AAC"},
        ),
        # Attached cover image: ffprobe reports it as a second video stream.
        {
            "index": 5,
            "codec_type": "video",
            "codec_name": "mjpeg",
            "width": 960,
            "height": 1440,
            "pix_fmt": "yuvj444p",
            "avg_frame_rate": "0/0",
            "r_frame_rate": "90000/1",
            "disposition": {"default": 0, "attached_pic": 1},
        },
    )


def _real_bdrip_flac_single_audio():
    """Trimmed real 孤独摇滚！-S01E01 1080p BDRIP x265 FLAC single-audio fixture."""

    return _doc(
        _video(
            index=0,
            codec_name="hevc",
            profile="Main 10",
            width=1920,
            height=1080,
            pix_fmt="yuv420p10le",
            avg_frame_rate="24000/1001",
            r_frame_rate="24000/1001",
        ),
        _audio(
            index=1,
            codec_name="flac",
            bits_per_raw_sample="24",
            channels=2,
            channel_layout="stereo",
            default=1,
            tags={"language": "jpn", "title": "FLAC 2.0"},
        ),
    )


# ---------------------------------------------------------------------------
# parse_ffprobe: real fixtures
# ---------------------------------------------------------------------------


def test_real_1080p_x265_ac3_3audios():
    result = probe.parse_ffprobe(_real_1080p_3audio())
    assert result["ok"] is True
    assert result["error"] is None
    assert result["video_format"] == "1080p"
    assert result["video_codec"] == "H265"
    assert result["video_bit"] == "10bit"
    assert result["fps"] == 24
    assert result["effects"] == []
    assert result["audio_codec"] == "DTS"
    assert result["audio_tracks"][1]["selected_for_naming"]
    assert result["audio_channels"] == "5.1"
    assert result["atmos"] is False
    assert result["audio_count"] == 3
    assert len(result["audio_tracks"]) == 3
    assert result["audio_tracks"][0]["index"] == 1
    assert result["audio_tracks"][0]["default"] is True
    assert result["audio_tracks"][0]["language"] == "chi"
    assert result["audio_tracks"][0]["title"] == "国语"
    assert result["audio_tracks"][2]["audio_channels"] == "2.0"
    assert result["video_width"] == 1920
    assert result["video_height"] == 1080


def test_real_2160p_hdr10_dts_3audios_ignores_attached_pic():
    result = probe.parse_ffprobe(_real_2160p_hdr10_3audio())
    assert result["ok"] is True
    assert result["video_format"] == "2160p"
    assert result["video_codec"] == "H265"
    assert result["video_bit"] == "10bit"
    assert result["fps"] == 24
    assert result["effects"] == ["HDR10"]
    assert result["dynamic_range"] == "HDR10"
    assert result["audio_codec"] == "EAC3"
    assert result["audio_tracks"][1]["selected_for_naming"]
    assert result["audio_channels"] == "5.1"
    assert result["atmos"] is False
    assert result["audio_count"] == 3
    # The mjpeg attached cover must not become the main video.
    assert result["video_width"] == 3840
    assert result["video_height"] == 2160
    assert result["video_codec"] != "MJPEG"
    assert result["audio_tracks"][0]["title"] == "DTS5.1"


def test_real_bdrip_flac_single_audio():
    result = probe.parse_ffprobe(_real_bdrip_flac_single_audio())
    assert result["ok"] is True
    assert result["video_format"] == "1080p"
    assert result["video_codec"] == "H265"
    assert result["video_bit"] == "10bit"
    assert result["fps"] == 24  # 24000/1001 rounds to 24
    assert result["audio_codec"] == "FLAC"
    assert result["audio_channels"] == "2.0"
    assert result["audio_count"] == 1
    assert result["atmos"] is False


# ---------------------------------------------------------------------------
# parse_ffprobe: mapping details and error handling
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "overrides, expected",
    [
        ({"width": 3840, "height": 1600}, "2160p"),  # width bucket wins (scope film)
        ({"width": 1440, "height": 1080}, "1080p"),  # 4:3 full-height 1080p must not fall to 720p via width
        ({"width": 1920, "height": 800}, "1080p"),  # letterboxed scope master
        ({"width": 1366, "height": 768}, "768p"),  # height tier wins for non-16:9 widths
        ({"width": None, "height": 1078}, "1080p"),  # height snap tolerance -> 1080
        ({"width": None, "height": 803, "pix_fmt": "yuv420p10le"}, "800p"),
        ({"width": None, "height": None}, None),
    ],
)
def test_video_format_width_bucket_and_height_snap(overrides, expected):
    result = probe.parse_ffprobe(_doc(_video(**overrides)))
    assert result["video_format"] == expected


@pytest.mark.parametrize("long_edge, short_edge, tier", [
    (1280, 720, "720p"),
    (1920, 1080, "1080p"),
    (2560, 1440, "1440p"),
    (3840, 2160, "2160p"),
    (3840, 1600, "2160p"),
    (1440, 1080, "1080p"),
])
def test_resolution_tier_preserves_original_dimensions(long_edge, short_edge, tier):
    for width, height in [(long_edge, short_edge), (short_edge, long_edge)]:
        result = probe.parse_ffprobe(_doc(_video(width=width, height=height)))
        assert result["video_format"] == tier
        assert (result["video_width"], result["video_height"]) == (width, height)


@pytest.mark.parametrize(
    "overrides, expected",
    [
        ({"bits_per_raw_sample": "10", "pix_fmt": None, "profile": None}, "10bit"),
        ({"pix_fmt": "yuv420p10le", "profile": None}, "10bit"),
        ({"pix_fmt": "yuv420p", "profile": None}, "8bit"),
        ({"pix_fmt": None, "profile": "Main 10"}, "10bit"),
        ({"pix_fmt": None, "profile": None, "bits_per_raw_sample": None}, None),
    ],
)
def test_video_bit_depth_sources(overrides, expected):
    result = probe.parse_ffprobe(_doc(_video(**overrides)))
    assert result["video_bit"] == expected


@pytest.mark.parametrize(
    "video_extra, expected",
    [
        ({"color_transfer": "smpte2084"}, ["HDR10"]),
        ({"color_transfer": "arib-std-b67"}, ["HLG"]),
        (
            {
                "color_transfer": "smpte2084",
                "side_data_list": [{"side_data_type": "DOVI configuration record"}],
            },
            ["DoVi", "HDR10"],
        ),
        (
            {"side_data_list": [{"side_data_type": "HDR10+ Dynamic Metadata"}]},
            ["HDR10+"],
        ),
        ({"codec_tag_string": "dvh1"}, ["DoVi"]),
    ],
)
def test_effect_tokens(video_extra, expected):
    result = probe.parse_ffprobe(_doc(_video(**video_extra)))
    assert result["effects"] == expected


def test_lossless_surround_wins_over_stereo():
    doc = _doc(
        _video(),
        _audio(index=1, codec_name="aac", default=0, channels=2, channel_layout="stereo"),
        _audio(
            index=2,
            codec_name="dts",
            profile="DTS-HD MA",
            default=1,
            channels=6,
            channel_layout="5.1(side)",
        ),
    )
    result = probe.parse_ffprobe(doc)
    assert result["audio_count"] == 2
    assert result["audio_codec"] == "DTS-HD MA"
    assert result["audio_channels"] == "5.1"


def test_prefers_surround_without_default():
    doc = _doc(
        _video(),
        _audio(index=1, codec_name="aac", default=0, channels=2, channel_layout="stereo"),
        _audio(index=2, codec_name="ac3", default=0, channels=6, channel_layout="5.1(side)"),
    )
    result = probe.parse_ffprobe(doc)
    assert result["audio_codec"] == "AC3"
    assert result["audio_channels"] == "5.1"
    assert result["audio_tracks"][0]["default"] is False
    assert result["audio_tracks"][1]["default"] is False


@pytest.mark.parametrize("codec", ["flac", "aac"])
def test_multichannel_over_default_stereo(codec):
    stereo = _audio(codec, 2, "stereo")
    surround = _audio("eac3", default=0, index=2)
    for streams in ((stereo, surround), (surround, stereo)):
        result = probe.parse_ffprobe(_doc(_video(), *streams))
        assert (result["audio_codec"], result["audio_channels"], result["audio_count"]) == ("EAC3", "5.1", 2)
        assert [t["index"] for t in result["audio_tracks"] if t["selected_for_naming"]] == [2]
        assert [t["index"] for t in result["audio_tracks"] if t["default"]] == [1]


@pytest.mark.parametrize("other", [
    _audio("truehd", 8, "7.1", tags={"title": "Director's Commentary"}),
    _audio("truehd", 8, "7.1", tags={"title": "口述影像"}),
    _audio(disposition={"visual_impaired": 1}),
    _audio(disposition={"comment": 1}),
    _audio(tags={"title": "导评"}),
])
def test_auxiliary_tracks_do_not_override_main(other):
    main = _audio("aac", 2, "stereo", default=0, index=2)
    result = probe.parse_ffprobe(_doc(_video(), other, main))
    assert result["audio_codec"] == "AAC"
    assert result["audio_count"] == 2


@pytest.mark.parametrize("first,second", [
    (_audio("eac3"), _audio("flac", default=0)),
    (_audio("eac3"), _audio("eac3", default=0, tags={"title": "Atmos"})),
    (_audio("aac"), _audio("eac3", default=0)),
    (_audio(bit_rate="128000"), _audio(default=0, tags={"BPS": "640000"})),
    (_audio(default=0), _audio(default=1)),
])
def test_equal_channels_ranking(first, second):
    result = probe.parse_ffprobe(_doc(_video(), first, second))
    assert [t["selected_for_naming"] for t in result["audio_tracks"]] == [False, True]


def test_dolby_truehd_atmos_and_channel_layout():
    audio = _audio(
        index=1,
        codec_name="truehd",
        profile="Dolby TrueHD + Dolby Atmos",
        channels=8,
        channel_layout="7.1",
        default=1,
        tags={"language": "eng", "title": "Dolby Atmos"},
    )
    result = probe.parse_ffprobe(_doc(_video(), audio))
    assert result["audio_codec"] == "Dolby TrueHD"
    assert result["audio_channels"] == "7.1"
    assert result["atmos"] is True
    assert result["audio_tracks"][0]["atmos"] is True


@pytest.mark.parametrize(
    "avg, r, expected",
    [
        ("24000/1001", "24000/1001", 24),
        ("30000/1001", "30000/1001", 30),
        ("60/1", "60/1", 60),
        ("0/0", "25/1", 25),
        ("0/0", "0/0", None),
        ("N/A", "N/A", None),
    ],
)
def test_fps_parse_and_fallback(avg, r, expected):
    result = probe.parse_ffprobe(_doc(_video(avg_frame_rate=avg, r_frame_rate=r)))
    assert result["fps"] == expected


def test_parse_ffprobe_bad_inputs_do_not_raise():
    assert probe.parse_ffprobe(None)["ok"] is False
    assert "error" in probe.parse_ffprobe(None)
    assert probe.parse_ffprobe("not-a-dict")["ok"] is False
    assert probe.parse_ffprobe({})["ok"] is False
    assert probe.parse_ffprobe({"streams": "bad"})["ok"] is False


def test_parse_ffprobe_requires_video_stream():
    result = probe.parse_ffprobe(_doc(_audio(codec_name="aac", channels=2, layout="stereo")))
    assert result["ok"] is False
    assert "视频" in (result["error"] or "")


# ---------------------------------------------------------------------------
# extract_strm_url
# ---------------------------------------------------------------------------


def test_extract_strm_url_skips_comments_and_decodes_quotes(workfile):
    strm = workfile("movie.strm")
    strm.write_text(
        "\ufeff\n# this is a comment\n\n  \"http://192.168.31.40:3000/api/v1/plugin/P115StrmHelper/redirect_url?pickcode=abc%2Fdef\"  \n"
        "http://example.invalid/second\n",
        encoding="utf-8",
    )
    assert (
        probe.extract_strm_url(strm)
        == "http://192.168.31.40:3000/api/v1/plugin/P115StrmHelper/redirect_url?pickcode=abc/def"
    )


def test_extract_strm_url_single_quotes_and_actual_sample(workfile):
    url = "http://192.168.31.40:3000/api/v1/plugin/P115StrmHelper/redirect_url?pickcode=ev3mfpzl0yhcmzlcb"
    strm = workfile("宝贝计划.strm")
    strm.write_text(f"'{url}'\n", encoding="utf-8-sig")
    assert probe.extract_strm_url(strm) == url


def test_extract_strm_url_returns_none_for_missing_or_empty(workfile):
    assert probe.extract_strm_url(workfile("not-there.strm")) is None
    empty = workfile("empty.strm")
    empty.write_text("\n# only comment\n  \n", encoding="utf-8")
    assert probe.extract_strm_url(empty) is None


# ---------------------------------------------------------------------------
# probe_media: source routing + subprocess failure paths
# ---------------------------------------------------------------------------


def test_probe_media_strm_reads_url_and_returns_fields(workfile, monkeypatch):
    url = "http://192.168.31.40:3000/api/v1/plugin/P115StrmHelper/redirect_url?pickcode=ev3mfpzl0yhcmzlcb"
    strm = workfile("宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm")
    strm.write_text(f"\n{url}\n", encoding="utf-8")
    seen = {}

    def fake_run(target, timeout):
        seen["target"] = target
        seen["timeout"] = timeout
        return _real_1080p_3audio(), None

    monkeypatch.setattr(probe, "_run_ffprobe", fake_run)
    result = probe.probe_media(strm, timeout=12)
    assert seen == {"target": url, "timeout": 12}
    assert result["ok"] is True
    assert result["source"] == "strm"
    assert result["strm_url"] == url
    assert result["filename"] == strm.name
    assert result["video_format"] == "1080p"
    assert result["audio_count"] == 3


def test_probe_media_local_file_and_direct_url(workfile, monkeypatch):
    media = workfile("movie.mkv")
    media.write_bytes(b"placeholder")
    seen = {}

    def fake_run(target, timeout):
        seen["target"] = target
        return _real_bdrip_flac_single_audio(), None

    monkeypatch.setattr(probe, "_run_ffprobe", fake_run)
    by_file = probe.probe_media(media)
    assert by_file["ok"] is True
    assert by_file["source"] == "file"
    assert by_file["strm_url"] is None
    assert by_file["filename"] == media.name
    assert seen["target"] == str(media)

    by_url = probe.probe_media("https://example.invalid/video.mkv", timeout=9)
    assert by_url["ok"] is True
    assert by_url["source"] == "url"
    assert by_url["strm_url"] is None
    assert seen["target"] == "https://example.invalid/video.mkv"


def test_probe_media_missing_file_and_empty_strm_do_not_spawn(workfile, monkeypatch):
    def boom(*args, **kwargs):  # must not be called
        raise AssertionError("ffprobe should not be spawned")

    monkeypatch.setattr(probe, "_run_ffprobe", boom)
    missing = probe.probe_media(workfile("nope.mkv"))
    assert missing["ok"] is False
    assert "不存在" in (missing["error"] or "")

    strm = workfile("empty.strm")
    strm.write_text("# no url\n", encoding="utf-8")
    empty = probe.probe_media(strm)
    assert empty["ok"] is False
    assert empty["source"] == "strm"
    assert "STRM" in (empty["error"] or "")


def test_run_ffprobe_timeout_and_nonzero_and_bad_json(monkeypatch):
    def raise_timeout(args, **kwargs):
        raise subprocess.TimeoutExpired(cmd=args, timeout=7)

    monkeypatch.setattr(probe.subprocess, "run", raise_timeout)
    result = probe.probe_media("https://example.invalid/x", timeout=7)
    assert result["ok"] is False
    assert "超时" in (result["error"] or "")
    assert "7" in (result["error"] or "")

    monkeypatch.setattr(
        probe.subprocess,
        "run",
        lambda args, **kwargs: subprocess.CompletedProcess(
            args=args, returncode=1, stdout="", stderr="Invalid data found when processing input"
        ),
    )
    result = probe.probe_media("https://example.invalid/x")
    assert result["ok"] is False
    assert "1" in (result["error"] or "")
    assert "Invalid data" in (result["error"] or "")

    monkeypatch.setattr(
        probe.subprocess,
        "run",
        lambda args, **kwargs: subprocess.CompletedProcess(
            args=args, returncode=0, stdout="not json", stderr=""
        ),
    )
    result = probe.probe_media("https://example.invalid/x")
    assert result["ok"] is False
    assert "JSON" in (result["error"] or "")


def test_run_ffprobe_missing_binary(monkeypatch):
    def raise_missing(args, **kwargs):
        raise FileNotFoundError("ffprobe")

    monkeypatch.setattr(probe.subprocess, "run", raise_missing)
    result = probe.probe_media("https://example.invalid/x")
    assert result["ok"] is False
    assert "ffprobe" in (result["error"] or "")


def test_run_ffprobe_command_shape(monkeypatch):
    captured = {}

    class FakeProc:
        returncode = 0
        stdout = json.dumps(_real_1080p_3audio())
        stderr = ""

    def fake_run(cmd, **kwargs):
        captured["cmd"] = cmd
        captured["kwargs"] = kwargs
        return FakeProc()

    monkeypatch.setattr(probe.subprocess, "run", fake_run)
    data, err = probe._run_ffprobe("https://example.invalid/video", 15)
    assert err is None and data is not None
    cmd = captured["cmd"]
    assert cmd[0] == probe.FFPROBE_BIN
    assert "-print_format" in cmd and "json" in cmd
    assert "-show_streams" in cmd and "-show_format" in cmd
    assert cmd[-2:] == ["-i", "https://example.invalid/video"]
    assert captured["kwargs"]["timeout"] == 15


@pytest.mark.parametrize("avg, base, fps, source", [
    ("89350/3657", "25/1", 25, "r_frame_rate"),
    ("24/1", "25/1", 24, "avg_frame_rate"),
    ("24000/1001", "25/1", 24, "avg_frame_rate"),
    ("25/1", "50/1", 25, "avg_frame_rate"),
    ("25/1", "90000/1", 25, "avg_frame_rate"),
    ("25/1", "0/0", 25, "avg_frame_rate"),
    ("0/0", "25/1", 25, "r_frame_rate"),
    ("58.5", "60", 59, "avg_frame_rate"),
])
def test_frame_rate_selection(avg, base, fps, source):
    result = probe.parse_ffprobe(_doc(_video(avg_frame_rate=avg, r_frame_rate=base)))
    assert result["fps"] == fps
    assert result["fps_source"] == source
