"""Native MP u115 tasks. Never pass cloud paths to local filesystem operations."""
import asyncio
import re
import time
import uuid
from collections import Counter
from pathlib import Path, PurePosixPath as P
from types import SimpleNamespace

from . import extras
from . import cloud_probe, naming, tasks


WRITE_INTERVAL = 5.0
SCAN_INTERVAL = 0.5
READ_BACKOFF = (3, 10)
MAX_AUTO_WAIT = 3600
DIRECTORY_CHANGED = "目录已发生变化，请刷新后重新提交"


class CheckSelection(ValueError):
    """Browser selection differs from our last snapshot of the same native ID."""

    def __init__(self, rows, skipped):
        super().__init__("网盘列表中的名称或文件信息已过期，本次未提交。请刷新目录后重新选择。")
        self.rows = rows
        self.skipped = skipped


class DirectoryChanged(ValueError):
    """A scan stopped before any writes because the selected folder is stale."""


class Uncertain(Exception):
    """Remote state is unknown. Suspend the queue for this storage."""

    def __init__(self, message, retry=None, delay=0):
        super().__init__(message)
        self.retry = retry
        self.delay = delay


class AuthorizationRequired(Uncertain):
    """A native login check failed before a storage operation could proceed."""


class ControlChanged(Exception):
    """Stop a read-only stage after a pause or cancellation."""


def reading(job):
    return job["state"] == "running" and not job.get("cancel")


async def read_retry(queue, job, read):
    """For worker reads only. Never wrap a rename or an unconfirmed write."""
    store = job["storage"]
    attempt = 0
    while reading(job):
        # Keep a provider Retry-After across pause, resume and job switches.
        if store in queue.cloud_read_limits:
            deadline, reason = queue.cloud_read_limits[store]
            remaining = deadline - time.monotonic()
            if remaining > MAX_AUTO_WAIT:
                raise Uncertain("115 要求等待超过一小时，已停止自动重试，请稍后继续")
            if remaining > 0:
                await queue.progress.delay(remaining, reason)
                continue
            del queue.cloud_read_limits[store]
        try:
            return await read()
        except (Uncertain, cloud_probe.ProbeFailure) as exc:
            if isinstance(exc, Uncertain) and exc.retry and exc.delay > 0:
                queue.cloud_read_limits[store] = time.monotonic() + exc.delay, exc.retry
            if not reading(job):
                raise ControlChanged from None
            if not exc.retry or exc.delay > MAX_AUTO_WAIT:
                raise Uncertain(str(exc)) from None
            if isinstance(exc, cloud_probe.ProbeDeferred):
                await queue.progress.delay(exc.delay, exc.retry)
                continue
            if attempt == len(READ_BACKOFF):
                raise Uncertain(f"115 读取已重试 {attempt} 次仍未成功，已中断。请稍后继续") from None
            await queue.progress.delay(max(READ_BACKOFF[attempt], exc.delay), exc.retry,
                                       attempt=attempt + 1, limit=len(READ_BACKOFF))
            attempt += 1
    raise ControlChanged


def check_scope(store, path, admin):
    if not admin:
        try:
            from app.api.endpoints.storage import _ensure_manage_storage_path
            _ensure_manage_storage_path(SimpleNamespace(storage=store, path=str(path)),
                                        SimpleNamespace(is_superuser=False))
        except Exception:
            raise ValueError("不在 MP 允许管理的存储目录内") from None


def valid_name(name):
    return (isinstance(name, str) and name.strip() and name not in (".", "..")
            and not re.search(r"[/\\\x00-\x1f]", name))


