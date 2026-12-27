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


@pytest.mark.parametrize("count,season,kind", [(6, 4, "音乐"), (1, 5, "电影")])
def test_series_assignment_from_other_types(tmp_path, monkeypatch, count, season, kind):
    import asyncio
    from unittest.mock import AsyncMock

    api = plugin.VideoNormalizer()
    show = dict(title="万万没想到", type="电视剧", year="2013", tmdb_id=123)
    monkeypatch.setattr(api, "_recognize_candidate", AsyncMock(return_value=show))
    monkeypatch.setitem(sys.modules, "app.modules.themoviedb.tmdbapi",
                        types.SimpleNamespace(TmdbApi=lambda: types.SimpleNamespace(tv=object())))
    items = []
    for number in range(1, count + 1):
        name = f"clip.E{number:02}.mp4" if count > 1 else "movie.mp4"
        items.append(dict(path=str(tmp_path / name), old_name=name, status="ready",
                          recognized=dict(type=kind, episode=number if count > 1 else None)))
    job = dict(id="test", state="done", items=items, _base_items=items,
               folders=[dict(path=str(tmp_path))])
    api._jobs()["test"] = job

    class Request:
        async def json(self):
            return dict(job_id="test", tmdb_id=123, season=season, episode=1 if count == 1 else None)

    response = asyncio.run(api.api_batch_apply(Request()))
    assert response["success"], response
    for number, item in enumerate(job["items"], 1):
        assert f"S{season:02}E{number:02}" in item["new_name"]
        assert item["preview_token"]
    folder = job["folders"][0]
    assert f"S{season:02}" in folder["new_name"] and f"S{season:02}E" not in folder["new_name"]
    assert folder["preview_token"]


def test_correction_refreshes_only_selected_folder(tmp_path):
    import asyncio

    api = plugin.VideoNormalizer()
    old = dict(path=str(tmp_path / "clip.mp4"), preview_token="file")
    folder = dict(path=str(tmp_path), preview_token="old")
    sibling = dict(path=str(tmp_path.parent / "other"), preview_token="other")
    job = dict(id="test", state="done", items=[old], folders=[folder, sibling])
    revised = dict(path=old["path"], recognized=dict(title="万万没想到", type="电视剧", season=5),
                   new_name="万万没想到.2013.S05E01.2160p.mp4", status="ready")
    result = asyncio.run(api._revise_in_job(job, revised))
    assert result["success"]
    assert job["folders"][0]["new_name"] == "万万没想到.2013.S05.2160p"
    assert job["folders"][0]["preview_token"] != "old"
    assert job["folders"][1] == sibling
    job["folders"] = []
    asyncio.run(api._revise_in_job(job, revised))
    assert job["folders"] == []


def test_resolution_detail_preserves_orientation():
    info = dict(ok=True, video_format="1080p")
    detail = plugin._ffprobe_comparison_values(dict(info, video_width=1080, video_height=1920))
    assert detail["resolution"] == "1080p · 1080×1920（竖屏）"
    assert plugin._ffprobe_comparison_values(info)["resolution"] == "1080p"


def test_frame_rate_detail_shows_both_values():
    detail = plugin._ffprobe_comparison_values(dict(ok=True, fps=25, fps_source="r_frame_rate",
                                                    r_frame_rate="25", avg_frame_rate="89350/3657"))
    assert detail["fps"] == "基础 25（采用） · 平均 24.4326"



def _local_queue(tmp_path):
    import copy
    api = plugin.VideoNormalizer()
    data, notices = {}, []
    api.get_data = lambda k: copy.deepcopy(data.get(k))
    api.save_data = lambda k, v: data.update({k: copy.deepcopy(v)})
    api.get_data_path = lambda: tmp_path
    api.post_message = lambda **kw: notices.append(kw)
    return api, notices


def _approved(api, path, target):
    token = api._issue_preview_token(dict(path=str(path), old_name=path.name,
                                         new_name=target, is_folder=path.is_dir()), {"title": "测试"})
    return dict(path=str(path), new_name=target, preview_token=token)


def test_queue_persistence_and_restore(tmp_path):
    import asyncio
    api, notices = _local_queue(tmp_path)
    folder = tmp_path / "folder"
    folder.mkdir()
    video = folder / "A.mp4"
    video.write_bytes(b"test")

    async def check():
        queue = api._queue()
        first = queue.submit(dict(mode="preview", items=[
            _approved(api, video, "B.mp4"), _approved(api, folder, "renamed")]))
        queue.control(first["id"], "pause")
        await queue.worker
        assert video.exists()
        queue.control(first["id"], "resume")
        queue.worker.cancel()
        queue = plugin.task_mod.TaskQueue(api)
        assert queue.listing()[0]["state"] == "interrupted"
        queue.control(first["id"], "resume")
        await queue.worker
        assert queue.listing()[0]["success"] == 2
        assert len(notices) == 1
        next_path = tmp_path / "renamed" / "B.mp4"
        rid = next(r["id"] for r in api._load_history() if r["new_name"] == "B.mp4")
        queue.submit(dict(mode="preview", items=[_approved(api, next_path, "C.mp4"),
                                                 _approved(api, next_path.parent, "final")]))
        await queue.worker
        records = api._load_history()
        assert len(records) == 2
        record = next(r for r in records if r["id"] == rid)
        assert record["original_name"] == "A.mp4" and record["new_name"] == "C.mp4"
        assert Path(record["new_path"]).exists()
        assert len(queue.listing()) == 1
        queue.submit(dict(mode="restore", records=records))
        await queue.worker
        assert video.read_bytes() == b"test"
        assert not api._load_history()
        assert not api._load_lineages()
        assert not queue.listing()
        assert len(notices) == 3

    asyncio.run(check())


def test_queue_failure_reprocess_and_cancel(tmp_path):
    import asyncio
    api, notices = _local_queue(tmp_path)
    folder = tmp_path / "series"
    folder.mkdir()
    video = folder / "A.mkv"
    video.write_bytes(b"test")
    conflict = folder / "B.mkv"
    conflict.write_bytes(b"other")

    async def check():
        queue = api._queue()
        queue.submit(dict(mode="preview", items=[_approved(api, video, conflict.name),
                                                 _approved(api, folder, "new")]))
        await queue.worker
        assert queue.listing()[0]["pending"] == 2
        assert conflict.read_bytes() == b"other"
        assert video.exists() and not api._load_history()
        assert "失败 2" in notices[0]["text"]
        queue.submit(dict(mode="preview", items=[_approved(api, video, "C.mkv")]))
        await queue.worker
        assert queue.listing()[1]["pending"] == queue.listing()[1]["total"] == 1
        path = folder / "C.mkv"
        stop = queue.submit(dict(mode="preview", items=[_approved(api, path, "D.mkv")]))
        queue.control(stop["id"], "cancel")
        await queue.worker
        assert queue.jobs[stop["id"]]["state"] == "cancelled"
        assert all(j["id"] != stop["id"] for j in queue.listing())
        assert path.exists()
        queue.submit(dict(mode="preview", items=[_approved(api, path, "D.mkv")]))
        path.write_bytes(b"different")
        await queue.worker
        assert queue.listing()[0]["failed"] == 1
        assert path.exists()

    asyncio.run(check())


def test_direct_recognition_and_reprocess(tmp_path, monkeypatch):
    import asyncio
    api, notices = _local_queue(tmp_path)
    source = tmp_path / "old.S01E01.mp4"
    source.write_bytes(b"video")
    origins = []

    async def recognize(self, path, **kwargs):
        origins.append(path)
        return dict(media_info=dict(title="测试", year=2020, type="电视剧", tmdb_id=123),
                    meta_info=dict(begin_season=1, begin_episode=1))

    monkeypatch.setattr(plugin.MediaChain, "async_recognize_by_path", recognize, raising=False)
    monkeypatch.setattr(plugin.probe_mod, "probe_media", lambda path: dict(
        ok=True, video_format="1080p", video_codec="H265", video_bit="8bit", audio_codec="AAC"))

    async def check():
        queue = api._queue()
        queue.submit(dict(mode="direct", paths=[str(source)],
                          overrides=dict(title="其他", season=4, episode=6)))
        await queue.worker
        assert queue.listing()[0]["success"] == 1, queue.listing()
        current = api._load_history()[0]["new_path"]
        assert "S04E06" in current
        queue.submit(dict(mode="direct", paths=[current]))
        await queue.worker
        assert origins == [str(source), str(source)]
        assert queue.listing()[0]["success"] == 1, queue.listing()
        assert len(api._load_history()) == 1
        assert "S01E01" in api._load_history()[0]["new_name"]
        assert "其他" not in api._load_history()[0]["new_name"]
        assert len(notices) == 2

    asyncio.run(check())


