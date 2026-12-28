"""Movie collection handling from directory selection through restore."""
import asyncio
from pathlib import Path

from mp_fixture import drive, plugin, _local_queue


FILMS = {
    "Sunrise": "爱在黎明破晓前.Before.Sunrise.1995.1080p.FLAC.2.0-A",
    "Sunset": "爱在日落黄昏时.Before.Sunset.2004.2160p.DDP.5.1-B",
    "Midnight": "爱在午夜降临前.Before.Midnight.2013.1080p.DTS.5.1-C",
}


def movie(path):
    key = next(k for k in FILMS if k in path.name)
    return dict(type="电影", title=key, tmdb_id=list(FILMS).index(key)+1)


async def cloud_preview(path, **opts):
    rec = movie(path)
    return dict(status="ready", recognized=rec, probe=opts["remote_probe"],
                new_name=FILMS[rec["title"]] + ".mkv")


def test_cloud_movie_collection_renames_children_and_restores(drive):
    root = drive.add("/爱在三部曲", 100, True)
    for i, key in enumerate(FILMS):
        folder = "/爱在三部曲/" + key
        drive.add(folder, 10+i, True)
        drive.add(folder + "/" + key + ".mkv", i+1)
    original = set(drive.files)
    drive.api._preview_one = cloud_preview

    async def check():
        job = await drive.run(mode="direct", items=[root])
        assert (job["success"], job["same"], job["failed"]) == (6, 1, 0)
        assert {fid for fid, _ in drive.calls[:3]} == {"1","2","3"}
        assert {fid for fid, _ in drive.calls[3:]} == {"10","11","12"}
        for name in FILMS.values():
            assert f"/爱在三部曲/{name}/{name}.mkv" in drive.files
        assert all(r["path"] in drive.files for r in job["items"])
        drive.api._rename_queue = plugin.task_mod.TaskQueue(drive.api)
        records = [r for r in drive.records(job) if r["fileid"] != "100"]
        restored = await drive.run(mode="restore", records=records)
        assert restored["success"] == 6 and set(drive.files) == original
    asyncio.run(check())


def test_local_collection_correct_files_still_rename_folders(tmp_path):
    api, _ = _local_queue(tmp_path)
    root = tmp_path / "我喜欢的电影"
    for key, name in FILMS.items():
        (root / key).mkdir(parents=True)
        (root / key / (name+".mkv")).write_bytes(key.encode())

    async def preview(path, **opts):
        return dict(path=str(path), new_name=path.name, status="same", recognized=movie(path),
                    probe=dict(ok=True, video_format="1080p", video_codec="H265"))

    async def check():
        api._preview_one = preview
        q = api._queue()
        q.submit(dict(mode="direct", paths=[str(root)]))
        await q.worker
        job = q.listing()[0]
        assert job["success"] == 3 and job["same"] == 4 and not job["pending"]
        for key, name in FILMS.items():
            assert (root / name / (name+".mkv")).read_bytes() == key.encode()
        assert all(Path(r["path"]).exists() for r in job["items"])
        q.submit(dict(mode="restore", records=[r for r in job["items"] if r["id"]]))
        await q.worker
        assert {p.name for p in root.iterdir()} == set(FILMS)
    asyncio.run(check())

def test_movie_folder_one_child_keeps_wrapper_and_ignores_extras(drive):
    drive.api._preview_one = cloud_preview
    root = drive.add("/私人收藏", 1, True)
    drive.add("/私人收藏/原名", 2, True)
    drive.add("/私人收藏/原名/Sunrise.mkv", 3)
    drive.add("/私人收藏/原名/Interviews", 4, True)
    drive.add("/私人收藏/原名/Interviews/导演访谈.mkv", 5)
    job = asyncio.run(drive.run(mode="direct", items=[root]))
    assert job["success"] == 2 and not job["pending"]
    assert [fid for fid, _ in drive.calls] == ["3", "2"]
    assert f"/私人收藏/{FILMS['Sunrise']}/Interviews/导演访谈.mkv" in drive.files


