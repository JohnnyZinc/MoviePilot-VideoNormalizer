"""ffprobe helpers for the VideoNormalizer plugin.

This module is deliberately pure Python (standard library only) so it can be
unit-tested without MoviePilot and without running ffprobe.  Only
``probe_media`` spawns the ``ffprobe`` binary; ``parse_ffprobe`` turns an
already-loaded ffprobe JSON document into the small, stable field dict used by
the naming layer.

Returned field conventions (all snake_case):

    video_format    "2160p" / "1080p" / ...
    video_codec     "H264" / "H265" / "AV1" / "VP9" ...
    video_bit       "8bit" / "10bit"
    effects         list[str], HDR effect tokens only (HDR10, HDR10+, DoVi, HLG);
                    SDR yields an empty list
    fps             int (rounded) or None
    audio_codec     codec label only, without channels / Atmos
    audio_channels  "5.1" / "7.1" / "2.0" ...
    atmos           bool
    audio_count     number of audio streams
    audio_tracks    list of per-audio-stream summary dicts
"""

from __future__ import annotations

import json
import re
import subprocess
from fractions import Fraction
from pathlib import Path
from typing import Any
from urllib.parse import unquote


FFPROBE_BIN = "ffprobe"
DEFAULT_TIMEOUT = 30


# ---------------------------------------------------------------------------
# Mapping tables (kept in sync with MoviePilot's ffprobe命名补充 V3 mapping)
# ---------------------------------------------------------------------------

_VIDEO_CODEC_MAP = {
    "h264": "H264",
    "avc": "H264",
    "hevc": "H265",
    "h265": "H265",
    "av1": "AV1",
    "vp9": "VP9",
    "vp8": "VP8",
    "mpeg2video": "MPEG2",
    "vc1": "VC1",
    "mpeg4": "MPEG4",
}

_AUDIO_CODEC_MAP = {
    "aac": "AAC",
    "eac3": "EAC3",
    "ac3": "AC3",
    "dts": "DTS",
    "dca": "DTS",
    "truehd": "Dolby TrueHD",
    "flac": "FLAC",
    "opus": "OPUS",
    "mp3": "MP3",
    "vorbis": "Vorbis",
}

_DTS_PROFILE_PATTERNS = (
    (r"DTS[\s\-:]*X\b", "DTS-X"),
    (r"DTS[\s\-]*HD[\s\-]*MA", "DTS-HD MA"),
    (r"DTS[\s\-]*HD[\s\-]*(?:HR|HRA|HIGH[\s\-]*RES)", "DTS-HD HR"),
    (r"DTS[\s\-]*ES", "DTS-ES"),
    (r"DTS[\s\-]*96\s*/\s*24", "DTS 96-24"),
    (r"DTS[\s\-]*EXPRESS", "DTS Express"),
)

_AUDIO_PROFILE_KEYS = ("profile", "Profile", "codec_tag_string", "CodecTag")
_AUDIO_TITLE_KEYS = ("title", "Title", "DisplayTitle", "display_title")

_HEIGHT_SNAP_TIERS = (
    (4320, 48),
    (2880, 48),
    (2160, 48),
    (1920, 40),
    (1800, 40),
    (1600, 40),
    (1536, 40),
    (1440, 40),
    (1366, 32),
    (1280, 32),
    (1200, 32),
    (1152, 32),
    (1080, 40),
    (1050, 32),
    (1024, 32),
    (960, 32),
    (900, 28),
    (864, 28),
    (854, 24),
    (800, 24),
    (768, 24),
    (720, 32),
    (704, 24),
    (640, 24),
    (600, 20),
    (576, 20),
    (540, 20),
    (528, 20),
    (512, 20),
    (506, 20),
    (480, 24),
    (468, 20),
    (456, 20),
    (432, 20),
    (408, 16),
    (400, 16),
    (360, 16),
    (320, 16),
    (288, 16),
    (272, 16),
    (240, 16),
    (228, 12),
    (180, 12),
    (168, 12),
    (144, 12),
    (120, 12),
)

_HEIGHT_FORMAT_BUCKETS = tuple((h, f"{h}p") for h, _ in _HEIGHT_SNAP_TIERS)