def test_task_crash_after_write_and_before_checkpoint(tmp_path):
    import asyncio
    api, notices = _local_queue(tmp_path)
    source = tmp_path / "A.mp4"
    source.write_bytes(b"video")

    async def check():
        queue = api._queue()
        result = queue.submit(dict(mode="preview", items=[_approved(api, source, "B.mp4")]))
        queue.worker.cancel()
        job = queue.jobs[result["id"]]
        job["state"] = "running"
        await queue.apply(job, job["rows"][0])
        # Filesystem and MP history updated, SQLite still says "writing".
        assert (tmp_path / "B.mp4").exists()
        resumed = plugin.task_mod.TaskQueue(api)
        resumed.control(result["id"], "resume")
        await resumed.worker
        assert resumed.listing()[0]["success"] == 1
        assert len(api._load_history()) == len(notices) == 1

    asyncio.run(check())


def test_direct_folder_exception_and_notification(tmp_path, monkeypatch):
    import asyncio
    api, notices = _local_queue(tmp_path)
    folder = tmp_path / "series"
    folder.mkdir()
    for n in [1, 2, 3]:
        (folder / f"show.S01E0{n}.mp4").write_bytes(b"video")

    async def recognize(self, path, **kwargs):
        return dict(media_info=dict(title="测试", year=2020, type="电视剧", tmdb_id=123),
                    meta_info=dict(begin_season=1, begin_episode=int(Path(path).stem[-1])))

    monkeypatch.setattr(plugin.MediaChain, "async_recognize_by_path", recognize, raising=False)
    monkeypatch.setattr(plugin.probe_mod, "probe_media", lambda path: dict(
        ok=True, video_format="1080p", video_codec="H265",
        video_bit="8bit" if "E02" in path else "10bit", audio_codec="AAC"))

    async def check():
        queue = api._queue()
        queue.submit(dict(mode="direct", paths=[str(folder)]))
        await queue.worker
        result = queue.listing()[0]
        assert result["success"] == 4, result
        assert result["exceptions"] == 1
        assert all(Path(item["path"]).exists() for item in result["items"])
        assert "S01E02" in notices[0]["text"]
        assert len(notices) == 1

    asyncio.run(check())


def test_dark_seasons_and_root_notification(tmp_path, monkeypatch):
    import asyncio
    import re
    api, notices = _local_queue(tmp_path)
    root = tmp_path / "暗黑S01-S03.Dark.2017-2020"
    root.mkdir()
    for season, count in [(1, 10), (2, 8), (3, 8)]:
        folder = root / f"暗黑S{season:02}.Dark.WEBrip"
        folder.mkdir()
        (folder / "poster.jpg").write_bytes(b"cover")
        for n in range(1, count + 1):
            (folder / f"Dark.S{season:02}E{n:02}.mkv").write_bytes(b"video")

    async def recognize(self, path, **kwargs):
        found = re.search(r"S(\d+)E(\d+)", str(path))
        if not found:
            return {}
        season, episode = map(int, found.groups())
        return dict(media_info=dict(title="暗黑", en_title="Dark", year=2017, type="电视剧", tmdb_id=70523),
                    meta_info=dict(begin_season=season, begin_episode=episode))

    monkeypatch.setattr(plugin.MediaChain, "async_recognize_by_path", recognize, raising=False)
    monkeypatch.setattr(plugin.probe_mod, "probe_media", lambda path: dict(
        ok=True, video_format="2160p", video_codec="H265", video_bit="10bit", audio_codec="DDP",
        atmos="S01E" in path))

    async def check():
        queue = api._queue()
        response = await api.api_preview_selected(plugin.task_mod.Payload(paths=[str(root)], reset_correction=True))
        jid = response["data"]["job_id"]
        await api._job_tasks()[jid]
        assert len(api._jobs()[jid]["folders"]) == 4
        task = queue.submit(dict(mode="direct", paths=[str(root)]))
        assert task["total"] == 30
        await queue.worker
        result = queue.listing()[0]
        assert result["success"] == 30, result
        top = next(r for r in result["items"] if r["folder"] and Path(r["path"]).parent == tmp_path)
        parent = Path(top["path"])
        assert "S01" not in parent.name and "Atmos" not in parent.name
        notice = notices[0]["text"]
        assert f"原文件夹：{root.name}" in notice and f"现文件夹：{parent.name}" in notice
        assert notice.count("原文件夹") == 1
        assert "S02" not in notice and "S03E" not in notice
        for season in range(1, 4):
            child, = parent.glob(f"*.S{season:02}.*")
            assert child.is_dir() and (child / "poster.jpg").exists()
            assert ("Atmos" in child.name) == (season == 1)
        assert all(Path(r["path"]).exists() for r in result["items"])
        queue.submit(dict(mode="restore", records=api._load_history()))
        await queue.worker
        assert len(list(root.rglob("Dark.S*.mkv"))) == 26
        assert not api._load_history()
        # Reproduce the old task records: one S01 task, then S02+S03
        # files and the series root only. Reprocess only the latter group.
        season1 = root / "暗黑S01.Dark.WEBrip"
        queue.submit(dict(mode="direct", paths=[str(season1)]))
        await queue.worker
        legacy = [str(path) for path in root.rglob("*.mkv") if "S01" not in path.name]
        queue.submit(dict(mode="direct", paths=legacy + [str(root)], exact=True))
        await queue.worker
        group, other = queue.listing()[:2]
        assert (group["success"], other["success"]) == (17, 11)
        paths = [r["path"] for r in group["items"]]
        before = [r["path"] for r in other["items"]]
        task = queue.submit(dict(mode="direct", paths=paths, exact=True, include_seasons=True))
        assert task["total"] == 19
        await queue.worker
        repaired = queue.listing()[0]
        assert (repaired["success"], repaired["same"]) == (2, 17), repaired
        assert all(Path(p).exists() for p in before)
        assert all(Path(r["path"]).exists() for r in repaired["items"])
        assert all("WEBrip" not in r["path"] for r in repaired["items"])
        assert f"最初文件夹：{root.name}" in notices[-1]["text"]


    asyncio.run(check())


def test_season_scope_and_failed_root_notice(tmp_path):
    tasks = plugin.task_mod
    names = ["Season 02", "暗黑S03.Dark", "第二季", "花絮", "Extras", "S01E02", "预告"]
    files = [tmp_path / name / "clip.mkv" for name in names]
    assert set(tasks.season_folders([tmp_path], files)) == {file.parent for file in files[:3]}
    assert not tasks.season_folders([], files)
    unnamed = [tmp_path / "Dark.2019" / "Dark.S02E01.mkv", tmp_path / "Dark.2020" / "Dark.S03E01.mkv"]
    assert tasks.season_folders([tmp_path], unnamed) == [f.parent for f in unnamed]
    failed = dict(path=str(tmp_path / "before"), folder=True, target="wrong", state="failed")
    lines = tasks.notification_names({"rows": [failed]})
    assert lines == ["原文件夹：before", "现文件夹：before（未改名）"]


def test_exception_baseline_per_season_in_shared_directory():
    rows = [
        dict(path=f"/show/{season}-{i}.mkv", folder=False,
             target=f"Office.S0{season}E{i:02}.DDP.{channels}.mkv")
        for season, specs in [(3, ("2.0", "5.1", "2.0")), (4, ("5.1", "2.0", "5.1"))]
        for i, channels in enumerate(specs, 1)
    ]
    plugin.task_mod.mark_exceptions(rows)
    assert [r["exception"] for r in rows] == [False, True, False] * 2


