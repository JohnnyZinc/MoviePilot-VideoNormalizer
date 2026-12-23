"""Offline unit tests for plugins.v3/videonormalizer/provenance.py.

Real file-name samples come from the MoviePilot library listing (recon.out):
  * [宝贝计划].Rob-B-Hood.Extended.Version.2006.BluRay.1080p.x265.10bit.AC3.3Audios-CMCT
  * [独行月球].Moon.Man.2022.IMAX.2160p.WEB-DL.HEVC.10bit.HDR10.DTS5.1.3Audios-QHstudIo
  * [功夫].Kung.Fu.Hustle.2004.CHN.BluRay.1080p.REMUX.MPEG-2.FLAC.3Audios-CMCT
  * 3.Idiots.2009.BluRay.1080p.Proper.2Audio.DTS-HD.MA.5.1.x264-beAst
  * 孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC.strm
  * 孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC-7³ACG@OurBits.strm
  * Blade.Runner.1982.UHD.BluRay.2160p.TrueHD.Atmos.7.1.x265.10bit.HDR-BeiTai
  * A.Brighter.Summer.Day.1991.Criterion.Collection.1080p.BluRay.x264.FLAC1.0-HDChina
"""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[3]
PROVENANCE_PATH = ROOT / "plugins.v3" / "videonormalizer" / "provenance.py"


def _load_provenance():
    spec = importlib.util.spec_from_file_location(
        "videonormalizer_provenance_test", PROVENANCE_PATH
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


provenance = _load_provenance()


EMPTY = {
    "edition": None,
    "web_source": None,
    "resource_type": None,
    "remux": None,
    "revision": None,
    "release_group": None,
}


# ---------------------------------------------------------------------------
# Real file samples
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "name, expected",
    [
        (
            "[宝贝计划].Rob-B-Hood.Extended.Version.2006.BluRay.1080p.x265.10bit.AC3.3Audios-CMCT.strm",
            {"edition": "Extended.Version", "resource_type": "BluRay", "release_group": "CMCT"},
        ),
        (
            "[独行月球].Moon.Man.2022.IMAX.2160p.WEB-DL.HEVC.10bit.HDR10.DTS5.1.3Audios-QHstudIo.strm",
            {"edition": "IMAX", "resource_type": "WEB-DL", "release_group": "QHstudIo"},
        ),
        (
            "[功夫].Kung.Fu.Hustle.2004.CHN.BluRay.1080p.REMUX.MPEG-2.FLAC.3Audios-CMCT.strm",
            {"resource_type": "BluRay", "remux": True, "release_group": "CMCT"},
        ),
        (
            "3.Idiots.2009.BluRay.1080p.Proper.2Audio.DTS-HD.MA.5.1.x264-beAst.strm",
            {"resource_type": "BluRay", "revision": "PROPER", "release_group": "beAst"},
        ),
        (
            "孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC.strm",
            {"resource_type": "BDRip", "release_group": None},
        ),
        (
            "孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC-7³ACG@OurBits.strm",
            {"resource_type": "BDRip", "release_group": "7³ACG@OurBits"},
        ),
        (
            "Blade.Runner.1982.UHD.BluRay.2160p.TrueHD.Atmos.7.1.x265.10bit.HDR-BeiTai.strm",
            {"resource_type": "UHD.BluRay", "release_group": "BeiTai"},
        ),
        (
            "拆弹专家(2017)-2160p-UHD BluRay-HDR-x265 10bit-DTS-2Audios-HDR-CMCT.strm",
            {"resource_type": "UHD.BluRay", "release_group": "CMCT"},
        ),
        (
            "A.Brighter.Summer.Day.1991.Criterion.Collection.1080p.BluRay.x264.FLAC1.0-HDChina.strm",
            {"edition": "Criterion.Collection", "resource_type": "BluRay", "release_group": "HDChina"},
        ),
        (
            "[笑林小子].Shaolin.Popey.1994.V2.D5.A.I.1080p.HEVC.10bit.DD2.0.2Audios-FFansAIeNcE.strm",
            {"revision": "V2", "release_group": "FFansAIeNcE"},
        ),
        (
            "Accepted.2006.1080p.BluRay.Remux.AVC.DTS-HD.MA.5.1-PTH",
            {"resource_type": "BluRay", "remux": True, "release_group": "PTH"},
        ),
        (
            "Chongqing.Hot.Pot.2016.1080p.BluRay.x264-WiKi.Sample.strm",
            {"resource_type": "BluRay", "release_group": "WiKi"},
        ),
    ],
)
def test_real_file_samples(name, expected):
    result = provenance.parse_provenance(name)
    for key, value in expected.items():
        assert result[key] == value, f"{key}: {result[key]!r} != {value!r} for {name}"
    for key, value in EMPTY.items():
        if key not in expected:
            assert result[key] == value, f"{key} unexpectedly {result[key]!r} for {name}"


