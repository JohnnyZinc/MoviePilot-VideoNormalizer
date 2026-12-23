"""Extract release provenance from original file and directory names.

These are facts that cannot be recovered from the media stream: edition label,
web platform, source type, REMUX flag, release revision and release group.
Missing information is reported as ``None``; this module never guesses.

``parse_provenance(*names)`` accepts any number of names or paths.  Arguments
are tried in order and the first non-None value for each field wins; a path is
expanded from its basename outward to its parent components, so the caller may
pass either a bare file name plus a directory name, or one full path.
"""

from __future__ import annotations

import re
from pathlib import PurePath
from typing import Any, Iterable


_MEDIA_EXT_RE = re.compile(
    r"\.(?:strm|mkv|mp4|m4v|avi|mov|wmv|flv|webm|ts|m2ts|mts|mpg|mpeg|"
    r"rmvb|rm|iso|img|vob|nfo|srt|ass|ssa|sub|idx|sup|mka|mks|flac|mp3|"
    r"aac|m4a|wav|jpg|jpeg|png|webp)$",
    re.IGNORECASE,
)

_AUX_SUFFIX_RE = re.compile(
    r"(?:[._\-\s]+(?:sample|trailer|teaser|featurette|interview|"
    r"behind[\s._-]*the[\s._-]*scenes|deleted[\s._-]*scenes|extra|extras|"
    r"bonus|proof))+$",
    re.IGNORECASE,
)


# ---------------------------------------------------------------------------
# Text preparation
# ---------------------------------------------------------------------------


def _iter_name_parts(names: Iterable[Any]) -> list[str]:
    """Expand arguments into candidate strings, nearest component first."""

    result: list[str] = []
    for raw in names:
        if raw is None:
            continue
        if isinstance(raw, PurePath):
            text = str(raw)
        else:
            text = str(raw).strip()
        if not text:
            continue
        text = text.replace("\\", "/")
        parts = [part for part in text.split("/") if part]
        if not parts:
            continue
        # basename first, then its parents; higher-priority name args come first
        result.extend(reversed(parts))
    return result


def _clean_name_part(part: str) -> str:
    """Remove a known media extension from one path component."""

    return _MEDIA_EXT_RE.sub("", part).strip().strip(".")


def _without_aux_suffix(text: str) -> str:
    """Drop trailing .Sample/.Trailer/... tokens before looking for a group."""

    previous = None
    while previous != text:
        previous = text
        text = _AUX_SUFFIX_RE.sub("", text).rstrip(" ._-")
    return text


def _has(pattern: str, text: str) -> re.Match[str] | None:
    return re.search(pattern, text, re.IGNORECASE)


# ---------------------------------------------------------------------------
# Individual field detectors
# ---------------------------------------------------------------------------


def _detect_edition(text: str) -> str | None:
    """Return a normalised edition label such as ``Extended.Version``."""

    patterns: tuple[tuple[str, str], ...] = (
        ("Extended.Version", r"extended[\s._-]*version"),
        ("Extended.Cut", r"extended[\s._-]*cut"),
        ("Extended.Edition", r"extended[\s._-]*edition"),
        ("Extended", r"extended"),
        ("Theatrical.Cut", r"theatrical[\s._-]*cut"),
        ("Theatrical", r"theatrical"),
        ("Director's.Cut", r"director(?:'|\u2019)?s?[\s._-]*cut"),
        ("Final.Cut", r"final[\s._-]*cut"),
        ("Ultimate.Cut", r"ultimate[\s._-]*cut"),
        ("Alternate.Cut", r"alternate[\s._-]*cut"),
        ("Special.Edition", r"special[\s._-]*edition"),
        ("Collectors.Edition", r"collector(?:'|\u2019)?s?[\s._-]*edition"),
        ("Anniversary.Edition", r"anniversary[\s._-]*edition"),
        ("Criterion.Collection", r"criterion[\s._-]*collection"),
        ("IMAX.Enhanced", r"imax[\s._-]*enhanced"),
        ("IMAX", r"imax"),
        ("Open.Matte", r"open[\s._-]*matte"),
        ("Remastered", r"remastered"),
        ("Despecialized", r"despecialized"),
        ("Uncut", r"uncut"),
        ("Unrated", r"unrated"),
        ("Uncensored", r"uncensored"),
        ("Redux", r"redux"),
    )
    for label, pattern in patterns:
        if _has(r"(?<![a-z0-9])" + pattern + r"(?![a-z0-9])", text):
            return label
    return None


