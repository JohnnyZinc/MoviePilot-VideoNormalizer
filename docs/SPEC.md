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
7. 访问范围（v0.4）：**取消根目录白名单**，MoviePilot 容器进程可达的所有绝对路径都可浏览/预览/改名；
   默认浏览起点 `/mnt/user/media`（存在时，否则 `/`）只是便捷入口，不是限制。插件配置只保留启用开关。
8. 字段明细（v0.3）：同一张五列表展示「字段 / 值 / 来源 / ffprobe 获得的值 / 原文件名推断获得的值」；
   不再单列 ffprobe 摘要和 provenance 摘要。
   - v0.4.4：字段行固定显示全部标准字段（主标题、第二标题、年份、剪辑版本、季集、分辨率、平台、来源、REMUX、
     视频编码、位深、HDR 特效、帧率、音频编码、声道、Atmos、音轨数、发布修订、制作组、扩展名）；没有值/未进入
     最终文件名的字段留空；ffprobe 与原文件名候选列照常显示各自候选值。
9. 流信息（v0.3）：列出全部内嵌音轨与全部内嵌字幕流（编码、语言、标题、默认/强制/SDH 标记）。
   字幕只展示、不写入规范文件名；外挂 `.srt/.ass` 文件不在视频流里，需要另外扫描。
10. 大目录预览（v0.3）：目录预览对每个媒体文件真实调用 ffprobe，最多扫描 500 个文件；
    以内存后台任务执行（4 并发），前端轮询进度并逐步显示结果；前端使用分页（默认 20 条/页）、
    状态筛选、搜索与逐条展开的紧凑行，绝不把 291 个文件全部平铺成大块。
11. 界面重构（v0.4）：**两个标签页**。
    - 「文件重命名」：仿 MP 文件管理 — 面包屑 + 可输入绝对路径 + 目录列表（文件名/大小/修改时间）；
      点击目录进入，点击文件名打开单文件预览弹窗；勾选多个媒体文件（可全选当前/清空）→「规范重命名选中」→
      多选预览任务；另外保留「递归预览当前目录」。
    - 「改名记录」：仿 MP 媒体整理 — 全部记录不设上限、搜索、分组（按日期/按作品/按状态/不分组、可折叠）、
      每条卡片展示作品名、类型/年份、状态、**修改前路径 → 修改后路径**、大小、时间与回滚；每页 20/50/100 条。
12. 改名弹窗（v0.4）：单文件直接显示详情；多选/整目录后台任务显示进度，可搜索、按状态筛选、分页、
    展开单条看五列字段/音轨/字幕/候选；单条「确认改名」与底部「确认改名全部」都可用；关闭有改名的弹窗刷新目录。
    从记录页回滚后切回改名页会刷新当前目录列表。
13. 改名历史（v0.4）：写入不再截断（原 200 条上限移除），`/history` 默认返回全部记录；
    `/history?limit=N` 仅给调用方自行限流；文件记录增加 `size` 便于展示。
14. 最初文件名基准（v0.5）：插件只对**自己改过名的文件**负责。第一次由插件改名时，把当时的路径/文件名
    记为最初基准 A；以后无论插件再规范多少次（B→C→D…），识别、provenance、字段的原文件名推断都仍用 A。
    当前物理路径只用于文件存在性、ffprobe 和实际 rename。
    - 插件改名之前用户自己改过什么名字，插件不知道也不追溯。
    - 用户在外部（文件管理器/SSH）把插件输出 C 改成 D，插件不记录、不关联；D 按新文件处理。
    - 旧记录指向的 C 不存在时，点「重新规范」提示路径可能已被外部移动/删除/重命名，不自动恢复。
15. 重新规范更新原记录（v0.5）：同一文件在记录中只保留一条「最初 A → 当前最新名」。
    例如 A→B 后发现 B 错了，点记录「重新规范」得到 C；记录更新为 A→C（原 record id 不变，不新增 B→C，
    不保留 B 这个中间状态）。改名记录页每条已完成记录提供「重新规范」按钮。
16. 人工纠错（v0.5）：单文件预览弹窗内可：
    - 输入 TMDB ID（可选类型 自动/电影/电视剧）重新拉取 TMDB 识别；
    - 手动编辑识别字段 `title / original_title / en_title / original_language / year / type / season / episode`
      以及原文件名推断字段 `edition / web_source / resource_type / remux / revision / release_group`
      并重算字段与新文件名；人工字段来源标为「手动修正」；电影忽略季/集；ffprobe 技术参数保持只读；
      字段明细的“原文件名推断获得的值”列保留修改前的真实候选（v0.5.4）；
    - 直接手动编辑新文件名（必须保留原扩展名，不允许路径分隔符，不覆盖已有目标）；
    - 确认改名后保存本次人工修正；下次预览同一文件自动沿用；「恢复自动识别」可清除保存的修正。