def test_real_full_path_prefers_basename_but_uses_directories_too():
    full = (
        "/mnt/user/media/影视库/电视剧/日本动画/孤独摇滚！(2022)/Season 1/"
        "孤独摇滚！-S01E02-1080p-BDRIP-x265-FLAC-7³ACG@OurBits.strm"
    )
    result = provenance.parse_provenance(full)
    assert result["resource_type"] == "BDRip"
    assert result["release_group"] == "7³ACG@OurBits"


# ---------------------------------------------------------------------------
# Edition
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "name, expected",
    [
        ("Movie.2020.Extended.Version.1080p.BluRay.x264-Gr", "Extended.Version"),
        ("Movie.2020.Extended.Cut.1080p.BluRay.x264-Gr", "Extended.Cut"),
        ("Movie.2020.Extended.1080p.BluRay.x264-Gr", "Extended"),
        ("Movie.2020.Theatrical.Cut.1080p.BluRay.x264-Gr", "Theatrical.Cut"),
        ("Movie.2020.Theatrical.1080p.BluRay.x264-Gr", "Theatrical"),
        ("Movie.2020.Directors.Cut.1080p.BluRay.x264-Gr", "Director's.Cut"),
        ("Movie.2020.Director's.Cut.1080p.BluRay.x264-Gr", "Director's.Cut"),
        ("Movie.2020.IMAX.Enhanced.1080p.BluRay.x264-Gr", "IMAX.Enhanced"),
        ("Movie.2020.IMAX.1080p.BluRay.x264-Gr", "IMAX"),
        ("Movie.2020.Criterion.Collection.1080p.BluRay.x264-Gr", "Criterion.Collection"),
        ("Movie.2020.Remastered.1080p.BluRay.x264-Gr", "Remastered"),
        ("Movie.2020.Uncut.1080p.BluRay.x264-Gr", "Uncut"),
        ("Movie.2020.Unrated.1080p.BluRay.x264-Gr", "Unrated"),
        ("Movie.2020.Special.Edition.1080p.BluRay.x264-Gr", "Special.Edition"),
        ("Movie.2020.Collectors.Edition.1080p.BluRay.x264-Gr", "Collectors.Edition"),
        ("Movie.2020.Anniversary.Edition.1080p.BluRay.x264-Gr", "Anniversary.Edition"),
        ("Movie.2020.Final.Cut.1080p.BluRay.x264-Gr", "Final.Cut"),
        ("Movie.2020.Ultimate.Cut.1080p.BluRay.x264-Gr", "Ultimate.Cut"),
        ("Movie.2020.Alternate.Cut.1080p.BluRay.x264-Gr", "Alternate.Cut"),
        ("Movie.2020.Redux.1080p.BluRay.x264-Gr", "Redux"),
        ("Movie.2020.1080p.BluRay.x264-Gr", None),
    ],
)
def test_edition_detection(name, expected):
    assert provenance.parse_provenance(name)["edition"] == expected


# ---------------------------------------------------------------------------
# Revision / remux
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "name, expected",
    [
        ("Movie.2020.1080p.BluRay.PROPER.x264-Gr", "PROPER"),
        ("Movie.2020.1080p.BluRay.REPACK.x264-Gr", "REPACK"),
        ("Movie.2020.1080p.BluRay.RERIP.x264-Gr", "RERIP"),
        ("Movie.2020.1080p.BluRay.REAL.PROPER.x264-Gr", "REAL.PROPER"),
        ("Movie.2020.1080p.BluRay.INTERNAL.x264-Gr", "INTERNAL"),
        ("Movie.2020.V2.1080p.BluRay.x264-Gr", "V2"),
        ("Movie.2020.REV2.1080p.BluRay.x264-Gr", "REV2"),
        ("Movie.2020.1080p.BluRay.x264-Gr", None),
    ],
)
def test_revision_detection(name, expected):
    assert provenance.parse_provenance(name)["revision"] == expected


@pytest.mark.parametrize(
    "name, expected",
    [
        ("Movie.2020.1080p.BluRay.REMUX.AVC.DTS-HD.MA.5.1-Gr", True),
        ("Movie.2020.2160p.UHD.BluRay.Remux.HEVC-Gr", True),
        ("Movie.2020.1080p.BDREMUX.HEVC-Gr", True),
        ("Movie.2020.1080p.BluRay.x264-Gr", None),
    ],
)
def test_remux_detection(name, expected):
    assert provenance.parse_provenance(name)["remux"] is expected


