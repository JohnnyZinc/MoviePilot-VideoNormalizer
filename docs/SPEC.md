# VideoNormalizer 规格说明（V1）

## 目标

MoviePilot V3（本机 v3.3.8）的独立第三方插件 **VideoNormalizer**（中文名：视频规范命名）。
在 MP 里通过可视化面板手动选择文件或目录，预览「改名前后」以及每个字段的来源，确认后
执行规范化重命名，并可查看记录、回滚。V1 只处理 **MoviePilot 容器可见的本地路径**（含
本地 `.strm`）；不修改 115 网盘里的文件名，不做目录监听、自动上传、qBittorrent 协调。

## 插件身份

- 插件 ID / 主类：`VideoNormalizer`
- 目录：`plugins.v3/videonormalizer/`
- 配置前缀：`videonormalizer_`
- 插件名：视频规范命名
- 当前版本：见 `package.v3.json` 与 `plugin_version`

## V1 功能边界

1. 选择文件，或选择目录（目录内列出可处理的媒体文件）。
2. 识别：复用 MoviePilot 的 `MetaInfoPath` + `MediaChain`（不使用自写 TMDB 客户端）。
   - 能识别 TMDB 标题、英文标题、原语种标题、原语种、年份、类型、季、集、TMDB ID。
   - 识别不确定或失败时展示候选并允许用户选择。
   - 目录模式综合目录名与文件名（例如 `孤独摇滚！(2022)/Season 1/孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC.strm`），
     文件名缺信息时用目录名。
3. 技术参数：插件自己调用 `ffprobe`（MP 容器内已安装 8.1.1）。
   - 本地文件直接探测；`.strm` 读取首行有效 URL（去引号、URL 解码）后探测。
   - 取第一条视频流、默认音轨（无默认则第一条音轨）；统计全部音频流数。
4. 原文件名/目录名中的 provenance：剪辑版本、平台、来源、REMUX、发布修订、制作组。
   只从原始名字读取；缺失就省略（制作组缺失写 `NoGroup`），不猜测。
5. 生成规范文件名（只改文件名，不移动目录；扩展名保持不变），预览每个字段的值与来源。
6. 用户确认后执行 `Path.rename`；不覆盖已存在目标；写操作记录并支持回滚。
7. 设置项：允许操作的根目录白名单（默认建议 `/mnt/user/media/影视库` 等，必须可配置）。
8. 字段明细（v0.3）：同一张五列表展示「字段 / 值 / 来源 / ffprobe 获得的值 / 原文件名推断获得的值」；
   不再单列 ffprobe 摘要和 provenance 摘要。
9. 流信息（v0.3）：列出全部内嵌音轨与全部内嵌字幕流（编码、语言、标题、默认/强制/SDH 标记）。
   字幕只展示、不写入规范文件名；外挂 `.srt/.ass` 文件不在视频流里，需要另外扫描。
10. 大目录预览（v0.3）：目录预览对每个媒体文件真实调用 ffprobe，最多扫描 500 个文件；
    以内存后台任务执行（4 并发），前端轮询进度并逐步显示结果；前端使用分页（默认 20 条/页）、
    状态筛选、搜索与逐条展开的紧凑行，绝不把 291 个文件全部平铺成大块。

## 目标文件名格式

分隔符统一为 `.`，制作组前用 `-`，扩展名原样保留。方括号表示「有值才输出」：

```text
{主标题}[.{第二标题}].{年份}[.{剪辑版本}][.{SxxEyy}].{分辨率}[.{平台}].{来源}[.{REMUX}].{视频编码}[.{位深}][.{HDR 特效}][.{FPS}fps].{音频编码}[.{声道}][.{Atmos}][.{N}Audio][.{发布修订}]-{制作组}{fileExt}
```

电影无 `SxxEyy`。剧集 `SxxEyy` 用 `S01E01` 形式（如有多集则 `S01E01-E02`，V1 可先只处理单集）。
没有制作组写 `NoGroup`。只有一个音轨时可不写 `1Audio` 或照实写，V1 约定：`N>1` 才写。

### 字段来源