17. 电视剧批次基准（v0.6）：多选或递归目录预览完成后，可选择一个基准集并配置：
    - `TMDB 电视剧 ID`：加载 TMDB 季列表、剧集组列表；可指定剧集组及组内季，输出季号默认取该组季常见 TMDB 原始季号并可手动覆盖；
    - 季集映射：无剧集组时保留原始集号并套用输出季；有剧集组时按 MoviePilot/TMDB 剧集组合并规则（同 `order` 合并为同一逻辑集、按序从 1 编号）将原集号映射到逻辑集号，
      例如 `庆余年` TMDB 95842 的 `庆余年 特别版`（组 ID `68847d7b65f0807e59d9abe7`）组内第 1 季对应 TMDB 特别篇，默认输出季 0，`S01EXX → S00EXX`；
    - 批次共享原文件名信息：`edition / web_source / resource_type / remux / release_group`，套用到本批全部；字段来源标「批次基准」；
    - 系列级 TMDB 字段（标题、原始标题、英文标题、原语种、年份、类型）按选定 TMDB 剧集共享；每集自己的 `season/episode` 独立映射；
    - `revision` 发布修订不共享，保留每集原文件名解析值；ffprobe 每集仍然真实探测，不复制基准值。
18. 批次差异与安全确认（v0.6）：
    - 与基准集在 `revision` 或任一进入规范名的 ffprobe 字段不同：保留本集值，列入差异，标「需确认差异」，并从批量确认（只确认一致项）中排除，需逐集确认或拆分；
    - 批次/跨季制作组检测：`release_group` 不一致时显示警告；点「应用到全部」后要求选择「继续统一应用基准」或「取消，改为分批规范」；
    - `batch_apply` 只重算预览并签发新 token，不自动改磁盘；之后确认改名与普通预览一致，每集各自写改名记录/保留自己修正。
19. 文件管理界面复刻 MP（v0.7）：
    - 顶栏为「本地」存储入口 + 面包屑 + 返回上一级 + 请求刷新；点「本地」可展开绝对路径输入并提交；
    - 工具条：目录树、通配符搜索（`*` 任意长度、`?` 单字符，无通配符时按子串）、`Aa` 大小写开关、选择模式；
    - 列表列：图标 + 文件名 / 大小 / 修改时间 / 三点菜单；点表头按文件名、大小或时间升降序；当前目录目录优先；
    - 首批显示 200 项，「加载更多」每次追加 200 项并显示已显示/总过滤数；目录树首次打开及导航时懒加载并展开当前路径，节点显示根目录/子目录与加载旋转图标；
    - 行菜单只有一个「规范命名」：文件夹为递归预览该目录，媒体文件为单文件预览，非媒体文件置灰；不使用 MP 的识别/刮削/整理/删除；
    - 选择模式可勾选文件夹与媒体文件，可全选/取消全选、Shift 连续选择；点击空白非菜单区域切换选择，不直接进入目录；选择模式下「规范命名」把所选文件与文件夹内递归媒体文件合并去重成一个 selection job（最多 500 个）；
    - 图标采用宿主 Vuetify `v-icon` SVG（MDI），不使用独立字体；颜色/边框/圆角/列表行间距读取 MoviePilot 主题变量并回退，适配深色和浅色。
20. 精简预览与文件夹同步改名（v0.8）：
    - 预览弹窗统一为「规范命名」：删除顶部重复统计、目录级识别重复行、长段解释、零值筛选按钮、单电影搜索/分页；字段明细与人工纠错默认折叠，错误/差异/警告才显示。
    - **面板按媒体类型/任务能力决定，不按入口决定**：电影文件或电影文件夹不显示「电视剧套用」；电视剧（单集或剧集文件夹）及无法判定类型的多项任务显示紧凑的电视剧套用。单文件 `/preview` 也带内存 job，可执行 `/batch_apply`。
    - 文件夹本身是规范命名对象：`folders` 与 `items` 分开返回；可手动覆盖新名（文件夹命名规则见第 21 条 v0.9）。
    - 点击文件夹「规范命名」进入目录 job，包含该文件夹项和内部所有媒体文件项；多选目录在 selection job 中同样生成文件夹项。确认时先改内部文件、最后改文件夹。
    - 文件夹 `/rename` 成功后：更新未消费子项 preview token 的真实路径；迁移历史中位于旧文件夹下的 `new_path` 与谱系 `current_path`；写入类型 `folder`、`media_type=文件夹` 的历史记录。批次应用会同步重算文件夹项的新名与 token。
    - `/rollback` 支持文件夹记录：把新目录改回原目录，并把其下子项历史 `new_path`/谱系 `current_path` 迁回旧目录；父目录已被改名的普通文件回滚会提示先回滚父文件夹。
