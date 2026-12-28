"""Serial local and native 115 rename queue. Only unfinished tasks keep an execution plan."""
import asyncio
import json
import logging
import os
import re
import sqlite3
import time
import uuid
from collections import Counter
from contextlib import closing
from pathlib import Path, PurePosixPath

from . import extras
from .task_progress import TaskProgress

log = logging.getLogger(__name__)
ACTIVE = {"queued", "running", "paused", "interrupted"}
DONE = {"ok", "failed", "same", "cancelled"}


def queued_selection(jobs, storage=None):
    """Items already covered by unfinished direct naming, before scanning new roots."""
    path_type = PurePosixPath if storage else Path
    items, folders = set(), set()
    for job in jobs:
        if job.get("storage") != storage or job["state"] not in ACTIVE or job["mode"] != "direct":
            continue
        for row in job["rows"]:
            path = path_type(row["path"])
            items.add(row["fileid"] if storage else path)
            if row["folder"] and not job.get("exact", True):
                folders.add(path)
            # Successful rows retain their original paths until the batch finishes.
            if row["state"] == "ok" and row.get("target"):
                current = path.with_name(row["target"])
                if not storage:
                    items.add(current)
                if path in folders:
                    folders.add(current)
    return items, folders


def submission_result(job, skipped):
    result = dict(id=job["id"] if job else None, total=len(job["rows"]) if job else 0)
    if skipped:
        result["skipped"] = skipped
    return result


def identity(path):
    st = path.stat()
    key = [st.st_dev, st.st_ino]
    if not path.is_dir():
        key.extend([st.st_size, st.st_mtime_ns])
    return key


# A season is an immediate child of a selected series directory. Avoid
# treating arbitrary descendants (extras, individual episode folders) as seasons.
_SEASON = re.compile(r"(?:s(?:eason)?[ ._-]*\d{1,3}(?!\d|e\d)|第[零一二三四五六七八九十百两\d]+季)", re.I)
_EXTRAS = re.compile(r"^(?:extras?|bonus|samples?|trailers?|特典|花絮|预告)(?:$|[ ._-])", re.I)


def season_folders(roots, files, remote=False):
    """Only infer season folders inside the requested roots, never loose files."""
    roots = set(roots)
    result = set()
    episode_seasons = {}
    for path in files:
        for parent in path.parents:
            if parent.parent not in roots or parent in roots or parent.parent == parent:
                continue
            if _EXTRAS.match(parent.name) or re.search(r"S\d+E\d+", parent.name, re.I) or (not remote and parent.is_symlink()):
                continue
            if _SEASON.search(parent.name) or re.fullmatch(r"\d{1,3}", parent.name):
                result.add(parent)
            if parent == path.parent:
                match = re.search(r"(?<![A-Za-z0-9])S(\d{1,3})E\d+", path.name, re.I)
                if match:
                    episode_seasons.setdefault(parent, set()).add(int(match[1]))
    # A title/year-only directory may also be a season. Require sibling
    # evidence, then verify the actual work and season after recognition.
    for parent, seasons in episode_seasons.items():
        if len(seasons) == 1 and any(other.parent == parent.parent and len(values) == 1 and values != seasons
                                     for other, values in episode_seasons.items()):
            result.add(parent)
    return sorted(result, key=str)


def movie_folders(roots, files):
    """Consider only direct children with a loose main feature under a selected root."""
    roots = set(roots)
    return {p.parent for p in files if p.parent.parent in roots and p.parent not in roots
            and not extras.classify(p) and not _EXTRAS.match(p.parent.name)
            and p.parent.name.casefold() not in {"bdmv", "video_ts", "stream", "certificate"}}


def single_movie(folder, children):
    return (bool(children) and not multiple_works(children)
            and all((c.get("recognized") or {}).get("type") == "电影"
                    and type(folder)(c["path"]).parent == folder and c.get("new_name")
                    for c in children))


def movie_container(folder, children):
    # A wrapper stays intact even if it currently contains only one film.
    return bool(children) and all((c.get("recognized") or {}).get("type") == "电影"
                                  and type(folder)(c["path"]).parent != folder for c in children)


def inferred_previews(roots, files, items, *, movies=True):
    seasons = set(season_folders(roots, files))
    candidates = movie_folders(roots, files) if movies else set()
    for folder in sorted(seasons | candidates, key=str):
        children = [it for it in items if not it.get("extra") and folder in Path(it["path"]).parents]
        if single_movie(folder, children) or (folder in seasons and single_season(children)):
            yield folder


