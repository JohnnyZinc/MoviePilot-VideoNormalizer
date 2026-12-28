"""Supplemental video behavior at queue and preview boundaries."""
import asyncio
from pathlib import PurePosixPath
import pytest
from mp_fixture import drive, plugin, _local_queue


def storage(drive):
    async def movie(path, **opts):
        result = await drive.preview(path, **opts)
        result["recognized"].update(type="电影", title="功夫")
        result["new_name"] = "功夫.2004.1080p.mkv"
        return result

    drive.api._preview_one = movie
    writes = []

    def create_folder(fileitem, name):
        dest = fileitem.path + "/" + name
        writes.append(dest)
        drive.add(dest, 91, True)
        return drive.files[dest]

    def move_item(fileitem, path, new_name):
        dest = (PurePosixPath(path) / new_name).as_posix()
        assert dest not in drive.files and new_name == fileitem.name
        writes.append(dest)
        drive.files[dest] = drive.files.pop(fileitem.path)
        fileitem.path = dest
        fileitem.modify_time += 1
        return fileitem

    drive.create_folder = create_folder
    drive.move_item = move_item
    return writes


def test_extras_cloud_movie_move_and_restore(drive):
    writes = storage(drive)

    async def run():
        root = drive.add("/Film", 1, True)
        drive.add("/Film/Film.2004.mkv", 2)
        drive.add("/Film/导演访谈.mkv", 3)
        drive.add("/Film/Film.sample.mkv", 4)
        job = await drive.run(mode="direct", items=[root])
        assert drive.inputs == ["Film.2004.mkv"]
        assert job["state"] == "completed" and job["extras"] == 2
        assert writes == ["/Film/Interviews", "/Film/Interviews/导演访谈.mkv"]
        item = next(i for i in job["items"] if i["fileid"] == "3")
        assert item["id"] and item["path"] in drive.files and "/Interviews/" in item["path"]
        assert [i for i, _ in drive.calls] == ["2", "1"]
        restore = await drive.run(mode="restore", records=[dict(fileid="3", operation_id=job["id"])])
        assert restore["success"] == 1
        assert writes[-1] == str(PurePosixPath(item["path"]).parent.parent / "导演访谈.mkv")
        assert not restore["items"][0]["id"]
    asyncio.run(run())


@pytest.mark.parametrize("mode", ["organize", "preserve"])
def test_extras_local_movie_history_and_rollback(tmp_path, mode):
    api, _ = _local_queue(tmp_path)
    api.init_plugin({"extras_mode": mode})
    folder = tmp_path / "Film"
    folder.mkdir()
    video = folder / "Film.2004.1080p.mkv"
    video.write_bytes(b"movie")
    interview = folder / "导演访谈.mkv"
    interview.write_bytes(b"bonus")

    async def preview(path, **kwargs):
        assert path == video
        return dict(path=str(path), new_name=path.name, status="same",
                    recognized=dict(title="Film", type="电影", tmdb_id=1, year=2004),
                    probe=dict(ok=True, video_format="1080p", video_codec="H265"))

    api._preview_one = preview

    async def check():
        q = api._queue()
        q.submit(dict(mode="direct", paths=[str(folder)]))
        await q.worker
        job = q.listing()[0]
        assert job["state"] == "completed", job
        row, = [r for r in job["items"] if r.get("extra")]
        new_root = tmp_path / video.stem
        assert (new_root / video.name).read_bytes() == b"movie"
        if mode == "preserve":
            assert row["state"] == "same" and (new_root / interview.name).exists()
            return
        moved = new_root / "Interviews" / interview.name
        assert moved.read_bytes() == b"bonus" and str(moved) == row["path"]
        q.submit(dict(mode="restore", records=[row]))
        await q.worker
        assert not moved.exists() and (new_root / interview.name).read_bytes() == b"bonus"
    asyncio.run(check())


@pytest.mark.parametrize("name, category", [
    ("导演访谈.mkv", "Interviews"), ("独家专访.mp4", "Interviews"),
    ("Film-trailer.mkv", "Trailers"), ("Film-behindthescenes.mp4", "Behind The Scenes"),
    ("Film-deleted.mkv", "Deleted Scenes"), ("制作特辑.mkv", "Featurettes"),
    ("Film.sample.mkv", "Samples"), ("Interviews/演员甲.mkv", "Interviews"),
    ("The.Interview.2014.1080p.mkv", None), ("Short.Circuit.1986.mkv", None),
    ("Show.S01E02.Trailer.mkv", None), ("Director's Cut.mkv", None),
])
def test_extras_categories(name, category):
    assert plugin.task_mod.extras.classify(PurePosixPath("/Film", name)) == category


