"""Native MP u115 tasks. Never pass cloud paths to local filesystem operations."""
import asyncio
import re
import time
import uuid
from collections import Counter
from pathlib import Path, PurePosixPath as P
from types import SimpleNamespace

from . import cloud_probe, naming, tasks


WRITE_INTERVAL = 5.0
SCAN_INTERVAL = 0.5


class Uncertain(Exception):
    """Remote state is unknown. Suspend the queue for this storage."""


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
                state="pending")


def existing(queue, store):
    result = {}
    for job in queue.jobs.values():
        if job.get("storage") == store and job["state"] not in tasks.ACTIVE:
            for row in job["rows"]:
                if row["state"] != "cancelled":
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


def submit(queue, body, admin):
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
    rows = []
    exact = False
    for spec in specs:
        operation, old = known.get(spec["fileid"], (None, None))
        if records is not None:
            if not old or operation != spec["operation_id"]:
                raise ValueError("网盘记录已更新，请刷新后重试")
            spec = old
        elif set(spec) - {"path", "fileid", "size", "mtime", "folder"}:
            raise ValueError("不支持自定义网盘目标")
        row = make_row(store, spec, old)
        if records is not None and old.get("inferred"):
            row["inferred"] = True
        if records is not None and (not row["folder"] or old.get("folder_only")):
            exact = True
        check_scope(store, row["path"], admin)
        if mode == "restore":
            row["target"] = row["initial"]
        rows.append(row)
    if len({r["fileid"] for r in rows}) != len(rows) or len({r["path"] for r in rows}) != len(rows):
        raise ValueError("存在重复项目，请刷新目录")
    if sum(not r["folder"] for r in rows) > DIRECTORY_MAX_FILES:
        raise ValueError("单次最多处理 500 个视频")
    check_conflicts(queue, store, rows)
    job = dict(id=uuid.uuid4().hex, created=_now_iso(), title=P(rows[0]["path"]).name,
               storage=store, admin=admin, mode=mode, settings=tasks.options(body),
               scan=mode == "direct" and any(r["folder"] for r in rows),
               exact=exact,
               rows=rows, state="queued")
    order(rows)
    queue.save(job)
    queue.jobs[job["id"]] = job
    queue.start()
    return dict(id=job["id"], total=len(rows))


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
    except Exception:
        # Never persist provider errors containing tokens or signed URLs.
        raise Uncertain("115 请求异常，已停止后续操作。请检查授权或稍后继续") from None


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


async def scan(queue, job):
    """Discover the full selection before allowing any write."""
    from . import DIRECTORY_MAX_FILES, _is_media_path
    store = job["storage"]
    prior = existing(queue, store)
    entries = {P(r["path"]): r for r in job["rows"]}
    roots = [path for path, r in entries.items() if r["folder"]]
    pending, visited = list(roots), set()
    while pending:
        if job["state"] != "running" or job.get("cancel"):
            return
        path = pending.pop()
        if path in visited:
            continue
        visited.add(path)
        if len(visited) > DIRECTORY_MAX_FILES:
            raise ValueError("目录过多，请分批处理")
        job["current"] = "扫描 " + path.name
        folder = await lookup(job, path)
        if not matches(folder, entries[path], path):
            raise ValueError("目录已发生变化，请刷新后重新提交")
        children = await call(native().list_files, fileitem=folder, recursion=False)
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
            if len(entries) > 2 * DIRECTORY_MAX_FILES:
                raise ValueError("网盘项目过多，请分批处理")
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
                if path in selected or root not in path.parents:
                    continue
                current = entries[path]
                old = prior.get(current["fileid"], (None, {}))[1]
                valid = all(old.get(k) == current[k] for k in ("path", "size", "mtime"))
                siblings[str(path)] = old.get("media") if valid else None
            entries[root]["siblings"] = siblings
    else:
        seasons = tasks.season_folders(roots, files, remote=True)
        for path in seasons:
            entries[path]["inferred"] = True
        rows = [entries[p] for p in files + seasons + roots]
    order(rows)
    job.update(rows=rows, scan=False)
    queue.save(job)


async def prepare(queue, job, row, index):
    path = P(row["path"])
    if row["folder"]:
        children = tasks.folder_children(job["rows"], path, row.pop("siblings", {}))
        if not children or (row.get("inferred") and not tasks.single_season(children)):
            row.update(state="same", target=path.name)
            return
        computed = naming.build_folder_name_for_items(children, fallback_media=children[0]["recognized"])
        target = path.name if computed.get("collection") else computed.get("name")
    else:
        key = (job["storage"], row["path"], row["fileid"], row["size"], row["mtime"])
        check_scope(job["storage"], path, job["admin"])
        while job["state"] == "running" and not job.get("cancel"):
            try:
                result, status = await asyncio.to_thread(cloud_probe.cache.read, key)
                break
            except cloud_probe.ProbeBusy:
                job["current"] = "等待探测 " + path.name
        else:
            return
        if job["state"] != "running" or job.get("cancel"):
            return
        job["current"] = "识别 " + path.name
        if not result:
            if cloud_probe.cache.cooldown > time.monotonic():
                raise Uncertain(status + "，已中断任务，请稍后继续")
            raise ValueError(status + "，未按推断结果写入")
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
    if not row["folder"]:
        row["mtime"] = item.modify_time or row["mtime"]