def test_movie_folder_cloud_collision_retry_only_moves_directory(drive):
    drive.api._preview_one = cloud_preview
    root = drive.add("/Library", 1, True)
    drive.add("/Library/Original", 2, True)
    drive.add("/Library/Original/Sunrise.mkv", 3)
    conflict = "/Library/" + FILMS["Sunrise"]
    drive.add(conflict, 4, True)

    async def run():
        first = await drive.run(mode="direct", items=[root])
        assert first["pending"] == 1 and drive.files[conflict].fileid == "4"
        assert [fid for fid, _ in drive.calls] == ["3"]
        del drive.files[conflict]
        job = await drive.run(mode="direct", records=[dict(operation_id=first["id"], fileid="2")])
        assert job["success"] == 1 and drive.files[conflict].fileid == "2"
        assert [fid for fid, _ in drive.calls] == ["3", "2"]
        assert all(r["path"] in drive.files for j in drive.api._queue().listing() for r in j["items"])
    asyncio.run(run())


def test_movie_folder_multiple_titles_and_unselected_parent(drive):
    drive.api._preview_one = cloud_preview
    root = drive.add("/Films", 1, True)
    drive.add("/Films/Favorites", 2, True)
    drive.add("/Films/Favorites/Sunrise.mkv", 3)
    drive.add("/Films/Favorites/Sunset.mkv", 4)
    single = drive.add("/Loose/Midnight.mkv", 5)
    result = asyncio.run(drive.run(mode="direct", items=[root, single]))
    assert result["success"] == 3 and not result["pending"]
    assert {fid for fid, _ in drive.calls} == {"3","4","5"}


def test_movie_folder_preview_and_direct_agree(tmp_path, monkeypatch):
    api, _ = _local_queue(tmp_path)
    root = tmp_path / "收藏"
    for key in FILMS:
        (root / key).mkdir(parents=True)
        (root / key / (key+".mkv")).write_bytes(b"video")

    async def recognize(self, path, **kwargs):
        if not str(path).endswith(".mkv"):
            return {}
        rec = movie(Path(path))
        rec["year"] = 2000 + rec["tmdb_id"]
        return dict(media_info=rec, meta_info={})

    monkeypatch.setattr(plugin.MediaChain, "async_recognize_by_path", recognize, raising=False)
    monkeypatch.setattr(plugin.probe_mod, "probe_media", lambda path: dict(
        ok=True, video_format="1080p", video_codec="H265", video_bit="10bit", audio_codec="DDP"))

    async def check():
        previews = []
        for single in (True, False):
            request = (api._start_directory_job(root) if single else
                       api._start_selection_job(sorted(root.rglob("*.mkv")), [root]))
            key = request["job_id"]
            await api._job_tasks()[key]
            data = api._jobs()[key]
            assert data["state"] == "done"
            folders = {Path(r["path"]): r for r in data["folders"]}
            assert folders[root]["status"] == "collection" and folders[root]["new_name"] == root.name
            assert len(folders) == 4
            for item in data["items"]:
                assert folders[Path(item["path"]).parent]["new_name"] == Path(item["new_name"]).stem
            previews.append({p: r["new_name"] for p, r in folders.items()})
        assert previews[0] == previews[1]
        queue = api._queue()
        queue.submit(dict(mode="direct", paths=[str(root)]))
        await queue.worker
        job = queue.listing()[0]
        assert job["success"] == 6 and not job["pending"], job
        for folder, name in previews[0].items():
            if folder != root:
                assert (root / name / (name + ".mkv")).exists()
        queue.submit(dict(mode="restore", records=[r for r in job["items"] if r["id"]]))
        await queue.worker
        assert all((root / key / (key + ".mkv")).exists() for key in FILMS)
    asyncio.run(check())
