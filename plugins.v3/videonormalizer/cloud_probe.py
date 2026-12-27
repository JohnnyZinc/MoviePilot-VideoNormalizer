"""Read-only range sampling via MoviePilot's own u115 storage instance."""
import hashlib
import json
import ssl
from collections import OrderedDict
from copy import deepcopy
from email.utils import parsedate_to_datetime
from math import isfinite
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory
from threading import Lock
from time import monotonic, sleep, time
from urllib.parse import urlsplit

from . import isobmff, matroska, probe, probe_cache

HEAD = 4 * 1024 * 1024
TAIL = 8 * 1024 * 1024
MP4_LIMIT = 32 * 1024 * 1024
MATROSKA_LIMIT = 16 * 1024 * 1024
MP4_SUFFIXES = (".mp4", ".mov", ".m4v")
MATROSKA_SUFFIXES = (".mkv", ".webm")
TTL = 6 * 3600
INTERVAL = 3
LOCK_TIMEOUT = 4
AUTH_REQUIRED = "MP 未取得该 115 网盘的有效授权。请在「设定 → 储存 & 整理 → 存储」检查原网盘，必要时重新扫码授权"
FORMATS = {".mkv", ".webm", ".mp4", ".m4v", ".mov", ".avi", ".ts", ".m2ts", ".mts", ".flv"}


class ProbeBusy(Exception):
    """A different sampler owns the lock. No request has been made."""


class ProbeFailure(Exception):
    def __init__(self, message, delay=0, retry=None):
        super().__init__(message)
        self.delay = delay
        self.retry = retry


class ProbeDeferred(ProbeFailure):
    """No upstream request was made. Waiting does not consume a retry."""


def http_retry(response):
    status = getattr(response, "status_code", None)
    if status not in (408, 429, 500, 502, 503, 504):
        return None, 0
    after = str((getattr(response, "headers", None) or {}).get("Retry-After", "")).strip()
    try:
        if after.isdecimal():
            delay = int(after) if len(after) < 10 else 86400
        else:
            delay = parsedate_to_datetime(after).timestamp() - time()
    except (ValueError, TypeError, OverflowError, OSError):
        delay = 0
    if status == 429:
        return "rate_limit", max(300, delay)
    return "network", max(0, delay)


def _causes(exc):
    # MP wraps provider errors in StorageQueryError. An incidental __context__
    # or a provider message can be unrelated to the failure being reported.
    for _ in range(5):
        if exc is None:
            return
        yield exc
        exc = exc.__cause__


def needs_authorization(exc):
    # Match only MP's native provider, without importing or initializing it.
    return any(type(e).__module__ == "app.modules.filemanager.storages.u115"
               and type(e).__name__ == "NoCheckInException" for e in _causes(exc))


def network_retry(exc):
    """Classify without retaining exception text, headers, or a signed URL."""
    temporary = (TimeoutError, ConnectionError)
    permanent = (PermissionError,)
    try:
        from requests import exceptions as req
        from urllib3 import exceptions as raw
    except ImportError:
        pass
    else:
        permanent += (req.SSLError, req.ProxyError)
        temporary += (req.Timeout, req.ConnectionError, req.ChunkedEncodingError, raw.TimeoutError, raw.ProtocolError)
    for cause in _causes(exc):
        if isinstance(cause, permanent):
            break
        response = getattr(cause, "response", None)
        if response is not None:
            return http_retry(response)
        if isinstance(cause, temporary):
            return "network", 0
    return None, 0


def identity(body):
    if not isinstance(body, dict) or set(body) != {"storage", "path", "fileid", "size", "mtime"}:
        raise ValueError
    store, path, fid, size, stamp = (body[k] for k in ("storage", "path", "fileid", "size", "mtime"))
    if not (isinstance(store, str) and 0 < len(store) <= 128 and isinstance(path, str)
            and path.startswith("/") and not path.startswith("//") and len(path) <= 4096
            and "\\" not in path and not any(ord(c) < 32 for c in path)
            and str(PurePosixPath(path)) == path and ".." not in PurePosixPath(path).parts):
        raise ValueError("网盘存储或路径无效")
    name = PurePosixPath(path).name
    if not isinstance(fid, str) or not fid.isdecimal() or len(fid) > 32:
        raise ValueError(f"{name}：网盘文件 ID 缺失或无效")
    if type(size) is not int or not 0 < size <= 16 * 1024**4:
        raise ValueError(f"{name}：文件大小缺失或超出支持范围")
    # MP FileItem.modify_time is a float. JSON from the browser may use
    # an integer for the same instant. Preserve any fractional precision.
    if type(stamp) is float and isfinite(stamp):
        if stamp.is_integer():
            stamp = int(stamp)
    elif type(stamp) is not int:
        raise ValueError(f"{name}：修改时间缺失或无效")
    if stamp <= 0:
        raise ValueError(f"{name}：修改时间缺失或无效")
    return store, path, fid, size, stamp