def make_row(store, spec, previous=None):
    from . import _is_media_path
    fid = spec["fileid"]
    path = spec["path"]
    folder = spec.get("folder") is True
    if folder:
        cloud_probe.identity(dict(storage=store, path=path, fileid=fid, size=1, mtime=1))
    else:
        key = cloud_probe.identity(dict(storage=store, path=path, fileid=fid,
                                        size=spec.get("size"), mtime=spec.get("mtime")))
        if not _is_media_path(P(path)):
            raise ValueError("请选择视频文件")
    if not valid_name(P(path).name) or not int(fid):
        raise ValueError("不能处理网盘根目录或无效项目")
    origin = (previous or {}).get("origin", path)
    return dict(path=path, fileid=fid, folder=folder, origin=origin, initial=P(origin).name,
                size=None if folder else spec["size"], mtime=None if folder else key[4],
                state="pending", extra_dir=(previous or {}).get("extra_dir"))


def existing(queue, store):
    result = {}
    for job in queue.jobs.values():
        if job.get("storage") == store and job["state"] not in tasks.ACTIVE:
            for row in job["rows"]:
                if job.get("stale_selection"):
                    # Unverified snapshots never supersede a confirmed path.
                    result.setdefault(row["fileid"], (job["id"], row))
                elif row["state"] != "cancelled":
                    result[row["fileid"]] = (job["id"], row)
    return result


def check_conflicts(queue, store, rows):
    ids = {r["fileid"] for r in rows}
    paths = {P(r["path"]) for r in rows}
    parents = {p for path in paths for p in path.parents}
    for job in queue.jobs.values():
        if job.get("storage") != store or job["state"] not in tasks.ACTIVE:
            continue
        for row in job["rows"]:
            path = P(row["path"])
            if (row["fileid"] in ids or path in paths or path in parents
                    or any(p in paths for p in path.parents)):
                raise ValueError("已有任务包含相同网盘项目或上、下级目录，请勿重复提交")


def submit(queue, body, admin, *, checked=(), skipped=()):
    from . import DIRECTORY_MAX_FILES, _now_iso
    store = body.get("storage")
    mode = body.get("mode")
    if not isinstance(store, str) or not store or not cloud_probe.resolve_store(store):
        raise ValueError("请选择 MP 原生 115 存储")
    records = body.get("records")
    specs = records if records is not None else body.get("items")
    if mode not in ("direct", "restore") or (mode == "restore" and not records):
        raise ValueError("无效的网盘任务")
    if not isinstance(specs, list) or not 1 <= len(specs) <= 2 * DIRECTORY_MAX_FILES:
        raise ValueError("请选择有效的网盘项目")
    known = existing(queue, store)
    stale_ids = {r["fileid"] for j in queue.jobs.values()
                 if j.get("storage") == store and j.get("stale_selection") for r in j["rows"]}
    rows = []
    changed = []
    exact = False
    simple = records is None and not (body.get("overrides") or body.get("candidate"))
    busy, folders = tasks.queued_selection(queue.jobs.values(), store) if simple else (set(), set())
    selected = {}
    skipped = set(skipped)
    for index, spec in enumerate(specs):
        if index in skipped:
            continue
        operation, old = known.get(spec["fileid"], (None, None))
        if records is not None:
            if queue.jobs.get(spec.get("operation_id"), {}).get("stale_selection"):
                raise ValueError("旧目录已失效，请核对目录或从文件浏览重新选择")
            if not old or operation != spec["operation_id"]:
                raise ValueError("网盘记录已更新，请刷新后重试")
            spec = old
        elif set(spec) - {"path", "fileid", "size", "mtime", "folder"}:
            raise ValueError("不支持自定义网盘目标")
        row = make_row(store, spec, old)
        if records is not None and old.get("move_into") and old["state"] == "failed":
            row["retry_move"] = True
        if records is not None and old.get("inferred"):
            row["inferred"] = True
        if records is not None and (not row["folder"] or old.get("folder_only")):
            exact = True
        check_scope(store, row["path"], admin)
        if simple:
            fid = row["fileid"]
            if (fid in busy or selected.get(fid) == row
                    or any(p in folders for p in P(row["path"]).parents)):
                skipped.add(index)
                continue
            selected[fid] = row
        if records is None and old and (operation, row["fileid"]) not in checked:
            if (row["fileid"] in stale_ids or
                    any(row[k] != old.get(k) for k in ("path", "folder", "mtime", "size"))):
                changed.append((operation, row))
        if mode == "restore":
            row["target"] = row["initial"]
            if row.get("extra_dir"):
                row.update(move_back=row["extra_dir"], extra=row["extra_dir"])
                extras.destination(row, P(row["path"]))
        rows.append(row)
    if not rows:
        return tasks.submission_result(None, len(skipped))
    if len({r["fileid"] for r in rows}) != len(rows) or len({r["path"] for r in rows}) != len(rows):
        raise ValueError("存在重复项目，请刷新目录")
    if sum(not r["folder"] for r in rows) > DIRECTORY_MAX_FILES:
        raise ValueError("单次最多处理 500 个视频")
    check_conflicts(queue, store, rows)
    if changed:
        raise CheckSelection(changed, skipped)
    job = dict(id=uuid.uuid4().hex, created=_now_iso(), title=P(rows[0]["path"]).name,
               storage=store, admin=admin, mode=mode, settings=tasks.options(body),
               scan=mode == "direct" and any(r["folder"] for r in rows),
               exact=exact,
               rows=rows, state="queued")
    if mode == "direct":
        job["extras_mode"] = getattr(queue.plugin, "extras_mode", "organize")
        if not job["scan"]:
            extras.mark(rows, job["extras_mode"])
    order(rows)
    queue.save(job)
    queue.jobs[job["id"]] = job
    queue.start()
    return tasks.submission_result(job, len(skipped))