def test_cloud_preview_names_only(tmp_path, monkeypatch):
    import asyncio
    api, _ = _local_queue(tmp_path)
    name = "Show.S01E03.1080p.WEB-DL.H265.AAC-Group.mp4"

    def forbidden(*args, **kwargs):
        pytest.fail("cloud preview entered local file processing")

    async def recognize(self, meta):
        return dict(title="测试", year=2020, type="电视剧", tmdb_id=123)

    monkeypatch.setattr(plugin.MediaChain, "async_recognize_media", recognize, raising=False)
    monkeypatch.setattr(api, "_metainfo_for", lambda path: dict(
        begin_season=1, begin_episode=3, resource_pix="1080p", video_encode="H265"))
    monkeypatch.setattr(api, "_find_lineage_for_path", forbidden)
    monkeypatch.setattr(api, "_issue_preview_token", forbidden)
    monkeypatch.setattr(plugin.probe_mod, "probe_media", forbidden)
    payload = plugin.task_mod.Payload
    result = asyncio.run(api.api_cloud_preview(payload(name=name, parents=["Show", "Season 1"])))
    item = result["data"]
    assert item["status"] == "ready", item
    assert "S01E03" in item["new_name"] and "1080p" in item["new_name"]
    assert not item["preview_token"] and not item["lineage_id"]
    assert all(not f["probe_value"] for f in item["fields"])
    for bad in [dict(name="/home/show.mp4"), dict(name=name, parents=[".."]),
                dict(name=name, path="other"), dict(name="test.txt")]:
        assert not asyncio.run(api.api_cloud_preview(payload(**bad)))["success"]


def test_native_probe_cache_throttle_and_cooldown(monkeypatch):
    mod = plugin.cloud_probe
    clock = [100]
    calls = []
    cache = mod.ProbeCache()
    monkeypatch.setattr(mod, "monotonic", lambda: clock[0])
    monkeypatch.setattr(mod, "sleep", lambda n: clock.__setitem__(0, clock[0] + n))
    monkeypatch.setattr(mod, "resolve_store", lambda store: store == "native")

    def fetch(key):
        calls.append(clock[0])
        if key[2] == "3":
            raise mod.ProbeFailure("限流", 300)
        return {"ok": True}

    monkeypatch.setattr(mod, "fetch", fetch)
    key = ("native", "/show.mp4", "1", 10000, 111)
    with pytest.raises(ValueError):
        cache.read(("115网盘Plus", *key[1:]))
    assert cache.read(key)[1] == "实测"
    assert cache.read(key)[1] == "缓存"
    assert cache.read((*key[:-1], 112))[1] == "实测"
    assert cache.read((*key[:2], "3", *key[3:])) == (None, "限流")
    assert cache.read(key)[1] == "缓存"
    assert "暂停" in cache.read((*key[:-1], 113))[1]
    assert calls == [100, 103, 106]
    clock[0] += mod.TTL + 1
    assert cache.read(key)[1] == "实测"


def test_native_range_budget_and_temp_cleanup(monkeypatch):
    mod = plugin.cloud_probe
    calls, files = [], []
    monkeypatch.setattr(mod, "HEAD", 4)
    monkeypatch.setattr(mod, "TAIL", 8)

    def read(url, start, end, size):
        calls.append((start, end))
        return b"x" * (end - start + 1)

    def inspect(path):
        files.append(path)
        if len(files) == 2:
            assert path.read_bytes() == b"xxxx" + bytes(88) + b"xxxxxxxx"
            return {"ok": True}

    monkeypatch.setattr(mod, "_read_range", read)
    monkeypatch.setattr(mod, "_inspect", inspect)
    assert mod.sample_stream("https://example.invalid/sample", 100, ".mp4")["ok"]
    assert calls == [(0, 3), (92, 99)]
    assert not files[0].exists()


def test_cloud_probe_never_accepts_urls_or_signs_rename(tmp_path, monkeypatch):
    import asyncio
    api, _ = _local_queue(tmp_path)
    payload = plugin.task_mod.Payload
    body = dict(storage="native", fileid="123", path="/Show/Show.S01E03.720p.mp4", size=999, mtime=123)
    for bad in [dict(url="http://example.invalid"), dict(path="/../x.mp4"), dict(path="https://example.invalid/x.mp4")]:
        assert not asyncio.run(api.api_cloud_probe(payload(**{**body, **bad})))["success"]

    async def recognize(self, meta):
        return dict(title="测试", year=2020, type="电视剧", tmdb_id=123)

    monkeypatch.setattr(plugin.MediaChain, "async_recognize_media", recognize, raising=False)
    monkeypatch.setattr(api, "_metainfo_for", lambda path: dict(begin_season=1, begin_episode=3, resource_pix="720p"))
    monkeypatch.setattr(plugin.cloud_probe.cache, "read", lambda key: (
        dict(ok=True, video_format="1080p", video_codec="H265"), "缓存"))
    item = asyncio.run(api.api_cloud_probe(payload(**body)))["data"]
    assert "1080p" in item["new_name"] and not item["preview_token"]
    assert item["cloud_status"] == "缓存"
    monkeypatch.setattr(plugin.cloud_probe.cache, "read", lambda key: (None, "限流"))
    item = asyncio.run(api.api_cloud_probe(payload(**body)))["data"]
    assert "720p" in item["new_name"] and "限流" in item["warnings"][0]

    def busy(key):
        raise plugin.cloud_probe.ProbeBusy("已有探测正在执行")

    monkeypatch.setattr(plugin.cloud_probe.cache, "read", busy)
    item = asyncio.run(api.api_cloud_probe(payload(**body)))["data"]
    assert "720p" in item["new_name"] and "已有探测" in item["warnings"][0]
    assert not item["preview_token"]


def test_cloud_range_rejects_full_response_and_limits(monkeypatch):
    from contextlib import nullcontext
    from io import BytesIO
    mod = plugin.cloud_probe
    response = types.SimpleNamespace(status_code=200, headers={}, raw=BytesIO(b"sample"))

    def request(url, **kwargs):
        assert kwargs["headers"]["Range"] == "bytes=0-3"
        assert kwargs["headers"]["User-Agent"] == "W115Storage/2.0"
        assert not kwargs["allow_redirects"] and kwargs["stream"]
        return nullcontext(response)

    monkeypatch.setitem(sys.modules, "requests", types.SimpleNamespace(get=request))
    for status, delay in [(200, 60), (429, 300), (403, 300), (206, 60)]:
        response.status_code = status
        with pytest.raises(mod.ProbeFailure) as exc:
            mod._read_range("https://example.invalid", 0, 3, 6)
        assert exc.value.delay == delay and response.raw.tell() == 0
    response.headers["Content-Range"] = "bytes 0-3/6"
    assert mod._read_range("https://example.invalid", 0, 3, 6) == b"samp"


def test_cloud_identity_checked_before_stream(monkeypatch):
    mod = plugin.cloud_probe
    item = types.SimpleNamespace(type="file", fileid="999", size=1000, name="video.mp4", modify_time=10)

    class Chain:
        def get_file_item(self, storage, path):
            assert storage == "native" and path.name == "video.mp4"
            return item

        def get_file_stream_url(self, fileitem):
            pytest.fail("must not request a URL for a changed file")

    monkeypatch.setitem(sys.modules, "app.chain.storage", types.SimpleNamespace(StorageChain=Chain))
    with pytest.raises(mod.ProbeFailure, match="已变化"):
        mod.fetch(("native", "/video.mp4", "123", 1000, 10))