def test_extras_cloud_conflict(drive):
    writes = storage(drive)
    root = drive.add("/Film", 1, True)
    drive.add("/Film/Film.mkv", 2)
    drive.add("/Film/导演访谈.mkv", 3)
    drive.add("/Film/Interviews", 4, True)
    drive.add("/Film/Interviews/导演访谈.mkv", 5)
    job = asyncio.run(drive.run(mode="direct", items=[root]))
    assert job["failed"] == 2 and job["success"] == 1 and not writes
    assert drive.files["/Film/导演访谈.mkv"].fileid == "3"
    assert drive.files["/Film/Interviews/导演访谈.mkv"].fileid == "5"


def test_extras_only_retries_old_interview_and_parent(drive, monkeypatch):
    writes = storage(drive)
    root = drive.add("/Film", 1, True)
    drive.add("/Film/Film.mkv", 2)
    drive.add("/Film/导演访谈.mkv", 3)

    async def run():
        with monkeypatch.context() as patch:
            patch.setattr(plugin.task_mod.extras, "classify", lambda path: None)
            movie = drive.api._preview_one

            async def legacy(path, **opts):
                if path.stem == "导演访谈":
                    return dict(status="unrecognized")
                return await movie(path, **opts)

            patch.setattr(drive.api, "_preview_one", legacy)
            first = await drive.run(mode="direct", items=[root])
        assert first["success"] == 1 and first["pending"] == 2
        drive.api._rename_queue = plugin.task_mod.TaskQueue(drive.api)
        retry = await drive.run(mode="direct", records=[r for r in drive.records(first) if r["fileid"] != "2"])
        assert retry["success"] == 2 and not retry["pending"], retry
        assert writes == ["/Film/Interviews", "/Film/Interviews/导演访谈.mkv"]
        assert [fid for fid, name in drive.calls] == ["2", "1"]
        assert drive.inputs == ["Film.mkv"]
        assert all(item["path"] in drive.files for job in drive.api._queue().listing() for item in job["items"])
    asyncio.run(run())


@pytest.mark.parametrize("phase", ["create", "move"])
def test_extras_uncertain_cloud_side_effect_resumes_once(drive, phase):
    writes = storage(drive)
    root = drive.add("/Film", 1, True)
    drive.add("/Film/Film.mkv", 2)
    drive.add("/Film/导演访谈.mkv", 3)
    lookup = drive.get_file_item_strict
    failed = []

    def disconnected(**kwargs):
        if len(writes) == (1 if phase == "create" else 2) and not failed:
            failed.append(True)
            raise TimeoutError("PRIVATE")
        return lookup(**kwargs)

    drive.get_file_item_strict = disconnected

    async def run():
        first = await drive.run(mode="direct", items=[root])
        assert first["state"] == "interrupted" and "PRIVATE" not in str(first)
        drive.api._rename_queue = plugin.task_mod.TaskQueue(drive.api)
        result = await drive.run(action="resume", id=first["id"])
        assert result["state"] == "completed", result
        assert writes == ["/Film/Interviews", "/Film/Interviews/导演访谈.mkv"]
    asyncio.run(run())


def test_extras_preview_skips_probe_and_recognition(tmp_path):
    api, _ = _local_queue(tmp_path)

    async def check():
        req = plugin.task_mod.Payload(name="导演访谈.mkv", parents=["Film"])
        response = await api.api_cloud_preview(req)
        assert response["success"] and response["data"]["extra"] == "Interviews"
        assert not response["data"]["preview_token"]
    asyncio.run(check())


@pytest.mark.parametrize("name", ["The Interview.mkv", "The Big Short.mkv", "采访.mkv", "Specials/Film.S00E01.mkv"])
def test_extras_do_not_consume_titles_or_numbered_specials(name):
    assert not plugin.task_mod.extras.classify(PurePosixPath("/Film", name))


def test_extras_preserve_movie_and_sample_without_cloud_calls(drive):
    writes = storage(drive)
    drive.api.init_plugin({"extras_mode": "preserve"})
    folder = drive.add("/Film", 1, True)
    drive.add("/Film/Film.2004.mkv", 2)
    drive.add("/Film/导演访谈.mkv", 3)
    drive.add("/Film/Sample.mkv", 4)
    job = asyncio.run(drive.run(mode="direct", items=[folder]))
    assert job["success"] == 2 and job["same"] == 2 and job["pending"] == 0
    assert not writes and drive.inputs == ["Film.2004.mkv"]


def test_extras_local_no_replace(tmp_path):
    source = tmp_path / "导演访谈.mkv"
    source.write_bytes(b"source")
    destination = tmp_path / "Interviews" / source.name
    destination.parent.mkdir()
    destination.write_bytes(b"existing")
    with pytest.raises(OSError):
        plugin.task_mod.extras.move_local(source, destination)
    assert destination.read_bytes() == b"existing" and source.read_bytes() == b"source"


def test_extras_cloud_unaccompanied_interview_never_moves(drive):
    writes = storage(drive)
    root = drive.add("/Film", 1, True)
    drive.add("/Film/导演访谈.mkv", 2)
    job = asyncio.run(drive.run(mode="direct", items=[root]))
    assert job["same"] == 2 and not job["pending"]
    assert not writes and not drive.calls and not drive.inputs