async def submit_checked(queue, body, admin):
    try:
        return submit(queue, body, admin)
    except CheckSelection as exc:
        # A real move outside MP is valid if the newly selected path still
        # identifies that object. Never silently retarget a stale click.
        checked = set()
        for operation, row in exc.rows:
            path = P(row["path"])
            current = await lookup(dict(storage=body["storage"], admin=admin), path)
            if not matches(current, row, path, True):
                raise
            checked.add((operation, row["fileid"]))
        # Recheck the queue after the await, but never re-add something already
        # skipped, even if its original job finished during the lookup.
        return submit(queue, body, admin, checked=checked, skipped=exc.skipped)


def order(rows):
    rows.sort(key=lambda r: (r["folder"], -len(P(r["path"]).parts) if r["folder"] else 0))
    for pos, row in enumerate(rows):
        row["pos"] = pos


def native():
    from app.chain.storage import StorageChain
    return StorageChain()


async def call(fn, **kwargs):
    try:
        return await asyncio.to_thread(fn, **kwargs)
    except Exception as exc:
        # Never persist provider errors containing tokens or signed URLs.
        if cloud_probe.needs_authorization(exc):
            raise AuthorizationRequired(cloud_probe.AUTH_REQUIRED) from None
        hint = cloud_probe.network_retry(exc)
        raise Uncertain("115 请求异常，已停止后续操作。请检查授权或稍后继续", *hint) from None


async def lookup(job, path):
    store = job["storage"]
    check_scope(store, path, job["admin"])
    item = await call(native().get_file_item_strict, storage=store, path=Path(path))
    if item:
        item.storage = store
    return item


def matches(item, row, path, stamp=False):
    return (item is not None and str(item.fileid) == row["fileid"] and item.name == path.name
            and item.type == ("dir" if row["folder"] else "file")
            and (row["folder"] or (item.size == row["size"] and
                 (not stamp or item.modify_time == row["mtime"]))))


def legacy_stale(job):
    """beta.8 and earlier stored only this scan error, without a reason code."""
    return (job["mode"] == "direct" and job["state"] == "partial"
            and any(r["folder"] for r in job["rows"])
            and all(r["state"] == "failed" and r.get("error") == DIRECTORY_CHANGED
                    for r in job["rows"]))