# Isolated native 115 adapter. No MP account, network, or local media writes.
@pytest.fixture
def drive(tmp_path, monkeypatch):
    import importlib
    import asyncio
    from pathlib import PurePosixPath as P
    mod = importlib.import_module(plugin.__name__ + ".cloud_tasks")
    api, notices = _local_queue(tmp_path)

    class Drive:
        def __init__(self):
            self.files, self.calls, self.inputs = {}, [], []
            self.lost = self.refused = False

        def add(self, path, fid, folder=False):
            self.files[path] = types.SimpleNamespace(name=P(path).name, path=path, fileid=str(fid),
                type="dir" if folder else "file", size=None if folder else 100, modify_time=2.0)
            return dict(path=path, fileid=str(fid), folder=folder, size=100, mtime=2)

        def get_file_item_strict(self, storage, path):
            assert storage == "native"
            return self.files.get(path.as_posix())

        def list_files(self, fileitem, recursion):
            return [o for p, o in self.files.items() if str(P(p).parent) == fileitem.path]

        def rename_file(self, fileitem, name):
            self.calls.append((fileitem.fileid, name))
            if self.refused:
                return False
            old = P(fileitem.path)
            new = old.with_name(name)
            assert str(new) not in self.files
            for path, item in list(self.files.items()):
                if old == P(path) or old in P(path).parents:
                    del self.files[path]
                    item.path = str(new / P(path).relative_to(old))
                    item.name = P(item.path).name
                    self.files[item.path] = item
            fileitem.modify_time += 1
            if self.lost:
                raise TimeoutError("SECRET")
            return True

        async def preview(self, path, **opts):
            self.inputs.append(path.name)
            assert opts["names_only"] and not opts["probe_enabled"]
            title = opts["overrides"].get("title") or "Show"
            return dict(status="ready", recognized=dict(type="电视剧", tmdb_id=1,
                title=title, season=1, episode=1), probe=opts["remote_probe"],
                new_name=title+".S01E01.1080p.mkv")

        async def run(self, **body):
            res = await api.api_cloud_task(plugin.task_mod.Payload(storage="native", **body),
                                           types.SimpleNamespace(is_superuser=True))
            assert res["success"], res
            await api._queue().worker
            return api._queue().listing()[0]

        def records(self, job):
            return [dict(fileid=r["fileid"], operation_id=r["operation_id"]) for r in job["items"]]

    drive = Drive()
    drive.api, drive.notices, drive.mod = api, notices, mod
    api._preview_one = drive.preview
    monkeypatch.setattr(mod, "native", lambda: drive)
    monkeypatch.setattr(mod, "WRITE_INTERVAL", 0)
    monkeypatch.setattr(mod, "SCAN_INTERVAL", 0)
    monkeypatch.setattr(mod.cloud_probe, "resolve_store", lambda s: s == "native")
    monkeypatch.setattr(mod.cloud_probe.cache, "read", lambda key:
        (dict(ok=True, video_format="1080p", video_codec="H265"), "实测"))
    return drive


def test_native_rename_reprocess_restore(drive):
    import asyncio

    async def check():
        a = drive.add("/folder/A.mkv", 123)
        first = await drive.run(mode="direct", items=[a])
        assert first["success"] == 1 and first["storage"] == "native"
        assert not (await drive.api.api_tasks())["data"]["items"]
        assert (await drive.api.api_tasks(types.SimpleNamespace(is_superuser=True)))["data"]["items"] == [first]
        assert "115" in drive.notices[0]["title"]
        assert "A.mkv" in drive.notices[0]["text"] and "Show.S01" in drive.notices[0]["text"]
        drive.api._rename_queue = plugin.task_mod.TaskQueue(drive.api)
        second = await drive.run(mode="direct", records=drive.records(first), overrides={"title":"B"})
        assert drive.inputs == ["A.mkv", "A.mkv"]
        assert second["items"][0]["original"] == "A.mkv"
        assert len(drive.api._queue().listing()) == 1
        with pytest.raises(ValueError):
            drive.mod.submit(drive.api._queue(), dict(storage="native", mode="restore",
                                                      records=drive.records(first)), True)
        last = await drive.run(mode="restore", records=drive.records(second))
        assert last["success"] == 1 and list(drive.files) == ["/folder/A.mkv"]
        assert last["items"][0]["id"] is None
        assert not drive.api._load_history()
    asyncio.run(check())


def test_native_duplicate_old_folder_does_not_replace_success(drive):
    import asyncio

    async def check():
        old = drive.add("/Original", 1, True)
        drive.add("/Original/A.mkv", 2)
        first = await drive.run(mode="direct", items=[old])
        assert first["success"] == 2
        q = drive.api._queue()
        result = await drive.api.api_cloud_task(
            plugin.task_mod.Payload(storage="native", mode="direct", items=[old]),
            types.SimpleNamespace(is_superuser=True))
        await q.worker
        pending = [i["error"] for j in q.listing() for i in j["items"] if i["state"] == "failed"]
        assert not pending, pending
        assert q.listing() == [first]
        assert not result["success"] and "刷新" in result["message"] and result["code"] == "stale_selection"
        assert len(drive.calls) == 2
        restored = await drive.run(mode="restore", records=drive.records(first))
        assert restored["success"] == 2 and "/Original/A.mkv" in drive.files
    asyncio.run(check())


async def _native_action(drive, **body):
    return await drive.api.api_cloud_task(
        plugin.task_mod.Payload(storage="native", **body), types.SimpleNamespace(is_superuser=True))


async def _legacy_duplicate(drive):
    # beta.8 compacted the original folder out of the successful task, but
    # retained its totals and the video with both the old and new paths.
    root = drive.add("/Original", 1, True)
    drive.add("/Original/A.mkv", 2)
    first = await drive.run(mode="direct", items=[root])
    q = drive.api._queue()
    previous = q.jobs[first["id"]]
    previous["rows"] = [r for r in previous["rows"] if not r["folder"]]
    q.save(previous)
    row = dict(path=root["path"], origin=root["path"], fileid="1", folder=True,
               state="failed", size=None, mtime=None, error="目录已发生变化，请刷新后重新提交")
    failed = dict(id="duplicate", title="Original", storage="native", state="partial",
                  mode="direct", created=first["created"], rows=[row])
    q.save(failed)
    drive.api._rename_queue = plugin.task_mod.TaskQueue(drive.api)
    return first, failed


def test_native_reconcile_legacy_duplicate_restores_original_task(drive):
    import asyncio

    async def check():
        first, failed = await _legacy_duplicate(drive)
        q = drive.api._queue()
        assert q.listing()[0]["stale_selection"]
        blocked = await _native_action(drive, mode="direct", records=drive.records(q.listing()[0]))
        assert not blocked["success"] and "核对" in blocked["message"]
        done = await _native_action(drive, action="reconcile", id=failed["id"])
        assert done["success"], done
        assert len(drive.calls) == 2 and drive.inputs == ["A.mkv"]
        assert q.listing() == [first]
        assert plugin.task_mod.TaskQueue(drive.api).listing() == [first]
        assert not (await _native_action(drive, action="reconcile", id=failed["id"]))["success"]
        restored = await drive.run(mode="restore", records=drive.records(first))
        assert restored["success"] == 2 and "/Original/A.mkv" in drive.files
    asyncio.run(check())


def test_native_stale_scan_preserves_prior_record_and_rechecks_selection(drive):
    import asyncio

    async def check():
        root = drive.add("/Original", 1, True)
        drive.add("/Original/A.mkv", 2)
        first = await drive.run(mode="direct", items=[root])
        folder = first["items"][1]["path"]
        # Files were moved between listing and the actual scan.
        real = drive.files.pop(folder)
        stale = await drive.run(mode="direct", items=[dict(root, path=folder)])
        assert stale["stale_selection"] and stale["items"][0]["id"] is None
        assert drive.api._queue().listing()[1] == first
        again = await _native_action(drive, mode="direct", items=[dict(root, path=folder)])
        assert not again["success"] and again["code"] == "stale_selection"
        drive.files[folder] = real
        assert (await _native_action(drive, action="reconcile", id=stale["id"]))["success"]
        assert drive.api._queue().listing() == [first]
        assert len(drive.calls) == 2
    asyncio.run(check())


def test_native_reconcile_rollback_on_sqlite_error(drive, monkeypatch):
    import asyncio
    import sqlite3

    async def check():
        first, failed = await _legacy_duplicate(drive)
        q = drive.api._queue()
        before = q.listing()
        save = q._save_to

        def fail(db, job):
            if job["id"] == first["id"]:
                raise sqlite3.OperationalError("write failure")
            save(db, job)

        monkeypatch.setattr(q, "_save_to", fail)
        assert not (await _native_action(drive, action="reconcile", id=failed["id"]))["success"]
        assert q.listing() == before == plugin.task_mod.TaskQueue(drive.api).listing()
        assert len(drive.calls) == 2
    asyncio.run(check())


def test_native_reconcile_rechecks_after_lookup(drive, monkeypatch):
    import asyncio

    async def check():
        _, failed = await _legacy_duplicate(drive)
        lookup = drive.mod.lookup

        async def dismiss_during_lookup(job, path):
            assert (await _native_action(drive, action="dismiss", id=failed["id"]))["success"]
            return await lookup(job, path)

        monkeypatch.setattr(drive.mod, "lookup", dismiss_during_lookup)
        assert not (await _native_action(drive, action="reconcile", id=failed["id"]))["success"]
        current, prior = drive.api._queue().listing()
        assert current["state"] == "resolved" and prior["success"] == 1
        assert len(drive.calls) == 2
    asyncio.run(check())