def prepare_order(queue, job):
    """Freeze directory identities at scan time, then admit only proven movie folders."""
    rows = job["rows"]
    for index, row in extras.numbered(rows):
        if row["folder"]:
            break
        yield index, row
    if not any(r.get("movie_candidate") for r in rows):
        yield from ((i, r) for i, r in enumerate(rows) if r["folder"])
        return
    if job["state"] != "running" or job.get("cancel"):
        return
    path_type = PurePosixPath if job.get("storage") else Path
    candidates = {path_type(r["path"]): [] for r in rows if r.get("movie_candidate")}
    for file in rows:
        if not file["folder"] and not file.get("extra"):
            for parent in path_type(file["path"]).parents:
                if parent in candidates:
                    candidates[parent].append(file.get("child") or {})
    kept = []
    for row in rows:
        if row.pop("movie_candidate", False):
            folder = path_type(row["path"])
            if not single_movie(folder, candidates[folder]):
                continue
        row["pos"] = len(kept)
        kept.append(row)
    rows[:] = kept
    queue.save(job)
    yield from ((i, r) for i, r in enumerate(rows) if r["folder"])


def single_season(items):
    series = set()
    for item in items:
        rec = item.get("recognized") or {}
        if rec.get("type") != "电视剧" or rec.get("season") is None:
            return False
        series.add((rec.get("tmdb_id") or rec.get("media_id") or rec.get("title"), rec["season"]))
    return len(series) == 1


def sibling_items(siblings):
    """Use verified siblings for naming only. They never enter the write plan."""
    for path, media in siblings.items():
        if not media:
            raise ValueError("有未核实的视频，已保留目录，请重新选择完整目录")
        yield dict(path=path, new_name=Path(path).name, recognized=media)


def multiple_works(children):
    works = {(rec.get("type"), rec.get("tmdb_id") or rec.get("media_id") or rec.get("title"))
             for child in children if (rec := child.get("recognized"))}
    return len(works) > 1


def folder_children(rows, folder, siblings):
    children = []
    path_type = type(folder)
    for row in rows:
        if row["folder"] or row.get("extra") or folder not in path_type(row["path"]).parents:
            continue
        if "child" not in row:
            raise ValueError("子项未完成，已保留目录")
        children.append(row["child"])
    children.extend(sibling_items(siblings))
    extras.movie_context(rows, children, path_type)
    if not children and any(r.get("extra") and folder in path_type(r["path"]).parents for r in rows):
        return []
    if not children:
        raise ValueError("缺少可用的子文件，已保留目录")
    return [] if multiple_works(children) or movie_container(folder, children) else children


def local_siblings(folder, selected, known):
    """Check exact selections against disk. Fail closed on incomplete listings."""
    from . import DIRECTORY_MAX_FILES, _is_media_path

    def fail(error):
        raise error

    siblings = {}
    count = 0
    for base, dirs, files in os.walk(folder, onerror=fail):
        if any((Path(base) / name).is_symlink() for name in dirs):
            raise ValueError("目录包含符号链接，已保留目录")
        for name in files:
            path = Path(base) / name
            if not _is_media_path(path):
                continue
            count += 1
            if count > DIRECTORY_MAX_FILES:
                raise ValueError("目录视频过多，已保留目录")
            if path not in selected and not extras.classify(path):
                old = known.get(path)
                valid = old and not path.is_symlink() and old.get("stamp") == identity(path)
                siblings[str(path)] = old["media"] if valid else None
    return siblings


def notification_names(job):
    """Capture root names before compacting rows. Never report a failed target as applied."""
    rows = job["rows"]
    folders = {Path(r["path"]) for r in rows if r["folder"]}
    roots = [r for r in rows if not any(p in folders for p in Path(r["path"]).parents)]
    lines = []
    for row in roots[:5]:
        before = Path(row["path"]).name
        original = row.get("initial") or before
        current = row["target"] if row["state"] == "ok" else before
        kind = "文件夹" if row["folder"] else "文件"
        if original != before:
            lines.append(f"最初{kind}：{original}")
        lines.append(f"原{kind}：{before}")
        lines.append(f"现{kind}：{current}" + ("（未改名）" if before == current else ""))
    if len(roots) > 5:
        lines.append(f"另有 {len(roots) - 5} 项，详见任务记录")
    return lines


def options(body):
    from . import _normalise_candidate_spec, _normalise_recognition_overrides
    overrides = _normalise_recognition_overrides(body.get("overrides"))
    candidate = _normalise_candidate_spec(body.get("candidate"))
    return dict(overrides=overrides, candidate=candidate, reset_correction=True,
                overrides_provided=True)


def for_index(settings, index):
    args = dict(settings)
    overrides = dict(args["overrides"])
    if overrides.get("episode") is not None:
        overrides["episode"] += index
    args["overrides"] = overrides
    return args


class Payload:
    def __init__(self, **data):
        self.data = data

    async def json(self):
        return self.data


def counts(job):
    states = Counter(row["state"] for row in job["rows"])
    return dict(total=len(job["rows"]), extras=sum(bool(r.get("extra")) for r in job["rows"]), done=sum(states[k] for k in DONE),
                success=states["ok"], failed=states["failed"], same=states["same"],
                exceptions=sum(bool(row.get("exception")) for row in job["rows"]))


_EPISODE = re.compile(r"\b(S\d+)E\d+(?:-E\d+)?\b", re.I | re.ASCII)


