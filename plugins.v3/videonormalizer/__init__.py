"""VideoNormalizer —— MoviePilot V3「视频规范命名」插件。

本模块是插件主类与全部 HTTP API。命名、ffprobe、provenance 三段纯逻辑分别在
同目录的 ``naming.py`` / ``probe.py`` / ``provenance.py`` 中（只依赖标准库）。

接口契约见 ``docs/API_CONTRACT.md``：
完整 URL = ``/api/v1/plugin/VideoNormalizer/<path>``，全部 ``auth="bear"``。
所有接口统一返回 ``{"success": bool, "message": str, "data": ...}``，
出错时捕获异常并返回中文 message，不向 UI 抛裸 500。
"""

from __future__ import annotations

import asyncio
import copy
import json
import os
import re
import time
import uuid
from collections.abc import Mapping
from datetime import datetime
from fractions import Fraction
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:  # FastAPI 是 MoviePilot 宿主的依赖；单元测试环境可能没有。
    from fastapi import Request
except Exception:  # pragma: no cover - 仅本地隔离测试时
    Request = Any  # type: ignore

from app.chain.media import MediaChain
from app.schemas.types import MediaSource, MediaType
from app.sdk.media import MediaInfo, MetaInfoPath
from app.sdk.plugin import _PluginBase

try:
    from app.sdk.logging import logger
except Exception:  # pragma: no cover - 仅本地隔离测试时
    import logging as _logging

    logger = _logging.getLogger("videonormalizer")

from . import tasks as task_mod
from . import task_history
from . import naming as naming_mod
from . import batch as batch_mod
from . import probe as probe_mod
from . import provenance as provenance_mod
from . import cloud_probe

__all__ = ["VideoNormalizer"]

HISTORY_KEY = "video_normalizer_history"
LINEAGE_KEY = "video_normalizer_lineages"
MANUAL_SOURCE = "手动修正"
BATCH_SOURCE = "批次基准"
DEFAULT_START_PATH = "/mnt/user/media"
BROWSE_MAX_ENTRIES = 1000
PREVIEW_TTL_SECONDS = 1800
PREVIEW_CACHE_MAX = 2000
PREVIEW_JOB_TTL_SECONDS = 1800
PREVIEW_JOB_MAX = 30

BATCH_PROBE_PLACEHOLDER: Dict[str, Any] = {"ok": False, "error": "批量预览未探测"}

DIRECTORY_MAX_FILES = 500
DIRECTORY_PROBE_CONCURRENCY = 4

_FALLBACK_MEDIA_EXTS = frozenset(
    {
        ".strm",
        ".mkv",
        ".mp4",
        ".m4v",
        ".avi",
        ".mov",
        ".wmv",
        ".flv",
        ".webm",
        ".ts",
        ".m2ts",
        ".mts",
        ".mpg",
        ".mpeg",
        ".rmvb",
        ".rm",
        ".iso",
        ".vob",
        ".asf",
        ".3gp",
        ".ogm",
        ".mpv",
    }
)


# ---------------------------------------------------------------------------
# 通用小工具
# ---------------------------------------------------------------------------


def _ok(data: Any = None, message: str = "") -> Dict[str, Any]:
    return {"success": True, "message": message or "", "data": data}


def _fail(message: str) -> Dict[str, Any]:
    return {"success": False, "message": message, "data": None}


def _now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def _as_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()
    return str(value).strip()


def _opt_text(value: Any) -> Optional[str]:
    text = _as_text(value)
    return text or None


def _to_int(value: Any) -> Optional[int]:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value) if value.is_integer() else None
    text = str(value).strip()
    if re.fullmatch(r"[+-]?\d+", text):
        try:
            return int(text)
        except ValueError:
            return None
    return None


def _get(obj: Any, key: str, default: Any = None) -> Any:
    """从 dict 或对象里取一个属性（兼容测试里的 dict 快照）。"""
    if obj is None:
        return default
    if isinstance(obj, Mapping):
        return obj.get(key, default)
    try:
        return getattr(obj, key, default)
    except Exception:
        return default


def _first(obj: Any, *names: str) -> Any:
    for name in names:
        value = _get(obj, name, None)
        if value is not None and value != "":
            return value
    return None


def _enum_text(value: Any) -> Optional[str]:
    """把 MediaSource / MediaType 之类的枚举转成可 JSON 的字符串。"""
    if value is None:
        return None
    inner = getattr(value, "value", None)
    if isinstance(inner, str):
        return str(inner)
    if inner is not None:
        return str(inner)
    if isinstance(value, str):
        return str(value)
    return str(value)


def _media_type_label(value: Any) -> str:
    """MediaType 枚举 → 中文“电影 / 电视剧”（稳妥处理枚举/字符串/None）。"""
    if value is None:
        return ""
    raw_candidates: List[str] = []
    for attr in ("value", "name"):
        try:
            v = getattr(value, attr, None)
        except Exception:
            v = None
        if isinstance(v, str) and v.strip():
            raw_candidates.append(v.strip())
    raw_candidates.append(str(value))

    for raw in raw_candidates:
        low = raw.strip().lower()
        if (
            "电视剧" in raw
            or "剧集" in raw
            or low in {"tv", "tvshow", "tv_show", "tvseries", "tv_series", "series"}
        ):
            return "电视剧"
        if "电影" in raw or low in {"movie", "movies", "film"}:
            return "电影"
    return raw_candidates[0] if raw_candidates else str(value)


def _get_media_exts() -> frozenset:
    """优先用宿主 settings.RMT_MEDIAEXT，补上内置兜底列表。"""
    exts = set(_FALLBACK_MEDIA_EXTS)
    try:
        from app.sdk.config import settings

        raw = getattr(settings, "RMT_MEDIAEXT", None) or []
        for suffix in raw:
            text = str(suffix).strip().lower()
            if not text:
                continue
            if not text.startswith("."):
                text = "." + text
            exts.add(text)
    except Exception:
        pass
    return frozenset(exts)


def _is_media_path(path: Path) -> bool:
    try:
        return path.suffix.lower() in _get_media_exts()
    except Exception:
        return path.suffix.lower() in _FALLBACK_MEDIA_EXTS


def _summarize(items: List[Dict[str, Any]]) -> Dict[str, Any]:
    summary: Dict[str, Any] = {
        "total": len(items),
        "ready": 0,
        "unrecognized": 0,
        "error": 0,
        "same": 0,
        "warning_count": 0,
    }
    for item in items:
        status = item.get("status")
        if status in summary and status not in ("total", "warning_count"):
            summary[status] += 1
        summary["warning_count"] += len(item.get("warnings") or [])
    return summary


# ---------------------------------------------------------------------------
# 识别结果 / MetaInfoPath 快照
# ---------------------------------------------------------------------------


def _meta_snapshot(meta: Any) -> Dict[str, Any]:
    """把 MetaInfoPath 的解析结果安全转成 JSON（缺失的给出 None / ""）。"""
    if meta is None:
        return {}
    return {
        "name": _as_text(_first(meta, "name", "cn_name")),
        "en_name": _as_text(_get(meta, "en_name", "")),
        "year": _as_text(_get(meta, "year", "")),
        "begin_season": _to_int(_first(meta, "begin_season", "season")),
        "begin_episode": _to_int(_first(meta, "begin_episode", "episode")),
        "end_season": _to_int(_get(meta, "end_season")),
        "end_episode": _to_int(_get(meta, "end_episode")),
        "season_episode": _as_text(_get(meta, "season_episode", "")),
        "part": _as_text(_get(meta, "part", "")),
        "resource_type": _as_text(_get(meta, "resource_type", "")),
        "resource_pix": _as_text(_get(meta, "resource_pix", "")),
        "resource_effect": _as_text(_get(meta, "resource_effect", "")),
        "video_encode": _as_text(_get(meta, "video_encode", "")),
        "video_bit": _as_text(_get(meta, "video_bit", "")),
        "audio_encode": _as_text(_get(meta, "audio_encode", "")),
        "fps": _as_text(_get(meta, "fps", "")),
        "web_source": _as_text(_get(meta, "web_source", "")),
        "resource_team": _as_text(_get(meta, "resource_team", "")),
        "type": _media_type_label(_get(meta, "type")),
    }


_FILENAME_PROBE_KEYS = frozenset(
    {
        "resolution",
        "video_codec",
        "video_bit",
        "effect",
        "fps",
        "audio_codec",
        "audio_channels",
        "audio_count",
    }
)


def _codec_label_from_name(raw: str) -> str:
    """把 MetaInfoPath 从文件名解析出的 video_encode 归一成编码大类。"""
    text = raw.strip()
    if not text:
        return ""
    low = text.lower()
    if "265" in low or "hevc" in low:
        return "H265"
    if "264" in low or "avc" in low:
        return "H264"
    if "av1" in low:
        return "AV1"
    if "vp9" in low:
        return "VP9"
    return text


def _probe_from_meta(meta: Any) -> Dict[str, Any]:
    """目录批量预览的轻量兜底：用 MetaInfoPath 从原文件名解析出的技术字段。

    这不是 ffprobe 的真实流信息，仅用于批量目录预览时仍能给出较完整的建议名。
    单文件预览会重新用 ffprobe 校准，并把来源标回 ffprobe。
    """
    if meta is None:
        return {}

    pix = _as_text(_get(meta, "resource_pix"))
    video_encode = _as_text(_get(meta, "video_encode"))
    video_bit = _as_text(_get(meta, "video_bit"))
    if not video_bit and video_encode:
        m = re.search(r"(\d{1,2})\s*bit", video_encode, re.IGNORECASE)
        if m:
            video_bit = m.group(1) + "bit"

    audio_encode = _as_text(_get(meta, "audio_encode"))
    audio_codec = ""
    audio_channels = ""
    audio_count: Optional[int] = None
    if audio_encode:
        m = re.search(r"(\d+)\s*Audios?\b", audio_encode, re.IGNORECASE)
        if m:
            audio_count = _to_int(m.group(1))
            audio_encode = (audio_encode[: m.start()] + audio_encode[m.end() :]).strip()
        m = re.search(r"(?<!\d)(\d\.\d)(?!\d)", audio_encode)
        if m:
            audio_channels = m.group(1)
            audio_codec = (audio_encode[: m.start()] + " " + audio_encode[m.end() :]).strip()
        else:
            audio_codec = audio_encode.strip()
        audio_codec = re.sub(r"\s+", " ", audio_codec).strip()

    result: Dict[str, Any] = {
        "ok": True,
        "error": None,
        "source": "filename",
        "_from_filename": True,
        "video_format": pix,
        "video_codec": _codec_label_from_name(video_encode),
        "video_bit": video_bit,
        "effects": _as_text(_get(meta, "resource_effect")),
        "fps": _get(meta, "fps"),
        "audio_codec": audio_codec,
        "audio_channels": audio_channels,
        "atmos": "atmos" in audio_encode.lower() or "全景声" in audio_encode,
        "audio_count": audio_count,
    }
    return result


def _ffprobe_comparison_values(probe: Any) -> Dict[str, str]:
    """Normalised ffprobe-side candidates for the five-column preview table."""
    if not isinstance(probe, Mapping) or not probe.get("ok"):
        return {}
    if probe.get("_from_filename"):
        return {}

    effects = probe.get("effects") or []
    if isinstance(effects, (list, tuple)):
        effect_text = ".".join(str(item) for item in effects if str(item).strip())
    else:
        effect_text = _as_text(effects)
    fps = probe.get("fps")
    fps_text = ("%sfps" % fps) if fps else ""
    rates = []
    for key, label in (("r_frame_rate", "基础"), ("avg_frame_rate", "平均")):
        if probe.get(key):
            value = float(Fraction(str(probe[key])))
            marker = "（采用）" if probe.get("fps_source") == key else ""
            rates.append(f"{label} {value:.4f}".rstrip("0").rstrip(".") + marker)
    if rates:
        fps_text = " · ".join(rates)
    audio_count = _to_int(probe.get("audio_count"))
    resolution = _as_text(probe.get("video_format"))
    width, height = _to_int(probe.get("video_width")), _to_int(probe.get("video_height"))
    if width and height:
        dimensions = f"{width}×{height}" + ("（竖屏）" if height > width else "")
        resolution = f"{resolution} · {dimensions}" if resolution else dimensions
    return {
        "resolution": resolution,
        "video_codec": _as_text(probe.get("video_codec")),
        "video_bit": _as_text(probe.get("video_bit")),
        "effect": effect_text or _as_text(probe.get("dynamic_range")),
        "fps": fps_text,
        "audio_codec": _as_text(probe.get("audio_codec")),
        "audio_channels": _as_text(probe.get("audio_channels")),
        "atmos": "Atmos" if probe.get("atmos") else "",
        "audio_count": ("%sAudio" % audio_count) if audio_count else "",
    }


def _filename_comparison_values(
    item: Mapping[str, Any], raw_provenance: Optional[Mapping[str, Any]] = None
) -> Dict[str, str]:
    """Original filename/directory parsed candidates for the comparison table."""
    meta = item.get("meta") if isinstance(item.get("meta"), Mapping) else {}
    if isinstance(raw_provenance, Mapping):
        prov = raw_provenance
    else:
        prov = item.get("provenance") if isinstance(item.get("provenance"), Mapping) else {}
    from_meta = _probe_from_meta(meta)
    audio_count = _to_int(from_meta.get("audio_count"))
    effects = from_meta.get("effects") or ""
    if isinstance(effects, (list, tuple)):
        effects = ".".join(str(e) for e in effects if str(e).strip())

    return {
        "main_title": _as_text(meta.get("name")),
        "second_title": _as_text(meta.get("en_name")),
        "year": _as_text(meta.get("year")),
        "edition": _as_text(prov.get("edition")),
        "episode": _as_text(meta.get("season_episode")),
        "part": _as_text(meta.get("part")),
        "resolution": _as_text(meta.get("resource_pix")) or _as_text(from_meta.get("video_format")),
        "platform": _as_text(prov.get("web_source")) or _as_text(meta.get("web_source")),
        "source": _as_text(prov.get("resource_type")) or _as_text(meta.get("resource_type")),
        "remux": "REMUX" if prov.get("remux") else "",
        "video_codec": _as_text(meta.get("video_encode")),
        "video_bit": _as_text(meta.get("video_bit")) or _as_text(from_meta.get("video_bit")),
        "effect": _as_text(meta.get("resource_effect")) or _as_text(effects),
        "fps": _as_text(meta.get("fps")) or _as_text(from_meta.get("fps")),
        "audio_codec": _as_text(meta.get("audio_encode")),
        "audio_channels": _as_text(from_meta.get("audio_channels")),
        "atmos": "Atmos" if from_meta.get("atmos") else "",
        "audio_count": ("%sAudio" % audio_count) if audio_count else "",
        "revision": _as_text(prov.get("revision")),
        "release_group": _as_text(prov.get("release_group")) or _as_text(meta.get("resource_team")),
        "file_ext": _as_text(item.get("ext")),
    }