def _range_headers(start, end):
    # MP U115Pan._init_session sets this UA via RequestUtils.update_headers.
    # get_stream_url reads _ua instead, which is absent on this MP release.
    # Native download uses the session UA. Do not forward any OAuth headers.
    return {"Range": f"bytes={start}-{end}", "Accept-Encoding": "identity",
            "User-Agent": "W115Storage/2.0"}


def _stream_tls_errors():
    # requests wraps handshake failures. Reading response.raw may instead
    # raise urllib3's or the standard library's SSL exception directly.
    try:
        from requests import exceptions as req
        from urllib3 import exceptions as raw
    except ImportError:
        return (ssl.SSLError,)
    return ssl.SSLError, req.SSLError, raw.SSLError


def _read_range(url, start, end, size):
    try:
        return _request_range(url, start, end, size)
    except _stream_tls_errors():
        # This signed stream may use a different server from the next file.
        # Leave provider login, lookup failures and HTTP backoff to the caller.
        raise ProbeFailure("该视频流的 HTTPS 连接失败，请稍后重试") from None


def _request_range(url, start, end, size):
    import requests

    # Only consume the requested range, even if a CDN ignores Range or a link expires.
    with requests.get(url, headers=_range_headers(start, end),
                      allow_redirects=False, stream=True, timeout=(4, 6)) as response:
        if response.status_code in (401, 403):
            raise ProbeFailure(f"视频流请求返回 HTTP {response.status_code}，请检查授权，已暂停探测 5 分钟", 300)
        retry, delay = http_retry(response)
        if retry:
            delay = max(60, delay)
            raise ProbeFailure(f"视频流请求返回 HTTP {response.status_code}，已暂停探测约 {delay:.0f} 秒", delay, retry)
        if (response.status_code != 206 or
                response.headers.get("Content-Range") != f"bytes {start}-{end}/{size}" or
                response.headers.get("Content-Encoding", "identity") != "identity"):
            raise ProbeFailure("未得到所需的视频分段，已停止读取", 60)
        deadline = monotonic() + 12
        data = bytearray()
        while len(data) < end - start + 1:
            if monotonic() > deadline:
                raise ProbeFailure("分段读取超时", 60, "network")
            chunk = response.raw.read(min(65536, end - start + 1 - len(data)))
            if not chunk:
                break
            data.extend(chunk)
        if len(data) != end - start + 1:
            raise ProbeFailure("视频分段不完整", 60, "network")
        return data


def _inspect(sample):
    data, error = probe._run_ffprobe(str(sample), 7, sample=True)
    if error:
        if "超时" in error or "未找到 ffprobe" in error:
            raise ProbeFailure(error)
        return None
    result = probe.parse_ffprobe(data)
    if result.get("ok") and result.get("video_format") and result.get("video_codec"):
        # Only report the demuxer actually used by ffprobe, never an extension hint.
        formats = ((data.get("format") or {}).get("format_name") or "").split(",")
        if "mov" in formats or "mp4" in formats:
            result["container"] = "mp4"
        elif "matroska" in formats or "webm" in formats:
            result["container"] = "matroska"
        return result
    return None


def container_notice(result, suffix):
    """Compare a measured container with the current name, including after a move."""
    family = result.get("container")
    if family == "mp4" and suffix not in MP4_SUFFIXES:
        label = "MP4 系列"
    elif family == "matroska" and suffix not in MATROSKA_SUFFIXES:
        label = "Matroska 系列"
    else:
        return None
    return f"实际为 {label}封装，已按文件内容读取规格。改名时保留原扩展名 {suffix}。"