_WIDTH_FORMAT_BUCKETS = (
    (7680, "4320p"),
    (3840, "2160p"),
    (2560, "1440p"),
    (1920, "1080p"),
    (1280, "720p"),
    (854, "480p"),
    (640, "360p"),
)

_DV_CODEC_TAGS = frozenset({"dvh1", "dvhe", "dva1", "dvav"})

_URL_PREFIXES = ("http://", "https://", "rtsp://", "rtmp://", "ftp://", "smb://", "nfs://")


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------


def _empty_result() -> dict[str, Any]:
    """Return a fresh result dict with every public field present."""

    return {
        "ok": False,
        "error": None,
        "source": None,
        "strm_url": None,
        "filename": None,
        "video_format": None,
        "video_codec": None,
        "video_bit": None,
        "effects": [],
        "fps": None,
        "audio_codec": None,
        "audio_channels": None,
        "atmos": False,
        "audio_count": 0,
        "audio_tracks": [],
        "subtitle_count": 0,
        "subtitle_tracks": [],
        # Extra informational fields (not required by callers).
        "dynamic_range": None,
        "video_width": None,
        "video_height": None,
    }


def _as_int(value: Any) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _looks_like_url(value: str) -> bool:
    low = value.lower()
    return low.startswith(_URL_PREFIXES)


def extract_strm_url(path: str | Path) -> str | None:
    """Read the first valid line of a .strm file and normalise it.

    Blank lines and comment lines (starting with ``#``) are skipped, surrounding
    quotes are removed, and ``%xx`` escapes are decoded.  Returns ``None`` when
    the file cannot be read or contains no usable line.
    """

    try:
        text = Path(path).read_text(encoding="utf-8-sig", errors="replace")
    except (OSError, TypeError, ValueError):
        return None

    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.lstrip().startswith("#"):
            continue
        if len(line) >= 2 and line[0] == line[-1] and line[0] in "\"'":
            line = line[1:-1].strip()
        if not line:
            continue
        if "%" in line:
            try:
                line = unquote(line)
            except Exception:
                pass
        line = line.strip()
        if line:
            return line
    return None


# ---------------------------------------------------------------------------
# ffprobe JSON -> naming fields
# ---------------------------------------------------------------------------


def _frame_rate(rate: Any) -> Fraction | None:
    try:
        value = Fraction(str(rate).strip())
    except (ValueError, ZeroDivisionError):
        return None
    return value if value > 0 else None


def _set_frame_rate(out: dict, stream: dict) -> None:
    """Prefer the timestamp grid only when it agrees closely with the average."""
    base = _frame_rate(stream.get("r_frame_rate"))
    avg = _frame_rate(stream.get("avg_frame_rate"))
    out["r_frame_rate"] = str(base) if base else None
    out["avg_frame_rate"] = str(avg) if avg else None
    # A timestamp grid can be a multiple of the actual playback cadence.
    # Compare before rounding, so e.g. 24.4326/25 qualifies but 24/25 does not.
    if base and (not avg or abs(avg - base) <= min(base * Fraction(3, 100), 1)):
        selected = base
        out["fps_source"] = "r_frame_rate"
    elif avg:
        selected = avg
        out["fps_source"] = "avg_frame_rate"
    else:
        return
    out["fps"] = int(selected + Fraction(1, 2)) or None


def _snap_height_to_standard(height: int) -> int:
    for target, tolerance in _HEIGHT_SNAP_TIERS:
        if abs(height - target) <= tolerance:
            return target
    return height


def _resolution_rank(label: Any) -> int:
    """Return the numeric tier of a ``1080p`` style label for comparison."""
    match = re.match(r"^(\d+)p$", str(label or "").strip(), re.IGNORECASE)
    return int(match.group(1)) if match else 0