def _annotate_field_comparisons(
    item: Mapping[str, Any], raw_provenance: Optional[Mapping[str, Any]] = None
) -> None:
    """Attach the ffprobe and original-filename candidate columns to each field."""
    fields = item.get("fields")
    if not isinstance(fields, list) or not fields:
        return
    probe_values = _ffprobe_comparison_values(item.get("probe"))
    filename_values = _filename_comparison_values(item, raw_provenance)
    for field in fields:
        if not isinstance(field, dict):
            continue
        key = _as_text(field.get("key"))
        field["probe_value"] = probe_values.get(key, "")
        field["filename_value"] = filename_values.get(key, "")


def _recognized_dict(media: Any, meta: Any) -> Optional[Dict[str, Any]]:
    """把 MediaInfo + MetaInfoPath 归一成 API 契约里的 recognized 结构。"""
    if media is None:
        return None

    title = _as_text(_get(media, "title")) or _as_text(_get(meta, "name"))
    year = _as_text(_get(media, "year")) or _as_text(_get(meta, "year"))
    tmdb_id = _to_int(_get(media, "tmdb_id"))
    if tmdb_id is None:
        tmdb_id = _to_int(_get(media, "tmdbid"))
    imdb_id = _opt_text(_get(media, "imdb_id"))

    media_source = _enum_text(_get(media, "media_source"))
    media_id = _opt_text(_get(media, "media_id"))
    if not media_id and tmdb_id is not None and (media_source is None):
        media_source = "themoviedb"
        media_id = str(tmdb_id)

    season = _to_int(_first(meta, "begin_season", "season"))
    if season is None:
        season = _to_int(_get(media, "season"))
    episode = _to_int(_first(meta, "begin_episode", "episode"))
    if episode is None:
        episode = _to_int(_get(media, "episode"))

    season_episode = re.sub(r"\s+", "", _as_text(_get(meta, "season_episode", ""))).upper()
    if not season_episode and season is not None and episode is not None:
        end_episode = _to_int(_get(meta, "end_episode"))
        episode_value: Any = episode
        if end_episode is not None and end_episode != episode:
            episode_value = "%s-%s" % (episode, end_episode)
        season_episode = naming_mod.format_episode(season, episode_value)

    type_label = _media_type_label(_get(media, "type")) or _media_type_label(_get(meta, "type"))
    # 电影没有“第几季第几集”。有些资源（尤其是课程/纪录片/整季包改名版）文件名带
    # SxxEyy，MetaInfoPath 会把它解析进 season_episode；但 TMDB 最终类型是电影时
    # 该字段不成立，展示和命名都必须忽略它。
    if type_label == "电影":
        season = None
        episode = None
        season_episode = ""

    return {
        "title": title,
        "en_title": _as_text(_get(media, "en_title")),
        "original_title": _as_text(_get(media, "original_title")),
        "original_language": _as_text(_get(media, "original_language")),
        "year": year,
        "type": type_label,
        "tmdb_id": tmdb_id,
        "imdb_id": imdb_id,
        "media_source": media_source,
        "media_id": media_id,
        "season": season,
        "episode": episode,
        "season_episode": season_episode,
        "poster_path": _as_text(_get(media, "poster_path")),
        "overview": _as_text(_get(media, "overview")),
    }


def _candidate_dict(candidate: Any) -> Dict[str, Any]:
    """候选媒体 → 前端候选项（API_CONTRACT /candidates）。"""
    return {
        "media_source": _enum_text(_get(candidate, "media_source")),
        "media_id": _opt_text(_get(candidate, "media_id")),
        "tmdb_id": _to_int(_get(candidate, "tmdb_id")),
        "title": _as_text(_get(candidate, "title")),
        "en_title": _as_text(_get(candidate, "en_title")),
        "original_title": _as_text(_get(candidate, "original_title")),
        "year": _as_text(_get(candidate, "year")),
        "type": _media_type_label(_get(candidate, "type")),
        # 兼容一些前端习惯；非契约必需字段。
        "name": _as_text(_get(candidate, "title")) or _as_text(_get(candidate, "name")),
        "poster_path": _as_text(_get(candidate, "poster_path")),
    }


# ---------------------------------------------------------------------------
# 文件谱系与人工修正
# ---------------------------------------------------------------------------

_RECOGNITION_TEXT_KEYS = ("title", "original_title", "en_title", "original_language", "year")
_PROVENANCE_TEXT_KEYS = ("edition", "web_source", "resource_type", "revision", "release_group")
_BATCH_SHARED_PROVENANCE_KEYS = (
    "edition",
    "web_source",
    "resource_type",
    "remux",
    "release_group",
)
_BATCH_SHARED_RECOGNITION_KEYS = (
    "title",
    "original_title",
    "en_title",
    "original_language",
    "year",
)
_BATCH_PROVENANCE_FIELD_MAP = {
    "edition": "edition",
    "web_source": "platform",
    "resource_type": "source",
    "remux": "remux",
    "release_group": "release_group",
}
_MANUAL_SOURCE_FIELD_KEYS = {
    "main_title": {"title", "original_title", "en_title", "original_language"},
    "second_title": {"title", "original_title", "en_title", "original_language"},
    "year": {"year"},
    "episode": {"season", "episode", "type"},
    "edition": {"edition"},
    "platform": {"web_source", "platform"},
    "source": {"resource_type", "source"},
    "remux": {"remux", "resource_type"},
    "revision": {"revision"},
    "release_group": {"release_group"},
}


def _normalise_candidate_spec(raw: Any) -> Optional[Dict[str, str]]:
    """把 candidate 规整成可持久化的精简规格；空值返回 None。"""
    if raw is None:
        return None
    if not isinstance(raw, Mapping):
        raise ValueError("candidate 必须是对象或 null")
    if not raw:
        return None
    source = _as_text(raw.get("media_source") or raw.get("mediaSource") or "themoviedb")
    raw_id = raw.get("media_id")
    if raw_id in (None, ""):
        raw_id = raw.get("mediaId")
    if raw_id in (None, ""):
        raw_id = raw.get("tmdb_id") if raw.get("tmdb_id") not in (None, "") else raw.get("tmdbId")
    if raw_id in (None, ""):
        raw_id = raw.get("id")
    media_id = _as_text(raw_id)
    if not source or not media_id:
        raise ValueError("candidate 缺少 media_source 或 media_id")
    out: Dict[str, str] = {"media_source": source, "media_id": media_id}
    type_raw = raw.get("type") if raw.get("type") not in (None, "") else raw.get("media_type")
    if type_raw in (None, ""):
        type_raw = raw.get("mtype")
    if type_raw not in (None, ""):
        label = _media_type_label(type_raw)
        if label in ("电影", "电视剧"):
            out["type"] = label
    return out


def _normalise_recognition_overrides(raw: Any) -> Dict[str, Any]:
    """校验并规整人工编辑的识别字段；只接受一次性识别字段。"""
    if raw is None:
        return {}
    if not isinstance(raw, Mapping):
        raise ValueError("overrides 必须是对象")
    out: Dict[str, Any] = {}
    for key in _RECOGNITION_TEXT_KEYS:
        if key in raw:
            out[key] = _as_text(raw.get(key))
    # 原文件名推断字段：全部允许人工修改，包括清空（清空后由默认规则处理，如制作组 NoGroup）。
    for key in _PROVENANCE_TEXT_KEYS:
        if key in raw:
            out[key] = _as_text(raw.get(key))
    if "platform" in raw and "web_source" not in raw:
        out["web_source"] = _as_text(raw.get("platform"))
    if "source" in raw and "resource_type" not in raw:
        out["resource_type"] = _as_text(raw.get("source"))
    if "remux" in raw:
        remux_raw = raw.get("remux")
        if isinstance(remux_raw, str):
            low = remux_raw.strip().lower()
            if low in ("", "0", "false", "no", "off", "否"):
                out["remux"] = False
            elif low in ("1", "true", "yes", "on", "remux", "是"):
                out["remux"] = True
            else:
                raise ValueError("REMUX 只能是是/否或 true/false")
        else:
            out["remux"] = bool(remux_raw)
    if "type" in raw:
        type_raw = raw.get("type")
        if type_raw in (None, "") or not _as_text(type_raw):
            out["type"] = ""
        else:
            label = _media_type_label(type_raw)
            if label not in ("电影", "电视剧"):
                raise ValueError("类型只能填写「电影」或「电视剧」")
            out["type"] = label
    for key in ("season", "episode"):
        if key not in raw:
            continue
        value = raw.get(key)
        if value is None or _as_text(value) == "":
            out[key] = None
            continue
        if isinstance(value, bool):
            raise ValueError("季/集必须是非负整数")
        try:
            number = int(str(value).strip())
        except (TypeError, ValueError):
            raise ValueError("季/集必须是非负整数")
        if number < 0:
            raise ValueError("季/集必须是非负整数")
        out[key] = number
    return out


def _make_correction(
    candidate: Optional[Dict[str, str]], overrides: Optional[Mapping[str, Any]]
) -> Optional[Dict[str, Any]]:
    out: Dict[str, Any] = {}
    if candidate:
        out["candidate"] = dict(candidate)
    if overrides:
        out["overrides"] = dict(overrides)
    return out or None


def _blank_recognized() -> Dict[str, Any]:
    return {
        "title": "",
        "en_title": "",
        "original_title": "",
        "original_language": "",
        "year": "",
        "type": "",
        "tmdb_id": None,
        "imdb_id": None,
        "media_source": None,
        "media_id": None,
        "season": None,
        "episode": None,
        "season_episode": "",
        "poster_path": "",
        "overview": "",
    }


def _apply_recognition_overrides(
    recognized: Dict[str, Any], overrides: Mapping[str, Any]
) -> None:
    """把人工字段覆盖到 recognized；季/集与电影规则和自动识别保持一致。"""
    for key in _RECOGNITION_TEXT_KEYS:
        if key in overrides:
            recognized[key] = overrides[key]
    if "type" in overrides:
        recognized["type"] = overrides["type"]
    for key in ("season", "episode"):
        if key in overrides:
            recognized[key] = overrides[key]

    if recognized.get("type") == "电影":
        recognized["season"] = None
        recognized["episode"] = None
        recognized["season_episode"] = ""
    elif any(key in overrides for key in ("season", "episode", "type")):
        recognized["season_episode"] = naming_mod.format_episode(
            recognized.get("season"), recognized.get("episode")
        ) or ""


def _apply_provenance_overrides(
    provenance: Dict[str, Any], overrides: Mapping[str, Any]
) -> None:
    """把人工编辑的原文件名推断字段覆盖到 provenance 视图。"""
    for key in _PROVENANCE_TEXT_KEYS:
        if key in overrides:
            provenance[key] = overrides[key]
    if "remux" in overrides:
        provenance["remux"] = bool(overrides["remux"])


def _apply_manual_field_sources(
    fields: Any, overrides: Mapping[str, Any]
) -> None:
    if not isinstance(fields, list) or not overrides:
        return
    keys = set(overrides)
    for field in fields:
        if not isinstance(field, dict):
            continue
        if not _as_text(field.get("value")):
            continue
        field_key = _as_text(field.get("key"))
        if _MANUAL_SOURCE_FIELD_KEYS.get(field_key, set()) & keys:
            field["source"] = MANUAL_SOURCE


def _apply_batch_provenance_sources(
    fields: Any, shared_provenance: Mapping[str, Any]
) -> None:
    """批次共享原文件名字段：最终有值且基准提供了该字段时来源标为批次基准。"""
    if not isinstance(fields, list) or not isinstance(shared_provenance, Mapping):
        return
    field_to_source = {
        field_key: source_key
        for source_key, field_key in _BATCH_PROVENANCE_FIELD_MAP.items()
    }
    for field in fields:
        if not isinstance(field, dict):
            continue
        field_key = _as_text(field.get("key"))
        source_key = field_to_source.get(field_key)
        if source_key is None or source_key not in shared_provenance:
            continue
        value = shared_provenance.get(source_key)
        has_shared = bool(value) if not isinstance(value, bool) else value
        if has_shared and _as_text(field.get("value")):
            field["source"] = BATCH_SOURCE


# ---------------------------------------------------------------------------
# 插件主类
# ---------------------------------------------------------------------------