def previous_folder(queue, job, row):
    """Find one prior result. Paths are hints only, never proof of identity."""
    origin = P(row["origin"])
    candidates = []
    newer = False
    for prior in queue.jobs.values():
        if prior is job:
            newer = True
            continue
        if (prior.get("storage") != job["storage"] or prior["mode"] != "direct"
                or prior["state"] != "completed"):
            continue
        rows = prior["rows"]
        recorded = next((r for r in rows if r["fileid"] == row["fileid"] and r["folder"]), None)
        if recorded:
            if newer:
                raise ValueError("目录已有更新的记录，请刷新")
            candidates.append((prior, P(recorded["path"]), False))
            continue
        # A stale resubmission used to remove the success row. Only repair
        # an exact one-row deficit supported by the surviving video paths.
        stats = prior.get("stats", {})
        if (stats.get("total") != len(rows) + 1 or
                stats.get("success") != tasks.counts(prior)["success"] + 1):
            continue
        parents = {P(r["path"]).parent for r in rows if not r["folder"]
                   and r["state"] in ("ok", "same") and P(r["origin"]).parent == origin}
        if len(parents) == 1:
            path = parents.pop()
            if path != origin and path.parent == origin.parent:
                if newer:
                    raise ValueError("目录已有更新的记录，请刷新")
                candidates.append((prior, path, True))
    if len(candidates) != 1:
        raise ValueError("无法唯一确认原任务，请在文件浏览刷新目录。若已自行处理，可忽略此提醒。")
    return candidates[0]


async def review_stale(queue, job, admin, action):
    """Only repair local task records. Never probe, enqueue or rename in 115."""
    store = job["storage"]
    if (not job.get("stale_selection") or job["state"] != "partial" or not job["rows"]
            or any(r["state"] != "failed" for r in job["rows"])):
        raise ValueError("记录已更新或不属于失效目录，请刷新")
    for row in job["rows"]:
        check_scope(store, row["path"], admin)
    if action == "dismiss":
        rows = [dict(r, state="ignored") for r in job["rows"]]
        queue.replace_finished(dict(job, rows=rows, state="resolved", message=""))
        return {"message": "已忽略此提醒，网盘未改动。"}
    if len(job["rows"]) != 1 or not job["rows"][0]["folder"]:
        raise ValueError("请从文件浏览刷新后重新选择这些项目")
    row = job["rows"][0]
    if not cloud_probe.resolve_store(store):
        raise ValueError("原生 115 存储不可用，请检查 MP 授权")

    def check_idle():
        if any(j.get("storage") == store and j["state"] in tasks.ACTIVE for j in queue.jobs.values()):
            raise ValueError("请等同一网盘的任务结束后再核对")

    check_idle()
    prior, path, missing = previous_folder(queue, job, row)
    check_scope(store, row["origin"], admin)
    for item in prior["rows"]:
        check_scope(store, item["path"], admin)
    item = await lookup(dict(storage=store, admin=admin), path)
    if not matches(item, row, path) or P(str(item.path)) != path:
        raise ValueError("当前目录与记录中的 115 ID 不符，未变更记录。请刷新目录核实，或忽略此提醒。")
    check_idle()
    if (queue.jobs.get(job["id"]) is not job or job["state"] != "partial" or row not in job["rows"]
            or queue.jobs.get(prior["id"]) is not prior
            or previous_folder(queue, job, row) != (prior, path, missing)):
        raise ValueError("核对期间记录已更新，请刷新")
    updates = [dict(job, rows=[], state="resolved")]
    if missing:
        recovered = dict(row, path=str(path), state="ok")
        recovered.pop("error", None)
        recovered.pop("folder_only", None)
        updates.append(dict(prior, rows=[*prior["rows"], recovered]))
    queue.replace_finished(*updates)
    return {"message": "115 目录 ID 已核实，已保留原任务的成功记录，网盘未改动。"}


