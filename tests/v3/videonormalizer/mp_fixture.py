"""Isolated MoviePilot and native 115 adapters for integration tests."""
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


def _local_queue(tmp_path):
    import copy
    api = plugin.VideoNormalizer()
    data, notices = {}, []
    api.get_data = lambda k: copy.deepcopy(data.get(k))
    api.save_data = lambda k, v: data.update({k: copy.deepcopy(v)})
    api.get_data_path = lambda: tmp_path
    api.post_message = lambda **kw: notices.append(kw)
    return api, notices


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
    monkeypatch.setattr(mod.cloud_probe.cache, "read", lambda key, **kwargs:
        (dict(ok=True, video_format="1080p", video_codec="H265"), "实测"))
    return drive


async def _native_action(drive, **body):
    return await drive.api.api_cloud_task(
        plugin.task_mod.Payload(storage="native", **body), types.SimpleNamespace(is_superuser=True))
