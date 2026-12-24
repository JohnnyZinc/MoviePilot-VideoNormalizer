"""v0.5 人工纠错纯逻辑测试（用最小 MoviePilot 桩隔离插件 __init__）。"""

from __future__ import annotations

import importlib.util
import logging
import sys
import types
from pathlib import Path

import pytest

_ROOT = Path(__file__).resolve().parents[3]
_PLUGIN_DIR = _ROOT / "plugins.v3" / "videonormalizer"


def _load_plugin_module():
    """只执行插件模块里的纯 helper，不连接真实 MoviePilot / 文件系统。"""

    def ensure(name: str, **attrs):
        if name in sys.modules:
            mod = sys.modules[name]
        else:
            mod = types.ModuleType(name)
            sys.modules[name] = mod
        for key, value in attrs.items():
            if not hasattr(mod, key):
                setattr(mod, key, value)
        return mod

    ensure("app")
    ensure("app.chain")
    ensure("app.chain.media", MediaChain=type("MediaChain", (), {}))
    ensure("app.schemas")

    class MediaSource:
        THEMOVIEDB = "themoviedb"

    class MediaType:
        MOVIE = "电影"
        TV = "电视剧"

    ensure("app.schemas.types", MediaSource=MediaSource, MediaType=MediaType)
    ensure("app.sdk")

    class MetaInfoPath:
        def __init__(self, path):
            self.path = path

    ensure(
        "app.sdk.media",
        MediaInfo=type("MediaInfo", (), {}),
        MetaInfoPath=MetaInfoPath,
    )
    ensure("app.sdk.plugin", _PluginBase=type("_PluginBase", (), {}))
    ensure("app.sdk.logging", logger=logging.getLogger("videonormalizer-test"))

    pkg_name = "_videonormalizer_v05_test"
    if pkg_name in sys.modules:
        return sys.modules[pkg_name]
    pkg = types.ModuleType(pkg_name)
    pkg.__path__ = [str(_PLUGIN_DIR)]
    sys.modules[pkg_name] = pkg
    spec = importlib.util.spec_from_file_location(
        pkg_name,
        _PLUGIN_DIR / "__init__.py",
        submodule_search_locations=[str(_PLUGIN_DIR)],
    )
    module = importlib.util.module_from_spec(spec)
    sys.modules[pkg_name] = module
    spec.loader.exec_module(module)
    return module


plugin = _load_plugin_module()


def test_candidate_spec_normalises_tmdb_id_and_type():
    spec = plugin._normalise_candidate_spec({"tmdb_id": 226145, "type": "movie"})
    assert spec == {"media_source": "themoviedb", "media_id": "226145", "type": "电影"}
    tv = plugin._normalise_candidate_spec(
        {"media_source": "themoviedb", "media_id": "119100", "type": "tv"}
    )
    assert tv == {"media_source": "themoviedb", "media_id": "119100", "type": "电视剧"}
    assert plugin._normalise_candidate_spec({}) is None
    with pytest.raises(ValueError):
        plugin._normalise_candidate_spec({"media_source": "themoviedb"})


def test_manual_overrides_normalise_and_movie_clears_episode():
    rec = plugin._blank_recognized()
    rec.update(
        {
            "title": "自动标题",
            "original_title": "自动原始标题",
            "year": "2020",
            "type": "电视剧",
            "season": 1,
            "episode": 1,
            "season_episode": "S01E01",
        }
    )
    overrides = plugin._normalise_recognition_overrides(
        {
            "title": " 手动标题 ",
            "original_title": "手动原始标题",
            "en_title": "Manual Title",
            "original_language": "zh",
            "year": 2021,
            "type": "电影",
            "season": "",
            "episode": "",
        }
    )
    assert overrides["title"] == "手动标题"
    assert overrides["year"] == "2021"
    assert overrides["season"] is None
    assert overrides["episode"] is None

    plugin._apply_recognition_overrides(rec, overrides)
    assert rec["title"] == "手动标题"
    assert rec["year"] == "2021"
    assert rec["type"] == "电影"
    assert rec["season"] is None
    assert rec["episode"] is None
    assert rec["season_episode"] == ""


def test_manual_tv_episode_is_recomputed_and_validated():
    rec = plugin._blank_recognized()
    rec.update({"type": "电视剧"})
    overrides = plugin._normalise_recognition_overrides(
        {"season": "1", "episode": "2"}
    )
    plugin._apply_recognition_overrides(rec, overrides)
    assert rec["season_episode"] == "S01E02"

    with pytest.raises(ValueError):
        plugin._normalise_recognition_overrides({"season": "-1"})
    with pytest.raises(ValueError):
        plugin._normalise_recognition_overrides({"type": "未知类型"})
    with pytest.raises(ValueError):
        plugin._normalise_recognition_overrides({"episode": "abc"})


def test_provenance_fields_are_manual_overridable():
    overrides = plugin._normalise_recognition_overrides(
        {
            "edition": "Uncut",
            "platform": "NF",
            "source": "WEB-DL",
            "remux": "是",
            "revision": "PROPER",
            "release_group": "MYGROUP",
        }
    )
    assert overrides == {
        "edition": "Uncut",
        "web_source": "NF",
        "resource_type": "WEB-DL",
        "remux": True,
        "revision": "PROPER",
        "release_group": "MYGROUP",
    }
    provenance = {
        "edition": None,
        "web_source": None,
        "resource_type": None,
        "remux": False,
        "revision": None,
        "release_group": None,
    }
    plugin._apply_provenance_overrides(provenance, overrides)
    assert provenance == {
        "edition": "Uncut",
        "web_source": "NF",
        "resource_type": "WEB-DL",
        "remux": True,
        "revision": "PROPER",
        "release_group": "MYGROUP",
    }
    assert plugin._normalise_recognition_overrides({"remux": "false"})["remux"] is False
    with pytest.raises(ValueError):
        plugin._normalise_recognition_overrides({"remux": "maybe"})


