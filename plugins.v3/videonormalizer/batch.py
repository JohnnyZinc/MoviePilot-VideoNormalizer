"""电视剧批次处理的纯辅助函数：季集映射、批次分析与差异检测。

不依赖 MoviePilot / ffprobe / 网络，便于单元测试。原始磁盘与 TMDB 调用由
``__init__.py`` 负责，这里只处理已经取回的结构。
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Mapping
import re
from typing import Any, Dict, List, Optional, Tuple

_SEASON_EPISODE_RE = re.compile(r"[Ss](\d+)\s*[Ee]\s*(\d+)")

_SHARED_PROVENANCE_FIELDS = (
    ("edition", "剪辑版本"),
    ("web_source", "平台"),
    ("resource_type", "来源"),
    ("remux", "REMUX"),
    ("release_group", "制作组"),
)

_FFPROBE_FIELDS = (
    "分辨率",
    "视频编码",
    "位深",
    "HDR 特效",
    "帧率",
    "音频编码",
    "声道",
    "Atmos",
    "音轨数",
)


def _text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def _int(value: Any) -> Optional[int]:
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


def _parse_season_episode(text: Any) -> Tuple[Optional[int], Optional[int]]:
    match = _SEASON_EPISODE_RE.search(_text(text))
    if not match:
        return None, None
    return int(match.group(1)), int(match.group(2))


def source_episode(item: Mapping[str, Any]) -> Tuple[Optional[int], Optional[int]]:
    """取该集自身解析出的原季号/原集号（不采用批次共享目标季集）。"""
    rec = item.get("recognized") if isinstance(item.get("recognized"), Mapping) else {}
    season = _int(rec.get("season"))
    episode = _int(rec.get("episode"))
    if season is None or episode is None:
        s, e = _parse_season_episode(rec.get("season_episode"))
        if season is None:
            season = s
        if episode is None:
            episode = e
    meta = item.get("meta") if isinstance(item.get("meta"), Mapping) else {}
    if season is None:
        season = _int(meta.get("begin_season"))
        if season is None:
            season = _int(meta.get("season"))
    if episode is None:
        episode = _int(meta.get("begin_episode"))
        if episode is None:
            episode = _int(meta.get("episode"))
    if season is None or episode is None:
        s, e = _parse_season_episode(meta.get("season_episode"))
        if season is None:
            season = s
        if episode is None:
            episode = e
    return season, episode


def group_episode_map(raw_group: Mapping[str, Any]) -> Dict[str, Any]:
    """按 MoviePilot/TMDB 剧集组规则合并同 order 单集，返回原始元组到逻辑集号映射。"""
    episodes = [
        ep
        for ep in (raw_group.get("episodes") or [])
        if isinstance(ep, Mapping)
    ]
    if not episodes:
        return {"episode_count": 0, "mapping": {}, "episode_numbers": []}
    orders = [_int(ep.get("order")) for ep in episodes]
    if all(value is not None for value in orders):
        buckets: Dict[int, List[Mapping[str, Any]]] = {}
        for ep, order_value in zip(episodes, orders):
            buckets.setdefault(int(order_value), []).append(ep)
        ordered = [buckets[key] for key in sorted(buckets)]
    else:
        ordered = [[ep] for ep in episodes]
    mapping: Dict[Tuple[int, int], int] = {}
    logical_numbers: List[int] = []
    for logical, bucket in enumerate(ordered, start=1):
        logical_numbers.append(logical)
        for ep in bucket:
            season = _int(ep.get("season_number"))
            episode = _int(ep.get("episode_number"))
            if season is not None and episode is not None:
                mapping.setdefault((season, episode), logical)
    return {
        "episode_count": len(ordered),
        "mapping": mapping,
        "episode_numbers": logical_numbers,
    }


def select_group_season(
    raw_groups: Any,
    group_order: Optional[int],
    target_season: Optional[int],
) -> Optional[Mapping[str, Any]]:
    """根据显式 group order 或目标季定位剧集组内的一个季。"""
    groups = [
        group
        for group in (raw_groups or [])
        if isinstance(group, Mapping) and group.get("episodes")
    ]
    if not groups:
        return None
    if group_order is not None:
        wanted = _int(group_order)
        for group in groups:
            if _int(group.get("order")) == wanted:
                return group
        return None
    ts = _int(target_season)
    if ts is not None:
        for group in groups:
            if _int(group.get("order")) == ts:
                return group
        matched = [
            group
            for group in groups
            if any(
                _int(ep.get("season_number")) == ts
                for ep in (group.get("episodes") or [])
                if isinstance(ep, Mapping)
            )
        ]
        if len(matched) == 1:
            return matched[0]
    if len(groups) == 1:
        return groups[0]
    return None


def default_output_season(raw_group: Mapping[str, Any]) -> Optional[int]:
    """剧集组内某季通常对应的 TMDB 原始季号（用于 UI 默认输出季号）。"""
    values = [
        _int(ep.get("season_number"))
        for ep in (raw_group.get("episodes") or [])
        if isinstance(ep, Mapping) and _int(ep.get("season_number")) is not None
    ]
    if values:
        return Counter(values).most_common(1)[0][0]
    return _int(raw_group.get("order"))


def map_episode_to_group(
    raw_group: Mapping[str, Any],
    source_season: Optional[int],
    source_episode: Optional[int],
    target_season: Optional[int],
) -> Tuple[Optional[int], str]:
    """将源文件的季/集映射到剧集组内逻辑集号；失败返回 (None, 原因)。"""
    if source_episode is None:
        return None, "source_episode_missing"
    info = group_episode_map(raw_group)
    mapping: Dict[Tuple[int, int], int] = info["mapping"]
    keys: List[Tuple[int, int]] = []
    if source_season is not None:
        keys.append((source_season, source_episode))
    if target_season is not None:
        keys.append((target_season, source_episode))
    for key in keys:
        if key in mapping:
            return mapping[key], ""
    if source_episode in info["episode_numbers"]:
        return source_episode, ""
    return None, "no_matching_group_episode"


def analyze_batch(base_items: Any) -> Dict[str, Any]:
    """分析一批源文件的季分布与制作组差异，用于跨季提示。"""
    season_rows: Dict[str, Dict[str, Any]] = {}
    all_groups: List[str] = []
    for item in base_items or []:
        if not isinstance(item, Mapping):
            continue
        season, _episode = source_episode(item)
        key = "unknown" if season is None else str(season)
        row = season_rows.get(key)
        if row is None:
            row = {"season": season, "count": 0, "release_groups": []}
            season_rows[key] = row
        row["count"] += 1
        prov = item.get("provenance")
        group = _text(prov.get("release_group")) if isinstance(prov, Mapping) else ""
        if group:
            if group not in row["release_groups"]:
                row["release_groups"].append(group)
            if group not in all_groups:
                all_groups.append(group)
    rows = sorted(
        season_rows.values(),
        key=lambda row: (
            row["season"] is None,
            row["season"] if row["season"] is not None else 0,
        ),
    )
    for row in rows:
        row["release_groups"].sort()
    known_seasons = [row for row in rows if row["season"] is not None]
    group_conflict = len(all_groups) > 1
    cross_conflict = len(known_seasons) > 1 and group_conflict
    message = ""
    if group_conflict:
        parts = []
        for row in rows:
            if not row["release_groups"]:
                continue
            label = "未知季" if row["season"] is None else f"第{row['season']}季"
            parts.append(f"{label} {'/'.join(row['release_groups'])}")
        prefix = "检测到跨季且制作组不同" if cross_conflict else "检测到本批制作组不同"
        message = (
            prefix
            + "："
            + "；".join(parts)
            + "。统一应用基准制作组会覆盖各集原制作组；可以继续统一执行，或改为分批规范。"
        )
    return {
        "season_count": len(known_seasons),
        "seasons": rows,
        "release_groups": sorted(all_groups),
        "group_conflict": group_conflict,
        "cross_season_group_conflict": cross_conflict,
        "message": message,
    }


def probe_signature(probe: Any) -> Optional[Tuple[str, ...]]:
    """只取会影响规范文件名的 ffprobe 字段作为比较签名。"""
    if not isinstance(probe, Mapping) or not probe.get("ok"):
        return None
    effects = probe.get("effects")
    if isinstance(effects, (list, tuple)):
        effect = ".".join(str(item).strip() for item in effects if str(item).strip())
    else:
        effect = _text(effects)
    if not effect:
        effect = _text(probe.get("dynamic_range"))
    audio_count = _int(probe.get("audio_count"))
    return (
        _text(probe.get("video_format")).lower(),
        _text(probe.get("video_codec")).lower(),
        _text(probe.get("video_bit")).lower(),
        effect.lower(),
        _text(probe.get("fps")),
        _text(probe.get("audio_codec")).lower(),
        _text(probe.get("audio_channels")),
        "1" if probe.get("atmos") else "0",
        str(audio_count) if audio_count is not None else "",
    )


def _display_value(key: str, value: Any) -> str:
    if key == "remux":
        return "是" if value else "无"
    text = _text(value)
    return text or "无"


def diff_batch_item(item: Mapping[str, Any], baseline: Mapping[str, Any]) -> Dict[str, Any]:
    """列出某集与基准集的差异；revision / ffprobe 差异需要单独确认。"""
    differences: List[str] = []
    needs_review = False
    item_prov = item.get("provenance") if isinstance(item.get("provenance"), Mapping) else {}
    base_prov = (
        baseline.get("provenance")
        if isinstance(baseline.get("provenance"), Mapping)
        else {}
    )
    for key, label in _SHARED_PROVENANCE_FIELDS:
        if key == "remux":
            a = bool(item_prov.get("remux"))
            b = bool(base_prov.get("remux"))
        else:
            a = _text(item_prov.get(key))
            b = _text(base_prov.get(key))
        if a != b:
            differences.append(
                f"原文件名信息「{label}」：{_display_value(key, a)}，基准集为 {_display_value(key, b)}（已按基准统一）"
            )
    item_revision = _text(item_prov.get("revision"))
    base_revision = _text(base_prov.get("revision"))
    if item_revision != base_revision:
        needs_review = True
        differences.append(
            f"发布修订：{item_revision or '无'}，基准集为 {base_revision or '无'}（保留本集值）"
        )
    sig_item = probe_signature(item.get("probe"))
    sig_base = probe_signature(baseline.get("probe"))
    if sig_item is not None and sig_base is not None:
        for idx, label in enumerate(_FFPROBE_FIELDS):
            a = sig_item[idx] or "无"
            b = sig_base[idx] or "无"
            if a != b:
                needs_review = True
                differences.append(f"ffprobe「{label}」：{a}，基准集为 {b}（保留本集实际值）")
    elif sig_base is not None and sig_item is None:
        needs_review = True
        differences.append("ffprobe 探测失败或缺少结果，无法与基准集比较（保留本集实际值）")
    return {"differences": differences, "needs_review": needs_review}