@pytest.mark.parametrize("case", ["replaced", "missing", "other_store", "ambiguous", "busy", "offline"])
def test_native_reconcile_cannot_guess_or_write(drive, case, monkeypatch):
    import asyncio

    async def check():
        first, failed = await _legacy_duplicate(drive)
        q = drive.api._queue()
        folder = first["items"][1]["path"]
        if case == "replaced":
            drive.add(folder, 55, True)
        elif case == "missing":
            del drive.files[folder]
        elif case == "other_store":
            q.jobs[first["id"]]["storage"] = "another"
        elif case == "ambiguous":
            q.jobs["another"] = dict(q.jobs[first["id"]], id="another")
        elif case == "busy":
            q.jobs["busy"] = dict(q.jobs[first["id"]], id="busy", state="paused")
        else:
            monkeypatch.setattr(drive.mod.cloud_probe, "resolve_store", lambda store: False)
        result = await _native_action(drive, action="reconcile", id=failed["id"])
        assert not result["success"]
        assert q.jobs[failed["id"]]["state"] == "partial"
        assert len(drive.calls) == 2
        assert not (await _native_action(drive, action="dismiss", id=first["id"]))["success"]
    asyncio.run(check())


def test_native_stale_scan_can_be_dismissed_without_rename(drive):
    import asyncio

    async def check():
        old = drive.add("/Original", 1, True)
        drive.add("/Original", 2, True)
        failed = await drive.run(mode="direct", items=[old])
        assert failed["stale_selection"] and failed["pending"] == 1
        assert (await _native_action(drive, action="dismiss", id=failed["id"]))["success"]
        current, = plugin.task_mod.TaskQueue(drive.api).listing()
        assert current["pending"] == current["success"] == 0
        assert current["state"] == "resolved" and not drive.calls
        assert not (await _native_action(drive, mode="direct", records=drive.records(current)))["success"]
    asyncio.run(check())


def test_native_fresh_external_move_is_still_selectable(drive):
    import asyncio

    async def check():
        old = drive.add("/A.mkv", 1)
        first = await drive.run(mode="direct", items=[old])
        assert not (await _native_action(drive, mode="direct", items=[old]))["success"]
        assert drive.api._queue().listing() == [first]
        del drive.files[first["items"][0]["path"]]
        moved = drive.add("/other/B.mkv", 1)
        second = await drive.run(mode="direct", items=[moved])
        assert second["success"] == 1 and len(drive.calls) == 2
        assert second["items"][0]["original"] == "A.mkv"
    asyncio.run(check())


def test_native_folder_and_season_paths(drive):
    import asyncio

    async def check():
        root = drive.add("/Original", 1, True)
        drive.add("/Original/S01", 2, True)
        drive.add("/Original/S01/A.mkv", 3)
        result = await drive.run(mode="direct", items=[root])
        assert result["success"] == 3, result
        assert [x[0] for x in drive.calls] == ["3", "2", "1"]
        assert all(r["path"] in drive.files for r in result["items"])
        restored = await drive.run(mode="restore", records=drive.records(result))
        assert restored["success"] == 3 and "/Original/S01/A.mkv" in drive.files
    asyncio.run(check())


@pytest.mark.parametrize("case", ["collision", "identity", "probe", "duplicate"])
def test_native_no_unsafe_writes(drive, case, monkeypatch):
    import asyncio
    items = [drive.add("/A.mkv", 1)]
    if case == "collision":
        drive.add("/Show.S01E01.1080p.mkv", 2)
    elif case == "identity":
        drive.add("/A.mkv", 2)
    elif case == "duplicate":
        items.append(drive.add("/B.mkv", 2))
    else:
        monkeypatch.setattr(drive.mod.cloud_probe.cache, "read", lambda key: (None, "探测失败"))
    result = asyncio.run(drive.run(mode="direct", items=items))
    assert result["failed"] == len(items) and not drive.calls
    assert result["items"][0]["error"] and drive.notices


def test_native_interrupted_and_retry(drive):
    import asyncio

    async def check():
        drive.refused = True
        job = await drive.run(mode="direct", items=[drive.add("/A.mkv", 1), drive.add("/other/B.mkv", 2)])
        assert job["state"] == "interrupted" and len(drive.calls) == 1
        bad = await drive.api.api_task(plugin.task_mod.Payload(action="resume", id=job["id"]))
        assert not bad["success"]
        drive.api._rename_queue = plugin.task_mod.TaskQueue(drive.api)
        drive.refused = False
        result = await drive.run(action="resume", id=job["id"])
        assert result["failed"] == result["success"] == 1
        assert [c[0] for c in drive.calls] == ["1", "2"]
        drive.lost = True
        retry = await drive.run(mode="direct", records=drive.records(result)[:1])
        assert retry["success"] == 1
        assert len(drive.calls) == 3
    asyncio.run(check())


def test_native_rejects_unknown_inputs(drive):
    import asyncio
    item = drive.add("/A.mkv", 1)
    for extra in ({"target":"B.mkv"}, {"path":"/../A.mkv"}, {"fileid":"0"}, {"path":"/"}):
        with pytest.raises(ValueError):
            drive.mod.submit(drive.api._queue(), dict(storage="native", mode="direct", items=[{**item, **extra}]), True)
    for store in ("local", "plus", ""):
        with pytest.raises(ValueError):
            drive.mod.submit(drive.api._queue(), dict(storage=store, mode="direct", items=[item]), True)
    assert not drive.calls

def test_native_restart_and_cancel_reconciles_written_item(drive):
    import asyncio

    async def check():
        queue = drive.api._queue()
        specs = [drive.add("/A.mkv", 1), drive.add("/other/B.mkv", 2)]
        result = drive.mod.submit(queue, dict(storage="native", mode="direct", items=specs), True)
        queue.worker.cancel()
        job = queue.jobs[result["id"]]
        job["state"] = "running"
        first = job["rows"][0]
        await drive.mod.prepare(queue, job, first, 0)
        await drive.mod.apply(queue, job, first)
        # Simulate losing the process before the verified result reaches SQLite.
        resumed = plugin.task_mod.TaskQueue(drive.api)
        assert resumed.listing()[0]["state"] == "interrupted"
        resumed.control(job["id"], "cancel")
        await resumed.worker
        latest = resumed.listing()[0]
        assert latest["state"] == "cancelled" and latest["success"] == 1
        assert latest["items"][0]["path"] in drive.files
        assert len(drive.calls) == 1 and "/other/B.mkv" in drive.files
    asyncio.run(check())


def test_native_restore_collision_keeps_original_and_retry(drive):
    import asyncio

    async def check():
        result = await drive.run(mode="direct", items=[drive.add("/A.mkv", 1)])
        drive.add("/A.mkv", 2)
        blocked = await drive.run(mode="restore", records=drive.records(result))
        assert blocked["failed"] == 1 and blocked["items"][0]["original"] == "A.mkv"
        assert drive.files["/A.mkv"].fileid == "2"
        del drive.files["/A.mkv"]
        done = await drive.run(mode="restore", records=drive.records(blocked))
        assert done["success"] == 1 and drive.files["/A.mkv"].fileid == "1"
    asyncio.run(check())


def test_native_pause_and_cancel_before_write(drive):
    import asyncio

    async def check():
        queue = drive.api._queue()
        spec = drive.add("/A.mkv", 1)
        result = drive.mod.submit(queue, dict(storage="native", mode="direct", items=[spec]), True)
        queue.control(result["id"], "pause")
        await queue.worker
        assert queue.listing()[0]["state"] == "paused"
        queue.control(result["id"], "cancel")
        await queue.worker
        assert not queue.listing() and not drive.calls
    asyncio.run(check())

def test_native_mp_float_time_scan_and_retry(drive):
    import asyncio

    async def check():
        root = drive.add("/犯罪都市3", 10, True)
        drive.add("/犯罪都市3/Movie.mkv", 11)
        child = drive.files["/犯罪都市3/Movie.mkv"]
        child.modify_time = None
        failed = await drive.run(mode="direct", items=[root])
        assert failed["failed"] == 1 and not drive.calls
        assert "Movie.mkv" in failed["items"][0]["error"] and "修改时间" in failed["items"][0]["error"]
        child.modify_time = 1798300000.0
        retry = await drive.run(mode="direct", records=drive.records(failed))
        assert retry["success"] == 2
        assert [c[0] for c in drive.calls] == ["11", "10"]
        assert len(drive.api._queue().listing()) == 1
    asyncio.run(check())