def _height_to_video_format(height: Any = None, width: Any = None) -> str | None:
    """Map width/height to a resolution tag.

    A naive width-first mapping labels 1440x1080 (4:3 full-height 1080p) as
    720p because 1440 is above the 1280 width bucket.  Derive both the width
    tier (needed for letterboxed/scope masters such as 3840x1600 -> 2160p) and
    the height tier, then keep the higher tier.  The lower of the two usually
    reflects a crop or a non-16:9 frame, not the true master resolution.
    """
    w_int = _as_int(width)
    h_int = _as_int(height)
    # Compare tiers in landscape orientation only. Keep the stream dimensions
    # intact for inspection, including portrait encodes with no rotation tag.
    if w_int is not None and h_int is not None and 0 < w_int < h_int:
        w_int, h_int = h_int, w_int

    w_label = None
    if w_int is not None and w_int > 0:
        for min_w, label in _WIDTH_FORMAT_BUCKETS:
            if w_int >= min_w:
                w_label = label
                break

    h_label = None
    if h_int is not None and h_int > 0:
        h_int = _snap_height_to_standard(h_int)
        for min_h, label in _HEIGHT_FORMAT_BUCKETS:
            if h_int >= min_h:
                h_label = label
                break
        if h_label is None:
            h_label = f"{h_int}p"

    if w_label is not None and h_label is not None:
        return w_label if _resolution_rank(w_label) >= _resolution_rank(h_label) else h_label
    return w_label or h_label


def _map_video_codec(codec_name: Any) -> str | None:
    if not codec_name:
        return None
    text = str(codec_name).strip()
    return _VIDEO_CODEC_MAP.get(text.lower(), text.upper())


def _audio_profile_hint(audio_s: dict[str, Any]) -> str:
    parts: list[str] = []
    for key in _AUDIO_PROFILE_KEYS + _AUDIO_TITLE_KEYS:
        value = audio_s.get(key)
        if value:
            parts.append(str(value))
    codec_long = audio_s.get("codec_long_name")
    if codec_long:
        parts.append(str(codec_long))
    tags = audio_s.get("tags")
    if isinstance(tags, dict):
        parts.extend(str(value) for value in tags.values() if value)
    return " ".join(parts).upper()


def _map_audio_codec(codec_name: Any, audio_s: dict[str, Any] | None = None) -> str | None:
    """Map an audio codec name, preserving the DTS family profile from metadata."""

    if not codec_name:
        return None
    text = str(codec_name).strip()
    key = text.lower()
    if key in ("dts", "dca") and isinstance(audio_s, dict):
        hint = _audio_profile_hint(audio_s)
        for pattern, label in _DTS_PROFILE_PATTERNS:
            if re.search(pattern, hint):
                return label
    return _AUDIO_CODEC_MAP.get(key, text.upper())


def _normalize_audio_channel_tag(channel_layout: Any, channels: Any) -> str | None:
    """Turn an ffprobe channel layout / channel count into a compact tag."""

    layout_raw = str(channel_layout or "").strip()
    if layout_raw:
        layout = layout_raw.split("(", 1)[0].strip()
        low = layout.lower()
        aliases = {"mono": "1.0", "stereo": "2.0", "quad": "4.0"}
        if low in aliases:
            return aliases[low]
        cleaned = layout.replace(" ", "")
        if cleaned and all(c.isdigit() or c == "." for c in cleaned):
            return cleaned
    n = _as_int(channels) or 0
    if n <= 0:
        return None
    return {
        1: "1.0",
        2: "2.0",
        3: "2.1",
        4: "4.0",
        5: "5.0",
        6: "5.1",
        7: "6.1",
        8: "7.1",
        10: "7.1.2",
        12: "7.1.4",
    }.get(n)


def _audio_stream_has_atmos(audio_s: dict[str, Any]) -> bool:
    parts: list[str] = []
    for key in ("profile", "codec_long_name", "codec_tag_string"):
        if audio_s.get(key):
            parts.append(str(audio_s[key]))
    tags = audio_s.get("tags")
    if isinstance(tags, dict):
        parts.extend(str(v) for v in tags.values() if v)
    joined = " ".join(parts)
    if "atmos" in joined.lower():
        return True
    return "全景声" in joined


def _video_stream_hdr_flags(video_s: dict[str, Any]) -> tuple[bool, bool]:
    has_dovi = False
    has_hdr10plus = False
    tag = str(video_s.get("codec_tag_string") or "").strip().lower()
    if tag in _DV_CODEC_TAGS:
        has_dovi = True
    side_list = video_s.get("side_data_list")
    if not isinstance(side_list, list):
        return has_dovi, has_hdr10plus
    for item in side_list:
        if not isinstance(item, dict):
            continue
        sdt = str(item.get("side_data_type") or "").lower()
        if "dovi" in sdt or "dolby vision" in sdt:
            has_dovi = True
        if "smpte2094-40" in sdt or "2094-40" in sdt or "hdr10+" in sdt:
            has_hdr10plus = True
        if "hdr10+" in sdt and "dynamic" in sdt:
            has_hdr10plus = True
    return has_dovi, has_hdr10plus