21. 文件夹名对齐规范文件名（v0.9）：
    - 文件夹名不再使用早期 `{标题}.{年份}` 简化规则，而是取内部规范后媒体文件名推导；纯函数 `build_folder_name_for_items` / `build_folder_name_from_file`。
    - **电影 / 单部电影文件夹**：与规范文件名一致，仅去掉扩展名（含版本/分辨率/来源/编码/音频/制作组等全部命名字段）。
    - **电视剧单季文件夹**：与剧集规范文件名一致，去掉集号（含 `E01` 或 `E01-E02`）但保留 `Sxx`。示例 `爱情公寓.iPartment.2009.S01E01.2160p.WEB-DL.H265.AAC-LeagueWEB.mkv` → `爱情公寓.iPartment.2009.S01.2160p.WEB-DL.H265.AAC-LeagueWEB`。
    - **电视剧跨季文件夹**：内部识别到的 `season` 去重后多于 1 个季，则在单季规则上再去掉 `Sxx`。示例 → `爱情公寓.iPartment.2009.2160p.WEB-DL.H265.AAC-LeagueWEB`。
    - **电影合集**：若文件夹含两部及以上不同电影（按 TMDB/媒体 ID 或片名区分），不猜测合集名称：FolderItem `status=collection`、`new_name=old_name`、默认保留原名，仍签发 token 允许用户手动输入新名后改名；界面显示「合集目录」。调研见 `docs/FOLDER_NAMING.md`。
    - 文件夹项在子媒体项完成/批次重算后生成或更新，保证应用共享字段、TMDB 修正与输出季后文件夹名和内部文件一致。

## 目标文件名格式

分隔符统一为 `.`，制作组前用 `-`，扩展名原样保留。方括号表示「有值才输出」：

```text
{主标题}[.{第二标题}].{年份}[.{剪辑版本}][.{SxxEyy}].{分辨率}[.{平台}].{来源}[.{REMUX}].{视频编码}[.{位深}][.{HDR 特效}][.{FPS}fps].{音频编码}[.{声道}][.{Atmos}][.{N}Audio][.{发布修订}]-{制作组}{fileExt}
```

电影无 `SxxEyy`：**TMDB / MP 最终识别的类型为电影时，即使原文件名解析出了 SxxEyy 也要清空季、集、season_episode，不输出字段或“季集不完整”警告**。
剧集 `SxxEyy` 用 `S01E01` 形式（如有多集则 `S01E01-E02`，V1 可先只处理单集）。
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
- API（v0.4）：`GET config`、`GET browse?path=`、`POST preview`（单文件同步 / 目录后台 job）、
  `POST preview_selected`（多选文件后台 job）、`GET preview_job?id=`、`POST candidates`、`POST rename`、
  `GET history`（默认全部）、`POST rollback`。`/roots` 已移除。所有接口统一 envelope。
- 界面优先使用 **Vue 联邦**（`get_render_mode() -> ("vue", "dist/assets")`）：
  `Page.vue` 插件详情页、`AppPage.vue` 侧栏独立面板、`Config.vue` 只保留启用开关。
  `VideoNormalizerPanel.vue` 外壳分两个标签；`RenameWorkspace.vue` 与 `HistoryWorkspace.vue` 分别实现。
  v0.5 在 `RenameWorkspace` 增加「人工纠错」面板与手动新文件名；`HistoryWorkspace` 每条记录支持「重新规范」，
  再次确认后更新原记录。内部只做隐藏的“同一文件”关联，界面统一只使用「最初文件名」这一人话。
- 每个里程碑必须有「MP 页面里能点、能看」的交付；无 CLI-only 验证。

## 不做 / 待定

- 不做 115 网盘内改名（经由 115 API）；后续再说。
- 不做目录监听 / 自动整理 / 与 115 STRM 助手竞争。
- 不替换 MP 的自动整理模板；二者并存。
- 不改 `.nfo`、字幕、图片等伴随文件（V1 仅重命名视频文件，是否联动待后续）。
- 目录名与文件名一起重命名：延期，等 Sample、合集、跨季/多段问题解决后再做。
- Sample 过滤、合集目录 fallback 收窄、CD/Part 多段命名：尚未实现。
