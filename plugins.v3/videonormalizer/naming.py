"""VideoNormalizer 规范命名的纯函数实现。

本模块只依赖 Python 标准库，不 import MoviePilot、ffprobe 或插件内其它模块，
因此可以独立做单元测试，也可以在预览接口里反复调用。

输入契约（均允许 dict / 带同名属性的对象）
------------------------------------------------
media::
    识别结果（MediaInfo / MediaInfo 的 dict 快照），至少可包含：
    ``title``、``original_title``、``en_title``、``original_language``、
    ``year``、``season``、``episode``（或 ``season_episode``）。
    可选别名：``originalLanguage``、``season_number``、``episode_number``。

probe::
    ``probe.probe_media()`` / ``probe.parse_ffprobe()`` 的结果，推荐键：
    ``video_format``、``video_codec``、``video_bit``、``effects``（list[str]）、
    ``fps``（int）、``audio_codec``、``audio_channels``、``atmos``（bool）、
    ``audio_count``（int）、``audio_tracks``（list[dict]）、``ok``、``error``。
    同时兼容历史 camelCase 键（videoFormat/videoCodec/videoBit/audioCodec...）。

provenance::
    ``provenance.parse_provenance()`` 的结果，推荐键：
    ``edition``、``web_source``、``resource_type``、``remux``（bool）、
    ``revision``、``release_group``。缺失值用 None。
    同样兼容 webSource/resourceType/releaseGroup 等别名。

file_ext::
    带点的扩展名，如 ``.strm`` / ``.mkv``；不经过 clean，统一小写后拼在末尾。

返回结构
--------
- :func:`clean_segment` -> ``str``
- :func:`pick_titles` -> ``dict``，稳定键：``main`` / ``second`` /
  ``second_raw`` / ``original_language`` / ``zh_original`` /
  ``main_source_field`` / ``second_source_field``
- :func:`build_filename` -> ``str``，只有文件名，不含目录
- :func:`build_fields` -> ``list[dict]``，每项固定有
  ``key`` / ``label`` / ``value`` / ``source``；始终按标准顺序列出全部字段，
  未出现在最终文件名里的字段 ``value`` / ``source`` 为空字符串。
  ``source`` 取值：``TMDB`` / ``ffprobe`` / ``原文件名`` / ``默认值``。
- :func:`build_preview` -> ``{"filename": str, "fields": list[dict], "warnings": list[str]}``
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Mapping, Sequence
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from fractions import Fraction
from pathlib import PurePosixPath
import re
from typing import Any

__all__ = [
    "clean_segment",
    "pick_titles",
    "format_episode",
    "format_fps",
    "build_filename",
    "build_fields",
    "build_preview",
]

# 与 docs/SPEC.md 保持一致：只把这些标点当作分隔符；连字符 - 和撇号保留。
_CLEAN_PUNCTUATION = "：:！!？?，,、；;。.·•…—–（）()【】[]{}「」『』“”‘’\"《》〈〉"

SOURCE_TMDB = "TMDB"
SOURCE_FFPROBE = "ffprobe"
SOURCE_FILENAME = "原文件名"
SOURCE_DEFAULT = "默认值"

# 字段明细的固定顺序与中文标签。即使用户预览的影片没有某个字段，
# 界面也应保留这一行并留空，方便对照 ffprobe / 原文件名候选值。
STANDARD_FIELDS: tuple[tuple[str, str], ...] = (
    ("main_title", "主标题"),
    ("second_title", "第二标题"),
    ("year", "年份"),
    ("edition", "剪辑版本"),
    ("episode", "季集"),
    ("resolution", "分辨率"),
    ("platform", "平台"),
    ("source", "来源"),
    ("remux", "REMUX"),
    ("video_codec", "视频编码"),
    ("video_bit", "位深"),
    ("effect", "HDR 特效"),
    ("fps", "帧率"),
    ("audio_codec", "音频编码"),
    ("audio_channels", "声道"),
    ("atmos", "Atmos"),
    ("audio_count", "音轨数"),
    ("revision", "发布修订"),
    ("release_group", "制作组"),
    ("file_ext", "扩展名"),
)

_TRUE_WORDS = {"1", "true", "yes", "y", "on", "atmos", "remux"}


# ---------------------------------------------------------------------------
# 小工具：dict / 对象统一取值


def _has_value(value: Any) -> bool:
    if value is None:
        return False
    if isinstance(value, str):
        return bool(value.strip())
    if isinstance(value, (list, tuple, set, dict)):
        return len(value) > 0
    return True


def _first(obj: Any, *names: str, default: Any = None) -> Any:
    """按顺序从 mapping 或对象里取第一个非空字段，兼容 snake_case / camelCase。"""
    if obj is None:
        return default
    if isinstance(obj, Mapping):
        for name in names:
            if name in obj and _has_value(obj[name]):
                return obj[name]
        return default
    for name in names:
        value = getattr(obj, name, None)
        if _has_value(value):
            return value
    return default


def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()
    return str(value).strip()


def _to_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value) if value.is_integer() else None
    s = str(value).strip()
    if re.fullmatch(r"[+-]?\d+", s):
        return int(s)
    return None


def _as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value != 0
    if isinstance(value, str):
        return value.strip().lower() in _TRUE_WORDS
    return bool(value)


# ---------------------------------------------------------------------------
# 公开纯函数


def clean_segment(value: Any) -> str:
    """把标题/技术字段清洗为点分隔的单段文件名。

    规则（docs/SPEC.md）：
    1. 把 ``：:！!？?，,、；;。.·•…—–（）()【】[]{}「」『』“”‘’"《》〈〉``
       逐个替换为空格；
    2. 用 ``str.split()`` 切词，过滤空串；
    3. 用 ``"."`` 连接。

    ``-``、撇号、``+``（如 ``HDR10+``）保留；``DTS-HD MA 2.0`` -> ``DTS-HD.MA.2.0``。
    None / 空串返回 ``""``。
    """
    if value is None:
        return ""
    text = value if isinstance(value, str) else str(value)
    for ch in _CLEAN_PUNCTUATION:
        text = text.replace(ch, " ")
    return ".".join(text.split())


def _dedupe_dot_tokens(text: str) -> str:
    """清理后用点切 token 去重（大小写不敏感，保留首次出现的写法与顺序）。"""
    seen: set[str] = set()
    out: list[str] = []
    for token in text.split("."):
        if not token:
            continue
        key = token.casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(token)
    return ".".join(out)


def _same_title(a: str, b: str) -> bool:
    """清洗后大小写不敏感比较，用于第二标题与主标题去重。"""
    return bool(clean_segment(a)) and clean_segment(a).casefold() == clean_segment(b).casefold()


def pick_titles(media: Any) -> dict[str, Any]:
    """按「原语种是否中文」选择主标题与第二标题。

    规则：
    - ``lang = (original_language or '').lower()``
    - ``zh_original = lang.startswith('zh') or lang == 'cn'``
    - 中文作品优先用原名作为主标题，其他作品优先用本地化标题。
    - 第二标题统一使用英文名，英语作品缺少英文名时使用原名。
    - 第二标题为空，或与主标题相同（清洗后不区分大小写），则 ``second`` 为 ``""``。

    返回 dict 的稳定键：
        main / second / second_raw / original_language / zh_original /
        main_source_field / second_source_field
    其中 ``second`` 是「已判定是否需要输出」的最终值（不需要输出为 ""），
    ``second_raw`` 保持原始候选值，便于界面解释为何跳过。
    """
    lang_raw = _text(
        _first(media, "original_language", "originalLanguage", "language")
    )
    lang = lang_raw.lower().replace("_", "-")
    zh_original = lang.startswith("zh") or lang == "cn"

    title = _text(_first(media, "title", "name", "cn_title"))
    original_title = _text(_first(media, "original_title", "originalTitle"))
    en_title = _text(_first(media, "en_title", "enTitle", "english_title"))

    if zh_original and original_title:
        main = original_title
        main_field = "original_title"
    elif title:
        main = title
        main_field = "title"
    else:
        # 识别结果不完整时的温和回退，不改变正常分支。
        main = original_title or en_title or ""
        main_field = "original_title" if original_title else ("en_title" if en_title else "")

    second_raw = en_title
    second_field = "en_title"
    if not second_raw and lang.split("-")[0] == "en":
        second_raw = original_title
        second_field = "original_title"
    # MP 有时将原名回填到英文名字段，避免再次拼入中日韩文字。
    second = second_raw
    if re.search(r"[ぁ-ヿ㐀-鿿가-힣]", second) or _same_title(second, main):
        second = ""
    if not second:
        second_field = ""

    return {
        "main": main,
        "second": second,
        "second_raw": second_raw,
        "original_language": lang,
        "zh_original": zh_original,
        "main_source_field": main_field,
        "second_source_field": second_field,
    }


def format_episode(season: Any, episode: Any) -> str:
    """生成 ``S01E01`` 或 ``S01E01-E02``；无法解析时返回 ""。

    season / episode 支持 int 或纯数字字符串；episode 还支持 ``"1-2"`` 的区间写法
    或 ``[1, 2]`` 的列表（多集取首尾）。
    """
    season_int = _to_int(season)
    if season_int is None or episode is None:
        return ""

    nums: list[int] = []
    if isinstance(episode, (list, tuple)):
        for item in episode:
            n = _to_int(item)
            if n is not None:
                nums.append(n)
    else:
        s = str(episode).strip()
        match = re.fullmatch(r"[Ee]?(\d+)\s*(?:[-~–—]\s*[Ee]?(\d+))?", s)
        if match:
            nums = [int(match.group(1))]
            if match.group(2) is not None:
                nums.append(int(match.group(2)))

    if not nums:
        return ""
    if len(nums) == 1:
        return f"S{season_int:02d}E{nums[0]:02d}"
    return f"S{season_int:02d}E{nums[0]:02d}-E{nums[-1]:02d}"


def _is_movie_media(media: Any) -> bool:
    raw = _first(media, "type", "media_type")
    if raw is None:
        return False
    value = getattr(raw, "value", raw)
    return _text(value).lower() in {"电影", "movie", "movies", "film"}


def _episode_marker(media: Any) -> str:
    """从 media 取季集并格式化为 SxxEyy；电影永远不输出季集。"""
    if _is_movie_media(media):
        return ""
    pre = _text(_first(media, "season_episode", "seasonEpisode"))
    if pre:
        match = re.fullmatch(r"[Ss](\d+)\s*[Ee]\s*(\d+)(?:\s*[-~]\s*[Ee]?(\d+))?", pre)
        if match:
            first = f"S{int(match.group(1)):02d}E{int(match.group(2)):02d}"
            if match.group(3) is not None:
                return f"{first}-E{int(match.group(3)):02d}"
            return first
        if pre.strip():
            return pre.strip()

    season = _first(media, "season", "season_number", "seasonNumber")
    episode = _first(media, "episode", "episode_number", "episodeNumber")
    return format_episode(season, episode)


def format_fps(value: Any) -> str:
    """ffprobe 帧率 -> ``24fps``。

    支持 int/float、``"23.976"``、``"24000/1001"`` 或已带 ``fps`` 后缀的字符串；
    按四舍五入取整（23.976 -> 24fps）。失效/0 返回 ""。
    """
    if value is None or isinstance(value, bool):
        return ""
    number: float | None = None
    if isinstance(value, (int, float)):
        number = float(value)
    elif isinstance(value, str):
        s = value.strip()
        if not s:
            return ""
        if s.lower().endswith("fps"):
            s = s[:-3].strip()
        try:
            if "/" in s:
                number = float(Fraction(s))
            else:
                number = float(s)
        except (ValueError, ZeroDivisionError):
            match = re.search(r"\d+(?:\.\d+)?", s)
            if not match:
                return ""
            number = float(match.group(0))
    if number is None or number <= 0:
        return ""
    try:
        rounded = int(
            Decimal(str(number)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        )
    except InvalidOperation:
        return ""
    return f"{rounded}fps" if rounded > 0 else ""


# ---------------------------------------------------------------------------
# 规范化输入视图


def _normalise_effects(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, (list, tuple, set)):
        return " ".join(_text(item) for item in value if _text(item))
    return _text(value)


def _audio_count_from(probe: Any) -> int | None:
    raw = _first(probe, "audio_count", "audioCount", "audio_stream_count")
    count = _to_int(raw)
    if count is not None:
        return count

    tracks = _first(probe, "audio_tracks", "audioTracks")
    if isinstance(tracks, Sequence) and not isinstance(tracks, (str, bytes)):
        return len(tracks)

    streams = _first(probe, "streams")
    if isinstance(streams, Sequence) and not isinstance(streams, (str, bytes)):
        return sum(
            1
            for item in streams
            if isinstance(item, Mapping) and item.get("codec_type") == "audio"
        )
    return None


def _probe_view(probe: Any) -> dict[str, Any]:
    """把 probe 结果归一为内部使用的字段名（兼容 snake_case 与 camelCase）。"""
    p = probe if probe is not None else {}
    channels_raw = _first(
        p, "audio_channels", "audioChannels", "channels", "channel_layout", "channelLayout"
    )
    if isinstance(channels_raw, (int, float)) and not isinstance(channels_raw, bool):
        channels_value = _text(int(channels_raw))
        # ffprobe channels 个数 -> 常见声道布局
        channels_value = {1: "1.0", 2: "2.0", 6: "5.1", 8: "7.1"}.get(
            int(channels_raw), channels_value
        )
    else:
        channels_value = _text(channels_raw)

    return {
        "video_format": _text(
            _first(p, "video_format", "videoFormat", "resolution", "video_resolution")
        ),
        "video_codec": _text(_first(p, "video_codec", "videoCodec")),
        "video_bit": _text(_first(p, "video_bit", "videoBit", "bit_depth", "bitDepth")),
        "effects": _normalise_effects(_first(p, "effects", "effect", "hdr_effect", "hdrEffect")),
        "fps": _first(p, "fps", "frame_rate", "frameRate", "framerate"),
        "audio_codec": _text(_first(p, "audio_codec", "audioCodec")),
        "audio_channels": channels_value,
        "atmos": _as_bool(_first(p, "atmos", "has_atmos", "hasAtmos")),
        "audio_count": _audio_count_from(p),
    }


def _provenance_view(provenance: Any) -> dict[str, Any]:
    p = provenance if provenance is not None else {}
    resource = clean_segment(
        _text(_first(p, "resource_type", "resourceType", "source_type", "sourceType"))
    )
    remux_raw = _first(p, "remux", "is_remux", "isRemux")
    remux = _as_bool(remux_raw) if remux_raw is not None else False

    # 兼容 handler 把 REMUX 直接塞进 resource_type 的情况：拆出来，避免重复。
    if resource and "remux" in {token.casefold() for token in resource.split(".")}:
        remux = True
        resource = ".".join(
            token for token in resource.split(".") if token.casefold() != "remux"
        )

    return {
        "edition": clean_segment(_text(_first(p, "edition", "edition_name"))),
        "web_source": clean_segment(_text(_first(p, "web_source", "webSource", "platform"))),
        "resource_type": resource,
        "remux": bool(remux),
        "revision": clean_segment(
            _text(_first(p, "revision", "release_revision", "releaseRevision"))
        ),
        "release_group": clean_segment(
            _text(_first(p, "release_group", "releaseGroup", "group"))
        ).lstrip("-"),
    }


def _extension_from_filename(original_filename: Any) -> str:
    if not original_filename:
        return ""
    s = str(original_filename).strip().replace("\\", "/")
    base = s.rsplit("/", 1)[-1]
    suffix = PurePosixPath(base).suffix
    return suffix if suffix not in ("", ".") else ""


def _normalise_ext(file_ext: Any) -> str:
    ext = _text(file_ext)
    if not ext:
        return ""
    if not ext.startswith("."):
        ext = "." + ext
    return ext.lower()


# ---------------------------------------------------------------------------
# 核心组装


def _complete_fields(fields: list[dict[str, str]]) -> list[dict[str, str]]:
    """按标准顺序补全字段行；没有进入最终文件名的字段留空。"""
    by_key = {field["key"]: field for field in fields}
    completed: list[dict[str, str]] = []
    known: set[str] = set()
    for key, label in STANDARD_FIELDS:
        known.add(key)
        existing = by_key.get(key)
        if existing is not None:
            completed.append(existing)
        else:
            completed.append({"key": key, "label": label, "value": "", "source": ""})
    # 防御性保留未来新增、尚未加入 STANDARD_FIELDS 的自定义段。
    completed.extend(field for field in fields if field.get("key") not in known)
    return completed


def _second_segment(title: str) -> str:
    # MP 会将 12.12.The.Day 等开头的数字误读为剧集号。
    return re.sub(r"^(\d{2})\.(?=\d{2}(?:\.|$))", r"\1·", clean_segment(title))


def _compose(
    media: Any,
    probe: Any,
    provenance: Any,
    file_ext: str,
) -> tuple[str, list[dict[str, str]], list[str]]:
    """一次组装出 filename / fields / warnings，保证三者一致。"""
    warnings: list[str] = []
    fields: list[dict[str, str]] = []
    segments: list[str] = []

    def push(key: str, label: str, value: str, source: str) -> None:
        if not value:
            return
        fields.append({"key": key, "label": label, "value": value, "source": source})
        segments.append(value)

    titles = pick_titles(media)
    main = clean_segment(titles["main"])
    second = _second_segment(titles["second"])
    if main:
        push("main_title", "主标题", main, SOURCE_TMDB)
    else:
        warnings.append("缺少主标题：无法从识别结果取得 title / original_title")
    if second and second.casefold() != main.casefold():
        push("second_title", "第二标题", second, SOURCE_TMDB)

    year = _text(_first(media, "year", "release_year", "releaseYear"))
    if year:
        push("year", "年份", year, SOURCE_TMDB)
    else:
        warnings.append("缺少年份：文件名中不会包含年份")

    pv = _provenance_view(provenance)
    if pv["edition"]:
        push("edition", "剪辑版本", pv["edition"], SOURCE_FILENAME)

    episode_marker = _episode_marker(media)
    if episode_marker:
        push("episode", "季集", episode_marker, SOURCE_TMDB)
    elif not _is_movie_media(media):
        season = _first(media, "season", "season_number", "seasonNumber")
        episode = _first(media, "episode", "episode_number", "episodeNumber")
        if season is not None or episode is not None:
            warnings.append("季或集号不完整，未生成 SxxEyy")

    probe_present = probe is not None and (not isinstance(probe, Mapping) or bool(probe))
    pv_probe = _probe_view(probe if probe_present else {})
    if not probe_present:
        warnings.append("缺少 ffprobe 结果：分辨率/编码/音频/帧率等技术参数未提供")
    else:
        ok = _first(probe, "ok")
        if ok is not None and not _as_bool(ok):
            error = _text(_first(probe, "error"))
            warnings.append("ffprobe 探测失败" + (f"：{error}" if error else ""))

    resolution = clean_segment(pv_probe["video_format"])
    if resolution:
        push("resolution", "分辨率", resolution, SOURCE_FFPROBE)
    elif probe_present:
        warnings.append("ffprobe 未提供分辨率 video_format")

    if pv["web_source"]:
        push("platform", "平台", pv["web_source"], SOURCE_FILENAME)

    if pv["resource_type"]:
        push("source", "来源", pv["resource_type"], SOURCE_FILENAME)

    if pv["remux"]:
        push("remux", "REMUX", "REMUX", SOURCE_FILENAME)

    codec = _dedupe_dot_tokens(clean_segment(pv_probe["video_codec"]))
    if codec:
        push("video_codec", "视频编码", codec, SOURCE_FFPROBE)
    elif probe_present:
        warnings.append("ffprobe 未提供视频编码 video_codec")

    video_bit = clean_segment(pv_probe["video_bit"])
    if video_bit and video_bit.casefold() not in codec.casefold():
        push("video_bit", "位深", video_bit, SOURCE_FFPROBE)

    effect = clean_segment(pv_probe["effects"])
    if effect.casefold() == "sdr":
        effect = ""
    if effect:
        push("effect", "HDR 特效", effect, SOURCE_FFPROBE)

    fps_text = format_fps(pv_probe["fps"])
    if fps_text:
        push("fps", "帧率", fps_text, SOURCE_FFPROBE)

    # Keep the probe result intact and use the release label only in generated names.
    audio_codec = clean_segment(pv_probe["audio_codec"])
    if audio_codec.upper() in {"EAC3", "E-AC-3", "E-AC3", "DDP"}:
        audio_codec = "DDP"
    if audio_codec:
        push("audio_codec", "音频编码", audio_codec, SOURCE_FFPROBE)
    elif probe_present:
        warnings.append("ffprobe 未提供主音轨编码 audio_codec")

    channels = clean_segment(pv_probe["audio_channels"])
    if channels and channels.casefold() not in audio_codec.casefold():
        push("audio_channels", "声道", channels, SOURCE_FFPROBE)

    if pv_probe["atmos"] and "atmos" not in audio_codec.casefold():
        push("atmos", "Atmos", "Atmos", SOURCE_FFPROBE)

    audio_count = pv_probe["audio_count"]
    if audio_count is not None and audio_count > 1:
        push("audio_count", "音轨数", f"{audio_count}Audio", SOURCE_FFPROBE)
    elif probe_present and audio_count is None:
        warnings.append("未取得音频流数量，未输出 NAudio")

    if pv["revision"]:
        push("revision", "发布修订", pv["revision"], SOURCE_FILENAME)

    release_group = pv["release_group"] or "NoGroup"
    group_source = SOURCE_FILENAME if pv["release_group"] else SOURCE_DEFAULT
    if not pv["release_group"]:
        warnings.append("原文件名未识别到制作组，已使用 NoGroup")
    fields.append(
        {
            "key": "release_group",
            "label": "制作组",
            "value": release_group,
            "source": group_source,
        }
    )

    ext = _normalise_ext(file_ext)
    if ext:
        fields.append(
            {"key": "file_ext", "label": "扩展名", "value": ext, "source": SOURCE_FILENAME}
        )

    base = ".".join(segments)
    filename = f"{base}-{release_group}{ext}" if base else f"{release_group}{ext}"
    return filename, _complete_fields(fields), warnings


# ---------------------------------------------------------------------------
# 对外入口


def build_folder_name(media: Any) -> str:
    """无子项时的文件夹名回退：``{主标题}[.{第二标题}].{年份}``；缺少主标题返回空串。"""
    if not isinstance(media, Mapping):
        return ""
    titles = pick_titles(media)
    main = clean_segment(titles["main"])
    if not main:
        return ""
    segments = [main]
    second = _second_segment(titles["second"])
    if second and second.casefold() != main.casefold():
        segments.append(second)
    year = clean_segment(_first(media, "year", "release_year", "releaseYear"))
    if year:
        segments.append(year)
    return ".".join(segments)


def build_folder_name_from_file(
    filename: Any, media_type: Any = "", *, cross_season: bool = False
) -> str:
    """从规范文件名生成文件夹名（去掉扩展名）。

    电影/电影文件夹：与规范文件名一致，仅去掉扩展名。
    电视剧：与规范文件名一致但去掉集号；单季保留 ``Sxx``，跨季同时去掉 ``Sxx``。
    """
    text = _text(filename)
    if not text:
        return ""
    stem = PurePosixPath(text).stem or text
    raw_type = getattr(media_type, "value", media_type)
    type_text = _text(raw_type)
    is_tv = "电视剧" in type_text or type_text.upper() in {"TV", "SERIES"}
    if not is_tv:
        return stem
    match = re.search(r"\.S(\d{2,})E\d{2,}(?:-E\d{2,})?", stem)
    if not match:
        return stem
    if cross_season:
        return stem[: match.start()] + stem[match.end() :]
    return stem[: match.start()] + f".S{match.group(1)}" + stem[match.end() :]


def build_folder_name_for_items(
    items: Sequence[Mapping[str, Any]], fallback_media: Any = None
) -> dict[str, Any]:
    """根据内部规范后的媒体项推导文件夹名与类型。

    - 电影：与主电影规范文件名（去扩展名）一致；若含多部不同电影，视为合集，
      ``collection=True`` 且不自动生成名字（由调用方保留原目录名，仅允许手动修改）。
    - 电视剧：与主剧集规范文件名一致去掉集号；单季保留季号，跨季去掉季号。
    """
    usable = [
        it
        for it in (items or [])
        if isinstance(it, Mapping)
        and isinstance(it.get("recognized"), Mapping)
        and _text(it.get("new_name"))
    ]
    result: dict[str, Any] = {
        "name": "",
        "media_type": "",
        "cross_season": False,
        "collection": False,
    }
    if not usable:
        result["name"] = build_folder_name(fallback_media)
        result["media_type"] = _text(
            _first(fallback_media or {}, "type", "media_type")
        )
        return result

    first = usable[0]
    first_rec = first["recognized"]
    type_text = _text(_first(first_rec, "type", "media_type"))
    result["media_type"] = type_text
    if _is_movie_media(first_rec) or type_text == "电影":
        movie_keys: set[str] = set()
        for it in usable:
            rec = it.get("recognized") or {}
            if not (_is_movie_media(rec) or _text(rec.get("type")) == "电影"):
                continue
            key = (
                _text(_first(rec, "tmdb_id", "media_id"))
                or _text(_first(rec, "title", "original_title"))
                or _text(it.get("old_name"))
            )
            if key:
                movie_keys.add(key)
        result["media_type"] = "电影"
        if len(movie_keys) > 1:
            result["collection"] = True
            return result
        result["name"] = build_folder_name_from_file(first.get("new_name"), "电影")
        return result

    seasons: set[int] = set()
    for it in usable:
        rec = it.get("recognized") or {}
        season = _to_int(_first(rec, "season", "season_number", "seasonNumber"))
        if season is not None:
            seasons.add(season)
    cross_season = len(seasons) > 1
    result["cross_season"] = cross_season
    result["media_type"] = type_text or "电视剧"
    # Vote on whole names after removing episode-specific parts. Never synthesize
    # a combination of independent field winners. Ties follow preview order.
    candidates = Counter(
        build_folder_name_from_file(it["new_name"], "电视剧", cross_season=cross_season)
        for it in usable if it.get("status") != "error"
    )
    result["name"] = candidates.most_common(1)[0][0] if candidates else ""
    return result


def build_filename(media: Any, probe: Any = None, provenance: Any = None, file_ext: str = "") -> str:
    """生成规范文件名（仅文件名，不含目录）。

    顺序见 docs/SPEC.md::

        {主标题}[.{第二标题}].{年份}[.{剪辑版本}][.{SxxEyy}].{分辨率}[.{平台}].{来源}
        [.{REMUX}].{视频编码}[.{位深}][.{HDR 特效}][.{FPS}fps].{音频编码}[.{声道}]
        [.{Atmos}][.{N}Audio][.{发布修订}]-{制作组}{fileExt}

    - 可选段为空时自动省略，不会留下连续点或悬空的 ``-``。
    - 制作组缺失时默认 ``NoGroup``。
    - ``videoCodec`` 内部重复 token 去重；``videoBit`` 已在 ``videoCodec`` 中出现时
      不再重复；``audioChannels`` / Atmos 已在 ``audioCodec`` 中出现时也不重复。
    - 音轨数只有 N>1 才输出 ``{N}Audio``。
    - ``fileExt`` 不经过 :func:`clean_segment`，原样保留。
    """
    filename, _, _ = _compose(media, probe, provenance, file_ext)
    return filename


def build_fields(
    media: Any,
    probe: Any = None,
    provenance: Any = None,
    original_filename: Any = None,
) -> list[dict[str, str]]:
    """返回全部字段行（固定顺序）及其来源，用于预览表。

    每项固定为 ``{"key", "label", "value", "source"}``：

    - ``key``：稳定的英文键，如 ``main_title`` / ``video_codec`` / ``release_group``；
    - ``label``：中文界面标签；
    - ``value``：实际拼进文件名的文本（已 clean）；该字段未出现在最终文件名里时为空字符串；
    - ``source``：``TMDB`` / ``ffprobe`` / ``原文件名`` / ``默认值``。
      缺失制作组时默认值 ``NoGroup`` 的 source 为 ``默认值``；value 为空的行 source 也为空字符串。

    ``STANDARD_FIELDS`` 中每个字段始终占一行；顺序与标准文件名的段顺序一致。
    扩展名从 ``original_filename`` 推导（不传则扩展名行留空）。
    不做 I/O，不抛异常（缺字段时由 build_preview 的 warnings 提示）。
    """
    ext = _extension_from_filename(original_filename)
    _, fields, _ = _compose(media, probe, provenance, ext)
    return fields


def build_preview(
    media: Any,
    probe: Any = None,
    provenance: Any = None,
    original_filename: Any = None,
    *,
    file_ext: Any = None,
) -> dict[str, Any]:
    """组装给前端的预览结果：``{"filename": str, "fields": list, "warnings": list}``。

    ``file_ext`` 默认从 ``original_filename`` 的扩展名取得；也可显式传入
    （带不带点均可，会被规范成 ``.strm`` 这种形式）。不修改任何输入。
    warnings 是可展示的中文提示，不阻止预览；有它们时界面应标黄提示用户确认。
    """
    ext = _normalise_ext(file_ext) if file_ext is not None else _extension_from_filename(original_filename)
    filename, fields, warnings = _compose(media, probe, provenance, ext)
    return {"filename": filename, "fields": fields, "warnings": warnings}