async def apply(queue, job, row):
    src = P(row["path"])
    dst = src.with_name(row["target"])
    if not valid_name(row["target"]):
        raise ValueError("无效的目标名称")
    if src == dst:
        row["state"] = "same"
        return
    if row["state"] == "writing":
        # A lost reply is not a failed write. Reconcile before cancellation too.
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
    await asyncio.sleep(max(0, getattr(queue, "next_cloud_write", 0) - time.monotonic()))
    if job["state"] != "running" or job.get("cancel"):
        return
    before = await lookup(job, src)
    if not matches(before, row, src, True):
        raise ValueError("源项目已移动、被替换或内容已变化，未改名")
    if await lookup(job, dst) is not None:
        raise ValueError("目标名称已存在，未覆盖")
    if job["state"] != "running" or job.get("cancel"):
        return
    row["state"] = "writing"
    queue.save(job, row)
    queue.next_cloud_write = time.monotonic() + WRITE_INTERVAL
    try:
        await call(native().rename_file, fileitem=before, name=dst.name)
    except Uncertain:
        pass  # Verify even if the provider returned no response.
    current = await lookup(job, dst)
    if matches(current, row, dst):
        confirmed(row, current)
        return
    raise Uncertain("115 未确认改名结果，已暂停写入。稍后继续将先核对文件 ID")


async def execute(queue, job):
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
            for row in job["rows"]:
                row.update(state="failed", error=str(exc) or "网盘目录信息不完整")
            if job["state"] == "running":
                await queue.finish(job)
            return
    rows = job["rows"]
    if job["mode"] == "direct":
        for index, row in enumerate(rows):
            if job["state"] != "running":
                return
            if job.get("cancel") or row["state"] != "pending" or "target" in row:
                continue
            job["current"] = "识别 " + P(row["path"]).name
            try:
                await prepare(queue, job, row, index)
            except ValueError as exc:
                row.update(state="failed", error=str(exc) or "无法确认视频规格")
            queue.save(job, row)
        tasks.mark_exceptions(rows)
        titles = {r["child"]["recognized"]["title"] for r in rows if "child" in r}
        if titles:
            job["title"] = next(iter(titles)) if len(titles) == 1 else f"{len(titles)} 部作品"
    targets = Counter(P(r["path"]).with_name(r["target"]) for r in rows if r.get("target"))
    for row in rows:
        if job["state"] != "running":
            return
        if row["state"] in tasks.DONE:
            continue
        path = P(row["path"])
        job["current"] = "核对 " + path.name
        if job.get("cancel") and row["state"] != "writing":
            row["state"] = "cancelled"
            continue
        try:
            if row["folder"] and any(r["state"] == "failed" and path in P(r["path"]).parents for r in rows):
                raise ValueError("子项未完成，已保留目录")
            if targets[path.with_name(row["target"])] > 1:
                raise ValueError("批次内目标重名，已跳过")
            await apply(queue, job, row)
        except ValueError as exc:
            row.update(state="failed", error=str(exc))
        queue.save(job, row)
    if job["state"] == "running":
        await queue.finish(job)


def compact(queue, job):
    """Keep one current record per storage and stable ID, including failed retries."""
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
                path = path.with_name(row["target"])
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
    job.pop("scan", None)
    return updates


def public_rows(job, seen):
    for row in job["rows"]:
        key = (job["storage"], row["fileid"])
        if key in seen or row["state"] == "cancelled":
            continue
        seen.add(key)
        path = P(row["path"])
        if job["state"] in tasks.ACTIVE:
            if row["state"] == "ok":
                path = path.with_name(row["target"])
            for parent in job["rows"]:
                if parent["folder"] and parent["state"] == "ok":
                    src = P(parent["path"])
                    if src in path.parents:
                        path = src.with_name(parent["target"]) / path.relative_to(src)
        original = P(row["origin"]).name
        yield dict(path=str(path), original=original, folder=row["folder"], storage=job["storage"],
                   folder_only=row.get("folder_only", False),
                   fileid=row["fileid"], size=row["size"], modified=row["mtime"],
                   is_media=not row["folder"], state=row["state"], error=row.get("error"),
                   exception=row.get("exception"), id=row["fileid"] if original != path.name else None,
                   operation_id=job["id"])