def _mp4_extra_range(head, size, *, layout=None, limit=None):
    """Return one non-overlapping [start, stop) range using top-level ISO BMFF boxes."""
    length = len(head)
    limit = MP4_LIMIT if limit is None else limit
    layout = layout or isobmff.layout(head, size)
    budget = limit - length
    if layout.moov_end is not None:
        if layout.moov_end > limit:
            raise ProbeFailure(f"MP4 片头索引超出 {limit / 1024**2:g} MiB 探测上限")
        # A complete fast-start index may still leave a truncated first video packet.
        return length, min(size, max(length, layout.moov_end) + HEAD, limit)
    if layout.mdat_end is not None and 0 < size - layout.mdat_end <= budget:
        return layout.mdat_end, size
    # Unknown layout, fragmented video or malformed header: bounded legacy fallback.
    return max(length, size - min(TAIL, budget)), size


def _probe_past_attachment(url, size, sample, length, jump):
    # Retain at least the old contiguous coverage for medium-sized attachments.
    # A more distant Cluster gets a fresh HEAD-sized window, still inside the
    # overall byte budget. Never allocate the intervening gap on disk or in RAM.
    coverage = max(MATROSKA_LIMIT - jump.offset, HEAD)
    stop = min(jump.segment_end, jump.offset + min(coverage, MATROSKA_LIMIT - length))
    compact = jump.sample(_read_range(url, jump.offset, stop - 1, size))
    if compact:
        sample.write_bytes(compact)
        result = _inspect(sample)
        if result:
            return result
    raise ProbeFailure("跳过附件或填充后仍无法确认视频规格，请检查视频封装")


def sample_stream(url, size, suffix):
    if urlsplit(url).scheme not in ("http", "https"):
        raise ProbeFailure("MP 未提供可用的 HTTP 视频流", 60)
    with TemporaryDirectory(prefix="vn115-") as tmp:
        length = min(size, HEAD)
        head = _read_range(url, 0, length - 1, size)
        # Choose the sampling strategy from the bytes. The user's stored
        # file name and extension never change during a probe.
        ebml = head.startswith(b"\x1a\x45\xdf\xa3")
        layout = isobmff.Layout() if ebml else isobmff.layout(head, size)
        mp4 = not ebml and (layout.branded or suffix in MP4_SUFFIXES)
        limit = MP4_LIMIT if suffix in MP4_SUFFIXES else min(MATROSKA_LIMIT, MP4_LIMIT)
        sample_suffix = ".mkv" if ebml else ".mp4" if mp4 else suffix
        sample = Path(tmp) / ("sample" + sample_suffix)
        mkv = ebml and length < min(size, MATROSKA_LIMIT)
        if mkv:
            # A truncated attachment precedes all video packets. Do not ask
            # ffprobe to process its incomplete payload.
            jump = matroska.plan(head, size)
            if jump:
                return _probe_past_attachment(url, size, sample, length, jump)
        sample.write_bytes(head)
        # If mdat fills the prefix and no preceding moov exists, probing the
        # prefix alone cannot read the index. Seek first and run ffprobe once.
        index_after_media = (layout.branded and layout.mdat_end is not None
                             and 0 < size - layout.mdat_end <= limit - length)
        result = None if index_after_media else _inspect(sample)
        needs_more = not result or not result.get("video_bit") or not result.get("fps")
        if needs_more and mkv:
            end = min(size, MATROSKA_LIMIT)
            with sample.open("ab") as out:
                out.write(_read_range(url, length, end - 1, size))
            result = _inspect(sample) or result
            if not result:
                raise ProbeFailure(f"ffprobe 读取前 {end / 1024**2:g} MiB 仍未识别视频规格，可能是片头过大或封装异常")
        # Non-faststart MP4 often stores moov at EOF. Keep original offsets via a sparse file.
        if needs_more and mp4 and length < min(size, limit):
            offset, stop = _mp4_extra_range(head, size, layout=layout, limit=limit)
            tail = _read_range(url, offset, stop - 1, size)
            with sample.open("r+b") as out:
                out.seek(offset)
                out.write(tail)
            result = _inspect(sample) or result
            if not result:
                amount = (length + len(tail)) / 1024**2
                raise ProbeFailure(f"MP4 已分段读取 {amount:.2f} MiB，仍无法确认视频规格，请检查索引或封装")
        if not result:
            if length == size:
                raise ProbeFailure("已读取完整文件，未识别到有效视频规格，请检查文件能否正常播放")
            raise ProbeFailure("无法从文件头识别视频规格，请检查实际封装和文件完整性")
        return result


def resolve_store(store):
    from app.application.storage import StorageHelper
    return any(s.id == store and s.type == "u115" for s in StorageHelper.get_storagies())


