"""Bounded cache of measured 115 stream metadata. Never persist a file path or stream URL."""
import json
import sqlite3
import time
from contextlib import closing

MAX_ENTRIES = 10_000
LIFETIME = 30 * 86400
MAX_BYTES = 128 * 1024
_FIELDS = frozenset("""
    ok video_format video_codec video_bit video_height video_width dynamic_range
    fps r_frame_rate avg_frame_rate fps_source audio_codec audio_channels atmos audio_count subtitle_count
""".split())
_TRACK = frozenset("""
    index codec codec_name channels channel_layout audio_channels language title default
    atmos selected_for_naming forced hearing_impaired
""".split())


def _safe(value):
    return (value is None or type(value) in (bool, int, float) or
            isinstance(value, str) and len(value) <= 512 and "://" not in value)


def measured(data):
    if not isinstance(data, dict) or data.get("ok") is not True:
        return None
    result = {k: v for k, v in data.items() if k in _FIELDS and _safe(v)}
    if not all(isinstance(result.get(k), str) and result[k] for k in ("video_format", "video_codec")):
        return None
    if data.get("container") in ("mp4", "matroska"):
        result["container"] = data["container"]
    if isinstance(data.get("effects"), list):
        result["effects"] = [e for e in data["effects"] if isinstance(e, str) and _safe(e)]
    for field in ("audio_tracks", "subtitle_tracks"):
        if isinstance(data.get(field), list):
            result[field] = [{k: v for k, v in track.items() if k in _TRACK and _safe(v)}
                             for track in data[field] if isinstance(track, dict)]
    return result


def _connect(path):
    db = sqlite3.connect(path, timeout=0.15)
    try:
        db.execute("""CREATE TABLE IF NOT EXISTS measured_v1 (
            identity TEXT PRIMARY KEY, measured REAL NOT NULL, specs TEXT NOT NULL)""")
        db.execute("CREATE INDEX IF NOT EXISTS measured_time ON measured_v1(measured)")
    except sqlite3.Error:
        db.close()
        raise
    return db


def load(path, identity):
    if not path:
        return None
    try:
        with closing(_connect(path)) as db:
            row = db.execute("SELECT measured, specs FROM measured_v1 WHERE identity=?",
                             (identity,)).fetchone()
        if row:
            age = time.time() - row[0]
            if 0 <= age < LIFETIME and len(row[1]) <= MAX_BYTES:
                data = measured(json.loads(row[1]))
                if data:
                    return data, LIFETIME - age
    except (OSError, sqlite3.Error, ValueError, TypeError, RecursionError):
        # A missing, locked or damaged cache must not interrupt a rename task.
        pass
    return None


def save(path, identity, result):
    if not path:
        return
    try:
        safe = measured(result)
        if not safe:
            return
        specs = json.dumps(safe, separators=(",", ":"), allow_nan=False)
        if len(specs) > MAX_BYTES:
            return
        now = time.time()
        with closing(_connect(path)) as db, db:
            db.execute("DELETE FROM measured_v1 WHERE measured <= ? OR measured > ?", (now - LIFETIME, now))
            db.execute("INSERT OR REPLACE INTO measured_v1 VALUES (?,?,?)", (identity, now, specs))
            db.execute("""DELETE FROM measured_v1 WHERE rowid IN
                (SELECT rowid FROM measured_v1 ORDER BY measured DESC, rowid DESC LIMIT -1 OFFSET ?)""",
                (MAX_ENTRIES,))
    except (OSError, sqlite3.Error, ValueError, TypeError):
        pass