@pytest.mark.parametrize("invalid", [True, None, "123", -1.0, 0, float("nan"), float("inf")])
def test_native_invalid_time_is_not_a_valid_identity(invalid):
    spec = dict(storage="native", path="/A.mkv", fileid="1", size=123, mtime=invalid)
    with pytest.raises(ValueError):
        plugin.cloud_probe.identity(spec)


@pytest.mark.parametrize("size,signature,needed,expected", [
    (100, True, 4, [(0, 3)]),
    (100, True, 13, [(0, 3), (4, 15)]),
    (10, True, 9, [(0, 3), (4, 9)]),
    (100, True, 20, [(0, 3), (4, 15)]),
    (100, False, 9, [(0, 3)]),
    (4, True, 8, [(0, 3)]),
])
def test_115_matroska_large_attachments(monkeypatch, size, signature, needed, expected):
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "HEAD", 4)
    monkeypatch.setattr(mod, "MATROSKA_LIMIT", 16)
    data = (b"\x1a\x45\xdf\xa3" if signature else b"HTML") + bytes(range(size - 4))
    calls, samples = [], []

    def read(url, start, end, total):
        assert total == size and 0 <= start <= end < size
        calls.append((start, end))
        return data[start:end+1]

    def inspect(path):
        samples.append(path)
        buf = path.read_bytes()
        assert buf == data[:len(buf)]
        return {"ok": True, "video_bit": "8bit", "fps": 25} if len(buf) >= needed else None

    monkeypatch.setattr(mod, "_read_range", read)
    monkeypatch.setattr(mod, "_inspect", inspect)
    if signature and needed <= min(16, size):
        assert mod.sample_stream("https://example.invalid/video", size, ".mkv")["ok"]
    else:
        with pytest.raises(mod.ProbeFailure):
            mod.sample_stream("https://example.invalid/video", size, ".mkv")
    assert calls == expected and not samples[0].exists()


def test_native_failed_video_and_folder_retry_together(drive, monkeypatch):
    import asyncio

    async def check():
        root = drive.add("/犯罪都市3", 10, True)
        drive.add("/犯罪都市3/Movie.mkv", 11)
        with monkeypatch.context() as patch:
            patch.setattr(drive.mod.cloud_probe.cache, "read", lambda key: (None, "探测失败"))
            failed = await drive.run(mode="direct", items=[root])
        assert failed["pending"] == 2 and not drive.calls
        retried = await drive.run(mode="direct", records=drive.records(failed))
        assert retried["success"] == 2 and retried["pending"] == 0
        assert [fid for fid, _ in drive.calls] == ["11", "10"]
        assert plugin.task_mod.TaskQueue(drive.api).listing() == [retried]
    asyncio.run(check())


@pytest.mark.parametrize("size,offset", [
    (986541609, 977908902), (1747001677, 1736343007), (6 * 1024**3, 6 * 1024**3 - 1234567),
])
def test_115_mp4_skip_mdat_to_index(size, offset):
    mod = plugin.cloud_probe
    span = offset - 40
    header = (span.to_bytes(4, "big") + b"mdat" if span < 2**32 else
              (1).to_bytes(4, "big") + b"mdat" + span.to_bytes(8, "big"))
    head = (32).to_bytes(4, "big") + b"ftyp" + bytes(24) + (8).to_bytes(4, "big") + b"free"
    head = (head + header + b"moov").ljust(mod.HEAD, b"x")
    assert mod._mp4_extra_range(head, size) == (offset, size)
    assert len(head) + size - offset <= mod.MP4_LIMIT


def test_115_mp4_large_faststart_and_malformed_headers():
    mod = plugin.cloud_probe
    size = 10 * mod.MP4_LIMIT
    end = 2 * mod.HEAD
    assert mod._mp4_extra_range((end.to_bytes(4, "big") + b"moov").ljust(mod.HEAD), size) == (
        mod.HEAD, end + mod.HEAD)
    with pytest.raises(mod.ProbeFailure, match="上限"):
        mod._mp4_extra_range((mod.MP4_LIMIT + 1).to_bytes(4, "big") + b"moov", size)
    for span in (0, 1, 3, 5000000, size + 1):
        assert mod._mp4_extra_range(span.to_bytes(4, "big") + b"mdat", size) == (size - mod.TAIL, size)


@pytest.mark.parametrize("index_end,bit,fps,expected", [
    (60, None, 25, 128),   # complete moov, truncated first packet
    (64, None, 25, 128),
    (70, None, 25, 134),   # incomplete moov
    (60, "10bit", None, 128),
    (60, "8bit", 25, 64),
    (120, None, 25, 150),  # bounded by the cumulative budget
])
def test_115_mp4_partial_specs(monkeypatch, index_end, bit, fps, expected):
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "HEAD", 64)
    monkeypatch.setattr(mod, "MP4_LIMIT", 150)
    data = index_end.to_bytes(4, "big") + b"moov" + bytes(192)
    calls = []

    def read(url, start, end, total):
        calls.append((start, end + 1))
        return data[start:end+1]

    def inspect(path):
        assert path.read_bytes() == data[:calls[-1][1]]
        if len(calls) == 1:
            return {"ok": True, "video_bit": bit, "fps": fps}
        return {"ok": True, "video_bit": bit or "8bit", "fps": 25}

    monkeypatch.setattr(mod, "_read_range", read)
    monkeypatch.setattr(mod, "_inspect", inspect)
    result = mod.sample_stream("https://example.invalid/video", len(data), ".mp4")
    assert calls == ([(0, 64)] if expected == 64 else [(0, 64), (64, expected)])
    assert result["video_bit"] == (bit or "8bit") and result["fps"] == 25


@pytest.mark.parametrize("suffix", [".mp4", ".mkv"])
def test_115_partial_probe_keeps_measured_fields_without_guessing(monkeypatch, suffix):
    mod = plugin.cloud_probe
    monkeypatch.setattr(mod, "HEAD", 16)
    header = bytes.fromhex("1a45dfa3") if suffix == ".mkv" else bytes.fromhex("00000010") + b"moov"
    data = header.ljust(32)
    partial = {"ok": True, "video_bit": None, "fps": 25, "video_codec": "H264"}
    results = iter([partial, None])
    monkeypatch.setattr(mod, "_read_range", lambda url, a, b, size: data[a:b+1])
    monkeypatch.setattr(mod, "_inspect", lambda path: next(results))
    assert mod.sample_stream("https://example.invalid/video", len(data), suffix) == partial
    assert list(results) == []


@pytest.mark.parametrize("state", ["queued", "running", "paused", "interrupted"])
def test_native_drop_queued_directory(drive, state):
    import asyncio

    async def check():
        q = drive.api._queue()
        root = drive.add("/Film", 1, True)
        child = drive.add("/Film/A.mkv", 2)
        first = await _native_action(drive, mode="direct", items=[root])
        key = first["data"]["id"]
        original = q.jobs[key]
        if state == "paused":
            q.control(key, "pause")
        elif state == "interrupted":
            q.stop()
            q = plugin.task_mod.TaskQueue(drive.api)
            drive.api._rename_queue = q
            original = q.jobs[key]
        elif state == "running":
            await asyncio.sleep(0)
        assert original["state"] == state
        worker = q.worker
        for item in [root, child, dict(root, path="/NewName")]:
            result = await _native_action(drive, mode="direct", items=[item])
            assert result["success"] and result["data"] == {"id": None, "total": 0, "skipped": 1}, result
        assert q.worker is worker and list(q.jobs) == [key] and q.jobs[key] is original
        assert original["state"] == state
        if state in ("paused", "interrupted"):
            q.control(key, "resume")
        await q.worker
        assert [fid for fid, _ in drive.calls] == ["2", "1"]
        assert len(drive.notices) == 1 and len(plugin.task_mod.TaskQueue(drive.api).listing()) == 1
    asyncio.run(check())


