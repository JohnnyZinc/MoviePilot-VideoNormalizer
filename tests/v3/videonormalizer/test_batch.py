"""电视剧批次辅助函数单元测试（纯逻辑，不依赖 MoviePilot）。"""

from __future__ import annotations

from pathlib import Path
import sys

_ROOT = Path(__file__).resolve().parents[3]
_PLUGIN_DIR = _ROOT / "plugins.v3" / "videonormalizer"
if str(_PLUGIN_DIR) not in sys.path:
    sys.path.insert(0, str(_PLUGIN_DIR))

import batch  # noqa: E402


def _raw_special_group():
    """模拟《庆余年 特别版》order=1：原始 TMDB S00E01..03，同属一个逻辑季。"""
    return {
        "order": 1,
        "name": "第一季 特别版",
        "episodes": [
            {"order": 0, "season_number": 0, "episode_number": 1, "name": "e1"},
            {"order": 1, "season_number": 0, "episode_number": 2, "name": "e2"},
            {"order": 2, "season_number": 0, "episode_number": 3, "name": "e3"},
        ],
    }


def _raw_merged_group():
    """同 order 的两条原始单集应合并成一个逻辑集号。"""
    return {
        "order": 2,
        "name": "第二季",
        "episodes": [
            {"order": 0, "season_number": 2, "episode_number": 1, "name": "a"},
            {"order": 0, "season_number": 2, "episode_number": 2, "name": "b"},
            {"order": 1, "season_number": 2, "episode_number": 3, "name": "c"},
        ],
    }


def test_source_episode_from_recognized_or_meta():
    item = {"recognized": {"season": 0, "episode": 4}}
    assert batch.source_episode(item) == (0, 4)
    item = {"recognized": None, "meta": {"begin_season": 1, "begin_episode": 2}}
    assert batch.source_episode(item) == (1, 2)
    item = {"recognized": None, "meta": {"season_episode": "S01 E05"}}
    assert batch.source_episode(item) == (1, 5)


def test_group_episode_map_merges_same_order_and_renumbers():
    info = batch.group_episode_map(_raw_merged_group())
    assert info["episode_count"] == 2
    assert info["episode_numbers"] == [1, 2]
    assert info["mapping"][(2, 1)] == 1
    assert info["mapping"][(2, 2)] == 1
    assert info["mapping"][(2, 3)] == 2


def test_special_group_select_and_map_s01_to_s00():
    raw = [_raw_special_group(), _raw_merged_group()]
    assert batch.default_output_season(raw[0]) == 0
    assert batch.default_output_season(raw[1]) == 2
    selected = batch.select_group_season(raw, 1, 0)
    assert selected is raw[0]
    ep, error = batch.map_episode_to_group(raw[0], 1, 1, 0)
    assert (ep, error) == (1, "")
    ep, error = batch.map_episode_to_group(raw[0], 1, 3, 0)
    assert (ep, error) == (3, "")
    # 指定组内季缺失/找不到时应返回 None 或明确错误
    assert batch.select_group_season(raw, 9, 0) is None
    assert batch.map_episode_to_group(raw[0], 1, 99, 0) == (
        None,
        "no_matching_group_episode",
    )
    assert batch.map_episode_to_group(raw[0], 1, None, 0) == (
        None,
        "source_episode_missing",
    )


def test_analyze_batch_detects_cross_season_group_conflict():
    items = [
        {
            "recognized": {"season": 1, "episode": 1},
            "provenance": {"release_group": "CMCT"},
        },
        {
            "recognized": {"season": 1, "episode": 2},
            "provenance": {"release_group": "CMCT"},
        },
        {
            "recognized": {"season": 2, "episode": 1},
            "provenance": {"release_group": "OTHER"},
        },
    ]
    result = batch.analyze_batch(items)
    assert result["group_conflict"] is True
    assert result["cross_season_group_conflict"] is True
    assert result["release_groups"] == ["CMCT", "OTHER"]
    assert "跨季且制作组不同" in result["message"]
    rows = {row["season"]: row for row in result["seasons"]}
    assert rows[1]["count"] == 2
    assert rows[2]["release_groups"] == ["OTHER"]

    same = [dict(item, provenance={"release_group": "CMCT"}) for item in items]
    assert batch.analyze_batch(same)["group_conflict"] is False


def test_diff_batch_item_flags_revision_and_ffprobe_but_not_shared_info_review():
    base_probe = {
        "ok": True,
        "video_format": "1080p",
        "video_codec": "H265",
        "video_bit": "10bit",
        "effects": [],
        "fps": 24,
        "audio_codec": "AC3",
        "audio_channels": "5.1",
        "atmos": False,
        "audio_count": 3,
    }
    baseline = {
        "provenance": {
            "edition": "Uncut",
            "web_source": "NF",
            "resource_type": "WEB-DL",
            "remux": False,
            "revision": "",
            "release_group": "CMCT",
        },
        "probe": base_probe,
    }
    item = {
        "provenance": {
            "edition": "Extended",
            "web_source": "NF",
            "resource_type": "WEB-DL",
            "remux": False,
            "revision": "v2",
            "release_group": "CMCT",
        },
        "probe": dict(base_probe, audio_count=1),
    }
    diff = batch.diff_batch_item(item, baseline)
    assert diff["needs_review"] is True
    assert any("剪辑版本" in text and "已按基准统一" in text for text in diff["differences"])
    assert any("发布修订" in text and "保留本集值" in text for text in diff["differences"])
    assert any("音轨数" in text and "保留本集实际值" in text for text in diff["differences"])

    only_shared = {
        "provenance": dict(baseline["provenance"], edition="Extended"),
        "probe": base_probe,
    }
    diff2 = batch.diff_batch_item(only_shared, baseline)
    assert diff2["needs_review"] is False
    assert len(diff2["differences"]) == 1