async def scan(queue, job):
    """Discover the full selection before allowing any write."""
    from . import DIRECTORY_MAX_FILES, _is_media_path
    store = job["storage"]
    prior = existing(queue, store)
    entries = {P(r["path"]): r for r in job["rows"]}
    roots = [path for path, r in entries.items() if r["folder"]]
    pending, visited = list(roots), set()
    queue.progress.stage = "scan"
    queue.progress.found = len(entries) - len(roots)
    while pending:
        if job["state"] != "running" or job.get("cancel"):
            return
        path = pending.pop()
        if path in visited:
            continue
        visited.add(path)
        if len(visited) > DIRECTORY_MAX_FILES:
            raise ValueError("目录过多，请分批处理")
        job["current"] = path.name

        async def read_folder():
            folder = await lookup(job, path)
            if not reading(job):
                raise ControlChanged
            if not matches(folder, entries[path], path):
                raise DirectoryChanged(DIRECTORY_CHANGED)
            return await call(native().list_files, fileitem=folder, recursion=False)

        children = await read_retry(queue, job, read_folder)
        if children is None:
            raise Uncertain("无法确认目录内容，请稍后继续")
        for child in children:
            if not valid_name(child.name):
                raise ValueError("目录包含无效名称，已停止扫描")
            sub = path / child.name
            if sub in entries:
                if not matches(child, entries[sub], sub, True):
                    raise ValueError("同名项目或目录内容变化，请核对")
                continue
            if child.type != "dir" and not _is_media_path(sub):
                continue
            fid = str(child.fileid)
            entries[sub] = make_row(store, dict(path=str(sub), fileid=fid, folder=child.type == "dir",
                size=child.size, mtime=child.modify_time), prior.get(fid, (None, None))[1])
            if child.type == "dir":
                pending.append(sub)
            else:
                queue.progress.found += 1
            if len(entries) > 2 * DIRECTORY_MAX_FILES:
                raise ValueError("网盘项目过多，请分批处理")
        queue.progress.scanned += 1
        await asyncio.sleep(SCAN_INTERVAL)
    files = sorted((p for p in entries if not entries[p]["folder"]), key=lambda p: str(p).casefold())
    if not files or len(files) > DIRECTORY_MAX_FILES:
        raise ValueError("目录无视频或超过 500 个视频，请分批处理")
    if len({r["fileid"] for r in entries.values()}) != len(entries):
        raise ValueError("扫描到重复的网盘文件 ID")
    if job.get("exact"):
        # Re-scan to validate the directory, without widening a retry's write set
        # or changing the order used for explicit episode numbering.
        rows = job["rows"]
        selected = {P(r["path"]) for r in rows}
        for root in roots:
            siblings = {}
            for path in files:
                if path in selected or root not in path.parents or extras.classify(path):
                    continue
                current = entries[path]
                old = prior.get(current["fileid"], (None, {}))[1]
                valid = all(old.get(k) == current[k] for k in ("path", "size", "mtime"))
                siblings[str(path)] = old.get("media") if valid else None
            entries[root]["siblings"] = siblings
    else:
        seasons = set(tasks.season_folders(roots, files, remote=True))
        inferred = sorted(seasons | tasks.movie_folders(roots, files), key=str)
        for path in inferred:
            entries[path].update(inferred=True, movie_candidate=path not in seasons)
        rows = [entries[p] for p in files + inferred + roots]
    extras.mark(rows, job.get("extras_mode", "preserve"), files)
    order(rows)
    job.update(rows=rows, scan=False)
    queue.save(job)