def test_local_drop_queued_directory_before_scanning(tmp_path, monkeypatch):
    import asyncio
    api, notices = _local_queue(tmp_path)
    folder = tmp_path / "Film"
    folder.mkdir()
    video = folder / "A.mp4"
    other = tmp_path / "B.mp4"
    for path in (video, other):
        path.write_bytes(b"video")

    async def check():
        q = api._queue()
        first = q.submit(dict(mode="direct", paths=[str(folder)]))
        q.control(first["id"], "pause")
        monkeypatch.setattr(api, "_collect_media_files", lambda *args: pytest.fail("rescanned queued directory"))
        skipped = q.submit(dict(mode="direct", paths=[str(folder), str(video)]))
        assert skipped == dict(id=None, total=0, skipped=2)
        assert len(q.jobs) == 1
        mixed = q.submit(dict(mode="direct", paths=[str(folder), str(other)]))
        assert mixed["total"] == mixed["skipped"] == 1
        assert q.jobs[mixed["id"]]["rows"][0]["path"] == str(other)
        q.control(mixed["id"], "pause")
        await q.worker
        assert not notices and len(plugin.task_mod.TaskQueue(api).jobs) == 2
    asyncio.run(check())


def test_native_drop_queued_directory_keeps_unrelated_selection(drive):
    import asyncio

    async def check():
        root = drive.add("/Film", 1, True)
        drive.add("/Film/A.mkv", 2)
        other = drive.add("/Films/B.mkv", 3)
        await _native_action(drive, mode="direct", items=[root])
        result = await _native_action(drive, mode="direct", items=[root, other, other])
        assert result["success"], result
        data = result["data"]
        assert data["total"] == 1 and data["skipped"] == 2
        q = drive.api._queue()
        assert q.jobs[data["id"]]["title"] == "B.mkv"
        assert not q.jobs[data["id"]]["scan"]
        await q.worker
        assert [fid for fid, _ in drive.calls] == ["2", "1", "3"]
        assert not any(j["pending"] for j in q.listing())
    asyncio.run(check())


def test_native_skipped_root_stays_dropped_if_it_finishes_during_lookup(drive, monkeypatch):
    import asyncio

    async def check():
        first = await drive.run(mode="direct", items=[drive.add("/Other.mkv", 3)])
        del drive.files[first["items"][0]["path"]]
        moved = drive.add("/Elsewhere/Other.mkv", 3)
        root = drive.add("/Film", 1, True)
        drive.add("/Film/A.mkv", 2)
        q = drive.api._queue()
        await _native_action(drive, mode="direct", items=[root])
        lookup = drive.mod.lookup

        async def finish_first(job, path):
            if "id" not in job and str(path) == moved["path"]:
                await q.worker
            return await lookup(job, path)

        monkeypatch.setattr(drive.mod, "lookup", finish_first)
        result = await _native_action(drive, mode="direct", items=[root, moved])
        assert result["success"], result
        assert result["data"]["total"] == result["data"]["skipped"] == 1
        await q.worker
        assert [fid for fid, _ in drive.calls] == ["3", "2", "1", "3"]
        assert not any(j["pending"] for j in q.listing())
    asyncio.run(check())


def test_native_duplicate_check_is_scoped_to_store_and_keeps_numbering_safe(drive, monkeypatch):
    import asyncio

    async def check():
        q = drive.api._queue()
        item = drive.add("/Film", 1, True)
        first = await _native_action(drive, mode="direct", items=[item])
        q.control(first["data"]["id"], "pause")
        monkeypatch.setattr(drive.mod.cloud_probe, "resolve_store", lambda s: s in ("native", "another"))
        other = drive.mod.submit(q, dict(storage="another", mode="direct", items=[item]), True)
        assert other["id"] and other["total"] == 1
        q.control(other["id"], "pause")
        conflict = await _native_action(drive, mode="direct", items=[item, drive.add("/B.mkv", 2)],
                                        overrides=dict(episode=2))
        assert not conflict["success"] and "重复提交" in conflict["message"]
        await q.worker
        assert len(q.jobs) == 2 and not drive.calls
    asyncio.run(check())


def test_native_queue_fifo_and_conflicts(drive):
    import asyncio

    async def check():
        queue = drive.api._queue()

        def submit(item):
            return drive.mod.submit(queue, dict(storage="native", mode="direct", items=[item]), True)["id"]

        a = drive.add("/A/video.mkv", 1)
        b = drive.add("/AB/video.mkv", 2)
        first = submit(a)
        second = submit(b)
        worker = queue.worker
        assert [j["state"] for j in queue.listing()] == ["queued", "queued"]
        await asyncio.sleep(0)
        assert queue.jobs[first]["state"] == "running"
        assert queue.jobs[second]["state"] == "queued"
        for duplicate in [a, b, dict(a, path="/other.mkv")]:
            assert submit(duplicate) is None
        for conflict in [dict(b, fileid="42"), drive.add("/A", 3, True)]:
            with pytest.raises(ValueError, match="重复提交"):
                submit(conflict)
        folder = submit(drive.add("/series", 4, True))
        assert submit(drive.add("/series/season/video.mkv", 5)) is None
        queue.control(folder, "cancel")
        assert queue.worker is worker
        await worker
        assert [c[0] for c in drive.calls] == ["1", "2"]
        assert queue.jobs[first]["state"] == queue.jobs[second]["state"] == "completed"
        assert queue.jobs[folder]["state"] == "cancelled"
    asyncio.run(check())


def test_native_queue_waits_for_uncertain_write(drive):
    import asyncio

    async def check():
        queue = drive.api._queue()
        drive.refused = True
        ids = [drive.mod.submit(queue, dict(storage="native", mode="direct",
               items=[drive.add(f"/{i}/video.mkv", i)]), True)["id"] for i in (1, 2, 3)]
        await queue.worker
        assert [queue.jobs[k]["state"] for k in ids] == ["interrupted", "queued", "queued"]
        assert "等待" in queue.listing()[0]["message"]
        queue.control(ids[2], "cancel")
        await queue.worker
        assert queue.jobs[ids[2]]["state"] == "cancelled"
        assert len(drive.calls) == 1
        drive.refused = False
        queue.control(ids[0], "resume")
        await queue.worker
        assert [c[0] for c in drive.calls] == ["1", "2"]
        assert queue.jobs[ids[1]]["state"] == "completed"
        assert not queue.cloud_holds()
    asyncio.run(check())


@pytest.mark.parametrize("kind", ["collection", "seasons", "unknown"])
def test_local_partial_retry_checks_unselected_siblings(tmp_path, monkeypatch, kind):
    import asyncio
    api, _ = _local_queue(tmp_path)
    root = tmp_path / "Original"
    root.mkdir()
    for name in ("A.mp4", "B.mp4"):
        (root / name).write_bytes(b"video")
    probes = []

    async def recognize(self, path, **kwargs):
        first = Path(path).stem == "A"
        movie = kind == "collection"
        return dict(media_info=dict(title="A" if movie and first else "B", year=2020,
                    type="电影" if movie else "电视剧", tmdb_id=1 if movie and first else 2),
                    meta_info=dict(begin_season=1 if first else 2, begin_episode=1))

    def probe(path):
        probes.append(Path(path).name)
        return dict(ok=len(probes) != 2, video_format="1080p", video_codec="H265")

    monkeypatch.setattr(plugin.MediaChain, "async_recognize_by_path", recognize, raising=False)
    monkeypatch.setattr(plugin.probe_mod, "probe_media", probe)

    async def check():
        q = api._queue()
        q.submit(dict(mode="direct", paths=[str(root)]))
        await q.worker
        first = q.listing()[0]
        assert first["pending"] == 2
        if kind == "unknown":
            (root / "C.mp4").write_bytes(b"extra")
        q = plugin.task_mod.TaskQueue(api)
        paths = [i["path"] for i in first["items"] if i["state"] == "failed"]
        api._rename_queue = q
        preview = await api.api_preview_selected(plugin.task_mod.Payload(
            paths=paths, exact=True, reset_correction=True))
        jid = preview["data"]["job_id"]
        await api._job_tasks()[jid]
        folder, = api._jobs()[jid]["folders"]
        if kind == "unknown":
            assert folder["status"] == "error" and not folder["preview_token"]
        elif kind == "collection":
            assert folder["status"] == "collection" and folder["new_name"] == root.name
        else:
            assert folder["status"] == "ready" and "S02" not in folder["new_name"]
        q.submit(dict(mode="direct", exact=True, paths=paths))
        await q.worker
        assert probes == ["A.mp4", "B.mp4", "B.mp4", "B.mp4"]
        assert not (root / "B.mp4").exists()
        parent, = [p for p in tmp_path.iterdir() if p.is_dir()]
        if kind == "seasons":
            assert parent != root and "S02" not in parent.name
        else:
            assert parent == root
        assert all(Path(r["path"]).exists() for j in q.listing() for r in j["items"])
    asyncio.run(check())