| 字段 | 来源 |
|---|---|
| 主标题 / 第二标题 / 年份 / 季 / 集 | TMDB / MP 识别（媒体信息） |
| 分辨率 `videoFormat` | ffprobe：同时求宽度档与高度档，取较高档（1440x1080 → `1080p`，3840x1600 → `2160p`） |
| 视频编码 `videoCodec` | ffprobe `codec_name` → `H264` / `H265` / `AV1` / `VP9` ... |
| 位深 `videoBit` | ffprobe `bits_per_raw_sample` / `pix_fmt` → `8bit` / `10bit` |
| HDR 特效 `effect` | ffprobe 传输特性/side data → `HDR10` / `HDR10+` / `DoVi` / `HLG` |
| 帧率 `fps` | ffprobe `avg_frame_rate`（回退 `r_frame_rate`）→ 四位取整，如 `24fps` |
| 音频编码 / 声道 / Atmos | ffprobe 主音轨 `codec_name` / profile / channels / channel_layout / tags |
| 音轨数 `N Audio` | ffprobe `streams` 中 `codec_type == "audio"` 的数量 → `3Audio` |
| 字幕轨道（仅展示，不入名） | ffprobe `streams` 中 `codec_type == "subtitle"`：codec / language / title / default / forced / hearing_impaired |
| 剪辑版本 | 原文件名 provenance：`Extended` / `Uncut` / `Director's Cut` / `IMAX` 等 |
| 平台 `webSource` | 原文件名 provenance：`NF` / `DSNP` / `AMZN` / `ATVP` / `TVB` / `TX` 等 |
| 来源 `resourceType` | 原文件名 provenance：`WEB-DL` / `WEBRip` / `BluRay` / `UHD.BluRay` / `BDRip` / `HDTV` ... |
| `REMUX` | 原文件名 provenance 明确写出才输出 |
| 发布修订 | 原文件名 provenance：`PROPER` / `REPACK` / `RERIP` / `REAL.PROPER` ... |
| 制作组 | 原文件名 provenance（末尾 `-GROUP`）或宿主 `MetaInfoPath.resource_team` 兜底；都缺失才 `NoGroup` |

**不能从媒体流可靠反推的字段只能来自原始文件名，没有就省略，不要猜。**

## 标题规则（沿用此前已确认的 MP 模板逻辑）

- `lang = (__mediainfo__.original_language or '').lower()`
- `zh_original = lang.startswith('zh') or lang == 'cn'`
- 主标题 = 原语种是中文时用 `original_title`（为空则 `title`）；否则用 `title`。
- 第二标题 = 原语种是中文时用 `en_title`；否则用 `original_title`。
- 第二标题为空，或与主标题相同 → 不输出。
- `clean(s)`：把 `：:！!？?，,、；;。.·•…—–（）()【】[]{}「」『』“”‘’"《》〈〉` 换成空格，
  再 `split()` 后 `join('.')`；`-`、撇号保留（如 `Spider-Man`）。
- `videoCodec` 内部重复 token 去重（`x265 10bit 10bit` → `x265.10bit`）。
- `videoBit` 出现在 `videoCodec` 中时不再重复输出。
- `fileExt` 不经过 `clean`，保持 `.strm` / `.mkv` 等。

### 示例（会用单元测试固定）

```text
旧：/mnt/user/media/影视库/电影/华语电影/宝贝计划(2006)/宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm
新：.../寶貝計劃.Rob-B-Hood.2006.1080p.BluRay.H265.10bit.24fps.AC3.5.1.3Audio-CMCT.strm

旧：.../孤独摇滚！(2022)/Season 1/孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC.strm
新：.../孤独摇滚.ぼっち・ざ・ろっく.2022.S01E01.1080p.BDRip.H265.FLAC-NoGroup.strm
```

（具体英文标题/音轨字段以实际 TMDB/ffprobe 结果为准；测试用固定 fixture。）

## API 与界面方向

- `get_api()` 注册插件 API（默认 auth=apikey；Vue 页面用宿主注入的 api 调用）。
- 接口草案：`GET roots`、`GET browse?path=`、`POST preview`（可传 path 或 directory）、
  `POST rename`、`GET history`、`POST rollback`。所有接口统一可读的 envelope 或裸数据，前后端一致即可。
- 界面优先使用 **Vue 联邦**（`get_render_mode() -> ("vue", "dist/assets")`）：
  `Page.vue` 插件详情页、`AppPage.vue` 侧栏独立面板。V1 先做 Page，再补 AppPage。
- 每个里程碑必须有「MP 页面里能点、能看」的交付；无 CLI-only 验证。

## 不做 / 待定

- 不做 115 网盘内改名（经由 115 API）；后续再说。
- 不做目录监听 / 自动整理 / 与 115 STRM 助手竞争。
- 不替换 MP 的自动整理模板；二者并存。
- 不改 `.nfo`、字幕、图片等伴随文件（V1 仅重命名视频文件，是否联动待后续）。
- 目录名与文件名一起重命名：延期，等 Sample、合集、跨季/多段问题解决后再做。
- Sample 过滤、合集目录 fallback 收窄、CD/Part 多段命名：尚未实现。