# ---------------------------------------------------------------------------
# Resource type
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "name, expected",
    [
        ("Movie.2020.1080p.WEB-DL.H264-Gr", "WEB-DL"),
        ("Movie.2020.1080p.WEB.DL.H264-Gr", "WEB-DL"),
        ("Movie.2020.1080p.WEBDL.H264-Gr", "WEB-DL"),
        ("Movie.2020.1080p.WEBRip.H264-Gr", "WEBRip"),
        ("Movie.2020.1080p.WEB-Rip.H264-Gr", "WEBRip"),
        ("Movie.2020.1080p.BluRay.x264-Gr", "BluRay"),
        ("Movie.2020.1080p.Blu-Ray.x264-Gr", "BluRay"),
        ("Movie.2020.2160p.UHD.BluRay.x265-Gr", "UHD.BluRay"),
        ("Movie.2020.2160p.UHD BluRay.x265-Gr", "UHD.BluRay"),
        ("Movie.2020.1080p.BDRIP.x265-Gr", "BDRip"),
        ("Movie.2020.1080p.BRRip.x264-Gr", "BRRip"),
        ("Movie.2020.1080p.HDTV.x264-Gr", "HDTV"),
        ("Movie.2020.2160p.UHDTV.x265-Gr", "UHDTV"),
        ("Movie.2020.1080p.DVDRip.x264-Gr", "DVDRip"),
        ("Movie.2020.1080p.HDRip.x264-Gr", "HDRip"),
        ("Movie.2020.1080p.HDDVD.x264-Gr", "HDDVD"),
        ("Movie.2020.1080p.DVDScr.x264-Gr", "DVDScr"),
        ("Movie.2020.1080p.CAM.x264-Gr", "CAM"),
        ("Movie.2020.1080p.x264-Gr", None),
    ],
)
def test_resource_type_detection(name, expected):
    assert provenance.parse_provenance(name)["resource_type"] == expected


# ---------------------------------------------------------------------------
# Web platform abbreviations
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "token",
    ["AMZN", "DSNP", "ATVP", "HMAX", "HULU", "PMTP", "PCOK", "STAN", "CRAV",
     "TVING", "WAVVE", "ABMA", "UNXT", "VIU", "WeTV", "AT-X", "TVB", "iT",
     "MA", "CR", "IQ", "TX", "MAX", "YOUKU", "NF"],
)
def test_web_source_abbreviations_before_web_dl(token):
    result = provenance.parse_provenance(
        f"Show.S01E01.2160p.{token}.WEB-DL.H265.10bit-Group"
    )
    assert result["web_source"] == token
    assert result["resource_type"] == "WEB-DL"


def test_web_source_aliases_and_no_false_positive():
    assert provenance.parse_provenance("Show.S01E01.1080p.Netflix.WEB-DL.H264-Group")["web_source"] == "NF"
    assert provenance.parse_provenance("Show.S01E01.1080p.Disney+.WEB-DL.H264-Group")["web_source"] == "DSNP"
    # Without a WEB source right after it, these title words are not platforms.
    assert provenance.parse_provenance("It.2017.1080p.BluRay.x264-Group")["web_source"] is None
    assert provenance.parse_provenance("Max.2015.1080p.BluRay.x264-Group")["web_source"] is None
    assert provenance.parse_provenance("Show.S01E01.1080p.WEB-DL.H265-Group")["web_source"] is None
    assert provenance.parse_provenance("Show.S01E01.1080p.AMZN.WEBRip.H265-Group")["web_source"] == "AMZN"


# ---------------------------------------------------------------------------
# Release group
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "name, expected",
    [
        ("宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm", "CMCT"),
        ("Movie.2020.1080p.BluRay.x264-WiKi", "WiKi"),
        ("Movie.2020.1080p.BluRay.x264-WiKi.Sample.strm", "WiKi"),
        ("Movie.2020.1080p.BluRay.x265.10bit.DTS-HD.MA.5.1.x264-beAst", "beAst"),
        ("Movie.2020.1080p.BluRay.x264-GroupName", "GroupName"),
        ("Spider-Man.2002.1080p.BluRay.x264-Group", "Group"),
        ("Spider-Man.2002.1080p.BluRay.x264", None),
        ("Movie.2020.1080p.BluRay.x264.AAC-2Audios", None),
        ("Movie.2020.1080p.BluRay.x264.AAC.2Audio-Group", "Group"),
        ("Movie.2020.1080p.BluRay.x265.10bit.DTS-HD", None),
        ("Movie.2020.1080p.WEB-DL.H264.AAC", None),
        ("Movie.2020.1080p.WEB-DL.H264.AAC-OurTV", "OurTV"),
        ("Movie.2020.1080p.BluRay.x264.GROUP", None),
    ],
)
def test_release_group_detection(name, expected):
    assert provenance.parse_provenance(name)["release_group"] == expected


# ---------------------------------------------------------------------------
# Multiple names and empty input
# ---------------------------------------------------------------------------


def test_directory_name_fills_missing_file_fields():
    result = provenance.parse_provenance(
        "Show.S01E01.mkv",
        "Show.S01E01.2160p.AMZN.WEB-DL.DoVi.x265-Group",
    )
    assert result["web_source"] == "AMZN"
    assert result["resource_type"] == "WEB-DL"
    assert result["release_group"] == "Group"


def test_first_argument_wins_per_field():
    result = provenance.parse_provenance(
        "Movie.2020.1080p.NF.WEB-DL.x265-GroupA",
        "Movie.2020.2160p.AMZN.WEB-DL.x265-GroupB",
    )
    assert result["web_source"] == "NF"
    assert result["release_group"] == "GroupA"


def test_no_input_or_unrecognised_name_returns_all_none():
    assert provenance.parse_provenance() == EMPTY
    assert provenance.parse_provenance(None, "", "   ") == EMPTY
    assert provenance.parse_provenance("完全无关的名字.mkv") == EMPTY