@pytest.mark.parametrize("kind", ["collection", "seasons", "changed"])
def test_native_partial_retry_checks_unselected_siblings(drive, monkeypatch, kind):
    import asyncio

    async def preview(path, **kwargs):
        result = await drive.preview(path, **kwargs)
        first = path.stem == "A"
        title = "A" if first and kind == "collection" else "B"
        season = 1 if first else 2
        result["recognized"].update(title=title, tmdb_id=ord(title), season=season)
        result["new_name"] = f"{title}.S0{season}E01.1080p.mkv"
        return result

    async def check():
        drive.api._preview_one = preview
        root = drive.add("/Original", 1, True)
        drive.add("/Original/A.mkv", 2)
        drive.add("/Original/B.mkv", 3)
        cache = drive.mod.cloud_probe.cache
        read = cache.read
        with monkeypatch.context() as patch:
            patch.setattr(cache, "read", lambda key: (None, "探测失败") if key[2] == "3" else read(key))
            first = await drive.run(mode="direct", items=[root])
        assert first["pending"] == 2
        if kind == "changed":
            drive.files["/Original/B.S01E01.1080p.mkv"].modify_time += 1
        drive.api._rename_queue = plugin.task_mod.TaskQueue(drive.api)
        failed = [r for r in drive.records(first) if r["fileid"] != "2"]
        result = await drive.run(mode="direct", records=failed)
        assert result["total"] == 2
        assert drive.inputs == ["A.mkv", "B.mkv"]
        if kind == "seasons":
            assert [c[0] for c in drive.calls] == ["2", "3", "1"]
            assert "S02" not in drive.calls[-1][1]
        else:
            assert [c[0] for c in drive.calls] == ["2", "3"]
            assert "/Original" in drive.files
        assert all(r["path"] in drive.files for j in drive.api._queue().listing() for r in j["items"])
    asyncio.run(check())


@pytest.mark.parametrize("state", ["running", "paused", "interrupted"])
def test_native_restart_holds_unconfirmed_storage(drive, state):
    import asyncio

    async def check():
        q = drive.api._queue()
        key = drive.mod.submit(q, dict(storage="native", mode="direct",
                               items=[drive.add("/A.mkv", 1)]), True)["id"]
        q.worker.cancel()
        job = q.jobs[key]
        job["state"] = "running"
        row = job["rows"][0]
        await drive.mod.prepare(q, job, row, 0)
        await drive.mod.apply(q, job, row)
        row["state"] = "writing"
        job["state"] = state
        q.save(job)
        resumed = plugin.task_mod.TaskQueue(drive.api)
        other = drive.mod.submit(resumed, dict(storage="native", mode="direct",
                                  items=[drive.add("/other/B.mkv", 2)]), True)["id"]
        await resumed.worker
        assert resumed.jobs[other]["state"] == "queued"
        assert not resumed.blocked(dict(storage="another", id="x"), resumed.cloud_holds())
        resumed.control(key, "resume")
        await resumed.worker
        assert [c[0] for c in drive.calls] == ["1", "2"]
        assert not resumed.cloud_holds()
    asyncio.run(check())


@pytest.mark.parametrize("action", ["release", "pause", "cancel"])
def test_native_busy_probe_waits_for_preview(drive, monkeypatch, action):
    import asyncio
    mod = drive.mod.cloud_probe
    cache = mod.ProbeCache()
    monkeypatch.setattr(mod, "LOCK_TIMEOUT", 0.02)
    monkeypatch.setattr(mod, "cache", cache)
    monkeypatch.setattr(mod, "fetch", lambda key: dict(ok=True, video_format="1080p", video_codec="H265"))

    async def check():
        cache.lock.acquire()
        try:
            q = drive.api._queue()
            key = drive.mod.submit(q, dict(storage="native", mode="direct",
                                   items=[drive.add("/A.mkv", 1)]), True)["id"]
            async def waiting():
                while "等待探测" not in q.jobs[key].get("current", ""):
                    await asyncio.sleep(0.005)
            await asyncio.wait_for(waiting(), 2)
            assert q.jobs[key]["state"] == "running" and not drive.calls
            if action != "release":
                q.control(key, action)
                await asyncio.wait_for(q.worker, 2)
                assert not drive.calls
                if action == "cancel":
                    assert q.jobs[key]["state"] == "cancelled"
                    return
                assert q.jobs[key]["state"] == "paused"
                q.control(key, "resume")
        finally:
            cache.lock.release()
        await asyncio.wait_for(q.worker, 3)
        assert q.jobs[key]["state"] == "completed" and len(drive.calls) == 1
    asyncio.run(check())


def test_native_retry_just_folder_does_not_reprocess_files(drive):
    import asyncio

    async def check():
        root = drive.add("/Original", 1, True)
        drive.add("/Original/A.mkv", 2)
        drive.add("/Show.S01.1080p", 3, True)
        first = await drive.run(mode="direct", items=[root])
        folder, = [r for r in first["items"] if r["state"] == "failed"]
        assert folder["folder_only"]
        del drive.files["/Show.S01.1080p"]
        again = await drive.run(mode="direct", records=[dict(fileid="1", operation_id=first["id"])])
        assert again["total"] == again["success"] == 1
        assert drive.inputs == ["A.mkv"] and [c[0] for c in drive.calls] == ["2", "1"]
        assert "/Show.S01.1080p/Show.S01E01.1080p.mkv" in drive.files
    asyncio.run(check())


def test_local_folder_only_retry_moves_unchanged_history(tmp_path, monkeypatch):
    import asyncio
    api, _ = _local_queue(tmp_path)
    root = tmp_path / "Original"
    root.mkdir()
    video = root / "Show.S01E01.1080p.mkv"
    video.write_bytes(b"test")
    target = tmp_path / "Show.S01.1080p"
    target.mkdir()
    probes = []

    async def preview(path, **kwargs):
        probes.append(path.name)
        return dict(path=str(path), new_name=path.name, status="same",
                    recognized=dict(title="Show", type="电视剧", tmdb_id=1, season=1, episode=1),
                    probe=dict(ok=True, video_format="1080p", video_codec="H265"))

    monkeypatch.setattr(api, "_preview_one", preview)

    async def check():
        q = api._queue()
        q.submit(dict(mode="direct", paths=[str(root)]))
        await q.worker
        row, = [r for r in q.listing()[0]["items"] if r["state"] == "failed"]
        assert row["folder_only"]
        target.rmdir()
        q.submit(dict(mode="direct", exact=True, paths=[str(root)]))
        await q.worker
        assert q.listing()[0]["total"] == q.listing()[0]["success"] == 1
        assert probes == [video.name]
        assert (target / video.name).is_file()
        reloaded = plugin.task_mod.TaskQueue(api)
        assert reloaded.listing()[1]["items"][0]["path"] == str(target / video.name)
    asyncio.run(check())


@pytest.mark.parametrize("writing", [False, True])
def test_upgrade_native_pending_folder_plan_never_uses_partial_name(drive, writing):
    import asyncio

    async def check():
        q = drive.api._queue()
        root = drive.add("/Original", 1, True)
        drive.add("/Original/Unselected.mkv", 2)
        selected = drive.add("/Original/B.mkv", 3)
        key = drive.mod.submit(q, dict(storage="native", mode="direct", items=[root, selected]), True)["id"]
        q.worker.cancel()
        job = q.jobs[key]
        job.pop("exact")
        job.update(state="running", scan=False)
        video, folder = job["rows"]
        await drive.mod.prepare(q, job, video, 0)
        folder["target"] = "UnsafePartialName"
        if writing:
            await drive.mod.apply(q, job, video)
            video["state"] = "writing"
        q.save(job)
        resumed = plugin.task_mod.TaskQueue(drive.api)
        assert bool(resumed.cloud_holds()) == writing
        resumed.control(key, "resume")
        await resumed.worker
        assert [c[0] for c in drive.calls] == ["3"]
        assert "/Original/Unselected.mkv" in drive.files
        assert resumed.listing()[0]["pending"] == 1
        assert not resumed.cloud_holds()
    asyncio.run(check())
