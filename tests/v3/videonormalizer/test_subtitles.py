"""Offline tests for embedded subtitle streams in VideoNormalizer probe output."""

from __future__ import annotations

import importlib.util
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
PROBE_PATH = ROOT / "plugins.v3" / "videonormalizer" / "probe.py"


def _load_probe():
    spec = importlib.util.spec_from_file_location("videonormalizer_subtitle_probe_test", PROBE_PATH)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


probe = _load_probe()


def _base_document() -> dict:
    return {
        "streams": [
            {
                "index": 0,
                "codec_type": "video",
                "codec_name": "h264",
                "width": 1920,
                "height": 1080,
                "pix_fmt": "yuv420p",
                "avg_frame_rate": "24/1",
            },
            {
                "index": 1,
                "codec_type": "audio",
                "codec_name": "aac",
                "channels": 2,
                "channel_layout": "stereo",
                "disposition": {"default": 1},
            },
        ]
    }


def test_subtitle_tracks_are_returned_with_flags():
    doc = _base_document()
    doc["streams"] += [
        {
            "index": 2,
            "codec_type": "subtitle",
            "codec_name": "subrip",
            "tags": {"language": "chi", "title": "简体中文"},
            "disposition": {"default": 1, "forced": 0, "hearing_impaired": 0},
        },
        {
            "index": 3,
            "codec_type": "subtitle",
            "codec_name": "ass",
            "tags": {"language": "chi", "title": "繁体中文"},
            "disposition": {"default": 0, "forced": 1},
        },
        {
            "index": 4,
            "codec_type": "subtitle",
            "codec_name": "hdmv_pgs_subtitle",
            "tags": {"language": "eng", "title": "English SDH"},
            "disposition": {"default": 0, "forced": 0, "hearing_impaired": 1},
        },
    ]

    result = probe.parse_ffprobe(doc)

    assert result["ok"] is True
    assert result["subtitle_count"] == 3
    assert [track["index"] for track in result["subtitle_tracks"]] == [2, 3, 4]
    assert result["subtitle_tracks"][0]["codec"] == "SubRip"
    assert result["subtitle_tracks"][0]["language"] == "chi"
    assert result["subtitle_tracks"][0]["title"] == "简体中文"
    assert result["subtitle_tracks"][0]["default"] is True
    assert result["subtitle_tracks"][1]["codec"] == "ASS"
    assert result["subtitle_tracks"][1]["forced"] is True
    assert result["subtitle_tracks"][2]["codec"] == "PGS"
    assert result["subtitle_tracks"][2]["hearing_impaired"] is True
    # Audio and video selection must not be affected by the extra streams.
    assert result["audio_count"] == 1
    assert result["video_codec"] == "H264"


def test_no_subtitles_returns_empty_list_and_zero_count():
    result = probe.parse_ffprobe(_base_document())

    assert result["ok"] is True
    assert result["subtitle_count"] == 0
    assert result["subtitle_tracks"] == []


def test_failed_probe_has_empty_subtitle_fields():
    result = probe.parse_ffprobe({"streams": "not-a-list"})

    assert result["ok"] is False
    assert result["subtitle_count"] == 0
    assert result["subtitle_tracks"] == []
