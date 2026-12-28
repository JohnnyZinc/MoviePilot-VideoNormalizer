"""Movie supplements. All destinations are fixed, single-level category names."""
import re
from pathlib import Path, PurePosixPath

RULES = {
    "Samples": r"samples?|样片|试看片段",
    "Interviews": r"interviews?|(?:导演|演员|主创|幕后|独家|人物)?(?:专访|访谈|采访)",
    "Trailers": r"trailers?|teasers?|(?:官方|中文|国际|先导|终极|正式|院线)?预告片?|先导片",
    "Behind The Scenes": r"behind ?the ?scenes|(?:幕后|拍摄)?花絮|拍摄幕后",
    "Deleted Scenes": r"deleted(?: scenes?)?|删减(?:片段|镜头|场景)|未公开片段",
    "Featurettes": r"featurettes?|making of|(?:制作|幕后|拍摄)特辑",
    "Scenes": r"scenes?|精彩片段",
    "Shorts": r"shorts?|附赠短片",
    "Extras": r"extras?|bonus|特典",
}
FOLDERS = {name.casefold(): name for name in RULES}
FOLDERS.update({"specials": "Extras", "bonus": "Extras",
                "sample": "Samples", "花絮": "Behind The Scenes", "预告片": "Trailers",
                "访谈": "Interviews", "特典": "Extras"})
TOKENS = [(name, re.compile(r"(?:^| )(?:" + pattern + r")(?= |$)", re.I))
          for name, pattern in RULES.items()]


def classify(path):
    stem = re.sub(r"[\W_]+", " ", path.stem).strip()
    if re.search(r"\bS\d{1,3}E\d+|第.{1,5}[集话]", stem, re.I):
        return None
    for parent in path.parents:
        if parent.name.casefold() == "other" and parent.parent != parent.parent.parent:
            return "Extras"
        if category := FOLDERS.get(parent.name.casefold()):
            return category
    for kind, rule in TOKENS:
        match = rule.search(stem)
        if not match:
            continue
        # Avoid classifying film titles like The Interview (2014), Short
        # Circuit or Director's Cut from one word in the title.
        tail = stem[match.end():].strip()
        # Bare nouns in a title are ambiguous. Accept explicit release
        # markers (Film-interview, Film.short) and dedicated folders.
        if match.group().strip().casefold() in {"interview", "short", "scene", "采访"}:
            if not re.search(r"[._-](?:interview|short|scene|采访)(?:[._ -]|$)", path.stem, re.I):
                continue
        if re.search(r"\b(?:19|20)\d\d\b", tail):
            continue
        if not tail or re.fullmatch(r"(?:\d+|[48]k|\d{3,4}p|HD|SD|中字|粤语|国语)(?: .*)?", tail, re.I):
            return kind
        if match.start() == 0 and (kind in ("Interviews", "Behind The Scenes", "Deleted Scenes",
                                              "Featurettes", "Trailers", "Samples")):
            return kind
    return None


def mark(rows, mode, paths=(), *, local=False):
    """Classify before probing. Only group loose files alongside a movie candidate."""
    P = Path if local else PurePosixPath
    files = {P(r["path"]) for r in rows if not r["folder"]} | set(map(P, paths))
    parents = {p.parent for p in files if not classify(p)}
    for row in rows:
        if row["folder"]:
            continue
        path = P(row["path"])
        kind = classify(path)
        if not kind:
            continue
        row.update(extra=kind, target=path.name)
        if (mode == "organize" and kind != "Samples" and (path.parent in parents or row.get("retry_move"))
                and not any(p.name.casefold() in FOLDERS or p.name.casefold() == "other" for p in path.parents)
                and path.parent != path.parent.parent):
            row["move_into"] = kind
        else:
            row["state"] = "same"


def numbered(rows):
    index = 0
    for row in rows:
        yield index, row
        if not row.get("extra"):
            index += 1


def movie_context(rows, children, path_type):
    # Include verified, previously successful siblings on an exact retry.
    groups = {}
    for child in children:
        rec = child["recognized"]
        key = (rec.get("type"), rec.get("tmdb_id") or rec.get("media_id") or rec.get("title"))
        groups.setdefault(path_type(child["path"]).parent, set()).add(key)
    for row in rows:
        if row.get("move_into"):
            works = groups.get(path_type(row["path"]).parent)
            if works:
                valid = len(works) == 1 and next(iter(works))[0] == "电影"
                row["movie_parent"] = row.get("movie_parent", True) and valid


def validate_moves(rows, path_type):
    movie_context(rows, [r["child"] for r in rows if "child" in r and not r["folder"]], path_type)
    failed = {path_type(r["path"]).parent for r in rows
              if not r["folder"] and not r.get("extra") and r["state"] == "failed"}
    for row in rows:
        if (row.get("move_into") and row["state"] == "pending"
                and (path_type(row["path"]).parent in failed
                     or not row.get("movie_parent", row.get("retry_move")))):
            row.pop("move_into")
            row["state"] = "same"


def destination(row, path):
    if kind := row.get("move_into"):
        if kind not in RULES or kind == "Samples" or row["target"] != path.name:
            raise ValueError("无效的附加内容目标")
        return path.parent / kind / path.name
    if kind := row.get("move_back"):
        if kind not in RULES or path.parent.name != kind or path.parent.parent == path.parent:
            raise ValueError("附加内容位置已变化")
        return path.parent.parent / row["target"]
    return path.with_name(row["target"])


def preview(path, kind):
    return dict(path=str(path), directory=str(path.parent), old_name=path.name, new_name=path.name,
                new_path=str(path), ext=path.suffix, status="same", extra=kind, error=None,
                warnings=[f"附加内容 · {kind}，不参与正片识别"], recognized=None, meta={}, probe={},
                fields=[], provenance={}, preview_token="", candidates=[], cloud_status="附加内容")


def move_local(source, target):
    """Move on the same filesystem without replacing even a racing target."""
    import os
    import sys
    if source.resolve() != source or target.parent.resolve() != target.parent:
        raise ValueError("附加内容路径包含链接，已停止移动")
    if os.name == "nt":
        source.rename(target)  # Windows refuses an existing destination.
        return
    if sys.platform.startswith("linux"):
        import ctypes
        rename = getattr(ctypes.CDLL(None, use_errno=True), "renameat2", None)
        if rename:
            if rename(-100, os.fsencode(source), -100, os.fsencode(target), 1):
                code = ctypes.get_errno()
                raise OSError(code, os.strerror(code))
            return
    raise ValueError("系统不支持安全移动，已保留原文件")
