"""Read ISO base media file box boundaries from a single in-memory prefix."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Layout:
    branded: bool = False
    moov_end: int | None = None
    mdat_end: int | None = None


def layout(head, size):
    """Locate the first movie index or the media payload crossing the prefix.

    An extension override requires a complete file type box and a matching
    movie or media box. Walk top-level boxes only, never scan media bytes.
    """
    offset = 0
    branded = False
    for _ in range(256):
        if offset + 8 > len(head):
            break
        span = int.from_bytes(head[offset:offset + 4], "big")
        kind = head[offset + 4:offset + 8]
        header = 8
        if span == 1:
            header = 16
            if offset + header > len(head):
                break
            span = int.from_bytes(head[offset + 8:offset + 16], "big")
        elif span == 0:
            span = size - offset
        end = offset + span
        if span < header or end > size:
            break
        if kind == b"ftyp":
            # major_brand, minor_version, then zero or more four-byte brands.
            if branded or span < header + 8 or (span - header) % 4 or end > len(head):
                break
            branded = True
        if kind == b"moov":
            return Layout(branded, moov_end=end)
        if end >= len(head):
            if kind == b"mdat":
                return Layout(branded, mdat_end=end)
            break
        offset = end
    return Layout()