def episode_spec(name):
    match = _EPISODE.search(name)
    if not match:
        return None
    pattern = name[:match.start()] + "{}" + name[match.end():]
    stem, ext = os.path.splitext(pattern)
    return match[1].upper(), (stem, ext.lower())


def mark_exceptions(rows):
    groups = {}
    for row in rows:
        name = row.get("target", "")
        if row["folder"] or row.get("extra") or not (spec := episode_spec(name)):
            continue
        season, pattern = spec
        key = (Path(row["path"]).parent, season)
        groups.setdefault(key, []).append((row, pattern))
    for group in groups.values():
        common = Counter(pattern for _, pattern in group).most_common(1)[0][0]
        for row, pattern in group:
            row["exception"] = pattern != common


def auto_error(item, settings):
    if item.get("status") not in ("ready", "same", "collection"):
        return item.get("error") or "未识别到作品，请指定 TMDB 或手动填写"
    rec = item.get("recognized") or {}
    probe = item.get("probe") or {}
    if not probe.get("ok") or not probe.get("video_format") or not probe.get("video_codec"):
        return probe.get("error") or "无法确认视频规格，请预览核对"
    if not rec.get("title") or rec.get("type") not in ("电视剧", "电影"):
        return "无法确认作品标题或类型"
    if not (rec.get("tmdb_id") or rec.get("media_id") or settings["overrides"].get("title")):
        return "缺少作品 ID，请手动指定作品"
    if rec["type"] == "电视剧" and (rec.get("season") is None or rec.get("episode") is None):
        return "缺少季号或集号"
    if item.get("needs_review") or len(item.get("candidates") or []) > 1:
        return "存在多个候选或识别冲突，请预览核对"
    return ""