def _detect_resource_type(text: str) -> str | None:
    """Return a canonical source/resource type label."""

    # UHD.BluRay must be checked before plain BluRay.
    if _has(r"uhd[\s._-]*blu[\s._-]*ray", text):
        return "UHD.BluRay"
    if _has(r"(?<![a-z0-9])blu[\s._-]*ray(?![a-z0-9])", text):
        return "BluRay"
    if _has(r"web[\s._-]*dl", text):
        return "WEB-DL"
    if _has(r"web[\s._-]*rip", text):
        return "WEBRip"
    if _has(r"bd[\s._-]*rip", text):
        return "BDRip"
    if _has(r"br[\s._-]*rip", text):
        return "BRRip"
    if _has(r"uhd[\s._-]*tv", text):
        return "UHDTV"
    if _has(r"hd[\s._-]*tv", text):
        return "HDTV"
    if _has(r"dvd[\s._-]*rip", text):
        return "DVDRip"
    if _has(r"hd[\s._-]*rip", text):
        return "HDRip"
    if _has(r"hd[\s._-]*dvd", text):
        return "HDDVD"
    if _has(r"dvd[\s._-]*scr", text):
        return "DVDScr"
    # Low-quality / preview sources: require a standalone token to avoid noise.
    low = text.lower()
    for token, label in (
        ("hdtvrip", "HDTVRip"),
        ("cam", "CAM"),
        ("hdcam", "HDCAM"),
        ("ts", "TS"),
        ("tc", "TC"),
        ("scr", "SCR"),
        ("r5", "R5"),
    ):
        if re.search(
            r"(?<![a-z0-9])" + re.escape(token) + r"(?![a-z0-9])", low
        ):
            return label
    return None


_PLATFORM_CANON = {
    "amzn": "AMZN",
    "dsnp": "DSNP",
    "atvp": "ATVP",
    "hmax": "HMAX",
    "hulu": "HULU",
    "pmtp": "PMTP",
    "pcok": "PCOK",
    "stan": "STAN",
    "crav": "CRAV",
    "tving": "TVING",
    "wavve": "WAVVE",
    "abma": "ABMA",
    "unxt": "UNXT",
    "viu": "VIU",
    "wetv": "WeTV",
    "at-x": "AT-X",
    "tvb": "TVB",
    "it": "iT",
    "nf": "NF",
    "ma": "MA",
    "cr": "CR",
    "iq": "IQ",
    "tx": "TX",
    "max": "MAX",
    "youku": "YOUKU",
}

_PLATFORM_ALIASES = {
    "netflix": "NF",
    "amazon": "AMZN",
    "amazon prime": "AMZN",
    "amazon prime video": "AMZN",
    "prime video": "AMZN",
    "disney+": "DSNP",
    "disney plus": "DSNP",
    "disney": "DSNP",
    "apple tv+": "ATVP",
    "apple tv plus": "ATVP",
    "appletv+": "ATVP",
    "hbo max": "HMAX",
    "hbo": "HMAX",
    "paramount+": "PMTP",
    "peacock": "PCOK",
    "crunchyroll": "CR",
    "itunes": "iT",
    "iqiyi": "IQ",
    "爱奇艺": "IQ",
    "腾讯视频": "TX",
    "we tv": "WeTV",
    "优酷": "YOUKU",
}

# A web platform token only counts when it is directly followed by a WEB source
# token; this prevents ordinary title words such as "It", "Max" or "Cr" matching.
_WEB_SOURCE_AHEAD = r"(?=[\s._\-]*(?:web[\s._-]*(?:dl|rip)))"


def _detect_web_source(text: str) -> str | None:
    low = text.lower()
    for alias in sorted(_PLATFORM_ALIASES, key=len, reverse=True):
        pattern = (
            r"(?<![a-z0-9])"
            + re.escape(alias)
            + r"(?![a-z0-9])"
            + _WEB_SOURCE_AHEAD
        )
        if re.search(pattern, low):
            return _PLATFORM_ALIASES[alias]
    for token in sorted(_PLATFORM_CANON, key=len, reverse=True):
        pattern = (
            r"(?<![a-z0-9])"
            + re.escape(token)
            + r"(?![a-z0-9])"
            + _WEB_SOURCE_AHEAD
        )
        if re.search(pattern, low):
            return _PLATFORM_CANON[token]
    return None