class VideoNormalizer(_PluginBase):
    """手动选择文件/目录 → 识别 → 预览 → 确认改名 → 历史与回滚。"""

    plugin_name = "视频规范命名"
    plugin_desc = "本地与 MP 原生 115 后台命名，支持分季目录、任务通知、重新识别和恢复原名。"
    plugin_icon = (
        "https://raw.githubusercontent.com/jxxghp/MoviePilot-Plugins/"
        "refs/heads/main/icons/ffmpeg.png"
    )
    plugin_version = "2.0.0-beta.17"
    plugin_author = "johnn"
    author_url = "https://github.com/johnn"
    plugin_config_prefix = "videonormalizer_"
    plugin_order = 50
    auth_level = 1

    # ------------------------------------------------------------------
    # 生命周期与配置
    # ------------------------------------------------------------------

    def init_plugin(self, config: Optional[Dict[str, Any]] = None) -> None:
        cfg = config if isinstance(config, dict) else {}
        self._enabled = bool(cfg.get("enabled", False))
        self.extras_mode = "preserve" if cfg.get("extras_mode") == "preserve" else "organize"
        if not isinstance(getattr(self, "_preview_cache", None), dict):
            self._preview_cache = {}
        self._prune_preview_cache()

    def get_state(self) -> bool:
        return bool(getattr(self, "_enabled", False))

    def stop_service(self) -> None:
        if getattr(self, "_rename_queue", None):
            self._rename_queue.stop()
            self._rename_queue = None
        cache = getattr(self, "_preview_cache", None)
        if isinstance(cache, dict):
            cache.clear()
        tasks = getattr(self, "_preview_job_tasks", None)
        if isinstance(tasks, dict):
            for task in list(tasks.values()):
                try:
                    task.cancel()
                except Exception:
                    pass
            tasks.clear()
        jobs = getattr(self, "_preview_jobs", None)
        if isinstance(jobs, dict):
            jobs.clear()

    @staticmethod
    def get_render_mode() -> Tuple[str, Optional[str]]:
        """Vue 联邦模式：前端产物位于 plugins.v3/videonormalizer/dist/assets。"""
        return "vue", "dist/assets"

    def get_form(self) -> Tuple[Optional[List[Dict[str, Any]]], Dict[str, Any]]:
        # Vue 模式下不需要 Vuetify JSON 表单，只要返回默认配置模型。
        return None, {"enabled": self.get_state(), "extras_mode": getattr(self, "extras_mode", "organize")}

    def get_page(self) -> Optional[List[Dict[str, Any]]]:
        return []

    def get_sidebar_nav(self) -> List[Dict[str, Any]]:
        return [
            {
                "nav_key": "main",
                "title": self.plugin_name,
                "icon": "mdi-rename-box",
                "section": "organize",
                "permission": "manage",
                "order": 70,
            }
        ]

    def get_api(self) -> List[Dict[str, Any]]:
        routes = []
        def task_params(request):
            keys = ("page", "page_size", "status", "q", "focus", "detail", "known")
            return {k: request.query_params[k] for k in keys if k in request.query_params}

        async def list_tasks(request: Request):
            return await self.api_tasks(**task_params(request))
        try:
            from app.api.dependencies.auth import require_web_operation
            from fastapi import Depends
        except ImportError:
            pass  # Older hosts retain name-only preview.
        else:
            async def probe_115(request: Request, user: Any = Depends(require_web_operation("storage.list"))):
                return await self.api_cloud_probe(request, user)

            try:
                from app.api.dependencies.auth import get_current_active_user, is_web_operation_allowed
            except ImportError:
                pass
            else:
                async def list_tasks(request: Request, user: Any = Depends(get_current_active_user)):
                    allowed = is_web_operation_allowed(user, "storage.list")
                    return await self.api_tasks(user if allowed else None, **task_params(request))

            async def task_115(request: Request,
                               user: Any = Depends(require_web_operation("storage.rename")),
                               _: Any = Depends(require_web_operation("storage.list"))):
                return await self.api_cloud_task(request, user)

            routes.append({"path": "/cloud_task", "endpoint": task_115, "methods": ["POST"],
                           "auth": "bear", "summary": "管理原生 115 后台改名和恢复任务"})
            routes.append({"path": "/cloud_probe", "endpoint": probe_115, "methods": ["POST"],
                           "auth": "bear", "summary": "只读探测 MP 原生 115 视频规格"})
        return routes + [
            {
                "path": "/tasks", "methods": ["GET"], "endpoint": list_tasks,
                "auth": "bear", "summary": "查询后台改名任务",
            },
            {
                "path": "/task", "methods": ["POST"], "endpoint": self.api_task,
                "auth": "bear", "summary": "提交或管理本地改名任务",
            },
            {
                "path": "/config",
                "endpoint": self.api_config,
                "methods": ["GET"],
                "auth": "bear",
                "summary": "获取插件启用状态与默认浏览路径",
            },
            {
                "path": "/browse",
                "endpoint": self.api_browse,
                "methods": ["GET"],
                "auth": "bear",
                "summary": "浏览服务器可达的目录与文件",
            },
            {
                "path": "/cloud_preview",
                "endpoint": self.api_cloud_preview,
                "methods": ["POST"],
                "auth": "bear",
                "summary": "只按网盘文件名和目录名推算名称，不读取视频或签发改名凭证",
            },
            {
                "path": "/preview",
                "endpoint": self.api_preview,
                "methods": ["POST"],
                "auth": "bear",
                "summary": "预览单个文件或目录的规范命名结果",
            },
            {
                "path": "/preview_job",
                "endpoint": self.api_preview_job,
                "methods": ["GET"],
                "auth": "bear",
                "summary": "轮询目录批量预览进度与增量结果",
            },
            {
                "path": "/preview_selected",
                "endpoint": self.api_preview_selected,
                "methods": ["POST"],
                "auth": "bear",
                "summary": "对多选文件启动后台规范命名预览",
            },
            {
                "path": "/tv_options",
                "endpoint": self.api_tv_options,
                "methods": ["POST"],
                "auth": "bear",
                "summary": "读取 TMDB 电视剧的季列表、剧集组与剧集组内季",
            },
            {
                "path": "/batch_apply",
                "endpoint": self.api_batch_apply,
                "methods": ["POST"],
                "auth": "bear",
                "summary": "按批次基准统一规范电视剧集的 TMDB、季集与共享字段",
            },
            {
                "path": "/candidates",
                "endpoint": self.api_candidates,
                "methods": ["POST"],
                "auth": "bear",
                "summary": "搜索并返回候选媒体",
            },
            {
                "path": "/rename",
                "endpoint": self.api_rename,
                "methods": ["POST"],
                "auth": "bear",
                "summary": "按预览 token 执行同目录改名",
            },
            {
                "path": "/history",
                "endpoint": self.api_history,
                "methods": ["GET"],
                "auth": "bear",
                "summary": "查看改名历史（新在前）",
            },
            {
                "path": "/rollback",
                "endpoint": self.api_rollback,
                "methods": ["POST"],
                "auth": "bear",
                "summary": "按历史记录 id 回滚一次改名",
            },
        ]

    # ------------------------------------------------------------------
    # 路径解析 / 文件浏览（所有插件进程可达的绝对路径）
    # ------------------------------------------------------------------

    def _queue(self):
        if getattr(self, "_rename_queue", None) is None:
            self._rename_queue = task_mod.TaskQueue(self)
        return self._rename_queue

    async def api_tasks(self, user=None, **params) -> Dict[str, Any]:
        try:
            queue = self._queue()
            if not params:
                return _ok({"items": [j for j in queue.listing() if task_history.allowed(j, user)]})
            if queue.history is None:
                queue.history = task_history.TaskHistory()
            return _ok(queue.history.read(queue, user, **params))
        except Exception as exc:
            return _fail("读取任务失败：%s" % exc)

    async def api_cloud_task(self, request: Request, user: Any) -> Dict[str, Any]:
        from . import cloud_tasks
        try:
            body = await request.json()
            if not isinstance(body, dict) or not hasattr(user, "is_superuser"):
                return _fail("无效的网盘请求或操作身份")
            queue = self._queue()
            if body.get("action"):
                job = queue.jobs.get(body.get("id"))
                if not job or not job.get("storage") or job["storage"] != body.get("storage"):
                    return _fail("网盘任务不存在")
                if job.get("admin") and not user.is_superuser:
                    return _fail("需要原任务的管理权限")
                if body["action"] in ("reconcile", "dismiss"):
                    return _ok(await cloud_tasks.review_stale(
                        queue, job, bool(user.is_superuser), body["action"]))
                queue.control(job["id"], body["action"])
                return _ok()
            return _ok(await cloud_tasks.submit_checked(queue, body, bool(user.is_superuser)))
        except cloud_tasks.CheckSelection as exc:
            return {**_fail(str(exc)), "code": "stale_selection"}
        except cloud_tasks.AuthorizationRequired:
            return _fail(cloud_probe.AUTH_REQUIRED + "。未修改记录或提交任务")
        except cloud_tasks.Uncertain:
            return _fail("115 暂时无法核对路径，未修改记录或提交任务，请稍后再试")
        except ValueError as exc:
            return _fail(str(exc) or "请刷新网盘目录后重新选择")
        except Exception:
            return _fail("请检查网盘存储授权和项目身份")

    async def api_task(self, request: Request) -> Dict[str, Any]:
        try:
            body = await request.json()
            if not isinstance(body, dict):
                return _fail("请求必须为对象")
            queue = self._queue()
            action = body.get("action")
            if body.get("storage") or (action and queue.jobs.get(body.get("id"), {}).get("storage")):
                return _fail("网盘任务需通过 115 接口操作")
            if action == "forget":
                if any(j["state"] in task_mod.ACTIVE for j in queue.jobs.values()):
                    return _fail("请先结束未完成的任务")
                rid = body.get("id")
                records = self._load_history()
                record = next((r for r in records if r["id"] == rid), None)
                if not record or record.get("operation_id") != body.get("operation_id"):
                    return _fail("记录已变化，请刷新")
                lineages = self._load_lineages()
                self._save_lineages([r for r in lineages if r.get("record_id") != rid])
                try:
                    self._save_history([r for r in records if r["id"] != rid])
                except Exception:
                    self._save_lineages(lineages)
                    raise
                return _ok()
            if action:
                queue.control(body.get("id"), action)
                return _ok()
            return _ok(await queue.submit_checked(body))
        except Exception as exc:
            return _fail("任务操作失败：%s" % exc)

    def _resolve_allowed(self, raw_path: Any) -> Path:
        """把用户给的路径规范化为绝对路径；不再受根目录白名单限制。"""
        text = _as_text(raw_path)
        if not text:
            raise ValueError("路径不能为空")
        try:
            path = Path(text).expanduser()
        except Exception as exc:
            raise ValueError("路径格式无效：%s" % exc)
        if not path.is_absolute():
            raise ValueError("必须使用绝对路径")
        try:
            resolved = path.resolve()
        except Exception as exc:
            raise ValueError("无法解析路径：%s" % exc)
        return resolved

    def _entry_info(self, entry: Path) -> Dict[str, Any]:
        is_dir = False
        is_file = False
        size: Optional[int] = None
        mtime: Optional[str] = None
        try:
            is_dir = entry.is_dir()
            is_file = entry.is_file()
            stat_result = entry.stat()
            mtime = datetime.fromtimestamp(stat_result.st_mtime).astimezone().isoformat(timespec="seconds")
            if is_file:
                size = stat_result.st_size
        except OSError:
            pass
        return {
            "name": entry.name,
            "path": str(entry),
            "type": "dir" if is_dir else "file",
            "is_media": bool(is_file and _is_media_path(entry)),
            "size": size,
            "mtime": mtime,
        }

    async def api_config(self) -> Dict[str, Any]:
        try:
            start = DEFAULT_START_PATH if Path(DEFAULT_START_PATH).is_dir() else "/"
            return _ok({"enabled": self.get_state(), "start_path": start})
        except Exception as exc:  # pragma: no cover - 防御
            logger.exception("VideoNormalizer /config 失败: %s", exc)
            return _fail("读取配置失败：%s" % exc)

    async def api_browse(self, path: Optional[str] = None) -> Dict[str, Any]:
        try:
            if path:
                directory = self._resolve_allowed(path)
            elif Path(DEFAULT_START_PATH).is_dir():
                directory = self._resolve_allowed(DEFAULT_START_PATH)
            else:
                directory = self._resolve_allowed("/")
            if not directory.exists():
                return _fail("路径不存在：%s" % directory)
            if not directory.is_dir():
                return _fail("不是目录：%s" % directory)

            all_entries: List[Dict[str, Any]] = []
            try:
                for entry in directory.iterdir():
                    try:
                        all_entries.append(self._entry_info(entry))
                    except OSError:
                        continue
            except OSError as exc:
                return _fail("无法读取目录：%s" % exc)

            all_entries.sort(key=lambda e: (0 if e["type"] == "dir" else 1, e["name"].lower()))
            truncated = len(all_entries) > BROWSE_MAX_ENTRIES
            entries = all_entries[:BROWSE_MAX_ENTRIES]
            parent: Optional[str] = (
                None if directory == directory.parent else str(directory.parent)
            )

            return _ok(
                {
                    "path": str(directory),
                    "parent": parent,
                    "entries": entries,
                    "truncated": truncated,
                    "total": len(all_entries),
                }
            )
        except ValueError as exc:
            return _fail(str(exc))
        except Exception as exc:
            logger.exception("VideoNormalizer /browse 失败: %s", exc)
            return _fail("浏览目录失败：%s" % exc)

    # ------------------------------------------------------------------
    # preview token 缓存
    # ------------------------------------------------------------------

    def _cache(self) -> Dict[str, Dict[str, Any]]:
        cache = getattr(self, "_preview_cache", None)
        if not isinstance(cache, dict):
            cache = {}
            self._preview_cache = cache
        return cache

    def _prune_preview_cache(self) -> None:
        cache = self._cache()
        now = time.time()
        expired = [
            key
            for key, value in cache.items()
            if now - float(value.get("created_at") or 0) > PREVIEW_TTL_SECONDS
        ]
        for key in expired:
            cache.pop(key, None)
        if len(cache) > PREVIEW_CACHE_MAX:
            ordered = sorted(cache.items(), key=lambda kv: kv[1].get("created_at") or 0)
            for key, _ in ordered[: len(cache) - PREVIEW_CACHE_MAX]:
                cache.pop(key, None)

    def _issue_preview_token(
        self, item: Dict[str, Any], recognized: Dict[str, Any]
    ) -> str:
        cache = self._cache()
        self._prune_preview_cache()
        token = uuid.uuid4().hex
        path = Path(item["path"])
        cache[token] = {
            "identity": task_mod.identity(path) if path.exists() else None,
            "created_at": time.time(),
            "path": item.get("path"),
            "old_name": item.get("old_name"),
            "new_name": item.get("new_name"),
            "new_path": item.get("new_path"),
            "title": recognized.get("title") or "",
            "tmdb_id": recognized.get("tmdb_id"),
            "media_source": recognized.get("media_source"),
            "media_id": recognized.get("media_id"),
            "year": recognized.get("year") or "",
            "media_type": recognized.get("type") or "",
            "warnings": list(item.get("warnings") or []),
            "lineage_id": item.get("lineage_id"),
            "origin_path": item.get("origin_path"),
            "origin_name": item.get("origin_name"),
            "applied_candidate": item.get("applied_candidate"),
            "applied_overrides": dict(item.get("applied_overrides") or {}),
            "correction_touched": bool(item.get("correction_touched")),
            "is_folder": bool(item.get("is_folder")),
        }
        self._prune_preview_cache()
        return token

    # ------------------------------------------------------------------
    # 目录批量预览后台任务
    # ------------------------------------------------------------------

    def _jobs(self) -> Dict[str, Dict[str, Any]]:
        jobs = getattr(self, "_preview_jobs", None)
        if not isinstance(jobs, dict):
            jobs = {}
            self._preview_jobs = jobs
        return jobs

    def _job_tasks(self) -> Dict[str, Any]:
        tasks = getattr(self, "_preview_job_tasks", None)
        if not isinstance(tasks, dict):
            tasks = {}
            self._preview_job_tasks = tasks
        return tasks

    def _prune_jobs(self) -> None:
        jobs = self._jobs()
        tasks = self._job_tasks()
        now = time.time()
        for job_id, job in list(jobs.items()):
            if job.get("state") == "running":
                continue
            finished = float(job.get("finished_at") or job.get("created_at") or 0)
            if now - finished > PREVIEW_JOB_TTL_SECONDS:
                jobs.pop(job_id, None)
                tasks.pop(job_id, None)
        if len(jobs) > PREVIEW_JOB_MAX:
            finished_ids = [
                job_id for job_id, job in jobs.items() if job.get("state") != "running"
            ]
            finished_ids.sort(key=lambda job_id: float(jobs[job_id].get("finished_at") or 0))
            for job_id in finished_ids[: max(0, len(jobs) - PREVIEW_JOB_MAX)]:
                jobs.pop(job_id, None)
                tasks.pop(job_id, None)

    def _job_public(self, job: Mapping[str, Any]) -> Dict[str, Any]:
        items = [
            item for item in (job.get("items") or []) if isinstance(item, dict)
        ]
        return {
            "mode": job.get("mode") or "directory",
            "job_id": job.get("id"),
            "state": job.get("state") or "running",
            "scanning": bool(job.get("scanning") and job.get("state") == "running"),
            "directory": job.get("directory"),
            "directory_recognition": job.get("directory_recognition"),
            "items": items,
            "folders": [
                folder
                for folder in (job.get("folders") or [])
                if isinstance(folder, dict)
            ],
            "summary": _summarize(items),
            "total": int(job.get("total") or 0),
            "processed": int(job.get("processed") or 0),
            "batch_limit": int(job.get("batch_limit") or DIRECTORY_MAX_FILES),
            "error": job.get("error"),
            "batch_analysis": job.get("batch_analysis"),
            "batch_applied": job.get("batch_applied"),
        }

    def _start_directory_job(self, directory: Path) -> Dict[str, Any]:
        """Create a background directory preview and return its initial snapshot."""
        self._prune_jobs()
        job_id = uuid.uuid4().hex
        job: Dict[str, Any] = {
            "id": job_id,
            "mode": "directory",
            "directory": str(directory),
            "state": "running",
            "total": 0,
            "scanning": True,
            "processed": 0,
            "items": [],
            "folders": [],
            "directory_recognition": None,
            "batch_limit": DIRECTORY_MAX_FILES,
            "error": None,
            "created_at": time.time(),
            "finished_at": None,
        }
        self._jobs()[job_id] = job
        try:
            task = asyncio.create_task(self._run_directory_job(job_id, directory))
            self._job_tasks()[job_id] = task
        except Exception as exc:
            job["state"] = "error"
            job["error"] = "无法启动目录预览任务：%s" % exc
            job["finished_at"] = time.time()
        return self._job_public(job)

    def _start_selection_job(
        self, files: List[Path], folder_paths: Optional[List[Path]] = None, settings=None, include_seasons=True,
        exact=False,
    ) -> Dict[str, Any]:
        """Start a background preview for selected files and selected folders."""
        self._prune_jobs()
        job_id = uuid.uuid4().hex
        parents = {str(path.parent) for path in files}
        job: Dict[str, Any] = {
            "id": job_id,
            "mode": "selection",
            "directory": next(iter(parents)) if len(parents) == 1 else None,
            "state": "running",
            "total": len(files),
            "processed": 0,
            "items": [],
            "folders": [],
            "_settings": settings,
            "_include_seasons": include_seasons,
            "_exact": exact,
            "_folder_targets": [str(path) for path in (folder_paths or [])],
            "directory_recognition": None,
            "batch_limit": DIRECTORY_MAX_FILES,
            "error": None,
            "created_at": time.time(),
            "finished_at": None,
        }
        self._jobs()[job_id] = job
        try:
            task = asyncio.create_task(self._run_selection_job(job_id, files))
            self._job_tasks()[job_id] = task
        except Exception as exc:
            job["state"] = "error"
            job["error"] = "无法启动多选预览任务：%s" % exc
            job["finished_at"] = time.time()
        return self._job_public(job)

    async def _run_selection_job(self, job_id: str, files: List[Path]) -> None:
        """Preview selected files concurrently; each parent directory supplies the name fallback."""
        job = self._jobs().get(job_id)
        if not isinstance(job, dict):
            return
        try:
            parents: List[str] = []
            for file_path in files:
                parent_text = str(file_path.parent)
                if parent_text not in parents:
                    parents.append(parent_text)
            parent_media: Dict[str, Any] = {}
            for parent_text in parents:
                try:
                    dctx = await MediaChain().async_recognize_by_path(
                        parent_text, obtain_images=False
                    )
                    parent_result = _get(dctx, "media_info")
                    if parent_result is not None:
                        parent_media[parent_text] = parent_result
                        if len(parents) == 1:
                            dmeta = _get(dctx, "meta_info")
                            if dmeta is None:
                                dmeta = self._metainfo_for(Path(parent_text))
                            job["directory_recognition"] = _recognized_dict(
                                parent_result, dmeta
                            )
                except Exception as exc:
                    logger.warning(
                        "VideoNormalizer 多选目录识别失败 %s: %s", parent_text, exc
                    )

            slots: List[Optional[Dict[str, Any]]] = [None] * len(files)
            completed = 0
            semaphore = asyncio.Semaphore(DIRECTORY_PROBE_CONCURRENCY)

            async def _worker(index: int, file_path: Path) -> None:
                nonlocal completed
                async with semaphore:
                    try:
                        item = await self._preview_one(
                            file_path,
                            probe_enabled=True,
                            fallback_media=None if job.get("_settings") else parent_media.get(str(file_path.parent)),
                            **(task_mod.for_index(job["_settings"], index) if job.get("_settings") else {}),
                        )
                    except Exception as exc:
                        logger.exception(
                            "VideoNormalizer 多选子项预览失败 %s: %s", file_path, exc
                        )
                        item = {
                            "path": str(file_path),
                            "directory": str(file_path.parent),
                            "old_name": file_path.name,
                            "new_name": "",
                            "new_path": "",
                            "ext": file_path.suffix,
                            "status": "error",
                            "error": "预览失败：%s" % exc,
                            "warnings": [],
                            "recognized": None,
                            "meta": {},
                            "probe": {"ok": False, "error": "预览失败：%s" % exc},
                            "provenance": {},
                            "fields": [],
                            "preview_token": "",
                            "candidates": [],
                        }
                slots[index] = item
                completed += 1
                job["processed"] = completed
                job["items"] = [slot for slot in slots if isinstance(slot, dict)]

            if files:
                await asyncio.gather(
                    *(_worker(index, file_path) for index, file_path in enumerate(files))
                )
            all_items = [slot for slot in slots if isinstance(slot, dict)]
            folder_items: List[Dict[str, Any]] = []
            targets = [Path(p) for p in job.get("_folder_targets") or []]
            inferred = task_mod.season_folders(targets, files) if job.get("_include_seasons") else []
            known = self._queue().local_media() if job["_exact"] and targets else None
            for raw_folder in targets + inferred:
                try:
                    folder_path = Path(raw_folder)
                    prefix = str(folder_path).rstrip(os.sep) + os.sep
                    child_items = [
                        it
                        for it in all_items
                        if _as_text(it.get("path")).startswith(prefix)
                    ]
                    if folder_path in inferred and not task_mod.single_season(child_items):
                        continue
                    folder_items.append(
                        await self._preview_folder(folder_path, children=child_items, known=known)
                    )
                except Exception as exc:
                    logger.warning(
                        "VideoNormalizer 文件夹预览失败 %s: %s", raw_folder, exc
                    )
                    folder_items.append(self._folder_error_item(Path(raw_folder), exc))
            job["folders"] = folder_items
            job["_base_items"] = copy.deepcopy(job.get("items") or [])
            job["batch_analysis"] = batch_mod.analyze_batch(job["_base_items"])
            job["state"] = "done"
            job["finished_at"] = time.time()
        except asyncio.CancelledError:
            job["state"] = "error"
            job["error"] = "多选预览任务已取消"
            job["finished_at"] = time.time()
            raise
        except Exception as exc:
            logger.exception("VideoNormalizer 多选预览任务失败: %s", exc)
            job["state"] = "error"
            job["error"] = "多选预览失败：%s" % exc
            job["finished_at"] = time.time()
        finally:
            self._job_tasks().pop(job_id, None)

    async def _run_directory_job(self, job_id: str, directory: Path) -> None:
        """Process every file (including real ffprobe) and update the job incrementally."""
        job = self._jobs().get(job_id)
        if not isinstance(job, dict):
            return
        try:
            files = await asyncio.to_thread(self._collect_media_files, directory)
            job.update(scanning=False, total=len(files))
            directory_media = None
            dmeta = None
            try:
                dctx = await MediaChain().async_recognize_by_path(
                    str(directory), obtain_images=False
                )
                directory_media = _get(dctx, "media_info")
                dmeta = _get(dctx, "meta_info")
                if dmeta is None:
                    dmeta = self._metainfo_for(directory)
                if directory_media is not None:
                    job["directory_recognition"] = _recognized_dict(directory_media, dmeta)
            except Exception as exc:
                logger.warning("VideoNormalizer 目录识别失败 %s: %s", directory, exc)

            slots: List[Optional[Dict[str, Any]]] = [None] * len(files)
            completed = 0
            semaphore = asyncio.Semaphore(DIRECTORY_PROBE_CONCURRENCY)

            async def _worker(index: int, file_path: Path) -> None:
                nonlocal completed
                async with semaphore:
                    try:
                        item = await self._preview_one(
                            file_path,
                            probe_enabled=True,
                            fallback_media=directory_media,
                        )
                    except Exception as exc:  # _preview_one 已兜底，这里再保一层
                        logger.exception("VideoNormalizer 目录子项预览失败 %s: %s", file_path, exc)
                        item = {
                            "path": str(file_path),
                            "directory": str(file_path.parent),
                            "old_name": file_path.name,
                            "new_name": "",
                            "new_path": "",
                            "ext": file_path.suffix,
                            "status": "error",
                            "error": "预览失败：%s" % exc,
                            "warnings": [],
                            "recognized": None,
                            "meta": {},
                            "probe": {"ok": False, "error": "预览失败：%s" % exc},
                            "provenance": {},
                            "fields": [],
                            "preview_token": "",
                            "candidates": [],
                        }
                slots[index] = item
                completed += 1
                job["processed"] = completed
                job["items"] = [slot for slot in slots if isinstance(slot, dict)]

            if files:
                await asyncio.gather(
                    *(_worker(index, file_path) for index, file_path in enumerate(files))
                )

            if job.get("directory_recognition") is None:
                for item in job.get("items") or []:
                    if isinstance(item, dict) and item.get("recognized"):
                        job["directory_recognition"] = item["recognized"]
                        break
            job["folders"] = [
                await self._preview_folder(
                    directory,
                    media=directory_media,
                    meta=dmeta,
                    children=job.get("items") or [],
                )
            ]
            for season in task_mod.season_folders([directory], files):
                children = [it for it in job["items"] if season in Path(it["path"]).parents]
                if task_mod.single_season(children):
                    job["folders"].append(await self._preview_folder(season, children=children))
            job["_base_items"] = copy.deepcopy(job.get("items") or [])
            job["batch_analysis"] = batch_mod.analyze_batch(job["_base_items"])
            job["state"] = "done"
            job["finished_at"] = time.time()
        except ValueError as exc:
            job.update(state="error", error=str(exc), finished_at=time.time())
        except asyncio.CancelledError:
            job["state"] = "error"
            job["error"] = "目录预览任务已取消"
            job["finished_at"] = time.time()
            raise
        except Exception as exc:
            logger.exception("VideoNormalizer 目录预览任务失败 %s: %s", directory, exc)
            job["state"] = "error"
            job["error"] = "目录预览失败：%s" % exc
            job["finished_at"] = time.time()
        finally:
            self._job_tasks().pop(job_id, None)

    # ------------------------------------------------------------------
    # 识别与单项 preview
    # ------------------------------------------------------------------

    def _metainfo_for(self, path: Path) -> Any:
        try:
            return MetaInfoPath(Path(path))
        except Exception:
            return None

    async def _recognize_candidate(
        self, meta: Any, candidate: Mapping
    ) -> Any:
        if not isinstance(candidate, Mapping):
            raise ValueError("candidate 必须是对象")
        media_source_raw = candidate.get("media_source")
        media_id_raw = candidate.get("media_id")
        if not media_source_raw or media_id_raw in (None, ""):
            raise ValueError("candidate 缺少 media_source 或 media_id")
        try:
            if isinstance(media_source_raw, MediaSource):
                source: Any = media_source_raw
            else:
                source = MediaSource(str(media_source_raw))
        except Exception:
            raise ValueError("无效的 media_source：%s" % media_source_raw)

        media_id = str(media_id_raw)
        mtype_raw = candidate.get("mtype") or candidate.get("media_type") or candidate.get("type")
        mtype: Any = None
        if isinstance(mtype_raw, MediaType):
            mtype = mtype_raw
        elif mtype_raw is not None:
            label = _media_type_label(mtype_raw)
            if label == "电视剧":
                mtype = MediaType.TV
            elif label == "电影":
                mtype = MediaType.MOVIE
        async def _try_with_type(try_type: Any) -> Any:
            try:
                return await MediaChain().async_recognize_by_meta(
                    metainfo=meta, mtype=try_type, media_source=source, media_id=media_id
                )
            except TypeError:
                # 兼容个别小版本；v3.3.8 的 by_meta 已接受 media_id。
                return await MediaChain().async_recognize_media(
                    meta=meta, mtype=try_type, media_source=source, media_id=media_id
                )

        if mtype is not None:
            return await _try_with_type(mtype)
        # 前端只传 media_source/media_id 时未知媒体类型：按电影、电视剧各试一次。
        for fallback_type in (MediaType.MOVIE, MediaType.TV):
            result = await _try_with_type(fallback_type)
            if result is not None:
                return result
        return None

    async def read_cloud_probe(self, key, admin, force=False, *, background=False):
        try:
            database = self.get_data_path() / "115-probes.sqlite3"
        except (OSError, AttributeError, TypeError):
            database = None
        return await asyncio.to_thread(cloud_probe.cache.read, key, database=database,
                                       force=force, restricted=not admin, background=background)

    async def api_cloud_probe(self, request: Request, user=None) -> Dict[str, Any]:
        try:
            body = await request.json()
            if not isinstance(body, dict) or type(body.get("force", False)) is not bool:
                raise ValueError
            key = cloud_probe.identity({k: v for k, v in body.items() if k != "force"})
            admin = getattr(user, "is_superuser", False)
            if user is not None:
                from . import cloud_tasks
                cloud_tasks.check_scope(key[0], key[1], admin)
            if kind := task_mod.extras.classify(Path(key[1])):
                if not cloud_probe.resolve_store(key[0]) or not _is_media_path(Path(key[1])):
                    raise ValueError
                return _ok(task_mod.extras.preview(Path(key[1]), kind))
            result, status = await self.read_cloud_probe(key, admin, body.get("force", False))
        except cloud_probe.ProbeBusy as exc:
            result, status = None, str(exc)
        except (ValueError, TypeError):
            return _fail("需要 MP 原生 115 存储与有效文件信息，请刷新目录")
        except Exception:
            return _fail("MP 暂时无法查询原生 115 存储")
        path = Path(key[1])
        item = await self._preview_one(Path(*path.parts[1:][-3:]), probe_enabled=False,
                                       names_only=True, remote_probe=result)
        item["cloud_status"] = status
        if not result:
            if status == cloud_probe.AUTH_REQUIRED:
                item["cloud_error"] = "auth_required"
            item["warnings"].insert(0, status + "，仅按文件名推断")
        elif notice := cloud_probe.container_notice(result, path.suffix.lower()):
            item["warnings"].insert(0, notice)
        return _ok(item)

    async def api_cloud_preview(self, request: Request) -> Dict[str, Any]:
        # Accept names only. Neither a local filesystem path nor a download URL is needed.
        try:
            body = await request.json()
        except (ValueError, TypeError):
            return _fail("请求体不是有效的 JSON")
        if not isinstance(body, dict) or set(body) - {"name", "parents"}:
            return _fail("仅支持按名称预览")
        name, parents = body.get("name"), body.get("parents", [])
        if not isinstance(parents, list) or len(parents) > 2:
            return _fail("目录层级无效")
        for part in [*parents, name]:
            if (not isinstance(part, str) or not part.strip() or len(part) > 512
                    or part in (".", "..") or re.search(r"[\\/\x00-\x1f]", part)):
                return _fail("文件或目录名称无效")
        if not _is_media_path(Path(name)):
            return _fail("不支持此媒体格式")
        item = await self._preview_one(Path(*parents, name), probe_enabled=False, names_only=True)
        return _ok(item)

    async def _preview_one(
        self,
        path: Path,
        *,
        probe_enabled: bool,
        names_only: bool = False,
        remote_probe: Optional[Dict[str, Any]] = None,
        on_probe=None,
        candidate: Optional[Mapping] = None,
        fallback_media: Any = None,
        overrides: Optional[Mapping[str, Any]] = None,
        overrides_provided: bool = False,
        reset_correction: bool = False,
    ) -> Dict[str, Any]:
        if not candidate and not overrides and (kind := task_mod.extras.classify(path)):
            return task_mod.extras.preview(path, kind)
        old_name = path.name
        ext = path.suffix
        item: Dict[str, Any] = {
            "path": str(path),
            "directory": str(path.parent),
            "old_name": old_name,
            "new_name": "",
            "new_path": "",
            "ext": ext,
            "status": "error",
            "error": None,
            "warnings": [],
            "recognized": None,
            "meta": {},
            "probe": {},
            "provenance": {},
            "fields": [],
            "preview_token": "",
            "candidates": [],
            "origin_path": str(path),
            "origin_name": old_name,
            "origin_directory": str(path.parent),
            "lineage_id": None,
            "lineage_rename_count": 0,
            "origin_is_current": True,
            "applied_candidate": None,
            "applied_overrides": {},
            "correction_touched": False,
        }

        try:
            # 插件自己改名过的文件：识别、provenance、字段比较都以谱系最初的文件路径为准；
            # probe 和实际 rename 仍用当前真实文件。
            lineage = None if names_only else self._find_lineage_for_path(path)
            basis_path = path
            origin_name = old_name
            if isinstance(lineage, dict):
                stored_origin = _as_text(lineage.get("origin_path"))
                stored_origin_name = _as_text(lineage.get("origin_name"))
                if stored_origin and stored_origin_name:
                    basis_path = Path(stored_origin)
                    origin_name = stored_origin_name
                item["lineage_id"] = lineage.get("id")
                item["lineage_rename_count"] = int(lineage.get("rename_count") or 0)
                item["origin_is_current"] = False
            item["origin_path"] = str(basis_path)
            item["origin_name"] = origin_name
            item["origin_directory"] = str(basis_path.parent)

            persisted = lineage.get("correction") if isinstance(lineage, dict) else None
            if not isinstance(persisted, Mapping):
                persisted = {}
            explicit_candidate = candidate if candidate else None
            if reset_correction:
                candidate_spec = (
                    _normalise_candidate_spec(explicit_candidate) if explicit_candidate else None
                )
                overrides_spec = _normalise_recognition_overrides(overrides) if overrides_provided else {}
            else:
                if explicit_candidate:
                    candidate_spec = _normalise_candidate_spec(explicit_candidate)
                elif persisted.get("candidate"):
                    candidate_spec = _normalise_candidate_spec(persisted.get("candidate"))
                else:
                    candidate_spec = None
                if overrides_provided:
                    overrides_spec = _normalise_recognition_overrides(overrides)
                else:
                    overrides_spec = _normalise_recognition_overrides(persisted.get("overrides") or {})
            correction_touched = bool(
                reset_correction or explicit_candidate is not None or overrides_provided
            )
            item["applied_candidate"] = candidate_spec
            item["applied_overrides"] = dict(overrides_spec)
            item["correction_touched"] = correction_touched

            if remote_probe is not None:
                probe_result = remote_probe
            elif probe_enabled and not names_only:
                probe_result = await asyncio.to_thread(probe_mod.probe_media, str(path))
                if on_probe:
                    on_probe(probe_result)
            else:
                probe_result = dict(BATCH_PROBE_PLACEHOLDER)
            item["probe"] = probe_result
            provenance = provenance_mod.parse_provenance(str(basis_path))
            item["provenance"] = provenance

            if names_only:
                meta = self._metainfo_for(basis_path)
                media = await MediaChain().async_recognize_media(meta=meta) if meta is not None else None
            else:
                ctx = await MediaChain().async_recognize_by_path(
                    str(basis_path), obtain_images=False
                )
                media = _get(ctx, "media_info")
                meta = _get(ctx, "meta_info")
                if meta is None:
                    meta = self._metainfo_for(basis_path)

            if candidate_spec is not None:
                media = await self._recognize_candidate(meta, candidate_spec)

                if media is None:
                    raise ValueError("未找到指定作品，请核对 TMDB ID 与类型")
            if media is None and fallback_media is not None:
                media = fallback_media

            meta_values = _meta_snapshot(meta)
            item["meta"] = meta_values
            # MetaInfoPath 对中文组名 / 方括号命名更熟悉；provenance 解析器没解析出来时
            # 用宿主识别出来的 resource_team 等作为候选补位，不要静默退化成 NoGroup。
            provenance = dict(provenance or {})
            if not provenance.get("release_group") and meta_values.get("resource_team"):
                provenance["release_group"] = meta_values["resource_team"]
            if not provenance.get("resource_type") and meta_values.get("resource_type"):
                provenance["resource_type"] = meta_values["resource_type"]
            if not provenance.get("web_source") and meta_values.get("web_source"):
                provenance["web_source"] = meta_values["web_source"]
            filename_provenance = dict(provenance)
            _apply_provenance_overrides(provenance, overrides_spec)
            item["provenance"] = provenance
            if not probe_enabled and remote_probe is None:
                fallback_probe = _probe_from_meta(meta)
                if fallback_probe:
                    probe_result = fallback_probe
                    item["probe"] = fallback_probe

            if media is None:
                can_manual = any(
                    _as_text(overrides_spec.get(key)) for key in ("title", "original_title", "en_title")
                )
                if can_manual:
                    recognized = _blank_recognized()
                    _apply_recognition_overrides(recognized, overrides_spec)
                    item["recognized"] = recognized
                else:
                    item["status"] = "unrecognized"
                    item["warnings"].append("仅凭名称未识别到作品" if names_only else
                                            "未识别到媒体信息，可使用候选搜索、输入 TMDB ID 或人工编辑识别字段重试")
                    return item
            else:
                recognized = _recognized_dict(media, meta)
                if not isinstance(recognized, dict):
                    recognized = _blank_recognized()
                _apply_recognition_overrides(recognized, overrides_spec)
                item["recognized"] = recognized

            origin_ext = Path(origin_name).suffix or path.suffix
            built = naming_mod.build_preview(
                recognized,
                probe=probe_result,
                provenance=provenance,
                original_filename=origin_name,
                file_ext=origin_ext,
            )
            new_name = _as_text(built.get("filename"))
            item["fields"] = list(built.get("fields") or [])
            item["warnings"] = list(built.get("warnings") or [])
            _apply_manual_field_sources(item["fields"], overrides_spec)
            _annotate_field_comparisons(item, filename_provenance)
            if not probe_enabled and probe_result.get("_from_filename"):
                for field in item["fields"]:
                    if field.get("key") in _FILENAME_PROBE_KEYS:
                        field["source"] = "原文件名"
                if not names_only:
                    item["warnings"].append("批量预览：技术参数来自原文件名，未做 ffprobe；单文件预览会用 ffprobe 校准")

            if not new_name:
                item["status"] = "error"
                item["error"] = "未能生成规范文件名"
                return item
            if "/" in new_name or "\\" in new_name or new_name in (".", ".."):
                item["status"] = "error"
                item["error"] = "生成的新文件名包含非法路径字符"
                return item

            item["new_name"] = new_name
            item["new_path"] = str(path.with_name(new_name))
            item["status"] = "same" if new_name == old_name else "ready"
            if not names_only:
                item["preview_token"] = self._issue_preview_token(item, recognized)
            return item

        except ValueError as exc:
            item["status"] = "error"
            item["error"] = str(exc) or "预览失败"
            return item
        except Exception as exc:
            logger.exception("VideoNormalizer 预览失败 %s: %s", path, exc)
            item["status"] = "error"
            item["error"] = "预览失败：%s" % exc
            return item

    def _folder_error_item(self, folder: Path, exc: Exception) -> Dict[str, Any]:
        return {
            "kind": "folder",
            "is_folder": True,
            "path": str(folder),
            "directory": str(folder.parent),
            "old_name": folder.name,
            "new_name": "",
            "new_path": "",
            "ext": "",
            "status": "error",
            "error": "预览失败：%s" % exc,
            "warnings": [],
            "recognized": None,
            "meta": {},
            "probe": {},
            "provenance": {},
            "fields": [],
            "preview_token": "",
            "candidates": [],
            "origin_path": str(folder),
            "origin_name": folder.name,
            "origin_directory": str(folder.parent),
            "applied_candidate": None,
            "applied_overrides": {},
            "correction_touched": False,
        }

    async def _preview_folder(
        self,
        folder: Path,
        *,
        media: Any = None,
        meta: Any = None,
        recognized: Optional[Mapping[str, Any]] = None,
        children: Optional[List[Mapping[str, Any]]] = None,
        known=None,
    ) -> Dict[str, Any]:
        """Build the folder item; its name follows normalized child filenames."""
        item = self._folder_error_item(folder, RuntimeError(""))
        item["status"] = "error"
        item["error"] = None
        try:
            has_extras = any(isinstance(c, Mapping) and c.get("extra") for c in children or [])
            children = [c for c in (children or []) if isinstance(c, Mapping) and not c.get("extra")]
            if has_extras and not children and known is None:
                item.update(status="same", new_name=folder.name, new_path=str(folder),
                            warnings=["仅含附加内容，保留目录"])
                return item
            if known is not None:
                selected = {Path(c["path"]) for c in children}
                siblings = await asyncio.to_thread(task_mod.local_siblings, folder, selected, known)
                children.extend(task_mod.sibling_items(siblings))
                if not children or any(not c.get("recognized") or not c.get("new_name") for c in children):
                    return self._folder_error_item(folder, ValueError("子项未确认，已保留目录"))
            usable_children = [
                c
                for c in children
                if isinstance(c.get("recognized"), Mapping) and _as_text(c.get("new_name"))
            ]
            rec: Optional[Dict[str, Any]] = dict(recognized) if isinstance(recognized, Mapping) else None
            if rec is None and usable_children:
                rec = copy.deepcopy(dict(usable_children[0]["recognized"]))
            if rec is None:
                if media is None:
                    ctx = await MediaChain().async_recognize_by_path(
                        str(folder), obtain_images=False
                    )
                    media = _get(ctx, "media_info")
                    meta = _get(ctx, "meta_info")
                    if meta is None:
                        meta = self._metainfo_for(folder)
                if media is not None:
                    rec = _recognized_dict(media, meta)
            if not isinstance(rec, dict) or not rec:
                item["status"] = "unrecognized"
                item["warnings"] = ["未识别到文件夹信息"]
                return item

            computed = naming_mod.build_folder_name_for_items(
                children, fallback_media=rec
            )
            if task_mod.multiple_works(children):
                computed["collection"] = True
            if usable_children:
                primary_type = _as_text(computed.get("media_type"))
                if not _as_text(rec.get("type")) and primary_type:
                    rec["type"] = primary_type
                if _as_text(rec.get("type")) == "电视剧":
                    rec = dict(rec)
                    rec["episode"] = None
                    rec["season_episode"] = ""
                    if computed.get("cross_season"):
                        rec["season"] = None
                    elif rec.get("season") is None:
                        rec["season"] = (usable_children[0].get("recognized") or {}).get("season")
                if computed.get("collection"):
                    new_name = folder.name
                else:
                    new_name = _as_text(computed.get("name")) or naming_mod.build_folder_name(rec)
            else:
                new_name = naming_mod.build_folder_name(rec)
            item["recognized"] = rec
            if not new_name:
                item["status"] = "error"
                item["error"] = "未能生成规范文件夹名"
                return item
            if "/" in new_name or "\\" in new_name or new_name in (".", ".."):
                item["status"] = "error"
                item["error"] = "生成的文件夹名包含非法路径字符"
                return item
            item["new_name"] = new_name
            item["new_path"] = str(folder.with_name(new_name))
            if computed.get("collection"):
                item["status"] = "collection"
            else:
                item["status"] = "same" if new_name == folder.name else "ready"
            item["preview_token"] = self._issue_preview_token(item, rec)
            return item
        except Exception as exc:
            logger.exception("VideoNormalizer 文件夹预览失败 %s: %s", folder, exc)
            item["status"] = "error"
            item["error"] = "预览失败：%s" % exc
            return item

    def _collect_media_files(self, directory: Path, existing=()) -> List[Path]:
        """Only sort a complete, bounded selection. Never preview a truncated directory."""
        out: List[Path] = []
        seen = set(existing)
        extensions = _get_media_exts()
        pending = [directory]
        try:
            while pending:
                current = pending.pop()
                with os.scandir(current) as entries:
                    for entry in entries:
                        if entry.is_symlink():
                            if Path(entry.name).suffix.lower() in extensions:
                                raise ValueError(f"目录中存在媒体符号链接，请单独选择文件：{entry.name}")
                            continue
                        if entry.is_dir(follow_symlinks=False):
                            pending.append(Path(entry.path))
                        elif Path(entry.name).suffix.lower() in extensions and entry.is_file(follow_symlinks=False):
                            seen.add(entry.path)
                            if len(seen) > DIRECTORY_MAX_FILES:
                                raise ValueError(f"一次最多处理 {DIRECTORY_MAX_FILES} 个媒体文件，请分批选择")
                            out.append(Path(entry.path))
        except OSError as exc:
            raise ValueError(f"无法完整读取目录，请检查路径和权限：{current}") from exc
        return sorted(out, key=lambda p: (str(p).lower(), str(p)))

    # ------------------------------------------------------------------
    async def _revise_in_job(self, job: Dict[str, Any], item: Dict[str, Any]) -> Dict[str, Any]:
        """Recompute only previously previewed ancestors, never infer a parent from a loose file."""
        path = Path(item["path"])
        items = list(job["items"])
        index = next((i for i, old in enumerate(items) if old["path"] == str(path)), None)
        if index is None:
            return _fail("该文件不在原预览中，请重新预览")
        previous = [items[index]]
        items[index] = item
        folders = list(job.get("folders") or [])
        known = self._queue().local_media() if job.get("_exact") and folders else None
        for i, old in enumerate(folders):
            folder = Path(old["path"])
            if folder not in path.parents:
                continue
            children = [x for x in items if folder in Path(x["path"]).parents]
            previous.append(old)
            updated = await self._preview_folder(folder, children=children, known=known)
            folders[i] = updated
        job.update(items=items, folders=folders)
        for old in previous:
            self._cache().pop(old.get("preview_token"), None)
        return _ok(self._job_public(job))

    # POST /preview
    # ------------------------------------------------------------------

    async def api_preview(self, request: Request) -> Dict[str, Any]:
        try:
            try:
                body = await request.json()
            except Exception:
                return _fail("请求体不是有效的 JSON")
            if not isinstance(body, dict):
                return _fail("请求体必须是 JSON 对象")

            raw_path = body.get("path") or body.get("directory") or body.get("dir")
            candidate = body.get("candidate")
            if candidate is not None and not isinstance(candidate, dict):
                return _fail("candidate 必须是对象或 null")
            if isinstance(candidate, dict) and not candidate:
                candidate = None
            overrides_raw = body.get("overrides")
            overrides_provided = "overrides" in body and overrides_raw is not None
            if overrides_provided and not isinstance(overrides_raw, dict):
                return _fail("overrides 必须是对象或 null")
            reset_correction = bool(body.get("reset_correction"))

            if not raw_path:
                return _fail("缺少 path")

            target = self._resolve_allowed(raw_path)
            if not target.exists():
                return _fail("路径不存在（可能已被外部移动、删除或重命名）：%s" % target)

            if target.is_dir():
                if candidate is not None or overrides_provided or reset_correction:
                    return _fail("候选与人工修正只支持单文件预览，不能用于目录")
                data = self._start_directory_job(target)
                return _ok(data)

            if not target.is_file():
                return _fail("不是普通文件：%s" % target)
            if not _is_media_path(target):
                return _fail("不是受支持的媒体文件：%s" % target.name)

            item = await self._preview_one(
                target,
                probe_enabled=True,
                candidate=candidate,
                overrides=overrides_raw if overrides_provided else None,
                overrides_provided=overrides_provided,
                reset_correction=reset_correction,
            )
            parent_id = _as_text(body.get("parent_job_id"))
            if parent_id:
                parent = self._jobs().get(parent_id)
                if not parent or parent.get("state") != "done":
                    return _fail("原预览已失效，请重新预览目录")
                return await self._revise_in_job(parent, item)
            self._prune_jobs()
            job_id = uuid.uuid4().hex
            now = time.time()
            job: Dict[str, Any] = {
                "id": job_id,
                "mode": "file",
                "directory": str(target.parent),
                "state": "done",
                "total": 1,
                "processed": 1,
                "items": [item],
                "folders": [],
                "directory_recognition": None,
                "batch_limit": DIRECTORY_MAX_FILES,
                "error": None,
                "created_at": now,
                "finished_at": now,
                "_base_items": copy.deepcopy([item]),
                "batch_analysis": batch_mod.analyze_batch([item]),
            }
            self._jobs()[job_id] = job
            return _ok(self._job_public(job))

        except ValueError as exc:
            return _fail(str(exc))
        except Exception as exc:
            logger.exception("VideoNormalizer /preview 失败: %s", exc)
            return _fail("预览失败：%s" % exc)

    async def api_preview_selected(self, request: Request) -> Dict[str, Any]:
        """Start the same background preview job for a user-selected set of files."""
        try:
            try:
                body = await request.json()
            except Exception:
                return _fail("请求体不是有效的 JSON")
            if not isinstance(body, dict):
                return _fail("请求体必须是 JSON 对象")
            raw_paths = body.get("paths")
            if not isinstance(raw_paths, list):
                return _fail("paths 必须是文件路径数组")
            if not raw_paths:
                return _fail("请至少选择一个文件或目录")
            if len(raw_paths) > (2 if body.get("exact") else 1) * DIRECTORY_MAX_FILES:
                return _fail("一次最多选择 %d 项" % DIRECTORY_MAX_FILES)

            files: List[Path] = []
            seen: set = set()
            folder_paths: List[Path] = []
            seen_folders: set = set()
            for raw_path in raw_paths:
                target = self._resolve_allowed(raw_path)
                if not target.exists():
                    return _fail("路径不存在：%s" % target)
                if target.is_dir():
                    if str(target) in seen_folders:
                        continue
                    seen_folders.add(str(target))
                    folder_paths.append(target)
                    if body.get("exact"):
                        continue
                    found = await asyncio.to_thread(self._collect_media_files, target, seen)
                    for file_path in found:
                        if str(file_path) not in seen:
                            seen.add(str(file_path))
                            files.append(file_path)
                    continue
                if not target.is_file():
                    return _fail("只能选择文件或目录：%s" % target)
                if not _is_media_path(target):
                    return _fail("不是受支持的媒体文件：%s" % target.name)
                if str(target) in seen:
                    continue
                seen.add(str(target))
                files.append(target)
            if len(files) > DIRECTORY_MAX_FILES:
                return _fail("所选媒体文件过多，请分批处理")
            if not files and not folder_paths:
                return _fail("所选目录或文件中没有可处理的媒体文件")
            settings = task_mod.options(body) if body.get("reset_correction") else None
            return _ok(self._start_selection_job(
                files, folder_paths, settings, not body.get("exact") or body.get("include_seasons"),
                exact=bool(body.get("exact")),
            ))
        except ValueError as exc:
            return _fail(str(exc))
        except Exception as exc:
            logger.exception("VideoNormalizer /preview_selected 失败: %s", exc)
            return _fail("预览选中项失败：%s" % exc)

    async def api_tv_options(self, request: Request) -> Dict[str, Any]:
        """读取 TMDB 电视剧详情：季列表、剧集组列表，以及所选剧集组内各季。"""
        try:
            try:
                body = await request.json()
            except Exception:
                return _fail("请求体不是有效的 JSON")
            if not isinstance(body, dict):
                return _fail("请求体必须是 JSON 对象")
            tmdb_id = _to_int(body.get("tmdb_id"))
            if tmdb_id is None or tmdb_id <= 0:
                return _fail("tmdb_id 必须是正整数")
            episode_group_id = _as_text(body.get("episode_group_id"))
            try:
                from app.modules.themoviedb.tmdbapi import TmdbApi
            except Exception as exc:
                return _fail("TMDB 接口不可用：%s" % exc)
            api = TmdbApi()
            if getattr(api, "tv", None) is None:
                return _fail("TMDB 接口未就绪")
            try:
                details = await api.tv.async_details(tv_id=tmdb_id) or {}
            except Exception as exc:
                logger.exception("VideoNormalizer /tv_options 查询详情失败: %s", exc)
                return _fail("查询 TMDB 电视剧详情失败：%s" % exc)
            if not isinstance(details, Mapping) or not details:
                return _fail("未找到 TMDB 电视剧：%s" % tmdb_id)
            try:
                raw_groups = await api.tv.async_episode_groups(tmdb_id) or []
            except Exception as exc:
                logger.warning("VideoNormalizer /tv_options 查询剧集组失败: %s", exc)
                raw_groups = []
            groups: List[Dict[str, Any]] = []
            for group in raw_groups:
                if not isinstance(group, Mapping):
                    continue
                gid = _as_text(group.get("id"))
                if not gid:
                    continue
                groups.append(
                    {
                        "id": gid,
                        "name": _as_text(group.get("name")) or "未命名剧集组",
                        "type": _as_text(group.get("type")),
                        "group_count": _to_int(group.get("group_count")) or 0,
                        "episode_count": _to_int(group.get("episode_count")) or 0,
                        "description": _as_text(group.get("description")),
                    }
                )
            seasons: List[Dict[str, Any]] = []
            for season in details.get("seasons") or []:
                if not isinstance(season, Mapping):
                    continue
                number = _to_int(season.get("season_number"))
                if number is None:
                    continue
                seasons.append(
                    {
                        "season_number": number,
                        "name": _as_text(season.get("name")),
                        "episode_count": _to_int(season.get("episode_count")) or 0,
                        "air_date": _as_text(season.get("air_date")) or None,
                    }
                )
            seasons.sort(key=lambda row: int(row["season_number"]))
            result: Dict[str, Any] = {
                "tmdb_id": tmdb_id,
                "title": _as_text(details.get("name"))
                or _as_text(details.get("original_name")),
                "original_name": _as_text(details.get("original_name")),
                "first_air_date": _as_text(details.get("first_air_date")) or None,
                "original_language": _as_text(details.get("original_language")),
                "seasons": seasons,
                "episode_groups": groups,
            }
            if episode_group_id:
                if not any(group["id"] == episode_group_id for group in groups):
                    return _fail("该 TMDB 电视剧没有剧集组：%s" % episode_group_id)
                try:
                    raw_group_seasons = (
                        await api.tv.async_group_episodes(episode_group_id) or []
                    )
                except Exception as exc:
                    logger.exception("VideoNormalizer /tv_options 查询组内季失败: %s", exc)
                    return _fail("查询剧集组内季失败：%s" % exc)
                group_seasons: List[Dict[str, Any]] = []
                for raw_group in raw_group_seasons:
                    if not isinstance(raw_group, Mapping):
                        continue
                    order = _to_int(raw_group.get("order"))
                    if order is None:
                        continue
                    info = batch_mod.group_episode_map(raw_group)
                    group_seasons.append(
                        {
                            "order": order,
                            "name": _as_text(raw_group.get("name")) or "",
                            "episode_count": int(info.get("episode_count") or 0),
                            "default_season": batch_mod.default_output_season(raw_group),
                        }
                    )
                group_seasons.sort(key=lambda row: int(row["order"]))
                result["group_seasons"] = group_seasons
            return _ok(result)
        except ValueError as exc:
            return _fail(str(exc))
        except Exception as exc:
            logger.exception("VideoNormalizer /tv_options 失败: %s", exc)
            return _fail("读取 TMDB 电视剧选项失败：%s" % exc)

    async def api_batch_apply(self, request: Request) -> Dict[str, Any]:
        """按批次基准统一一批电视剧集的 TMDB、目标季集与共享原文件名信息。"""
        try:
            try:
                body = await request.json()
            except Exception:
                return _fail("请求体不是有效的 JSON")
            if not isinstance(body, dict):
                return _fail("请求体必须是 JSON 对象")
            job_id = _as_text(body.get("job_id"))
            if not job_id:
                return _fail("缺少 job_id")
            job = self._jobs().get(job_id)
            if not isinstance(job, dict):
                return _fail("预览任务不存在或已过期，请重新预览")
            if job.get("state") != "done":
                return _fail("预览任务尚未完成，请等待全部文件预览结束后再应用批次")
            base_items = job.get("_base_items")
            if not isinstance(base_items, list) or not base_items:
                return _fail("没有可应用的批次预览项，请重新预览")

            tmdb_id = _to_int(body.get("tmdb_id"))
            if tmdb_id is None or tmdb_id <= 0:
                return _fail("请指定有效的 TMDB 电视剧 ID")
            season = _to_int(body.get("season"))
            if season is None or season < 0:
                return _fail("请指定本批输出季号（非负整数）")
            episode_group_id = _as_text(body.get("episode_group_id"))
            group_season = _to_int(body.get("group_season"))

            episode = body.get("episode")
            if episode is not None:
                if len(base_items) != 1 or episode_group_id:
                    return _fail("仅单文件的默认季顺序支持指定集号")
                if type(episode) is not int or episode < 1:
                    return _fail("目标集号必须为正整数")

            raw_shared = body.get("shared_provenance")
            if raw_shared is None:
                raw_shared = {}
            if not isinstance(raw_shared, Mapping):
                return _fail("shared_provenance 必须是对象")
            normalized_shared = _normalise_recognition_overrides(raw_shared)
            shared_prov: Dict[str, Any] = {}
            for key in _BATCH_SHARED_PROVENANCE_KEYS:
                if key in normalized_shared:
                    shared_prov[key] = normalized_shared[key]

            raw_shared_rec = body.get("shared_recognition")
            if raw_shared_rec is None:
                raw_shared_rec = {}
            if not isinstance(raw_shared_rec, Mapping):
                return _fail("shared_recognition 必须是对象")
            normalized_shared_rec = _normalise_recognition_overrides(raw_shared_rec)
            shared_rec: Dict[str, Any] = {}
            for key in _BATCH_SHARED_RECOGNITION_KEYS:
                if key in normalized_shared_rec:
                    shared_rec[key] = normalized_shared_rec[key]

            baseline_path = _as_text(body.get("baseline_path"))
            baseline_item: Optional[Mapping[str, Any]] = None
            for item in base_items:
                if not isinstance(item, Mapping):
                    continue
                if baseline_path and _as_text(item.get("path")) == baseline_path:
                    baseline_item = item
                    break
                if not baseline_path and baseline_item is None:
                    baseline_item = item
            if baseline_item is None:
                return _fail("基准集路径不在本批文件中")

            analysis = job.get("batch_analysis")
            if not isinstance(analysis, Mapping):
                analysis = batch_mod.analyze_batch(base_items)
            confirm = bool(
                body.get("confirm_cross_season")
                or body.get("confirm_group_conflict")
            )
            if analysis.get("group_conflict") and not confirm:
                data = self._job_public(job)
                data["applied"] = False
                data["requires_confirmation"] = True
                data["batch_analysis"] = analysis
                return _ok(data)

            try:
                from app.modules.themoviedb.tmdbapi import TmdbApi
            except Exception as exc:
                return _fail("TMDB 接口不可用：%s" % exc)
            api = TmdbApi()
            if getattr(api, "tv", None) is None:
                return _fail("TMDB 接口未就绪")
            candidate_spec = {
                "media_source": "themoviedb",
                "media_id": str(tmdb_id),
                "type": "电视剧",
            }
            meta_path = Path(
                _as_text(baseline_item.get("origin_path"))
                or _as_text(baseline_item.get("path"))
            )
            meta = self._metainfo_for(meta_path)
            try:
                media = await self._recognize_candidate(meta, candidate_spec)
            except Exception as exc:
                logger.exception("VideoNormalizer 批次 TMDB 识别失败: %s", exc)
                return _fail("按 TMDB ID 识别电视剧失败：%s" % exc)
            if media is None:
                return _fail("按 TMDB ID %s 未能识别到电视剧，请确认条目 ID" % tmdb_id)
            series_rec = _recognized_dict(media, meta) or _blank_recognized()
            series_type = _as_text(series_rec.get("type"))
            if series_type and series_type != "电视剧":
                return _fail(
                    "TMDB ID %s 不是电视剧（识别类型：%s）" % (tmdb_id, series_type)
                )
            series_rec["type"] = "电视剧"
            series_rec["tmdb_id"] = tmdb_id
            series_rec["media_source"] = "themoviedb"
            series_rec["media_id"] = str(tmdb_id)
            if shared_rec:
                _apply_recognition_overrides(series_rec, shared_rec)
            series_rec["type"] = "电视剧"
            series_rec["tmdb_id"] = tmdb_id
            series_rec["media_source"] = "themoviedb"
            series_rec["media_id"] = str(tmdb_id)

            series_rec["season"] = season
            raw_group: Optional[Mapping[str, Any]] = None
            if episode_group_id:
                try:
                    groups_meta = await api.tv.async_episode_groups(tmdb_id) or []
                except Exception as exc:
                    return _fail("验证 TMDB 剧集组失败：%s" % exc)
                if not any(
                    isinstance(group, Mapping)
                    and _as_text(group.get("id")) == episode_group_id
                    for group in groups_meta
                ):
                    return _fail("TMDB 条目 %s 没有剧集组 %s" % (tmdb_id, episode_group_id))
                try:
                    raw_groups = await api.tv.async_group_episodes(episode_group_id) or []
                except Exception as exc:
                    return _fail("读取剧集组详情失败：%s" % exc)
                raw_group = batch_mod.select_group_season(
                    raw_groups, group_season, season
                )
                if raw_group is None:
                    return _fail("无法定位剧集组内对应季，请明确选择剧集组内的季")

            new_items: List[Dict[str, Any]] = []
            old_tokens: set = set()
            for current_item in job.get("items") or []:
                if isinstance(current_item, Mapping):
                    old_token = _as_text(current_item.get("preview_token"))
                    if old_token:
                        old_tokens.add(old_token)
            for current_folder in job.get("folders") or []:
                if isinstance(current_folder, Mapping):
                    old_token = _as_text(current_folder.get("preview_token"))
                    if old_token:
                        old_tokens.add(old_token)
            for base in base_items:
                if not isinstance(base, Mapping):
                    continue
                item = copy.deepcopy(dict(base))
                token_old = _as_text(item.get("preview_token"))
                if token_old:
                    old_tokens.add(token_old)

                source_season, source_episode = batch_mod.source_episode(base)
                map_error = ""
                target_episode = episode if episode is not None else source_episode
                if raw_group is not None:
                    target_episode, map_error = batch_mod.map_episode_to_group(
                        raw_group, source_season, source_episode, season
                    )
                elif target_episode is None:
                    map_error = "source_episode_missing"

                rec = copy.deepcopy(series_rec)
                if map_error:
                    rec["season"] = season
                    rec["episode"] = None
                    rec["season_episode"] = ""
                else:
                    rec["season"] = season
                    rec["episode"] = target_episode
                    rec["season_episode"] = (
                        naming_mod.format_episode(season, target_episode) or ""
                    )

                raw_prov = copy.deepcopy(base.get("provenance") or {})
                if not isinstance(raw_prov, dict):
                    raw_prov = {}
                applied_prov = copy.deepcopy(raw_prov)
                _apply_provenance_overrides(applied_prov, shared_prov)

                origin_name = (
                    _as_text(item.get("origin_name"))
                    or _as_text(item.get("old_name"))
                    or Path(_as_text(item.get("path"))).name
                )
                ext = Path(origin_name).suffix or _as_text(item.get("ext"))
                built = naming_mod.build_preview(
                    rec,
                    probe=item.get("probe"),
                    provenance=applied_prov,
                    original_filename=origin_name,
                    file_ext=ext,
                )
                new_name = _as_text(built.get("filename"))
                fields = list(built.get("fields") or [])
                _apply_batch_provenance_sources(fields, shared_prov)
                _apply_manual_field_sources(fields, shared_rec)

                item["recognized"] = rec
                item["provenance"] = applied_prov
                item["fields"] = fields
                item["warnings"] = list(built.get("warnings") or [])
                item["batch_source_season"] = source_season
                item["batch_source_episode"] = source_episode
                item["batch_target_season"] = season
                item["batch_target_episode"] = target_episode
                item["batch_applied"] = True
                item["needs_review"] = False
                item["batch_differences"] = []
                item["applied_candidate"] = dict(candidate_spec)
                batch_overrides: Dict[str, Any] = {}
                batch_overrides.update(shared_rec)
                batch_overrides.update(shared_prov)
                batch_overrides["season"] = season
                batch_overrides["episode"] = target_episode
                item["applied_overrides"] = batch_overrides
                item["correction_touched"] = True

                map_message = ""
                if map_error == "source_episode_missing":
                    map_message = "无法从原文件名确定本集集号，请人工处理这一集"
                elif map_error == "no_matching_group_episode":
                    source_label = (
                        f"S{source_season:02d}E{source_episode:02d}"
                        if source_season is not None
                        else f"E{source_episode:02d}"
                    )
                    map_message = (
                        f"所选剧集组内找不到 {source_label} 对应集，"
                        "请检查剧集组/输出季或分批处理"
                    )

                token = ""
                if not new_name or "/" in new_name or "\\" in new_name or new_name in (".", ".."):
                    item["status"] = "error"
                    item["error"] = "未能生成规范文件名"
                    item["preview_token"] = ""
                elif map_message:
                    item["new_name"] = new_name
                    item["new_path"] = str(Path(_as_text(item["path"])).with_name(new_name))
                    item["status"] = "error"
                    item["error"] = map_message
                    item["preview_token"] = ""
                    item["warnings"].append(map_message)
                else:
                    item["new_name"] = new_name
                    item["new_path"] = str(Path(_as_text(item["path"])).with_name(new_name))
                    if new_name == _as_text(item.get("old_name")):
                        item["status"] = "same"
                    else:
                        item["status"] = "ready"
                    token = self._issue_preview_token(item, rec)
                    item["preview_token"] = token

                _annotate_field_comparisons(item, raw_prov)
                if not map_message:
                    diff = batch_mod.diff_batch_item(base, baseline_item)
                    item["batch_differences"] = list(diff.get("differences") or [])
                    item["needs_review"] = bool(
                        diff.get("needs_review")
                        and item.get("status") in ("ready", "same")
                    )
                new_items.append(item)

            new_folders: List[Dict[str, Any]] = []
            known = self._queue().local_media() if job.get("_exact") and job.get("folders") else None
            for current_folder in job.get("folders") or []:
                if not isinstance(current_folder, Mapping):
                    continue
                folder_path = Path(_as_text(current_folder.get("path")))
                prefix = str(folder_path).rstrip(os.sep) + os.sep
                child_items = [
                    it
                    for it in new_items
                    if _as_text(it.get("path")).startswith(prefix)
                ]
                folder_item = await self._preview_folder(
                    folder_path, children=child_items, recognized=series_rec, known=known
                )
                folder_item["batch_applied"] = True
                folder_item["warnings"] = []
                new_folders.append(folder_item)

            cache = self._cache()
            for token in old_tokens:
                cache.pop(token, None)
            job["items"] = new_items
            job["folders"] = new_folders
            job["processed"] = len(new_items)
            job["state"] = "done"
            job["batch_analysis"] = analysis
            job["batch_applied"] = {
                "tmdb_id": tmdb_id,
                "season": season,
                "episode_group_id": episode_group_id or None,
                "group_season": group_season if episode_group_id else None,
                "baseline_path": _as_text(baseline_item.get("path")),
                "shared_provenance": dict(shared_prov),
                "shared_recognition": dict(shared_rec),
                "confirmed_group_conflict": bool(
                    analysis.get("group_conflict") and confirm
                ),
                "applied_at": _now_iso(),
            }
            if isinstance(series_rec, dict):
                job["directory_recognition"] = dict(series_rec)
            data = self._job_public(job)
            data["applied"] = True
            data["requires_confirmation"] = False
            return _ok(data)
        except ValueError as exc:
            return _fail(str(exc))
        except Exception as exc:
            logger.exception("VideoNormalizer /batch_apply 失败: %s", exc)
            return _fail("应用电视剧批次基准失败：%s" % exc)

    async def api_preview_job(self, id: str = "") -> Dict[str, Any]:
        """Return the current progress and partial results of a preview job."""
        try:
            job_id = _as_text(id)
            if not job_id:
                return _fail("缺少预览任务 id")
            job = self._jobs().get(job_id)
            if not isinstance(job, dict):
                return _fail("预览任务不存在或已过期，请重新预览")
            return _ok(self._job_public(job))
        except Exception as exc:
            logger.exception("VideoNormalizer /preview_job 失败: %s", exc)
            return _fail("读取预览进度失败：%s" % exc)

    # ------------------------------------------------------------------
    # POST /candidates
    # ------------------------------------------------------------------

    async def api_candidates(self, request: Request) -> Dict[str, Any]:
        try:
            try:
                body = await request.json()
            except Exception:
                return _fail("请求体不是有效的 JSON")
            if not isinstance(body, dict):
                return _fail("请求体必须是 JSON 对象")

            raw_path = body.get("path")
            query = _as_text(body.get("query"))
            if not raw_path and not query:
                return _fail("缺少 path 或 query")

            if raw_path:
                path = self._resolve_allowed(raw_path)
            else:
                path = None

            if not query:
                try:
                    query = _as_text(MetaInfoPath(Path(str(path))).name)
                except Exception:
                    query = ""
            if not query:
                return _fail("无法得到搜索关键词，请传入 query")

            result = await MediaChain().async_search(title=query, mtype=MediaType.TV if body.get("tv_only") else None)
            candidates: Any = []
            if isinstance(result, tuple) and len(result) == 2:
                candidates = result[1]
            elif isinstance(result, list):
                candidates = result

            items: List[Dict[str, Any]] = []
            for candidate in candidates or []:
                if isinstance(candidate, MediaInfo):
                    items.append(_candidate_dict(candidate))

            return _ok({"query": query, "candidates": items})

        except ValueError as exc:
            return _fail(str(exc))
        except Exception as exc:
            logger.exception("VideoNormalizer /candidates 失败: %s", exc)
            return _fail("候选搜索失败：%s" % exc)

    # ------------------------------------------------------------------
    # 历史读写 / 回滚
    # ------------------------------------------------------------------

    def _load_lineages(self) -> List[Dict[str, Any]]:
        raw = self.get_data(LINEAGE_KEY)
        if raw is None:
            return []
        if isinstance(raw, str):
            raw = json.loads(raw)
        if not isinstance(raw, list):
            raise ValueError("改名数据格式异常，已停止操作")
        return [dict(item) for item in raw if isinstance(item, dict)]

    def _save_lineages(self, lineages: List[Dict[str, Any]]) -> None:
        self.save_data(LINEAGE_KEY, lineages)

    def _find_lineage_for_path(self, path: Path) -> Optional[Dict[str, Any]]:
        try:
            key = str(path.resolve())
        except Exception:
            key = str(path)
        matches = [
            lineage
            for lineage in self._load_lineages()
            if _as_text(lineage.get("current_path")) == key
        ]
        if not matches:
            return None
        return dict(max(matches, key=lambda item: _as_text(item.get("updated_at"))))

    def _load_history(self) -> List[Dict[str, Any]]:
        raw = self.get_data(HISTORY_KEY)
        if raw is None:
            return []
        if isinstance(raw, str):
            raw = json.loads(raw)
        if not isinstance(raw, list):
            raise ValueError("改名数据格式异常，已停止操作")
        return [dict(item) for item in raw if isinstance(item, dict)]

    def _save_history(self, records: List[Dict[str, Any]]) -> None:
        self.save_data(HISTORY_KEY, records)
        queue = getattr(self, "_rename_queue", None)
        if queue:
            queue.local_revision += 1
            if queue.history:
                queue.history.invalidate(False)

    async def api_history(self, limit: Optional[int] = None, page: Optional[int] = None,
                          page_size: int = 20, q: str = "") -> Dict[str, Any]:
        try:
            records = self._load_history()
            term = q.strip().casefold()
            if term:
                records = [r for r in records if any(term in str(r.get(k) or "").casefold()
                           for k in ("title", "original_name", "new_name", "original_path", "new_path"))]
            records.sort(key=lambda item: item.get("ts") or "", reverse=True)
            total = len(records)
            if page is not None:
                meta = task_history.bounds(page, page_size, total)
                start = (meta["page"] - 1) * meta["page_size"]
                return _ok(dict(meta, items=records[start:start + meta["page_size"]]))
            if limit is not None:
                try:
                    count = int(limit)
                except (TypeError, ValueError):
                    count = 0
                if count > 0:
                    records = records[:count]
            return _ok({"items": records, "total": total})
        except Exception as exc:
            logger.exception("VideoNormalizer /history 失败: %s", exc)
            return _fail("读取历史失败：%s" % exc)

    # ------------------------------------------------------------------
    # POST /rename
    # ------------------------------------------------------------------

    async def api_rename(self, request: Request) -> Dict[str, Any]:
        try:
            try:
                body = await request.json()
            except Exception:
                return _fail("请求体不是有效的 JSON")
            if not isinstance(body, dict):
                return _fail("请求体必须是 JSON 对象")

            operation_id = _as_text(body.get("operation_id"))
            if len(operation_id) != 32 or any(ch not in "0123456789abcdef" for ch in operation_id):
                operation_id = uuid.uuid4().hex
            raw_path = body.get("path")
            token = _as_text(body.get("preview_token"))
            if not token:
                return _fail("缺少 preview_token，请先预览")
            if not raw_path:
                return _fail("缺少 path")

            self._prune_preview_cache()
            cache = self._cache()
            record = cache.get(token)
            if not isinstance(record, dict):
                return _fail("预览已失效或不存在，请重新预览")
            if time.time() - float(record.get("created_at") or 0) > PREVIEW_TTL_SECONDS:
                cache.pop(token, None)
                return _fail("预览已过期，请重新预览")
            is_folder = bool(record.get("is_folder"))

            try:
                current = self._resolve_allowed(raw_path)
            except ValueError as exc:
                return _fail(str(exc))

            try:
                recorded_path = Path(record.get("path") or "").resolve()
            except Exception:
                recorded_path = None
            if recorded_path is None or current != recorded_path:
                return _fail("路径与预览记录不一致，请重新预览")

            old_name = current.name
            if old_name != record.get("old_name"):
                return _fail("名称已发生变化，与预览记录不一致，请重新预览")

            manual_name = "new_name" in body and body.get("new_name") is not None
            if manual_name:
                raw_new_name = body.get("new_name")
                if not isinstance(raw_new_name, str):
                    return _fail("手动新名称必须是字符串")
                new_name = raw_new_name.strip()
                if not new_name or "/" in new_name or "\\" in new_name or "\x00" in new_name or new_name in (".", ".."):
                    return _fail("手动新文件夹名非法" if is_folder else "手动新文件名非法")
                if not is_folder and current.suffix and not new_name.lower().endswith(current.suffix.lower()):
                    return _fail("手动新文件名必须保留原扩展名：%s" % current.suffix)
            else:
                new_name = _as_text(record.get("new_name"))
                if not new_name or "/" in new_name or "\\" in new_name or new_name in (".", ".."):
                    return _fail("预览记录中的新文件夹名非法" if is_folder else "预览记录中的新文件名非法")

            category = record.get("extra_dir")
            try:
                if category:
                    # Only the internal task plan can supply a destination.
                    if is_folder or new_name != old_name or task_mod.extras.classify(current) != category:
                        return _fail("附加内容类型或名称已变化")
                    new_target = task_mod.extras.destination(dict(move_into=category, target=new_name), current)
                    if self._resolve_allowed(str(new_target)) != new_target or new_target.parent.is_symlink():
                        return _fail("分类目录不能是链接")
                else:
                    new_target = self._resolve_allowed(str(current.with_name(new_name)))
            except ValueError as exc:
                return _fail(str(exc))
            if not category and new_target.parent != current.parent:
                return _fail("只允许在同一目录内改名")
            if new_target.name != new_name:
                return _fail("新名称非法")

            if not current.exists():
                return _fail(("源目录不存在：%s" if is_folder else "源文件不存在：%s") % current)
            if is_folder and not current.is_dir():
                return _fail("源路径不是目录：%s" % current)
            if not is_folder and not current.is_file():
                return _fail("源路径不是普通文件：%s" % current)
            if record.get("identity") and task_mod.identity(current) != record["identity"]:
                return _fail("源文件身份已变化，请重新预览")
            if os.path.lexists(new_target):
                return _fail(("目标目录已存在，拒绝覆盖：%s" if is_folder else "目标文件已存在，拒绝覆盖：%s") % new_target)
            if new_target == current:
                return _fail("新名称与旧名称相同，无需改名")

            file_size: Optional[int] = None
            if not is_folder:
                try:
                    file_size = current.stat().st_size
                except OSError:
                    file_size = None

            records = self._load_history()
            history_snapshot = copy.deepcopy(records)
            lineages = self._load_lineages()
            old_record = next((r for r in records if r.get("new_path") == str(current)
                               and r.get("status") == "completed"), None)
            stamp = task_mod.identity(current)
            if old_record and old_record.get("identity") and old_record["identity"] != stamp:
                return _fail("同名文件已被替换，请核对并清理旧记录")
            try:
                if category:
                    new_target.parent.mkdir(exist_ok=True)
                    task_mod.extras.move_local(current, new_target)
                else:
                    current.rename(new_target)
            except OSError as exc:
                return _fail("重命名失败：%s" % exc)

            now = _now_iso()
            if is_folder:
                old_prefix = str(current).rstrip(os.sep) + os.sep
                new_prefix = str(new_target).rstrip(os.sep) + os.sep

                def _move_path(value: Any) -> Any:
                    text = _as_text(value)
                    if text.startswith(old_prefix):
                        return new_prefix + text[len(old_prefix):]
                    return value

                # 已改名的子文件仍在文件夹内；父目录改名后同步历史与谱系中的当前路径。
                for idx, existing in enumerate(records):
                    if not isinstance(existing, Mapping):
                        continue
                    updated = dict(existing)
                    moved = _move_path(updated.get("new_path"))
                    if moved != updated.get("new_path"):
                        updated["new_path"] = moved
                        records[idx] = updated
                for idx, lineage_value in enumerate(lineages):
                    if not isinstance(lineage_value, Mapping):
                        continue
                    updated_lineage = dict(lineage_value)
                    moved = _move_path(updated_lineage.get("current_path"))
                    if moved != updated_lineage.get("current_path"):
                        updated_lineage["current_path"] = moved
                        lineages[idx] = updated_lineage
                # 尚未确认的子文件 token 还可用：更新其真实路径。
                for other_token, cached in cache.items():
                    if other_token == token or not isinstance(cached, Mapping):
                        continue
                    moved = _move_path(cached.get("path"))
                    if moved != cached.get("path"):
                        cached["path"] = moved
                        cached_new = _move_path(cached.get("new_path"))
                        if cached_new != cached.get("new_path"):
                            cached["new_path"] = cached_new

                if old_record:
                    records.remove(old_record)
                entry_id = old_record["id"] if old_record else uuid.uuid4().hex
                origin = Path(old_record["original_path"]) if old_record else current
                new_record: Dict[str, Any] = {
                    "id": entry_id,
                    "identity": stamp,
                    "operation_id": operation_id,
                    "ts": now,
                    "original_path": str(origin),
                    "new_path": str(new_target),
                    "original_name": origin.name,
                    "old_name": origin.name,
                    "new_name": new_name,
                    "title": record.get("title") or "",
                    "tmdb_id": record.get("tmdb_id"),
                    "media_source": record.get("media_source"),
                    "media_id": record.get("media_id"),
                    "year": record.get("year") or "",
                    "media_type": "文件夹",
                    "size": None,
                    "status": "completed",
                    "undone_at": None,
                    "warnings": [],
                    "kind": "folder",
                    "lineage_id": None,
                    "origin_path": str(origin),
                    "origin_name": origin.name,
                    "origin_directory": str(origin.parent),
                    "lineage_step": 1,
                }
                records.insert(0, new_record)
                try:
                    self._save_history(records)
                    try:
                        self._save_lineages(lineages)
                    except Exception:
                        self._save_history(history_snapshot)
                        raise
                except Exception as exc:
                    try:
                        new_target.rename(current)
                    except Exception:
                        pass
                    logger.exception("VideoNormalizer 写文件夹历史失败，已尝试回退: %s", exc)
                    return _fail("写入历史或文件谱系失败，已尝试回退改名：%s" % exc)

                cache.pop(token, None)
                return _ok(
                    {
                        "id": new_record["id"],
                        "original_path": new_record["original_path"],
                        "new_path": new_record["new_path"],
                        "new_name": new_record["new_name"],
                        "kind": "folder",
                        "lineage_id": None,
                        "origin_path": new_record["origin_path"],
                        "origin_name": new_record["origin_name"],
                        "updated": bool(old_record),
                    }
                )
            matches = [
                i
                for i, lineage in enumerate(lineages)
                if _as_text(lineage.get("current_path")) == str(current)
            ]
            lineage_index: Optional[int] = None
            if matches:
                lineage_index = max(
                    matches,
                    key=lambda i: _as_text(lineages[i].get("updated_at")),
                )
            lineage_created = lineage_index is None
            if lineage_index is not None:
                lineage = dict(lineages[lineage_index])
                lineage["current_path"] = str(new_target)
                lineage["current_name"] = new_name
                lineage["updated_at"] = now
                lineage["rename_count"] = int(lineage.get("rename_count") or 0) + 1
                if bool(record.get("correction_touched")):
                    correction_after = _make_correction(
                        record.get("applied_candidate"),
                        record.get("applied_overrides") or {},
                    )
                    if correction_after:
                        lineage["correction"] = correction_after
                    else:
                        lineage.pop("correction", None)
                elif not lineage.get("correction"):
                    lineage.pop("correction", None)
                lineages[lineage_index] = lineage
            else:
                lineage = {
                    "id": uuid.uuid4().hex,
                    "origin_path": str(current),
                    "origin_name": old_name,
                    "origin_directory": str(current.parent),
                    "current_path": str(new_target),
                    "current_name": new_name,
                    "created_at": now,
                    "updated_at": now,
                    "rename_count": 1,
                }
                correction_after = _make_correction(
                    record.get("applied_candidate"),
                    record.get("applied_overrides") or {},
                )
                if correction_after:
                    lineage["correction"] = correction_after
                lineages.append(lineage)
                lineage_index = len(lineages) - 1

            # 重新规范同一个文件时更新原记录为「最初 A → 最新 C」，不留中间 B 的历史。
            history_index: Optional[int] = None
            if not lineage_created:
                linked_id = _as_text(lineage.get("record_id"))
                if linked_id:
                    for i, item in enumerate(records):
                        if _as_text(item.get("id")) == linked_id:
                            history_index = i
                            break
                if history_index is None:
                    for i, item in enumerate(records):
                        if _as_text(item.get("lineage_id")) == _as_text(lineage.get("id")):
                            history_index = i
                            break

            updated_existing = history_index is not None
            entry_id = (
                _as_text(records[history_index].get("id"))
                if history_index is not None
                else uuid.uuid4().hex
            )
            new_record: Dict[str, Any] = {
                "extra_dir": category,
                "id": entry_id,
                "identity": stamp,
                "operation_id": operation_id,
                "ts": now,
                "original_path": lineage["origin_path"],
                "new_path": str(new_target),
                "original_name": lineage["origin_name"],
                "old_name": lineage["origin_name"],
                "new_name": new_name,
                "title": record.get("title") or "",
                "tmdb_id": record.get("tmdb_id"),
                "media_source": record.get("media_source"),
                "media_id": record.get("media_id"),
                "year": record.get("year") or "",
                "media_type": record.get("media_type") or "",
                "size": file_size,
                "status": "completed",
                "undone_at": None,
                "warnings": list(record.get("warnings") or []),
                "lineage_id": lineage["id"],
                "origin_path": lineage["origin_path"],
                "origin_name": lineage["origin_name"],
                "origin_directory": lineage["origin_directory"],
                "lineage_step": 1,
            }
            if updated_existing:
                records[history_index] = new_record
            else:
                records.insert(0, new_record)
            lineage["record_id"] = entry_id
            lineages[lineage_index] = lineage
            try:
                self._save_history(records)
                try:
                    self._save_lineages(lineages)
                except Exception:
                    self._save_history(history_snapshot)
                    raise
            except Exception as exc:
                try:
                    task_mod.extras.move_local(new_target, current) if category else new_target.rename(current)
                except Exception:
                    pass
                logger.exception("VideoNormalizer 写历史/谱系失败，已尝试回退: %s", exc)
                return _fail("写入历史或文件谱系失败，已尝试回退改名：%s" % exc)

            cache.pop(token, None)
            return _ok(
                {
                    "id": new_record["id"],
                    "original_path": new_record["original_path"],
                    "new_path": new_record["new_path"],
                    "new_name": new_record["new_name"],
                    "lineage_id": new_record["lineage_id"],
                    "origin_path": new_record["origin_path"],
                    "origin_name": new_record["origin_name"],
                    "updated": updated_existing,
                }
            )
        except Exception as exc:
            logger.exception("VideoNormalizer /rename 失败: %s", exc)
            return _fail("改名失败：%s" % exc)

    # ------------------------------------------------------------------
    # POST /rollback
    # ------------------------------------------------------------------

    async def api_rollback(self, request: Request) -> Dict[str, Any]:
        try:
            try:
                body = await request.json()
            except Exception:
                return _fail("请求体不是有效的 JSON")
            if not isinstance(body, dict):
                return _fail("请求体必须是 JSON 对象")

            record_id = _as_text(body.get("id"))
            if not record_id:
                return _fail("缺少记录 id")

            records = self._load_history()
            index: Optional[int] = None
            for i, record in enumerate(records):
                if _as_text(record.get("id")) == record_id:
                    index = i
                    break
            if index is None:
                return _fail("找不到对应的历史记录：%s" % record_id)

            record = dict(records[index])
            if body.get("operation_id") and record.get("operation_id") != body["operation_id"]:
                return _fail("记录已更新，请刷新后核对改名批次")
            if record.get("status") != "completed":
                return _fail("该记录当前状态不可回滚（可能已回滚）")
            is_folder_record = _as_text(record.get("kind")) == "folder"

            try:
                new_path = self._resolve_allowed(record.get("new_path"))
                if str(new_path) != record["new_path"] or (record.get("identity") and task_mod.identity(new_path) != record["identity"]):
                    return _fail("目标已被替换，无法恢复")
                original_path = task_mod.extras.destination(
                    dict(move_back=record.get("extra_dir"), target=Path(record["original_path"]).name), new_path)
            except ValueError as exc:
                return _fail(str(exc))

            if is_folder_record:
                if os.path.lexists(original_path):
                    return _fail("原始目录已存在，无法回滚：%s" % original_path)
                if not new_path.exists():
                    return _fail("改名后的目录不存在，无法回滚：%s" % new_path)
                if not new_path.is_dir():
                    return _fail("改名后的路径不是目录：%s" % new_path)
                try:
                    new_path.rename(original_path)
                except OSError as exc:
                    return _fail("回滚失败：%s" % exc)

                history_before = [dict(item) for item in records]
                lineages = self._load_lineages()
                new_prefix = str(new_path).rstrip(os.sep) + os.sep
                old_prefix = str(original_path).rstrip(os.sep) + os.sep

                def _restore_path(value: Any) -> Any:
                    text = _as_text(value)
                    if text.startswith(new_prefix):
                        return old_prefix + text[len(new_prefix):]
                    return value

                for idx, existing in enumerate(records):
                    if not isinstance(existing, Mapping):
                        continue
                    updated = dict(existing)
                    moved = _restore_path(updated.get("new_path"))
                    if moved != updated.get("new_path"):
                        updated["new_path"] = moved
                        records[idx] = updated
                for idx, lineage_value in enumerate(lineages):
                    if not isinstance(lineage_value, Mapping):
                        continue
                    updated_lineage = dict(lineage_value)
                    moved = _restore_path(updated_lineage.get("current_path"))
                    if moved != updated_lineage.get("current_path"):
                        updated_lineage["current_path"] = moved
                        lineages[idx] = updated_lineage

                record["status"] = "undone"
                record["undone_at"] = _now_iso()
                records.pop(index)
                try:
                    self._save_history(records)
                    try:
                        self._save_lineages(lineages)
                    except Exception:
                        try:
                            self._save_history(history_before)
                        except Exception:
                            logger.exception("VideoNormalizer 回滚恢复历史失败")
                        raise
                except Exception as exc:
                    try:
                        original_path.rename(new_path)
                    except Exception:
                        pass
                    logger.exception("VideoNormalizer 文件夹回滚写历史失败: %s", exc)
                    return _fail("回滚后写历史或谱系失败，已尝试恢复：%s" % exc)
                return _ok(record)

            if os.path.lexists(original_path):
                return _fail("原始路径已存在，无法回滚：%s" % original_path)
            if not new_path.exists():
                return _fail("改名后的文件不存在，无法回滚：%s" % new_path)
            if not new_path.is_file():
                return _fail("改名后的路径不是普通文件：%s" % new_path)
            expected_original_name = _as_text(
                record.get("original_name") or record.get("old_name")
            )
            if expected_original_name and original_path.name != expected_original_name:
                return _fail("历史记录中的原始文件名不一致")
            expected_new_name = _as_text(record.get("new_name"))
            if expected_new_name and new_path.name != expected_new_name:
                return _fail("历史记录中的新文件名不一致")
            if not original_path.parent.exists():
                return _fail("原始目录不存在（可能已被重命名）；请先回滚父文件夹")

            try:
                task_mod.extras.move_local(new_path, original_path) if record.get("extra_dir") else new_path.rename(original_path)
            except OSError as exc:
                return _fail("回滚失败：%s" % exc)

            history_before = [dict(item) for item in records]
            lineages = self._load_lineages()
            lineage_index: Optional[int] = None
            lineage_id = _as_text(record.get("lineage_id"))
            if lineage_id:
                for i, lineage in enumerate(lineages):
                    if _as_text(lineage.get("id")) == lineage_id:
                        lineage_index = i
                        break
            if lineage_index is None:
                for i, lineage in enumerate(lineages):
                    if _as_text(lineage.get("current_path")) == str(new_path):
                        lineage_index = i
                        break
            if lineage_index is not None:
                lineages.pop(lineage_index)

            record["status"] = "undone"
            record["undone_at"] = _now_iso()
            records.pop(index)
            try:
                self._save_history(records)
                try:
                    self._save_lineages(lineages)
                except Exception:
                    try:
                        self._save_history(history_before)
                    except Exception:
                        logger.exception("VideoNormalizer 回滚恢复历史失败")
                    raise
            except Exception as exc:
                try:
                    task_mod.extras.move_local(original_path, new_path) if record.get("extra_dir") else original_path.rename(new_path)
                except Exception:
                    pass
                logger.exception("VideoNormalizer 回滚写历史/谱系失败，已尝试恢复: %s", exc)
                return _fail("回滚后写历史或谱系失败，已尝试恢复：%s" % exc)

            return _ok(record)
        except Exception as exc:
            logger.exception("VideoNormalizer /rollback 失败: %s", exc)
            return _fail("回滚失败：%s" % exc)