def _infer_effects(video_s: dict[str, Any]) -> tuple[list[str], str | None]:
    """Return (effect tokens, dynamic range label) from an ffprobe video stream."""

    has_dovi, has_hdr10plus = _video_stream_hdr_flags(video_s)
    ct = str(video_s.get("color_transfer") or "").lower().strip()
    cp = str(video_s.get("color_primaries") or "").lower().strip()
    cs = str(video_s.get("color_space") or "").lower().strip()

    tokens: list[str] = []
    if has_dovi:
        tokens.append("DoVi")
    if has_hdr10plus:
        tokens.append("HDR10+")
    if ct == "smpte2084" and "HDR10+" not in tokens:
        tokens.append("HDR10")
    if "arib-std-b67" in ct:
        tokens.append("HLG")

    if tokens:
        return tokens, tokens[0]
    # No HDR metadata: classify as SDR when the stream is clearly bt.709/unknown.
    primaries_ok = not cp or cp == "bt709"
    transfer_sdr = ct == "bt709" or (not ct and cs == "bt709") or (not ct and not cs)
    if primaries_ok and transfer_sdr:
        return [], "SDR"
    return [], None


def _extract_video_bit_depth(video_s: dict[str, Any]) -> str | None:
    bps = str(video_s.get("bits_per_raw_sample") or "").strip()
    if bps.isdigit():
        return f"{bps}bit"
    pix = str(video_s.get("pix_fmt") or "").strip().lower()
    if pix:
        match = re.search(r"(\d+)(le|be)", pix)
        if match:
            n = int(match.group(1))
            if n > 0:
                return f"{n}bit"
    prof = str(video_s.get("profile") or "").strip()
    if prof:
        match = re.search(r"(?:main|high)\s*(\d+)", prof, re.IGNORECASE)
        if match:
            return f"{match.group(1)}bit"
    if pix:
        return "8bit"
    return None


def _is_attached_pic(stream: dict[str, Any]) -> bool:
    disp = stream.get("disposition")
    if isinstance(disp, dict):
        value = disp.get("attached_pic")
        if value in (1, True, "1"):
            return True
    return False


_AUXILIARY_AUDIO = re.compile(
    r"\b(?:commentary|audio description|descriptive audio|described video)\b"
    r"|(?:导演|導演|主创|主創|制作人|製作人)(?:评论|評論|讲评|講評|解说|解說)"
    r"|口述影像|导评|導評|視障|视障|无障碍|無障礙|解说|解說|コメンタリー",
    re.IGNORECASE,
)
_AUDIO_PREFERENCE = {
    "DTS-HD HR": 5, "EAC3": 4, "DDP": 4, "DTS": 3, "DTS-ES": 3,
    "AC3": 2, "AAC": 1, "OPUS": 1,
}


def _audio_rank(stream: dict[str, Any]) -> tuple:
    """Choose a representative main track for naming, independent of playback."""
    track = _audio_track_summary(stream)
    tags = stream.get("tags") if isinstance(stream.get("tags"), dict) else {}
    disp = stream.get("disposition") if isinstance(stream.get("disposition"), dict) else {}
    auxiliary = any(disp.get(key) in (1, True, "1") for key in
                    ("comment", "visual_impaired", "descriptions", "karaoke"))
    title = str(track["title"] or tags.get("TITLE") or stream.get("title") or "")
    codec = track["codec"] or ""
    lossless = codec in {"Dolby TrueHD", "DTS-HD MA", "FLAC", "ALAC", "MLP"} or codec.startswith("PCM_")
    channels = track["channels"] or 0
    layout = track["audio_channels"] or ""
    if not channels and re.fullmatch(r"\d+(?:\.\d+)+", layout):
        channels = sum(map(int, layout.split(".")))
    bitrate = (_as_int(stream.get("bit_rate")) or _as_int(tags.get("BPS"))
               or _as_int(tags.get("BPS-eng")) or 0)
    return (
        not (auxiliary or _AUXILIARY_AUDIO.search(title)),
        channels, lossless or codec == "DTS-X", track["atmos"] or codec == "DTS-X",
        _AUDIO_PREFERENCE.get(codec, 0), bitrate, track["default"],
    )