def test_manual_field_sources_only_mark_overridden_nonempty_fields():
    fields = [
        {"key": "main_title", "value": "手动标题", "source": "TMDB"},
        {"key": "year", "value": "2021", "source": "TMDB"},
        {"key": "resolution", "value": "1080p", "source": "ffprobe"},
        {"key": "episode", "value": "", "source": ""},
        {"key": "edition", "value": "Uncut", "source": "原文件名"},
        {"key": "platform", "value": "NF", "source": "原文件名"},
        {"key": "source", "value": "WEB-DL", "source": "原文件名"},
        {"key": "remux", "value": "REMUX", "source": "原文件名"},
        {"key": "revision", "value": "PROPER", "source": "原文件名"},
        {"key": "release_group", "value": "MYGROUP", "source": "原文件名"},
    ]
    plugin._apply_manual_field_sources(
        fields,
        {
            "title": "手动标题",
            "year": "2021",
            "edition": "Uncut",
            "web_source": "NF",
            "resource_type": "WEB-DL",
            "remux": True,
            "revision": "PROPER",
            "release_group": "MYGROUP",
        },
    )
    by_key = {field["key"]: field for field in fields}
    assert by_key["main_title"]["source"] == plugin.MANUAL_SOURCE
    assert by_key["year"]["source"] == plugin.MANUAL_SOURCE
    assert by_key["resolution"]["source"] == "ffprobe"
    assert by_key["episode"]["source"] == ""
    for key in ("edition", "platform", "source", "remux", "revision", "release_group"):
        assert by_key[key]["source"] == plugin.MANUAL_SOURCE


def test_correction_snapshot_is_omitted_when_empty():
    assert plugin._make_correction(None, {}) is None
    candidate = {"media_source": "themoviedb", "media_id": "25676", "type": "电影"}
    assert plugin._make_correction(candidate, {}) == {"candidate": candidate}
    assert plugin._make_correction(None, {"year": "2007"}) == {"overrides": {"year": "2007"}}


def test_filename_candidate_column_keeps_raw_provenance_when_manual_override_exists():
    item = {
        "meta": {"resource_team": "CMCT", "resource_type": "BluRay"},
        "provenance": {
            "edition": "Uncut",
            "web_source": "NF",
            "resource_type": "WEB-DL",
            "remux": True,
            "revision": "PROPER",
            "release_group": "MYGROUP",
        },
        "ext": ".strm",
    }
    raw = {
        "edition": None,
        "web_source": None,
        "resource_type": "BluRay",
        "remux": False,
        "revision": None,
        "release_group": "CMCT",
    }
    values = plugin._filename_comparison_values(item, raw)
    assert values["edition"] == ""
    assert values["platform"] == ""
    assert values["source"] == "BluRay"
    assert values["remux"] == ""
    assert values["revision"] == ""
    assert values["release_group"] == "CMCT"


def test_batch_shared_provenance_marks_only_filled_fields_as_batch_source():
    fields = [
        {"key": "edition", "value": "Director's.Cut", "source": "原文件名"},
        {"key": "platform", "value": "NF", "source": "原文件名"},
        {"key": "source", "value": "WEB-DL", "source": "原文件名"},
        {"key": "remux", "value": "REMUX", "source": "原文件名"},
        {"key": "release_group", "value": "NoGroup", "source": "默认值"},
        {"key": "video_codec", "value": "H265", "source": "ffprobe"},
    ]
    plugin._apply_batch_provenance_sources(
        fields,
        {
            "edition": "Director's Cut",
            "web_source": "NF",
            "resource_type": "WEB-DL",
            "remux": True,
            "release_group": "",
        },
    )
    by_key = {field["key"]: field for field in fields}
    for key in ("edition", "platform", "source", "remux"):
        assert by_key[key]["source"] == plugin.BATCH_SOURCE
    assert by_key["release_group"]["source"] == "默认值"
    assert by_key["video_codec"]["source"] == "ffprobe"


def test_operation_history_undo_folder_before_file(tmp_path):
    import asyncio
    import time

    api = plugin.VideoNormalizer()
    data = {}
    api.get_data = data.get
    api.save_data = data.__setitem__
    folder = tmp_path / "series"
    folder.mkdir()
    video = folder / "one.mkv"
    video.write_bytes(b"test")
    operation = "a" * 32

    class Request:
        def __init__(self, **body):
            self.body = body

        async def json(self):
            return self.body

    for target, name in [(video, "S01E01.mkv"), (folder, "Season1")]:
        api._cache()["test"] = dict(path=str(target), old_name=target.name,
                                    created_at=time.time(), is_folder=target.is_dir())
        request = Request(path=str(target), new_name=name, preview_token="test", operation_id=operation)
        response = asyncio.run(api.api_rename(request))
        assert response["success"], response

    records = api._load_history()
    assert len(records) == 2
    assert all(r["operation_id"] == operation for r in records)
    assert Path(records[1]["new_path"]).read_bytes() == b"test"
    stale = Request(id=records[0]["id"], operation_id="b" * 32)
    assert not asyncio.run(api.api_rollback(stale))["success"]
    for record in records:
        request = Request(id=record["id"], operation_id=operation)
        response = asyncio.run(api.api_rollback(request))
        assert response["success"], response
    assert video.read_bytes() == b"test"