class TaskQueue:
    def __init__(self, plugin):
        self.plugin = plugin
        self.worker = None
        self.progress = TaskProgress()
        self.cloud_read_limits = {}
        self.history = None
        self.scan_lock = asyncio.Lock()
        self.stopped = False
        self.local_revision = 0
        self.path = plugin.get_data_path() / "rename-tasks.sqlite3"
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, body TEXT NOT NULL)")
            db.execute("CREATE TABLE IF NOT EXISTS steps (job TEXT, pos INTEGER, body TEXT NOT NULL, PRIMARY KEY(job,pos))")
            self.jobs = {key: dict(json.loads(body), rows=[]) for key, body in db.execute("SELECT id,body FROM jobs ORDER BY rowid")}
            for key, body in db.execute("SELECT job,body FROM steps ORDER BY job,pos"):
                self.jobs[key]["rows"].append(json.loads(body))
        for job in self.jobs.values():
            if job["state"] not in ACTIVE:
                if job.get("storage") and job["state"] == "partial":
                    from . import cloud_tasks
                    if cloud_tasks.legacy_stale(job):
                        job["stale_selection"] = True
                continue
            if job["mode"] == "direct" and "exact" not in job:
                self._upgrade_selection(job)
            # A crash can leave a durable writing checkpoint without ever
            # reaching execute_cloud's exception handler. Paused jobs too.
            if job.get("storage") and any(row["state"] == "writing" for row in job["rows"]):
                job["hold_storage"] = True
            if job["state"] in ("queued", "running"):
                job.update(state="interrupted", message="服务重启，请核对后继续")
                self.save(job)

    @staticmethod
    def _upgrade_selection(job):
        # Older plans did not distinguish selected rows from complete folders.
        # Never expand their write set, or discard a write awaiting verification.
        job["exact"] = not job.get("scan")
        if not job["exact"]:
            return
        started = any(r["state"] in ("writing", "ok") for r in job["rows"])
        for row in job["rows"]:
            if not row["folder"] or row["state"] != "pending":
                continue
            row.pop("plan", None)
            row.pop("target", None)
            if started:
                row.update(state="failed", error="旧版任务已开始写入，请核对后重试目录")
            elif job.get("storage"):
                job["scan"] = True

    def save(self, job, step=None):
        # Checkpoint one item at a time. A 500-file job must not rewrite 500
        # serialized preview plans on every progress update.
        with closing(sqlite3.connect(self.path)) as db, db:
            self._save_to(db, job, step)

    def replace_finished(self, *jobs):
        """Publish reconciled history only after the entire transaction commits."""
        with closing(sqlite3.connect(self.path)) as db, db:
            for job in jobs:
                self._save_to(db, job)
        for job in jobs:
            self.jobs[job["id"]] = job

    def _save_to(self, db, job, step=None):
        if self.history and step is None:
            # Membership can change on submission, scan, retirement or reconciliation.
            self.history.invalidate(bool(job.get("storage")))
        header = {k: v for k, v in job.items() if k != "rows"}
        db.execute("INSERT INTO jobs VALUES (?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
                   (job["id"], json.dumps(header, ensure_ascii=False)))
        if step is None:
            db.execute("DELETE FROM steps WHERE job=?", (job["id"],))
            steps = enumerate(job["rows"])
        else:
            steps = [(step["pos"], step)]
        db.executemany("INSERT OR REPLACE INTO steps VALUES (?,?,?)",
                       ((job["id"], pos, json.dumps(row, ensure_ascii=False)) for pos, row in steps))

    def _local_context(self, body):
        history = {r["id"]: r for r in self.plugin._load_history() if r.get("status") == "completed"}
        covered = queued_selection(self.jobs.values()) if body.get("mode") == "direct" else None
        return history, covered

    async def submit_checked(self, body):
        if body.get("mode") != "direct":
            return self.submit(body)
        # Serialize local scans. The worker thread never mutates the live queue.
        async with self.scan_lock:
            if self.stopped:
                raise ValueError("服务已停止，请刷新后重试")
            history, covered = self._local_context(body)
            revision = self.local_revision
            plan = await asyncio.to_thread(self._plan_local, body, history, covered)
            if self.stopped:
                raise ValueError("服务已停止，请刷新后重试")
            if revision != self.local_revision:
                paths = plan[0]
                def relevant(records):
                    return {r["new_path"]: r for r in records if r.get("status") == "completed"
                            and r["new_path"] in paths}
                if relevant(history.values()) != relevant(self.plugin._load_history()):
                    raise ValueError("扫描期间所选记录已更新，请刷新后重试")
            return self._enqueue_local(body, *plan)

    def submit(self, body):
        return self._enqueue_local(body, *self._plan_local(body, *self._local_context(body)))

    def _plan_local(self, body, history, covered):
        from . import DIRECTORY_MAX_FILES, PREVIEW_TTL_SECONDS, _is_media_path
        mode = body.get("mode")
        rows = {}
        settings = {}
        skipped = 0
        by_path = {r["new_path"]: r for r in history.values()}

        def add(path, **fields):
            if path == path.parent:
                raise ValueError("不能命名根目录")
            if path.is_symlink() or not path.exists() or path.resolve() != path:
                raise ValueError(f"路径已失效或为链接：{path}")
            folder = path.is_dir()
            if not folder and (not path.is_file() or not _is_media_path(path)):
                raise ValueError(f"不支持的媒体文件：{path.name}")
            key = str(path)
            old = by_path.get(key, {})
            stamp = identity(path)
            if old.get("identity") and old["identity"] != stamp:
                raise ValueError(f"文件身份已变化：{path.name}")
            rows[key] = dict(path=key, folder=folder, state="pending", identity=stamp,
                             record_id=old.get("id"), initial=old.get("original_name"), **fields)

        if mode == "preview":
            for spec in body.get("items") or []:
                token = spec.get("preview_token")
                cached = self.plugin._cache().get(token)
                if not cached or time.time() - cached["created_at"] > PREVIEW_TTL_SECONDS:
                    raise ValueError("预览已过期，请重新预览")
                path = Path(cached["path"])
                if str(path) != spec.get("path") or (cached.get("identity") and identity(path) != cached["identity"]):
                    raise ValueError(f"预览后文件已变化：{path.name}")
                add(path, plan=dict(cached), target=spec["new_name"].strip())
        elif mode == "direct":
            settings = options(body)
            paths = body.get("paths")
            if not isinstance(paths, list) or not 1 <= len(paths) <= 2 * DIRECTORY_MAX_FILES:
                raise ValueError("请选择文件或文件夹")
            # Never silently change the scope/order of a correction or preview.
            simple = not (body.get("exact") or body.get("reset_correction")
                          or body.get("overrides") or body.get("candidate"))
            busy, folders = covered if simple else (set(), set())
            selected = set()
            for raw in paths:
                path = self.plugin._resolve_allowed(raw)
                if Path(raw).is_symlink():
                    raise ValueError("不能直接处理符号链接")
                if simple and (path in busy or path in selected or any(p in folders for p in path.parents)):
                    skipped += 1
                    continue
                selected.add(path)
                if path == path.parent:
                    raise ValueError("不能命名根目录")
                if path.is_dir() and not body.get("exact"):
                    existing = {key for key, r in rows.items() if not r["folder"]}
                    children = self.plugin._collect_media_files(path, existing)
                    if not children:
                        raise ValueError(f"目录没有媒体文件：{path.name}")
                    for child in children:
                        add(child)
                add(path)
                if len(rows) > 2 * DIRECTORY_MAX_FILES:
                    raise ValueError("选中的项目过多，请分批处理")
            roots = [Path(key) for key, row in rows.items() if row["folder"]]
            files = [Path(key) for key, row in rows.items() if not row["folder"]]
            if not body.get("exact") or body.get("include_seasons"):
                seasons = set(season_folders(roots, files))
                movies = movie_folders(roots, files) if not body.get("exact") else set()
                for folder in sorted(seasons | movies, key=str):
                    add(folder, inferred=True, movie_candidate=folder not in seasons)
        elif mode == "restore":
            for spec in body.get("records") or []:
                old = history.get(spec["id"])
                if not old or old.get("operation_id") != spec.get("operation_id"):
                    raise ValueError("记录已更新，请刷新后重试")
                add(Path(old["new_path"]), operation=old.get("operation_id"), target=old["original_name"],
                    move_back=old.get("extra_dir"), extra=old.get("extra_dir"))
        else:
            raise ValueError("未知任务类型")
        return rows, settings, skipped

    def _enqueue_local(self, body, rows, settings, skipped):
        from . import DIRECTORY_MAX_FILES, _now_iso
        mode = body.get("mode")
        if not rows and skipped:
            return submission_result(None, skipped)
        if not rows or sum(not x["folder"] for x in rows.values()) > DIRECTORY_MAX_FILES or len(rows) > 2 * DIRECTORY_MAX_FILES:
            raise ValueError(f"请选择 1 至 {DIRECTORY_MAX_FILES} 个媒体文件")
        selected = set(map(Path, rows))
        parents = {parent for path in selected for parent in path.parents}
        for existing in self.jobs.values():
            if not existing.get("storage") and existing["state"] in ACTIVE:
                for row in existing["rows"]:
                    p = Path(row["path"])
                    if p in selected or p in parents or any(parent in selected for parent in p.parents):
                        raise ValueError("已有任务正在处理这些路径，请先完成或取消该任务")
        if mode == "direct":
            prior_files = []
            if body.get("exact"):
                known = self.local_media()
                prior_files = [p for p, old in known.items() if old and any(parent in selected for parent in p.parents)]
            extras.mark(rows.values(), getattr(self.plugin, "extras_mode", "organize"), prior_files, local=True)
        ordered = sorted(rows.values(), key=lambda r: (r["folder"], -len(Path(r["path"]).parts) if r["folder"] else 0))
        for pos, row in enumerate(ordered):
            row["pos"] = pos
        job = dict(id=uuid.uuid4().hex, state="queued", mode=mode, created=_now_iso(),
                   title=Path(next(iter(rows))).name, rows=ordered, settings=settings,
                   exact=bool(body.get("exact")))
        self.save(job)
        self.jobs[job["id"]] = job
        self.start()
        return submission_result(job, skipped)

    def start(self):
        if not self.worker or self.worker.done():
            self.worker = asyncio.create_task(self.run())

    def stop(self):
        self.stopped = True
        if self.worker and not self.worker.done():
            self.worker.cancel()
        for job in self.jobs.values():
            if job["state"] in ("queued", "running"):
                job["state"] = "interrupted"
                self.save(job)
        if self.history:
            self.history.close()
            self.history = None

    def control(self, key, action):
        job = self.jobs.get(key)
        if not job or job["state"] not in ACTIVE:
            raise ValueError("任务已结束，请刷新")
        running = job["state"] == "running"
        if action == "pause" and job["state"] in ("queued", "running"):
            job["state"] = "paused"
        elif action == "resume" and job["state"] in ("paused", "interrupted"):
            job.update(state="queued", message="")
        elif action == "cancel":
            job.update(cancel=True, state="queued")
        else:
            raise ValueError("操作与任务状态不匹配")
        if running:
            self.progress.wake.set()
        self.save(job)
        self.start()

    def cloud_holds(self):
        # Only an uncertain remote operation stops unrelated work on that
        # drive. A normal user pause applies to the selected task alone.
        return {j["storage"]: j["id"] for j in self.jobs.values()
                if j.get("hold_storage") and j["state"] in ACTIVE}

    @staticmethod
    def blocked(job, holds):
        owner = holds.get(job.get("storage"))
        if not owner or owner == job["id"]:
            return False
        # Cancelling untouched work requires no provider calls.
        return not job.get("cancel") or any(r["state"] == "writing" for r in job["rows"])

    async def run(self):
        while True:
            holds = self.cloud_holds()
            job = next((j for j in self.jobs.values()
                        if j["state"] == "queued" and not self.blocked(j, holds)), None)
            if not job:
                return
            try:
                job["state"] = "running"
                self.progress = TaskProgress()
                if job.get("storage"):
                    await self.execute_cloud(job)
                else:
                    await self.execute(job)
            except Exception as exc:
                log.exception("后台改名中断")
                job.update(state="interrupted", message=str(exc))
                self.save(job)

    async def execute_cloud(self, job):
        from . import cloud_tasks
        try:
            await cloud_tasks.execute(self, job)
        except cloud_tasks.ControlChanged:
            return
        except Exception as exc:
            message = str(exc) if isinstance(exc, cloud_tasks.Uncertain) else "网盘操作中断，请核对存储状态"
            job.update(state="interrupted", message=message, hold_storage=True)
            self.save(job)
            try:
                await asyncio.to_thread(self.plugin.post_message, title="115 视频规范命名中断",
                                        text=job["title"] + " · " + message + "。请在任务记录中继续或取消。")
            except Exception:
                log.warning("网盘任务中断通知未发送")

    def local_media(self):
        records = {r["id"]: r["new_path"] for r in self.plugin._load_history()
                   if r.get("status") == "completed"}
        known = {}
        for previous in self.jobs.values():
            if previous.get("storage") or previous["state"] in ACTIVE:
                continue
            for row in previous["rows"]:
                path = records.get(row.get("record_id")) or row.get("path")
                if path and not row["folder"]:
                    known[Path(path)] = row if row.get("media") else None
        return known

    async def prepare(self, job, row, index, known):
        path = Path(row["path"])
        if identity(path) != row["identity"]:
            raise ValueError("提交后源文件已变化")
        if row["folder"]:
            siblings = {}
            if known is not None:
                selected = {Path(r["path"]) for r in job["rows"] if not r["folder"]}
                siblings = await asyncio.to_thread(local_siblings, path, selected, known)
            children = folder_children(job["rows"], path, siblings)
            if not children or (row.get("inferred") and not (single_season(children) or single_movie(path, children))):
                row.update(state="same", target=path.name)
                return
            item = await self.plugin._preview_folder(path, children=children)
            if item["status"] not in ("ready", "same", "collection"):
                raise ValueError(item.get("error") or "文件夹识别失败")
        else:
            item = await self.plugin._preview_one(path, probe_enabled=True,
                on_probe=lambda result: self.progress.probe_complete(row, result),
                **for_index(job["settings"], index))
            error = auto_error(item, job["settings"])
            if error:
                raise ValueError(error)
            row["child"] = {k: item[k] for k in ("recognized", "new_name", "path")}
        row["target"] = item["new_name"]
        if item["status"] in ("same", "collection"):
            row["state"] = "same"
        else:
            row["plan"] = self.plugin._cache().pop(item["preview_token"])

    async def execute(self, job):
        rows = job["rows"]
        if job["mode"] == "direct":
            known = None
            for index, row in prepare_order(self, job):
                if job["state"] != "running":
                    return
                if job.get("cancel") or row["state"] != "pending" or "plan" in row or row.get("extra"):
                    continue
                job["current"] = Path(row["path"]).name
                self.progress.begin("folder" if row["folder"] else "probe")
                try:
                    if row["folder"] and job["exact"] and known is None:
                        known = self.local_media()
                    await self.prepare(job, row, index, known)
                except Exception as exc:
                    row.update(state="failed", error=str(exc))
                self.progress.sample(row)
                self.save(job, row)
                await asyncio.sleep(0)
        if job["state"] != "running":
            return
        if job["mode"] != "restore":
            extras.validate_moves(rows, Path)
            if any(r.get("extra") for r in rows):
                self.save(job)
            mark_exceptions(rows)
            titles = {r["plan"].get("title") for r in rows if r.get("plan") and r["plan"].get("title")}
            if len(titles) == 1:
                job["title"] = next(iter(titles))
            elif len(titles) > 1:
                job["title"] = f"{len(titles)} 部作品"
        targets = Counter(str(extras.destination(r, Path(r["path"]))) for r in rows if r.get("target"))
        for row in rows:
            if job["state"] != "running":
                return
            if row["state"] in DONE:
                continue
            path = Path(row["path"])
            job["current"] = path.name
            self.progress.begin("check")
            if job.get("cancel") and (row["state"] != "writing" or path.exists()):
                row["state"] = "cancelled"
                continue
            try:
                if row["folder"] and any(r["state"] == "failed" and path in Path(r["path"]).parents for r in rows):
                    raise ValueError("子项未完成，已暂缓文件夹改名")
                if targets[str(extras.destination(row, path))] > 1:
                    raise ValueError("批次内有多个同名目标，已跳过")
                await self.apply(job, row)
            except (OSError, ValueError) as exc:
                row.update(state="failed", error=str(exc))
            self.progress.sample(row)
            self.save(job, row)
            await asyncio.sleep(0.01)
        if job["state"] == "running":
            await self.finish(job)

    async def apply(self, job, row):
        path = Path(row["path"])
        restore = job["mode"] == "restore"
        if row["state"] == "writing":
            self.progress.stage = "verify"
            # A restart may have happened after the rename but before checkpoint.
            dest = extras.destination(row, path)
            if not path.exists() and dest.exists() and identity(dest) == row["identity"]:
                records = self.plugin._load_history()
                if restore and not any(r["id"] == row["record_id"] for r in records):
                    row.update(state="ok")
                    return
                record = next((r for r in records if r.get("operation_id") == job["id"]
                               and r.get("new_path") == str(dest)), None)
                if record and not restore:
                    row.update(state="ok", record_id=record["id"])
                    return
                raise ValueError("中断时已发生改名但缺少记录，请先核实磁盘状态")
        if path.resolve() != path or identity(path) != row["identity"]:
            raise ValueError("源文件已变化，已停止处理此项")
        row["state"] = "writing"
        self.progress.stage = "write"
        self.save(job, row)
        if restore:
            result = await self.plugin.api_rollback(Payload(id=row["record_id"], operation_id=row["operation"]))
        else:
            token = uuid.uuid4().hex
            cache = self.plugin._cache()
            plan = row.get("plan")
            if row.get("move_into"):
                plan = dict(path=str(path), old_name=path.name, new_name=path.name,
                            identity=row["identity"], extra_dir=row["move_into"])
            cache[token] = dict(plan, created_at=time.time())
            try:
                result = await self.plugin.api_rename(Payload(path=str(path), preview_token=token,
                                                            new_name=row["target"], operation_id=job["id"]))
            finally:
                cache.pop(token, None)
        if not result["success"]:
            raise ValueError(result["message"])
        if not restore:
            row["record_id"] = result["data"]["id"]
        row["state"] = "ok"

    def retire_previous_rows(self, job):
        # Keep task totals but drop superseded references, including failures
        # before the first successful rename (these do not yet have record IDs).
        handled = [r for r in job["rows"] if r["state"] != "cancelled"]
        ids = {r["record_id"] for r in handled if r.get("record_id")}
        paths = {r["path"] for r in handled}
        moves = [(Path(r["path"]), Path(r["path"]).with_name(r["target"]))
                 for r in handled if r["folder"] and r["state"] == "ok"]
        for previous in self.jobs.values():
            if previous is job or previous.get("storage") or previous["state"] in ACTIVE:
                continue
            keep = [r for r in previous["rows"] if r.get("record_id") not in ids and r.get("path") not in paths]
            changed = len(keep) != len(previous["rows"])
            # Unchanged videos from an earlier attempt have no history ID.
            # If only their parent is retried, move their stored paths too.
            for r in keep:
                if not moves or not r.get("path"):
                    continue
                path = Path(r["path"])
                for src, dst in moves:
                    if src in path.parents:
                        path = dst / path.relative_to(src)
                        r["path"] = str(path)
                        changed = True
            if changed:
                previous["rows"] = keep
                if previous["state"] == "partial" and not any(r["state"] == "failed" for r in keep):
                    previous["state"] = "resolved"
                self.save(previous)

    async def finish(self, job):
        from . import _now_iso
        stats = counts(job)
        errors = [r for r in job["rows"] if r["state"] == "failed"]
        state = "cancelled" if job.get("cancel") else "partial" if errors else "completed"
        names = notification_names(job)
        if job["mode"] == "direct" and (not job.get("scan") or job.get("exact")):
            for row in errors:
                if row["folder"]:
                    row["folder_only"] = True
        if job.get("storage"):
            from . import cloud_tasks
            updates = cloud_tasks.compact(self, job)
        else:
            self.retire_previous_rows(job)
            # Rows without a history ID (e.g. already-normalized episodes) also
            # follow their renamed ancestors, deepest first.
            for parent in job["rows"]:
                if not parent["folder"] or parent["state"] != "ok":
                    continue
                src = Path(parent["path"])
                for child in job["rows"]:
                    if child.get("record_id"):
                        continue
                    path = Path(child["path"])
                    if src in path.parents:
                        child["path"] = str(src.with_name(parent["target"]) / path.relative_to(src))
        job.update(state=state, finished=_now_iso(), current="", stats=stats)
        job.pop("hold_storage", None)
        job.pop("settings", None)
        job.pop("exact", None)
        for row in job["rows"]:
            # Retain just enough evidence to classify a partial retry, including
            # files already named correctly (which have no rename history).
            if row["state"] in ("ok", "same") and "child" in row:
                rec = row["child"]["recognized"]
                row["media"] = {k: rec.get(k) for k in ("type", "title", "tmdb_id", "media_id", "season")}
                if not job.get("storage"):
                    row["stamp"] = row["identity"]
            for key in ("movie_candidate", "child", "plan", "target", "operation", "identity", "pos", "initial", "probe_status"):
                row.pop(key, None)
            if row.get("record_id") or row["state"] == "cancelled":
                row.pop("path", None)
        if job.get("storage"):
            # Retire old rows and update descendants in the same commit as the new paths.
            with closing(sqlite3.connect(self.path)) as db, db:
                for changed in updates:
                    self._save_to(db, changed)
                self._save_to(db, job)
        else:
            self.save(job)
        try:
            self.prune()
            await self.notify(job, errors, stats, state, names)
        except Exception as exc:
            log.warning("改名通知未发送：%s", exc)
            job["message"] = "通知发送失败：" + str(exc)
            self.save(job)

    async def notify(self, job, errors, stats, state, names):
        title = ("恢复原名" if job["mode"] == "restore" else "视频规范命名") + {
            "completed": "完成", "partial": "有待处理项", "cancelled": "已取消"}[state]
        if job.get("storage"):
            title = "115 · " + title
        text = [*names, f'成功 {stats["success"]} · 无需修改 {stats["same"]} · 失败 {stats["failed"]} · 规格例外 {stats["exceptions"]}']
        records = {r["id"]: r for r in self.plugin._load_history()}
        if stats.get("extras"):
            text.append(f'含附加内容 {stats["extras"]} 项')
        if stats["exceptions"]:
            exception_names = [records.get(r.get("record_id"), {}).get("new_name") or Path(r.get("path") or "").name
                     for r in job["rows"] if r.get("exception")]
            text.append("规格例外：" + "、".join(
                m.group() if (m := _EPISODE.search(name)) else name for name in exception_names[:8]))
        for row in errors[:4]:
            record = records.get(row.get("record_id"), {})
            name = Path(row.get("path") or record.get("new_path") or "文件").name
            text.append(f'{name}：{row["error"]}')
        if job.get("stale_selection"):
            text.append("目录选择已失效，本次未写入。请在任务记录核对目录，或刷新文件浏览后重新选择。")
        elif errors:
            text.append("在「视频规范命名 → 任务记录」中选择重新命名。")
        from app.schemas import types
        kwargs = {}
        if hasattr(types, "MessageType"):
            kwargs["mtype"] = types.MessageType.Plugin
        try:
            from app.sdk.config import settings
            kwargs["link"] = settings.MP_DOMAIN(f'#/plugin-app/VideoNormalizer/main?task={job["id"]}')
        except (ImportError, AttributeError, TypeError):
            pass
        await asyncio.to_thread(self.plugin.post_message, title=title, text="\n".join(text), **kwargs)

    def prune(self):
        finished = [j for j in self.jobs.values() if (not j.get("storage") or not j["rows"]) and j["state"] in ("completed", "cancelled", "resolved")]
        if len(finished) <= 100:
            return
        with closing(sqlite3.connect(self.path)) as db, db:
            for job in finished[:-100]:
                db.execute("DELETE FROM steps WHERE job=?", (job["id"],))
                db.execute("DELETE FROM jobs WHERE id=?", (job["id"],))
                self.jobs.pop(job["id"])
                if self.history:
                    self.history.invalidate(bool(job.get("storage")))

    def listing(self, *, cloud=None, active_only=False):
        # Each current file is shown only in its latest task. Keep historical totals private once rows are superseded.
        jobs = [j for j in reversed(self.jobs.values())
                if (cloud is None or bool(j.get("storage")) == cloud)
                and (not active_only or j["state"] in ACTIVE)]
        local = not cloud and (not active_only or any(not j.get("storage") for j in jobs))
        records = {r["id"]: r for r in self.plugin._load_history()
                   if r.get("status") == "completed"} if local else {}
        seen = set()
        result = []
        holds = self.cloud_holds()
        for job in jobs:
            public = {k: v for k, v in job.items() if k not in ("settings", "rows", "admin", "scan", "exact", "hold_storage")}
            if job["state"] == "queued" and self.blocked(job, holds):
                public["message"] = "等待同一网盘的中断任务核对结果，请先继续或取消该任务"
            public.update(job.get("stats") or counts(job))
            public["prepared"] = sum("plan" in r or (job.get("storage") and "target" in r) or r["state"] in DONE for r in job["rows"])
            if job["state"] in ACTIVE:
                public["progress"] = self.progress.snapshot(job, public["prepared"])
            public["items"] = []
            active = job["state"] in ACTIVE
            if job.get("storage"):
                from . import cloud_tasks
                public["items"] = list(cloud_tasks.public_rows(job, seen))
            for row in ([] if job.get("storage") else job["rows"]):
                rid = row.get("record_id")
                rec = records.get(rid, {})
                if row["state"] == "cancelled" or (rid and not rec and not active):
                    continue
                path = rec.get("new_path") or row.get("path")
                if not path or path in seen:
                    continue
                seen.add(path)
                public["items"].append(dict(path=path, original=rec.get("original_name") or Path(path).name,
                    folder=row["folder"], state=row["state"], error=row.get("error"), extra=row.get("extra"),
                    folder_only=row.get("folder_only", False),
                    exception=row.get("exception"), id=rid, operation_id=rec.get("operation_id")))
            if not active:
                if not public["items"]:
                    continue
                public.update(counts({"rows": public["items"]}))
            public["pending"] = sum(x["state"] == "failed" for x in public["items"])
            if public["state"] == "partial" and not public["pending"]:
                public["state"] = "resolved"
            result.append(public)
        if active_only:
            return result
        legacy = {}
        for rec in records.values():
            path = rec["new_path"]
            if path in seen:
                continue
            key = rec.get("operation_id") or rec["id"]
            group = legacy.setdefault(key, dict(id=key, created=rec["ts"], title=rec.get("title") or rec["new_name"],
                state="completed", mode="preview", items=[], total=0, success=0, failed=0, pending=0, same=0, exceptions=0))
            group["items"].append(dict(path=path, original=rec["original_name"], folder=rec.get("kind") == "folder",
                state="ok", id=rec["id"], operation_id=rec.get("operation_id")))
            group["success"] += 1
            group["total"] += 1
        return result + sorted(legacy.values(), key=lambda x: x["created"], reverse=True)
