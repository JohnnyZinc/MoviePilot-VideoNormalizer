"""Bounded Matroska sampling. Walk only element headers, never search payload bytes."""
from dataclasses import dataclass

_EBML = 0x1A45DFA3
_SEGMENT = 0x18538067
_INFO = 0x1549A966
_TRACKS = 0x1654AE6B
_CLUSTER = 0x1F43B675
_ATTACHMENTS = 0x1941A469
_VOID = 0xEC
# Drop padding, attachments, SeekHead, Cues, Tags, Chapters and CRC-32
# when relocating media blocks. Never search any of their payloads.
_SKIP = {_VOID, _ATTACHMENTS, 0x114D9B74, 0x1C53BB6B, 0x1254C367, 0x1043A770, 0xBF}
# The sample is a stream prefix of unknown final size (RFC 8794, section 6.2).
_STREAM_SEGMENT = bytes.fromhex("18538067 01ffffffffffffff")


def _vint(buf, pos, *, identifier=False):
    if pos >= len(buf) or not buf[pos]:
        raise ValueError
    width = 9 - buf[pos].bit_length()
    end = pos + width
    if end > len(buf) or (identifier and width > 4):
        raise ValueError
    value = int.from_bytes(buf[pos:end], "big")
    if identifier:
        return value, end
    marker = 1 << (7 * width)
    value -= marker
    return (None if value == marker - 1 else value), end


def _element(buf, pos):
    tag, pos = _vint(buf, pos, identifier=True)
    size, pos = _vint(buf, pos)
    return tag, pos, None if size is None else pos + size


def _children(buf, pos, limit):
    for _ in range(128):
        if pos >= min(len(buf), limit):
            return
        tag, start, end = _element(buf, pos)
        if end is None and tag == _CLUSTER:
            end = limit
        if end is None or end > limit or start > end:
            raise ValueError
        yield tag, pos, start, end
        pos = end


@dataclass(frozen=True)
class Jump:
    offset: int
    segment_end: int
    header: bytes
    metadata: dict

    def sample(self, tail):
        """Keep the original track declarations and actual media blocks, no attachments."""
        meta = self.metadata.copy()
        try:
            for tag, start, payload, end in _children(tail, 0, self.segment_end - self.offset):
                if tag == _CLUSTER:
                    if _INFO in meta and _TRACKS in meta and payload < min(end, len(tail)):
                        return b"".join((self.header, _STREAM_SEGMENT, meta[_INFO], meta[_TRACKS], tail[start:]))
                    break
                if tag in (_INFO, _TRACKS) and tag not in meta and end <= len(tail):
                    meta[tag] = tail[start:end]
                elif tag not in _SKIP:
                    break
        except ValueError:
            pass
        return None


def plan(head, size):
    """Find a known-size attachment or padding crossing the first range, before any Cluster."""
    try:
        tag, start, header_end = _element(head, 0)
        if tag != _EBML or header_end is None or header_end > len(head):
            return None
        if not any(t == 0x4282 and head[a:b].rstrip(b"\0") in (b"matroska", b"webm")
                   for t, _, a, b in _children(head, start, header_end)):
            return None
        tag, start, segment_end = _element(head, header_end)
        if tag != _SEGMENT or (segment_end is not None and segment_end > size):
            return None
        if segment_end is None:
            segment_end = size
        meta = {}
        for tag, at, _, end in _children(head, start, segment_end):
            if tag in (_ATTACHMENTS, _VOID) and len(head) < end < segment_end:
                return Jump(end, segment_end, head[:header_end], meta)
            if tag in (_INFO, _TRACKS) and tag not in meta and end <= len(head):
                meta[tag] = head[at:end]
            elif tag not in _SKIP:
                break
    except ValueError:
        pass
    return None