async def prepare(queue, job, row, index):
    path = P(row["path"])
    if row["folder"]:
        children = tasks.folder_children(job["rows"], path, row.pop("siblings", {}))
        if not children or (row.get("inferred") and not (tasks.single_season(children) or tasks.single_movie(path, children))):
            row.update(state="same", target=path.name)
            return
        computed = naming.build_folder_name_for_items(children, fallback_media=children[0]["recognized"])
        target = path.name if computed.get("collection") else computed.get("name")
    else:
        key = (job["storage"], row["path"], row["fileid"], row["size"], row["mtime"])

        async def probe():
            while reading(job):
                check_scope(job["storage"], path, job["admin"])
                try:
                    return await queue.plugin.read_cloud_probe(key, job["admin"], background=True)
                except cloud_probe.ProbeBusy:
                    job["current"] = "等待探测 " + path.name
                    queue.progress.stage = "busy"
                    await queue.progress.delay(1)
                    if reading(job):
                        queue.progress.stage = "probe"
                        job["current"] = path.name
            raise ControlChanged

        result, status = await read_retry(queue, job, probe)
        if job["state"] != "running" or job.get("cancel"):
            return
        job["current"] = path.name
        if not result:
            raise ValueError(status + "，未按推断结果写入")
        queue.progress.probe_complete(row, result, status == "缓存")
        basis = Path(*P(row["origin"]).parts[1:][-3:])
        item = await queue.plugin._preview_one(basis, probe_enabled=False, names_only=True,
            remote_probe=result, **tasks.for_index(job["settings"], index))
        error = tasks.auto_error(item, job["settings"])
        if error:
            raise ValueError(error)
        target = item["new_name"]
        row["child"] = dict(recognized=item["recognized"], path=row["path"], new_name=target)
    if not valid_name(target) or (not row["folder"] and P(target).suffix.lower() != path.suffix.lower()):
        raise ValueError("目标名称或扩展名无效")
    row["target"] = target
    if target == path.name:
        row["state"] = "same"


def confirmed(row, item):
    row["state"] = "ok"
    if row.get("move_into") or row.get("move_back"):
        row["extra_dir"] = row.get("move_into")
    if not row["folder"]:
        row["mtime"] = item.modify_time or row["mtime"]


def move_stream(fileitem, path, new_name):
    # StorageChain only exposes rename. Use MP's exact native 115 instance
    # and its strict no-replay move, never a copy/delete fallback.
    from app.modules.filemanager.storages.u115 import U115Pan
    return U115Pan(storage_id=fileitem.storage).move_item(fileitem, path, new_name)


async def ensure_category(queue, job, row, src, dst):
    check_scope(job["storage"], dst, job["admin"])
    directory = await lookup(job, dst.parent)
    if not directory and row.get("creating"):
        raise Uncertain("115 未确认分类目录是否已创建，请核对后继续或取消")
    if not directory and row.get("move_into"):
        before = await lookup(job, src)
        parent = await lookup(job, src.parent)
        if not matches(before, row, src, True) or not parent or parent.type != "dir":
            raise ValueError("源文件或所在目录已变化，未归类")
        if not reading(job):
            raise ControlChanged
        row.update(creating=True, state="writing")
        queue.save(job, row)
        queue.next_cloud_write = time.monotonic() + WRITE_INTERVAL
        try:
            await call(native().create_folder, fileitem=parent, name=dst.parent.name)
        except Uncertain:
            pass
        directory = await lookup(job, dst.parent)
        if not directory:
            raise Uncertain("115 未确认分类目录是否已创建，请核对后继续或取消")
    if not directory or directory.type != "dir" or directory.name != dst.parent.name or not directory.fileid:
        raise ValueError("分类目标不是有效目录，未移动")
    if row.pop("creating", False):
        row["state"] = "pending"
        queue.save(job, row)
        deadline = getattr(queue, "next_cloud_write", time.monotonic() + WRITE_INTERVAL)
        await queue.progress.delay(deadline - time.monotonic(), "spacing")
    return str(directory.fileid)