def _pick_streams(
    streams: list[Any],
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, list[dict[str, Any]]]:
    """Pick the first real video stream and the highest-ranked main audio stream."""

    videos: list[dict[str, Any]] = []
    audios: list[dict[str, Any]] = []
    for stream in streams:
        if not isinstance(stream, dict):
            continue
        codec_type = stream.get("codec_type")
        if codec_type == "video":
            videos.append(stream)
        elif codec_type == "audio":
            audios.append(stream)

    real_videos = [stream for stream in videos if not _is_attached_pic(stream)]
    video = real_videos[0] if real_videos else (videos[0] if videos else None)

    audio = max(audios, key=_audio_rank, default=None)
    return video, audio, audios


def _audio_track_summary(stream: dict[str, Any]) -> dict[str, Any]:
    tags = stream.get("tags") if isinstance(stream.get("tags"), dict) else {}
    disp = stream.get("disposition") if isinstance(stream.get("disposition"), dict) else {}
    return {
        "index": stream.get("index"),
        "codec": _map_audio_codec(stream.get("codec_name"), stream),
        "codec_name": stream.get("codec_name"),
        "channels": _as_int(stream.get("channels")),
        "channel_layout": stream.get("channel_layout"),
        "audio_channels": _normalize_audio_channel_tag(
            stream.get("channel_layout"), stream.get("channels")
        ),
        "language": tags.get("language"),
        "title": tags.get("title") or tags.get("name"),
        "default": disp.get("default") in (1, True, "1"),
        "atmos": _audio_stream_has_atmos(stream),
    }


_SUBTITLE_CODEC_MAP = {
    "subrip": "SubRip",
    "srt": "SubRip",
    "ass": "ASS",
    "ssa": "SSA",
    "mov_text": "MOV_TEXT",
    "webvtt": "WebVTT",
    "hdmv_pgs_subtitle": "PGS",
    "dvd_subtitle": "DVD_SUBTITLE",
    "dvb_subtitle": "DVB_SUBTITLE",
    "text": "TEXT",
}


def _subtitle_track_summary(stream: dict[str, Any]) -> dict[str, Any]:
    """Compact description of one embedded subtitle stream for the preview UI."""

    tags = stream.get("tags") if isinstance(stream.get("tags"), dict) else {}
    disp = stream.get("disposition") if isinstance(stream.get("disposition"), dict) else {}
    codec_name = str(stream.get("codec_name") or "").strip().lower() or None
    return {
        "index": stream.get("index"),
        "codec": _SUBTITLE_CODEC_MAP.get(codec_name or "", codec_name.upper() if codec_name else None),
        "codec_name": codec_name,
        "language": tags.get("language"),
        "title": tags.get("title") or tags.get("name"),
        "default": disp.get("default") in (1, True, "1"),
        "forced": disp.get("forced") in (1, True, "1"),
        "hearing_impaired": disp.get("hearing_impaired") in (1, True, "1"),
    }