def _detect_revision(text: str) -> str | None:
    """Return a release-revision marker, if explicitly written."""

    if _has(r"real[\s._-]*proper", text):
        return "REAL.PROPER"
    for label, pattern in (
        ("PROPER", r"proper"),
        ("REPACK", r"repack"),
        ("RERIP", r"rerip"),
        ("INTERNAL", r"internal"),
    ):
        if _has(r"(?<![a-z0-9])" + pattern + r"(?![a-z0-9])", text):
            return label
    match = re.search(r"(?<![a-z0-9])rev[\s._-]*(\d+)(?![a-z0-9])", text, re.IGNORECASE)
    if match:
        return f"REV{match.group(1)}"
    match = re.search(r"(?<![a-z0-9])v(\d+)(?![a-z0-9])", text, re.IGNORECASE)
    if match:
        return f"V{match.group(1)}"
    return None


def _detect_remux(text: str) -> bool | None:
    if _has(r"(?<![a-z0-9])remux(?![a-z0-9])", text):
        return True
    if _has(r"(?<![a-z0-9])bd[\s._-]*remux(?![a-z0-9])", text):
        return True
    return None


# Tokens that appear at the end of a hyphenated name but are not release groups.
_GROUP_BLACKLIST = {
    "dl", "hd", "ray", "x", "es", "ma", "hr", "hra", "2", "4", "8", "10",
    "12", "16", "24", "30", "60", "hdr", "hdr10", "hdr10+", "dovi", "dv",
    "sdr", "hlg", "atmos", "dolby", "dts", "dts-hd", "dts-hd.ma",
    "dts-x", "dts-es", "dts-hd.ma", "truehd", "dd", "ddp", "dd5.1",
    "aac", "ac3", "eac3", "flac", "opus", "mp3", "vorbis",
    "hevc", "avc", "h264", "h265", "h264", "h265", "x264", "x265",
    "av1", "vp9", "vp8", "mpeg2", "mpeg-2", "mpeg4", "mpeg-4",
    "web", "web-dl", "webdl", "webrip", "web-rip", "bluray", "blu-ray",
    "bdrip", "brrip", "hdtv", "uhdtv", "dvdrip", "hdrip", "hdtvrip",
    "remux", "proper", "repack", "rerip", "internal", "v2", "v3", "rev2",
    "sample", "trailer", "teaser", "featurette", "interview", "extra",
    "extras", "bonus", "proof", "uhd", "4k", "8k", "hdr10plus",
}


def _detect_release_group(text: str) -> str | None:
    """Return the trailing ``-GROUP`` token, or None when it is not a group."""

    cleaned = _without_aux_suffix(text).rstrip(" ._-")
    # scene convention: last hyphen immediately before the group, no dot inside
    match = re.search(r"[-\u2013\u2014]([^\s\-\u2013\u2014]+)\s*$", cleaned)
    if not match:
        return None
    candidate = match.group(1).strip().strip("._-")
    if not candidate or len(candidate) < 2 or len(candidate) > 64:
        return None
    if "." in candidate or "/" in candidate or "\\" in candidate:
        return None
    if " " in candidate:
        return None
    low = candidate.lower()
    if low in _GROUP_BLACKLIST:
        return None
    if re.fullmatch(r"[0-9]+(?:\.?[0-9]+)?(?:p|bit|fps)?", low):
        return None
    if re.fullmatch(r"[0-9]+audio(?:s)?", low):
        return None
    if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?(?:ch|audios?)?", low):
        return None
    if not any(ch.isalnum() for ch in candidate):
        return None
    return candidate


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def _first_value(parts: list[str], detector: Any) -> Any:
    for part in parts:
        value = detector(part)
        if value is not None:
            return value
    return None


def parse_provenance(*names: Any) -> dict[str, Any]:
    """Parse provenance fields from file/directory names.

    ``names`` may be file names, directory names, full paths, or ``Path``
    objects.  Earlier arguments (and nearer path components) take precedence.
    Every field is ``None`` when the source does not explicitly say it.
    """

    parts = [_clean_name_part(part) for part in _iter_name_parts(names)]
    parts = [part for part in parts if part]

    return {
        "edition": _first_value(parts, _detect_edition),
        "web_source": _first_value(parts, _detect_web_source),
        "resource_type": _first_value(parts, _detect_resource_type),
        "remux": _first_value(parts, _detect_remux),
        "revision": _first_value(parts, _detect_revision),
        "release_group": _first_value(parts, _detect_release_group),
    }


__all__ = ["parse_provenance"]