async def apply(queue, job, row):
    src = P(row["path"])
    dst = extras.destination(row, src)
    if not valid_name(row["target"]):
        raise ValueError("无效的目标名称")
    if src == dst:
        row["state"] = "same"
        return
    moving = dst.parent != src.parent
    if row["state"] == "writing" and not row.get("creating"):
        # A lost reply is not a failed write. Reconcile before cancellation too.
        queue.progress.stage = "verify"
        current = await lookup(job, dst)
        if matches(current, row, dst):
            confirmed(row, current)
            return
        before = await lookup(job, src)
        if not matches(before, row, src, True):
            raise Uncertain("上次改名结果无法确认，请在 115 核对源文件和目标文件")
        if job.get("cancel"):
            row["state"] = "cancelled"
            return
        raise ValueError("上次请求未确认成功，源文件仍在。核实后可重新命名")
    await queue.progress.delay(getattr(queue, "next_cloud_write", 0) - time.monotonic(), "spacing")
    if job["state"] != "running" or job.get("cancel"):
        return

    directory_id = await ensure_category(queue, job, row, src, dst) if moving else None
    if not reading(job):
        return

    async def check_pair():
        if moving:
            folder = await lookup(job, dst.parent)
            if not folder or folder.type != "dir" or str(folder.fileid) != directory_id:
                raise ValueError("分类目录已变化，未移动")
        before = await lookup(job, src)
        if not reading(job):
            raise ControlChanged
        if not matches(before, row, src, True):
            raise ValueError("源项目已移动、被替换或内容已变化，未改名")
        if await lookup(job, dst) is not None:
            raise ValueError("目标名称已存在，未覆盖")
        return before

    before = await read_retry(queue, job, check_pair)
    if job["state"] != "running" or job.get("cancel"):
        return
    row["state"] = "writing"
    queue.progress.stage = "write"
    queue.save(job, row)
    queue.next_cloud_write = time.monotonic() + WRITE_INTERVAL
    try:
        if moving:
            await call(getattr(native(), "move_item", move_stream), fileitem=before,
                       path=Path(dst.parent), new_name=dst.name)
        else:
            await call(native().rename_file, fileitem=before, name=dst.name)
    except Uncertain:
        pass  # Verify even if the provider returned no response.
    queue.progress.stage = "verify"
    current = await lookup(job, dst)
    if matches(current, row, dst):
        confirmed(row, current)
        return
    raise Uncertain("115 未确认改名结果，已暂停写入。稍后继续将先核对文件 ID")


async def execute(queue, job):
    queue.progress.interval = WRITE_INTERVAL
    if job.get("cancel") and not any(r["state"] == "writing" for r in job["rows"]):
        for row in job["rows"]:
            if row["state"] not in tasks.DONE:
                row["state"] = "cancelled"
        await queue.finish(job)
        return
    if not cloud_probe.resolve_store(job["storage"]):
        raise Uncertain("原生 115 存储不可用，请检查 MP 授权")
    if job.get("scan") and not job.get("cancel"):
        try:
            await scan(queue, job)
        except ValueError as exc:
            if isinstance(exc, DirectoryChanged):
                job["stale_selection"] = True
            for row in job["rows"]:
                row.update(state="failed", error=str(exc) or "网盘目录信息不完整")
            if job["state"] == "running":
                await queue.finish(job)
            return
    rows = job["rows"]
    if job["mode"] == "direct":
        for index, row in tasks.prepare_order(queue, job):
            if job["state"] != "running":
                return
            if job.get("cancel") or row["state"] != "pending" or "target" in row:
                continue
            job["current"] = P(row["path"]).name
            queue.progress.begin("folder" if row["folder"] else "probe")
            try:
                await prepare(queue, job, row, index)
            except ValueError as exc:
                row.update(state="failed", error=str(exc) or "无法确认视频规格")
            queue.progress.sample(row)
            queue.save(job, row)
        if job["state"] != "running":
            return
        extras.validate_moves(rows, P)
        if any(r.get("extra") for r in rows):
            queue.save(job)
        tasks.mark_exceptions(rows)
        titles = {r["child"]["recognized"]["title"] for r in rows if "child" in r}
        if titles:
            job["title"] = next(iter(titles)) if len(titles) == 1 else f"{len(titles)} 部作品"
    targets = Counter(extras.destination(r, P(r["path"])) for r in rows if r.get("target"))
    for row in rows:
        if job["state"] != "running":
            return
        if row["state"] in tasks.DONE:
            continue
        path = P(row["path"])
        job["current"] = path.name
        queue.progress.begin("check", getattr(queue, "next_cloud_write", 0))
        if job.get("cancel") and (row["state"] != "writing" or row.get("creating")):
            row["state"] = "cancelled"
            continue
        try:
            if row["folder"] and any(r["state"] == "failed" and path in P(r["path"]).parents for r in rows):
                raise ValueError("子项未完成，已保留目录")
            if targets[extras.destination(row, path)] > 1:
                raise ValueError("批次内目标重名，已跳过")
            await apply(queue, job, row)
        except ValueError as exc:
            row.update(state="failed", error=str(exc))
        queue.progress.sample(row)
        queue.save(job, row)
    if job["state"] == "running":
        await queue.finish(job)


