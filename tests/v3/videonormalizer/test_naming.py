"""VideoNormalizer 规范命名生成器单元测试（纯函数，不依赖 MoviePilot）。

运行：
    python -m pytest tests/v3/videonormalizer/test_naming.py -q
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

# 让测试不在安装成包的情况下也能直接 import plugins.v3/videonormalizer/naming.py
_ROOT = Path(__file__).resolve().parents[3]
_PLUGIN_DIR = _ROOT / "plugins.v3" / "videonormalizer"
if str(_PLUGIN_DIR) not in sys.path:
    sys.path.insert(0, str(_PLUGIN_DIR))

import naming  # noqa: E402  (路径注入之后才能 import)


# ---------------------------------------------------------------------------
# clean_segment()


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("名侦探柯南：计时引爆摩天楼", "名侦探柯南.计时引爆摩天楼"),
        ("你行！你上！", "你行.你上"),
        ("Spider-Man: No Way Home", "Spider-Man.No.Way.Home"),
        ("DTS-HD MA 2.0", "DTS-HD.MA.2.0"),
        ("HDR10+ DoVi", "HDR10+.DoVi"),
        ("Director's Cut", "Director's.Cut"),
        ("A【B】C", "A.B.C"),
        ("  多个   空格\t和换行\n", "多个.空格.和换行"),
        ("AC/DC", "AC/DC"),  # 斜杠不在 SPEC 的标点表里，原样保留
        ("", ""),
        (None, ""),
        (2006, "2006"),
    ],
)
def test_clean_segment(raw, expected):
    assert naming.clean_segment(raw) == expected


def test_clean_segment_removes_trailing_punctuation_not_empty_token():
    # 感叹号在尾部 → 不产生开头/结尾的悬挂点
    assert naming.clean_segment("你行！你上！") == "你行.你上"
    assert ".." not in naming.clean_segment("名侦探柯南：计时引爆摩天楼")
    # 小数点仍然是小数点（5.1 -> 5.1），不会被 clean 拆坏
    assert naming.clean_segment("5.1") == "5.1"


# ---------------------------------------------------------------------------
# pick_titles()


def test_pick_titles_chinese_original_uses_original_title_plus_en_title():
    media = {
        "title": "无间道",
        "original_title": "無間道",
        "en_title": "Infernal Affairs",
        "original_language": "zh-TW",
    }
    result = naming.pick_titles(media)
    assert result["main"] == "無間道"
    assert result["second"] == "Infernal Affairs"
    assert result["zh_original"] is True
    assert result["main_source_field"] == "original_title"
    assert result["second_source_field"] == "en_title"


@pytest.mark.parametrize("title, original, lang, english, expected", [
    ("棋魂", "ヒカルの碁", "ja", "Hikaru no Go", "棋魂.Hikaru.no.Go"),
    ("首尔之春", "서울의 봄", "ko", "12.12: The Day", "首尔之春.12·12.The.Day"),
    ("首尔之春", "서울의 봄", "ko", "서울의 봄", "首尔之春"),
    ("棋魂", "ヒカルの碁", "ja", "", "棋魂"),
    ("出租车司机", "택시운전사", "ko", "A Taxi Driver", "出租车司机.A.Taxi.Driver"),
    ("盗梦空间", "Inception", "en", "", "盗梦空间.Inception"),
])
def test_english_second_title_in_files_and_folders(title, original, lang, english, expected):
    media = dict(title=title, original_title=original, original_language=lang, en_title=english, year=2023)
    assert naming.build_folder_name(media) == expected + ".2023"
    assert naming.build_filename(media, file_ext=".mkv").startswith(expected + ".2023")


def test_pick_titles_non_chinese_original_uses_title_plus_english_title():
    media = {
        "title": "盗梦空间",
        "original_title": "Inception",
        "en_title": "Inception",
        "original_language": "en",
    }
    result = naming.pick_titles(media)
    assert result["main"] == "盗梦空间"
    assert result["second"] == "Inception"
    assert result["zh_original"] is False
    assert result["main_source_field"] == "title"
    assert result["second_source_field"] == "en_title"


def test_pick_titles_chinese_original_with_empty_en_title():
    media = {
        "title": "宝贝计划",
        "original_title": "宝贝计划",
        "en_title": "",
        "original_language": "zh-CN",
    }
    result = naming.pick_titles(media)
    assert result["main"] == "宝贝计划"
    assert result["second"] == ""
    assert result["second_raw"] == ""
    assert result["second_source_field"] == ""


def test_pick_titles_skips_second_when_same_as_main():
    media = {
        "title": "宝贝计划",
        "original_title": "宝贝计划",
        "en_title": "宝贝计划",
        "original_language": "zh-CN",
    }
    result = naming.pick_titles(media)
    assert result["second"] == ""
    assert result["second_raw"] == "宝贝计划"

    # 清洗后相同（大小写 / 标点差异）也应当去重
    media2 = {
        "title": "Cars",
        "original_title": "cars",
        "en_title": "Cars",
        "original_language": "en",
    }
    # 主标题与英文名相同，跳过重复的第二标题。
    assert naming.pick_titles(media2)["second"] == ""


def test_pick_titles_cn_language_code_is_treated_as_chinese():
    media = {
        "title": "无间道",
        "original_title": "無間道",
        "en_title": "Infernal Affairs",
        "original_language": "cn",
    }
    assert naming.pick_titles(media)["zh_original"] is True


def test_pick_titles_falls_back_to_title_when_zh_original_missing():
    result = naming.pick_titles(
        {"title": "宝贝计划", "original_title": "", "en_title": "Rob-B-Hood", "original_language": "zh"}
    )
    assert result["main"] == "宝贝计划"
    assert result["second"] == "Rob-B-Hood"


def test_pick_titles_reads_camel_case_fields_and_object():
    class Media:
        title = "盗梦空间"
        originalTitle = "Inception"
        enTitle = "Inception"
        originalLanguage = "en"

    result = naming.pick_titles(Media())
    assert result["main"] == "盗梦空间"
    assert result["second"] == "Inception"


# ---------------------------------------------------------------------------
# format_episode() / format_fps()


@pytest.mark.parametrize(
    ("season", "episode", "expected"),
    [
        (1, 1, "S01E01"),
        ("1", "02", "S01E02"),
        (2, "1-2", "S02E01-E02"),
        (1, [1, 2, 3], "S01E01-E03"),
        (1, 25, "S01E25"),
        (None, 1, ""),
        (1, None, ""),
        ("abc", 1, ""),
    ],
)
def test_format_episode(season, episode, expected):
    assert naming.format_episode(season, episode) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (24, "24fps"),
        (24.0, "24fps"),
        ("23.976", "24fps"),
        ("24000/1001", "24fps"),
        ("29.97", "30fps"),
        ("24fps", "24fps"),
        (0, ""),
        (None, ""),
        ("abc", ""),
    ],
)
def test_format_fps(value, expected):
    assert naming.format_fps(value) == expected


# ---------------------------------------------------------------------------
# build_filename / build_preview：SPEC 的两个真实样例


def test_spec_movie_sample_baby_plan():
    """SPEC §示例：宝贝计划 (2006)。"""
    media = {
        "title": "宝贝计划",
        "original_title": "宝贝计划",
        "en_title": "Rob-B-Hood",
        "original_language": "zh-CN",
        "year": 2006,
    }
    probe = {
        "video_format": "1080p",
        "video_codec": "H265",
        "video_bit": "10bit",
        "effects": [],
        "fps": None,
        "audio_codec": "AC3",
        "audio_channels": None,
        "atmos": False,
        "audio_count": 3,
    }
    provenance = {"resource_type": "BluRay", "release_group": "CMCT"}
    original = "宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm"

    preview = naming.build_preview(media, probe, provenance, original)
    assert preview["filename"] == (
        "宝贝计划.Rob-B-Hood.2006.1080p.BluRay.H265.10bit.AC3.3Audio-CMCT.strm"
    )
    assert preview["warnings"] == []
    assert [f["key"] for f in preview["fields"]] == [key for key, _ in naming.STANDARD_FIELDS]
    by_key = {field["key"]: field for field in preview["fields"]}
    for empty_key in (
        "edition",
        "episode",
        "platform",
        "remux",
        "effect",
        "fps",
        "audio_channels",
        "atmos",
        "revision",
    ):
        assert by_key[empty_key]["value"] == ""
        assert by_key[empty_key]["source"] == ""
    for field in preview["fields"]:
        assert set(field) == {"key", "label", "value", "source"}
        assert all(isinstance(value, str) for value in field.values())


def test_spec_tv_sample_bocchi_the_rock():
    """SPEC §示例：孤独摇滚！ S01E01（fixture 的 original_title 取示例里的英文标题）。"""
    media = {
        "title": "孤独摇滚！",
        "original_title": "Bocchi the Rock!",
        "en_title": "Bocchi the Rock!",
        "original_language": "ja",
        "year": 2022,
        "season": 1,
        "episode": 1,
    }
    probe = {
        "video_format": "1080p",
        "video_codec": "H265",
        "video_bit": "10bit",
        "effects": [],
        "audio_codec": "FLAC",
        "audio_count": 1,
    }
    provenance = {"resource_type": "BDRip", "release_group": "Group"}
    original = "孤独摇滚！(2022)/Season 1/孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC.strm"

    preview = naming.build_preview(media, probe, provenance, original)
    assert preview["filename"] == (
        "孤独摇滚.Bocchi.the.Rock.2022.S01E01.1080p.BDRip.H265.10bit.FLAC-Group.strm"
    )
    assert preview["warnings"] == []


# ---------------------------------------------------------------------------
# 标题分支 / 标点 / 空值


def test_chinese_original_tv_uses_en_title_as_second_title():
    media = {
        "title": "漫长的季节",
        "original_title": "漫长的季节",
        "en_title": "The Long Season",
        "original_language": "zh",
        "year": 2023,
        "season": 1,
        "episode": 1,
    }
    probe = {
        "video_format": "2160p",
        "video_codec": "HEVC",
        "video_bit": "10bit",
        "audio_codec": "AAC",
        "audio_count": 1,
    }
    filename = naming.build_filename(media, probe, {"resource_type": "WEB-DL"}, ".strm")
    assert filename == "漫长的季节.The.Long.Season.2023.S01E01.2160p.WEB-DL.HEVC.10bit.AAC-NoGroup.strm"


def test_punctuation_title_is_cleaned_in_filename():
    media = {
        "title": "你行！你上！",
        "original_title": "Let the Music Fly",
        "en_title": "Let the Music Fly",
        "original_language": "en",
        "year": 2025,
    }
    probe = {
        "video_format": "2160p",
        "video_codec": "HEVC",
        "video_bit": "10bit",
        "audio_codec": "AAC",
        "audio_count": 1,
    }
    filename = naming.build_filename(media, probe, {"resource_type": "WEB-DL"}, ".mkv")
    assert filename.startswith("你行.你上.Let.the.Music.Fly.2025.")
    assert "！" not in filename


def test_empty_en_title_does_not_leave_dangling_separator():
    media = {
        "title": "宝贝计划",
        "original_title": "宝贝计划",
        "en_title": None,
        "original_language": "zh-CN",
        "year": 2006,
    }
    probe = {"video_format": "1080p", "video_codec": "H264", "audio_codec": "AAC", "audio_count": 1}
    filename = naming.build_filename(media, probe, {"resource_group": "X", "release_group": "CMCT"}, ".strm")
    assert filename == "宝贝计划.2006.1080p.H264.AAC-CMCT.strm"
    assert ".." not in filename


# ---------------------------------------------------------------------------
# 视频编码 / 位深去重


def test_video_bit_not_repeated_when_already_inside_video_codec():
    media = {"title": "路边野餐", "original_title": "路边野餐", "en_title": "Kaili Blues", "original_language": "zh", "year": 2016}
    probe = {
        "video_format": "1080p",
        "video_codec": "x265 10bit",
        "video_bit": "10bit",
        "audio_codec": "DTS-HD MA",
        "audio_channels": "2.0",
        "audio_count": 1,
    }
    filename = naming.build_filename(media, probe, {"resource_type": "BluRay", "release_group": "BeiTai"}, ".strm")
    assert filename == "路边野餐.Kaili.Blues.2016.1080p.BluRay.x265.10bit.DTS-HD.MA.2.0-BeiTai.strm"
    assert filename.count("10bit") == 1


def test_video_codec_duplicate_tokens_are_removed():
    media = {"title": "路边野餐", "original_title": "路边野餐", "en_title": "Kaili Blues", "original_language": "zh", "year": 2016}
    probe = {
        "video_format": "1080p",
        "video_codec": "x265 10bit 10bit",
        "video_bit": "10bit",
        "audio_codec": "DTS-HD MA",
        "audio_channels": "2.0",
        "audio_count": 1,
    }
    filename = naming.build_filename(media, probe, {"resource_type": "BluRay", "release_group": "BeiTai"}, ".strm")
    assert "x265.10bit.DTS" in filename
    assert "10bit.10bit" not in filename
    assert filename.count("10bit") == 1


def test_video_bit_still_output_when_not_contained_in_codec():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {"video_format": "1080p", "video_codec": "H264", "video_bit": "8bit", "audio_codec": "AAC", "audio_count": 1}
    filename = naming.build_filename(media, probe, {"release_group": "G"}, ".mkv")
    assert ".H264.8bit." in filename


# ---------------------------------------------------------------------------
# 多音轨 / 声道 / Atmos / 可选段 / 无制作组


def test_audio_count_only_emitted_when_greater_than_one():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {"video_format": "1080p", "video_codec": "H264", "audio_codec": "AAC", "audio_count": 1}
    assert "1Audio" not in naming.build_filename(media, probe, {"release_group": "G"}, ".mkv")
    assert "Audio" not in naming.build_filename(media, probe, {"release_group": "G"}, ".mkv")

    probe2 = dict(probe, audio_count=3)
    assert ".3Audio-" in naming.build_filename(media, probe2, {"release_group": "G"}, ".mkv")

    probe3 = dict(probe, audio_count=0)
    assert "Audio" not in naming.build_filename(media, probe3, {"release_group": "G"}, ".mkv")


def test_audio_channels_and_atmos_are_output_after_audio_codec():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {
        "video_format": "2160p",
        "video_codec": "HEVC",
        "video_bit": "10bit",
        "audio_codec": "Dolby TrueHD",
        "audio_channels": "7.1",
        "atmos": True,
        "audio_count": 2,
    }
    filename = naming.build_filename(media, probe, {"release_group": "G"}, ".mkv")
    assert filename.endswith(".Dolby.TrueHD.7.1.Atmos.2Audio-G.mkv")


def test_audio_channels_not_repeated_when_audio_codec_has_them():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {
        "video_format": "1080p",
        "video_codec": "H264",
        "audio_codec": "DTS-HD MA 5.1",
        "audio_channels": "5.1",
        "atmos": False,
        "audio_count": 1,
    }
    filename = naming.build_filename(media, probe, {"release_group": "G"}, ".mkv")
    assert filename.endswith(".DTS-HD.MA.5.1-G.mkv")
    assert "5.1.5.1" not in filename


def test_missing_release_group_defaults_to_nogroup_and_is_marked_default():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {"video_format": "1080p", "video_codec": "H264", "audio_codec": "AAC", "audio_count": 1}
    preview = naming.build_preview(media, probe, {}, "x.mkv")
    assert preview["filename"].endswith("-NoGroup.mkv")
    group = next(f for f in preview["fields"] if f["key"] == "release_group")
    assert group["value"] == "NoGroup"
    assert group["source"] == "默认值"
    assert any("NoGroup" in w for w in preview["warnings"])


def test_optional_segments_are_omitted_without_extra_dots():
    media = {"title": "宝贝计划", "original_title": "宝贝计划", "original_language": "zh", "year": 2006}
    probe = {"video_format": "1080p", "video_codec": "H264", "audio_codec": "AAC", "audio_count": 1}
    preview = naming.build_preview(media, probe, {"release_group": "CMCT"}, "x.strm")
    assert preview["filename"] == "宝贝计划.2006.1080p.H264.AAC-CMCT.strm"
    assert ".." not in preview["filename"]


def test_full_ordered_name_with_edition_platform_remux_effect_fps_revision():
    media = {
        "title": "指环王：护戒使者",
        "original_title": "The Lord of the Rings: The Fellowship of the Ring",
        "en_title": "The Lord of the Rings: The Fellowship of the Ring",
        "original_language": "en",
        "year": 2001,
    }
    probe = {
        "video_format": "2160p",
        "video_codec": "HEVC",
        "video_bit": "10bit",
        "effects": ["DoVi", "HDR10"],
        "fps": 24,
        "audio_codec": "DTS-HD MA",
        "audio_channels": "7.1",
        "atmos": False,
        "audio_count": 2,
    }
    provenance = {
        "edition": "Extended Cut",
        "web_source": "AMZN",
        "resource_type": "UHD.BluRay",
        "remux": True,
        "revision": "REPACK",
        "release_group": "NoGroup",
    }
    filename = naming.build_filename(media, probe, provenance, ".mkv")
    assert filename == (
        "指环王.护戒使者.The.Lord.of.the.Rings.The.Fellowship.of.the.Ring.2001."
        "Extended.Cut.2160p.AMZN.UHD.BluRay.REMUX.HEVC.10bit.DoVi.HDR10.24fps."
        "DTS-HD.MA.7.1.2Audio.REPACK-NoGroup.mkv"
    )


def test_remux_can_come_from_resource_type_without_duplication():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {"video_format": "2160p", "video_codec": "HEVC", "audio_codec": "DTS-HD MA", "audio_count": 1}
    filename = naming.build_filename(media, probe, {"resource_type": "UHD.BluRay.REMUX", "release_group": "G"}, ".mkv")
    assert filename.endswith(".2160p.UHD.BluRay.REMUX.HEVC.DTS-HD.MA-G.mkv")
    assert filename.count("REMUX") == 1


def test_effect_sdr_is_not_output_as_hdr_effect():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {"video_format": "1080p", "video_codec": "H264", "effects": ["SDR"], "audio_codec": "AAC", "audio_count": 1}
    filename = naming.build_filename(media, probe, {"release_group": "G"}, ".mkv")
    assert "SDR" not in filename


def test_episode_range_and_season_episode_input():
    media = {
        "title": "测试剧",
        "original_title": "Test Show",
        "original_language": "zh",
        "year": 2024,
        "season": 1,
        "episode": "01-02",
    }
    probe = {"video_format": "1080p", "video_codec": "H264", "audio_codec": "AAC", "audio_count": 1}
    filename = naming.build_filename(media, probe, {"release_group": "G"}, ".strm")
    assert ".S01E01-E02." in filename

    media2 = dict(media, season_episode="S02E03")
    filename2 = naming.build_filename(media2, probe, {"release_group": "G"}, ".strm")
    assert ".S02E03." in filename2


# ---------------------------------------------------------------------------
# build_fields / build_preview 契约


def test_build_fields_sources_and_keys():
    media = {"title": "宝贝计划", "original_title": "宝贝计划", "en_title": "Rob-B-Hood", "original_language": "zh", "year": 2006}
    probe = {"video_format": "1080p", "video_codec": "H265", "video_bit": "10bit", "audio_codec": "AC3", "audio_count": 3}
    provenance = {"resource_type": "BluRay", "release_group": "CMCT"}
    fields = naming.build_fields(media, probe, provenance, "宝贝计划(2006).strm")
    by_key = {field["key"]: field for field in fields}
    assert by_key["main_title"]["source"] == "TMDB"
    assert by_key["year"]["source"] == "TMDB"
    assert by_key["resolution"]["source"] == "ffprobe"
    assert by_key["video_codec"]["source"] == "ffprobe"
    assert by_key["audio_count"]["source"] == "ffprobe"
    assert by_key["source"]["source"] == "原文件名"
    assert by_key["release_group"]["source"] == "原文件名"
    assert by_key["file_ext"]["source"] == "原文件名"
    assert by_key["file_ext"]["value"] == ".strm"
    assert all(set(field) == {"key", "label", "value", "source"} for field in fields)
    # build_fields 的 value 顺序就是 build_filename 的段顺序
    assert ".".join(by_key["main_title"]["value"].split()) == by_key["main_title"]["value"]


def test_build_fields_keeps_video_bit_row_empty_when_codec_contains_it():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {"video_format": "1080p", "video_codec": "x265 10bit", "video_bit": "10bit", "audio_codec": "AAC", "audio_count": 1}
    fields = naming.build_fields(media, probe, {"release_group": "G"}, "x.mkv")
    by_key = {f["key"]: f for f in fields}
    # 位深已包含在视频编码里，不再单独拼进文件名；但字段明细仍保留该行且值为空。
    assert by_key["video_bit"]["value"] == ""
    assert by_key["video_bit"]["source"] == ""
    assert by_key["video_codec"]["value"] == "x265.10bit"
    assert [f["key"] for f in fields] == [key for key, _ in naming.STANDARD_FIELDS]


def test_build_preview_returns_exact_contract_and_does_not_mutate_inputs():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    probe = {"video_format": "1080p", "video_codec": "H264", "audio_codec": "AAC", "audio_count": 1}
    provenance = {"release_group": "G"}
    media_before = dict(media)
    probe_before = dict(probe)
    provenance_before = dict(provenance)

    preview = naming.build_preview(media, probe, provenance, "/a/b/Test.Movie.2020.mkv")
    assert set(preview) == {"filename", "fields", "warnings"}
    assert isinstance(preview["filename"], str)
    assert isinstance(preview["fields"], list)
    assert isinstance(preview["warnings"], list)
    assert preview["filename"] == naming.build_filename(media, probe, provenance, ".mkv")
    assert media == media_before and probe == probe_before and provenance == provenance_before


def test_build_preview_warns_on_missing_required_values_without_raising():
    preview = naming.build_preview({}, None, None, "unknown.strm")
    assert "filename" in preview
    assert any("主标题" in w for w in preview["warnings"])
    assert any("ffprobe" in w for w in preview["warnings"])
    assert any("年份" in w for w in preview["warnings"])
    assert preview["filename"] == "NoGroup.strm"


def test_build_preview_reports_probe_failure():
    media = {"title": "测试电影", "original_title": "Test Movie", "original_language": "en", "year": 2020}
    preview = naming.build_preview(media, {"ok": False, "error": "timeout"}, {"release_group": "G"}, "x.mkv")
    assert any("timeout" in w for w in preview["warnings"])


def test_build_preview_accepts_camelcase_probe_and_media_aliases():
    media = {"title": "盗梦空间", "originalTitle": "Inception", "enTitle": "Inception", "originalLanguage": "en", "year": 2010}
    probe = {
        "videoFormat": "1080p",
        "videoCodec": "H264",
        "videoBit": "8bit",
        "effects": ["HDR10"],
        "fps": 24,
        "audioCodec": "DTS",
        "audioChannels": "5.1",
        "atmos": False,
        "audioCount": 2,
    }
    prov = {"webSource": "NF", "resourceType": "WEB-DL", "releaseGroup": "NTb"}
    preview = naming.build_preview(media, probe, prov, "Inception.2010.mkv")
    assert preview["filename"] == "盗梦空间.Inception.2010.1080p.NF.WEB-DL.H264.8bit.HDR10.24fps.DTS.5.1.2Audio-NTb.mkv"
    assert preview["warnings"] == []


def test_movie_ignores_season_episode_parsed_from_filename():
    """TMDB 类型是电影时，文件名里的 S01E01 不能进入新名或字段明细。"""
    media = {
        "title": "瘦身十律",
        "original_title": "10 Things You Need to Know About Losing Weight",
        "original_language": "en",
        "year": "2009",
        "type": "电影",
        "season": 1,
        "episode": 1,
        "season_episode": "S01E01",
    }
    probe = {
        "ok": True,
        "video_format": "1080p",
        "video_codec": "H264",
        "video_bit": "8bit",
        "fps": 25,
        "audio_codec": "AAC",
        "audio_channels": "2.0",
        "audio_count": 1,
    }
    prov = {"resource_type": "WEB-DL", "release_group": "QHstudIo"}
    preview = naming.build_preview(media, probe, prov, "x.MP4", file_ext=".MP4")
    assert next(f["value"] for f in preview["fields"] if f["key"] == "file_ext") == ".mp4"
    assert ".S01E01." not in preview["filename"]
    assert preview["filename"] == "瘦身十律.10.Things.You.Need.to.Know.About.Losing.Weight.2009.1080p.WEB-DL.H264.8bit.25fps.AAC.2.0-QHstudIo.mp4"
    episode_field = next(field for field in preview["fields"] if field["key"] == "episode")
    assert episode_field["value"] == ""
    assert episode_field["source"] == ""
    assert not any("SxxEyy" in warning for warning in preview["warnings"])

    # TV 仍正常保留季集。
    tv = dict(media, type="电视剧")
    tv_preview = naming.build_preview(tv, probe, prov, "x.mp4", file_ext=".mp4")
    assert ".S01E01." in tv_preview["filename"]
    assert next(field for field in tv_preview["fields"] if field["key"] == "episode")["value"] == "S01E01"


def test_build_folder_name_uses_identity_only():
    movie = {
        "title": "爱情万岁",
        "original_title": "爱情万岁",
        "en_title": "Vive L'Amour",
        "original_language": "zh",
        "year": "1994",
        "type": "电影",
    }
    assert naming.build_folder_name(movie) == "爱情万岁.Vive.L'Amour.1994"
    tv = {
        "title": "庆余年",
        "en_title": "Joy of Life",
        "original_language": "zh",
        "year": "2019",
        "type": "电视剧",
        "season": 1,
        "episode": 1,
    }
    # 文件夹只保留标题/年份，不带季集或发布技术信息。
    assert naming.build_folder_name(tv) == "庆余年.Joy.of.Life.2019"
    assert naming.build_folder_name({"title": "Unknown"}) == "Unknown"
    assert naming.build_folder_name(None) == ""
    assert naming.build_folder_name({"year": "2024"}) == ""


def test_folder_name_follows_normalized_filenames():
    movie_file = "爱情万岁.Vive.L'Amour.1994.1080p.BluRay.H264.8bit.24fps.AC3.2.0-CMCT.mkv"
    assert naming.build_folder_name_from_file(movie_file, "电影") == movie_file[:-4]
    tv_file = "爱情公寓.iPartment.2009.S01E01.2160p.WEB-DL.H265.AAC-LeagueWEB.mkv"
    single = naming.build_folder_name_from_file(tv_file, "电视剧")
    assert single == "爱情公寓.iPartment.2009.S01.2160p.WEB-DL.H265.AAC-LeagueWEB"
    cross = naming.build_folder_name_from_file(tv_file, "电视剧", cross_season=True)
    assert cross == "爱情公寓.iPartment.2009.2160p.WEB-DL.H265.AAC-LeagueWEB"
    multi_file = "Show.2020.S02E01-E02.1080p.WEB-DL.H264-Grp.mkv"
    assert naming.build_folder_name_from_file(multi_file, "电视剧") == "Show.2020.S02.1080p.WEB-DL.H264-Grp"
    assert naming.build_folder_name_from_file(multi_file, "电视剧", cross_season=True) == "Show.2020.1080p.WEB-DL.H264-Grp"


def _preview_item(name, media):
    return {"new_name": name, "recognized": media, "old_name": name}


def test_folder_name_for_items_by_type_and_seasons():
    movie = {
        "title": "爱情万岁",
        "original_title": "爱情万岁",
        "en_title": "Vive L'Amour",
        "original_language": "zh",
        "year": "1994",
        "type": "电影",
        "tmdb_id": 11985,
    }
    movie_item = _preview_item(
        "爱情万岁.Vive.L'Amour.1994.1080p.BluRay.H264.AC3-CMCT.mkv", movie
    )
    result = naming.build_folder_name_for_items([movie_item])
    assert result == {
        "name": "爱情万岁.Vive.L'Amour.1994.1080p.BluRay.H264.AC3-CMCT",
        "media_type": "电影",
        "cross_season": False,
        "collection": False,
    }
    # 多个不同 TMDB 电影：识别为合集，不擅自猜文件夹名。
    other = dict(movie, tmdb_id=999, title="另一部电影")
    collection = naming.build_folder_name_for_items(
        [movie_item, _preview_item("另一部.2000.1080p.mkv", other)]
    )
    assert collection["collection"] is True
    assert collection["name"] == ""

    tv_base = {
        "title": "爱情公寓",
        "en_title": "iPartment",
        "original_language": "zh",
        "year": "2009",
        "type": "电视剧",
        "tmdb_id": 30985,
    }
    ep1 = _preview_item(
        "爱情公寓.iPartment.2009.S01E01.2160p.WEB-DL.H265.AAC-LeagueWEB.mkv",
        dict(tv_base, season=1, episode=1),
    )
    ep2 = _preview_item(
        "爱情公寓.iPartment.2009.S01E02.2160p.WEB-DL.H265.AAC-LeagueWEB.mkv",
        dict(tv_base, season=1, episode=2),
    )
    single = naming.build_folder_name_for_items([ep1, ep2])
    assert single["name"] == "爱情公寓.iPartment.2009.S01.2160p.WEB-DL.H265.AAC-LeagueWEB"
    assert single["cross_season"] is False and single["collection"] is False

    s02e01 = _preview_item(
        "爱情公寓.iPartment.2009.S02E01.2160p.WEB-DL.H265.AAC-LeagueWEB.mkv",
        dict(tv_base, season=2, episode=1),
    )
    cross = naming.build_folder_name_for_items([ep1, s02e01])
    assert cross["name"] == "爱情公寓.iPartment.2009.2160p.WEB-DL.H265.AAC-LeagueWEB"
    assert cross["cross_season"] is True


@pytest.mark.parametrize("codec, label", [("EAC3", "DDP"), ("e-ac-3", "DDP"), ("AC3", "AC3"), ("AAC", "AAC")])
def test_release_audio_label_preserves_probe(codec, label):
    probe = {"audio_codec": codec, "audio_channels": "5.1", "atmos": True}
    media = {"title": "测试", "type": "电视剧", "season": 4, "episode": 8}
    preview = naming.build_preview(media, probe, {}, "sample.mkv")
    name = preview["filename"]
    folder = naming.build_folder_name_from_file(name, "电视剧")
    assert f".{label}.5.1.Atmos" in name and f".{label}.5.1.Atmos" in folder
    assert next(f["value"] for f in preview["fields"] if f["key"] == "audio_codec") == label
    assert probe["audio_codec"] == codec


def test_folder_uses_most_frequent_complete_profile():
    def episode(number, spec):
        return _preview_item(f"Series.S04E{number:02}.{spec}.mkv",
                             dict(type="电视剧", season=4, episode=number))
    odd = episode(1, "1080p.H264.24fps.AAC")
    common = "2160p.H265.25fps.DDP"
    items = [odd, episode(2, common), episode(3, common), episode(4, "2160p.H264.24fps.AAC")]
    assert naming.build_folder_name_for_items(items)["name"] == "Series.S04." + common
    assert "1080p.H264.24fps" in odd["new_name"]
    assert naming.build_folder_name_for_items(items[:2])["name"] == "Series.S04.1080p.H264.24fps.AAC"