def parse_ffprobe(data: Any) -> dict[str, Any]:
    """Turn one ffprobe ``-print_format json`` document into naming fields.

    The function is intentionally offline and never raises for malformed input:
    on failure it returns an ``ok == False`` result with an ``error`` string.
    """

    out = _empty_result()
    if not isinstance(data, dict):
        out["error"] = "ffprobe 输出不是 JSON 对象"
        return out
    streams = data.get("streams")
    if not isinstance(streams, list):
        out["error"] = "ffprobe 输出缺少 streams 列表"
        return out

    subtitles = [
        stream
        for stream in streams
        if isinstance(stream, dict) and stream.get("codec_type") == "subtitle"
    ]
    out["subtitle_count"] = len(subtitles)
    out["subtitle_tracks"] = [_subtitle_track_summary(stream) for stream in subtitles]

    video_s, audio_s, audios = _pick_streams(streams)
    if video_s is None:
        out["error"] = "ffprobe 输出没有视频流"
        return out

    out["video_width"] = _as_int(video_s.get("width"))
    out["video_height"] = _as_int(video_s.get("height"))
    out["video_format"] = _height_to_video_format(
        video_s.get("height"), video_s.get("width")
    )
    out["video_codec"] = _map_video_codec(video_s.get("codec_name"))
    out["video_bit"] = _extract_video_bit_depth(video_s)

    _set_frame_rate(out, video_s)

    effects, dynamic_range = _infer_effects(video_s)
    out["effects"] = effects
    out["dynamic_range"] = dynamic_range

    out["audio_count"] = len(audios)
    out["audio_tracks"] = [
        {**_audio_track_summary(s), "selected_for_naming": s is audio_s} for s in audios
    ]
    if audio_s is not None:
        out["audio_codec"] = _map_audio_codec(audio_s.get("codec_name"), audio_s)
        out["audio_channels"] = _normalize_audio_channel_tag(
            audio_s.get("channel_layout"), audio_s.get("channels")
        )
        out["atmos"] = _audio_stream_has_atmos(audio_s)

    out["ok"] = True
    out["error"] = None
    return out


# ---------------------------------------------------------------------------
# Spawning ffprobe
# ---------------------------------------------------------------------------


def _run_ffprobe(target: str, timeout: float, *, sample: bool = False) -> tuple[dict[str, Any] | None, str | None]:
    """Run ffprobe on a path or URL.  Returns ``(json_dict, error_message)``."""

    cmd = [
        FFPROBE_BIN,
        *(["-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,mpegts,avi,flv",
           "-probesize", "4194304", "-analyzeduration", "3000000"] if sample else []),
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_streams",
        "-show_format",
        "-i",
        target,
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return None, f"ffprobe 超时（{timeout}s）"
    except FileNotFoundError:
        return None, "未找到 ffprobe 可执行文件"
    except OSError as exc:
        return None, f"无法执行 ffprobe：{exc}"

    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout or "").strip()
        if len(err) > 500:
            err = err[:500]
        if err:
            return None, f"ffprobe 退出码 {proc.returncode}：{err}"
        return None, f"ffprobe 退出码 {proc.returncode}"
    try:
        data = json.loads(proc.stdout or "")
    except (json.JSONDecodeError, TypeError) as exc:
        return None, f"ffprobe JSON 解析失败：{exc}"
    if not isinstance(data, dict):
        return None, "ffprobe 输出不是 JSON 对象"
    return data, None


def probe_media(path_or_url: str | Path, timeout: float = DEFAULT_TIMEOUT) -> dict[str, Any]:
    """Probe a local media file, a local ``.strm`` file, or a direct URL.

    ``source`` in the returned dict is one of ``"file"``, ``"strm"`` or
    ``"url"``.  When a .strm file is used, ``strm_url`` carries the normalised
    URL read from its first valid line and that URL is what ffprobe receives.
    """

    out = _empty_result()
    try:
        raw = str(path_or_url).strip()
    except Exception:
        out["error"] = "路径或 URL 无效"
        return out
    if not raw:
        out["error"] = "路径或 URL 为空"
        return out

    if _looks_like_url(raw):
        out["source"] = "url"
        target = raw
    else:
        path = path_or_url if isinstance(path_or_url, Path) else Path(raw)
        out["filename"] = path.name
        if path.suffix.lower() == ".strm":
            out["source"] = "strm"
            url = extract_strm_url(path)
            out["strm_url"] = url
            if not url:
                out["error"] = "STRM 文件没有有效 URL"
                return out
            target = url
        else:
            out["source"] = "file"
            target = str(path)
            if not path.exists():
                out["error"] = f"文件不存在：{path}"
                return out
            if not path.is_file():
                out["error"] = f"不是普通文件：{path}"
                return out

    data, err = _run_ffprobe(target, timeout)
    if err:
        out["error"] = err
        return out

    parsed = parse_ffprobe(data)
    for key, value in parsed.items():
        if key in ("source", "strm_url", "filename"):
            continue
        out[key] = value
    return out


__all__ = [
    "DEFAULT_TIMEOUT",
    "FFPROBE_BIN",
    "extract_strm_url",
    "parse_ffprobe",
    "probe_media",
]