def fetch(key):
    from app.chain.storage import StorageChain

    store, path, fid, size, stamp = key
    chain = StorageChain()
    # Only strict lookup distinguishes verified absence from a transport error.
    strict = getattr(chain, "get_file_item_strict", None)
    item = (strict or chain.get_file_item)(storage=store, path=Path(path))
    if not item:
        if strict:
            raise ProbeFailure("文件信息已变化，请刷新目录")
        raise ProbeFailure("MP 无法读取 115 文件信息，请检查授权", 60)
    if (item.type != "file" or str(item.fileid) != fid or item.size != size or
            item.name != Path(path).name or item.modify_time != stamp):
        raise ProbeFailure("文件信息已变化，请刷新目录")
    item.storage = store
    stream = chain.get_file_stream_url(item)
    if not stream:
        raise ProbeFailure("MP 暂未取得 115 视频流", 60)
    url, _ = stream
    return sample_stream(url, size, Path(path).suffix.lower())


class ProbeCache:
    """One active sampler per MP process. Never cache credentials, URLs or media bytes."""
    def __init__(self, database=None):
        self.database = database
        self.lock = Lock()
        self.results = OrderedDict()
        self.next_start = 0
        self.cooldown = 0
        self.retry = None
        self.auth_pauses = {}

    def remember(self, identity, result, ttl=TTL):
        self.results[identity] = monotonic() + ttl, deepcopy(result)
        self.results.move_to_end(identity)
        if len(self.results) > 512:
            self.results.popitem(last=False)

    def unavailable(self, message, background):
        # Capture the reason and remaining cooldown under the same lock as fetch.
        delay = self.cooldown - monotonic()
        if background and delay > 0:
            raise ProbeFailure(message, delay, self.retry) from None
        return None, message

    def read(self, key, *, force=False, restricted=False, database=None, background=False):
        if not resolve_store(key[0]):
            raise ValueError
        if PurePosixPath(key[1]).suffix.lower() not in FORMATS:
            return None, "该格式暂不支持分段探测"
        store, path, fid, size, stamp = key
        # For scoped users a cached response must also prove that the supplied
        # ID was measured at this exact, authorized path.
        signature = (store, fid, size, stamp, path if restricted else None)
        fingerprint = hashlib.sha256(json.dumps(signature).encode()).hexdigest()
        database = database or self.database
        memory_key = (database, fingerprint)
        # Background work can yield to the queue controller instead of leaving
        # a thread that might start a fetch after the user pressed cancel.
        if not self.lock.acquire(timeout=0 if background else LOCK_TIMEOUT):
            raise ProbeBusy("已有探测正在执行，稍后再试")
        try:
            now = monotonic()
            if not force:
                cached = self.results.get(memory_key)
                if cached and now < cached[0]:
                    self.results.move_to_end(memory_key)
                    return deepcopy(cached[1]), "缓存"
                saved = probe_cache.load(database, fingerprint)
                if saved:
                    result, remaining = saved
                    self.remember(memory_key, result, min(TTL, remaining))
                    return result, "缓存"
            # A multi-file preview must not issue one failed login per item.
            # A worker already stops this storage until the user resumes it.
            if not background and self.auth_pauses.get(store, 0) > now:
                return None, AUTH_REQUIRED
            if self.cooldown > now:
                status = f"探测已暂停，约 {int(self.cooldown-now)+1} 秒后可再试"
                if background and self.retry:
                    raise ProbeDeferred(status, self.cooldown - now, self.retry)
                return self.unavailable(status, background)
            if now < self.next_start:
                if background:
                    raise ProbeDeferred("等待探测间隔", self.next_start - now, "probe_spacing")
                sleep(self.next_start - now)
            self.next_start = monotonic() + INTERVAL
            try:
                result = fetch(key)
            except ProbeFailure as exc:
                self.cooldown = monotonic() + exc.delay
                self.retry = exc.retry
                return self.unavailable(str(exc), background)
            except Exception as exc:
                # Network exceptions can include signed URLs.
                if needs_authorization(exc):
                    self.auth_pauses[store] = monotonic() + 60
                    if background:
                        raise ProbeFailure(AUTH_REQUIRED) from None
                    return None, AUTH_REQUIRED
                self.retry, delay = network_retry(exc)
                delay = max(60, delay)
                self.cooldown = monotonic() + delay
                return self.unavailable(f"远程探测暂时不可用，已暂停 {delay:.0f} 秒", background)
            self.auth_pauses.pop(store, None)
            self.remember(memory_key, result)
            probe_cache.save(database, fingerprint, result)
            return result, "实测"
        finally:
            self.lock.release()


cache = ProbeCache()