def compact(queue, job):
    """Keep one current record per storage and stable ID, including failed retries."""
    if job.get("stale_selection"):
        # A failed lookup is not evidence that the old path is current.
        job.pop("admin", None)
        job.pop("scan", None)
        return []
    handled = [r for r in job["rows"] if r["state"] != "cancelled"]
    ids = {r["fileid"] for r in handled}
    moves = [(P(r["path"]), P(r["path"]).with_name(r["target"])) for r in handled
             if r["folder"] and r["state"] == "ok"]
    updates = []
    for previous in queue.jobs.values():
        if previous.get("storage") != job["storage"] or (previous is not job and previous["state"] in tasks.ACTIVE):
            continue
        changed = False
        if previous is not job:
            kept = [r for r in previous["rows"] if r["fileid"] not in ids]
            changed = len(kept) != len(previous["rows"])
            previous["rows"] = kept
        for row in previous["rows"]:
            path = P(row["path"])
            if previous is job and row["state"] == "ok" and not row["folder"]:
                path = extras.destination(row, path)
            for old, new in moves:
                if path == old or old in path.parents:
                    path = new / path.relative_to(old)
            if str(path) != row["path"]:
                row["path"] = str(path)
                changed = True
        if previous is not job and changed:
            if previous["state"] == "partial" and not any(r["state"] == "failed" for r in previous["rows"]):
                previous["state"] = "resolved"
            updates.append(previous)
    job["rows"] = handled
    job.pop("admin", None)
    job.pop("extras_mode", None)
    job.pop("scan", None)
    return updates


def public_rows(job, seen):
    active = job["state"] in tasks.ACTIVE
    moves = [(P(r["path"]), P(r["path"]).with_name(r["target"])) for r in job["rows"]
             if r["folder"] and r["state"] == "ok"] if active else []
    for row in job["rows"]:
        key = (job["storage"], row["fileid"])
        stale = job.get("stale_selection")
        if (not stale and key in seen) or row["state"] == "cancelled":
            continue
        if not stale:
            seen.add(key)
        path = row["path"]
        if active and (moves or row["state"] == "ok"):
            path = P(path)
            if row["state"] == "ok":
                path = extras.destination(row, path)
            for src, dst in moves:
                if src in path.parents:
                    path = dst / path.relative_to(src)
            path = str(path)
        original = row["origin"].rsplit("/", 1)[-1]
        yield dict(path=path, original=original, folder=row["folder"], storage=job["storage"],
                   folder_only=row.get("folder_only", False),
                   fileid=row["fileid"], size=row["size"], modified=row["mtime"],
                   is_media=not row["folder"], state=row["state"], error=row.get("error"),
                   exception=row.get("exception"), extra=row.get("extra"),
                   id=row["fileid"] if not stale and (row.get("extra_dir") or original != path.rsplit("/", 1)[-1]) else None,
                   operation_id=job["id"])
