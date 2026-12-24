# MoviePilot-VideoNormalizer

MoviePilot V3 的独立第三方插件：在 MoviePilot 面板里选择文件或目录，预览规范命名前后对比，确认后执行重命名并可回滚。

GitHub 仓库：https://github.com/JohnnyZinc/MoviePilot-VideoNormalizer

## v1.1.1 操作指南

1. 点击文件夹名进入目录，点击行尾「预览」处理单项，或勾选多项后点「预览改名」。Shift 可连续勾选。「预览当前目录」会递归扫描当前目录。
2. 对照新旧名称。EAC3 在文件和目录名中写作 DDP，字段明细保留 ffprobe 实测值。连续剧中仅季集号不同的目标名会合并显示示例，可点「显示全名」。打开「待处理」核对异常，只有明确确认才会改名。
3. 点击「整批指定剧集 / TMDB」搜索剧名或输入电视剧 ID，选择目标季。多文件默认保留各集集号，单文件可以指定目标集。更新整批预览会替换单项修改，建议先整批再逐项。单项纠错会重新计算已预览的文件夹名，保留手填名称。单独选文件不会改其父目录。
4. 底部确认只提交当前筛选中已勾选的可改名文件，跨所有分页。筛选期间不改文件夹。清除筛选会恢复原先的勾选范围。改父目录会影响所有子项路径。
5. 改名记录默认按操作分组。撤销会恢复到最初名称，遇到冲突停止，已撤销部分保留。旧记录无批次标识，按单条显示。

## 以往版本特性（截至 v0.9.0）

- 复用 MoviePilot 的 `MetaInfoPath` / `MediaChain` 做 TMDB 识别，不重复造识别器。
- `ffprobe` 读取真实技术参数：分辨率、视频编码、位深、HDR/DoVi、帧率、主音轨、声道、音轨数。
- 从原始文件名 / 目录名解析剪辑版本、平台、来源、REMUX、发布修订、制作组。
- 预览每个字段的值与来源；确认后只改文件名（不移动目录，不改扩展名），保存历史并支持回滚。
- 支持目录模式：剧情文件名缺少信息时综合目录名识别。
- **目录预览对每个媒体文件真实调用 ffprobe**，并在后台以最多 4 并发执行；大目录（实测 291 个文件）在页面显示完成进度。
- **内嵌字幕流列表**：`ffprobe` 读取 ASS / PGS / SRT 等字幕的编码、语言、标题、默认/强制/SDH 标记（外挂字幕文件除外）。
- **字段明细五列对比**：字段 / 值 / 来源 / ffprobe 获得的值 / 原文件名推断获得的值；无候选时留空。
- **大目录页面**：紧凑行 + 分页（20/50/100 条每页）+ 搜索 + 状态筛选 + 单条展开详情，最多扫描 500 个媒体文件。
- **两个标签页（v0.4）**：「文件管理」的界面于 v0.7 对齐 MP 文件管理（深/浅主题、面包屑、目录树、通配符搜索、表头排序、选择模式、行菜单）；「改名记录」仿 MP 媒体整理（搜索、分组、修改前后卡片、回滚、分页）。
- **文件管理复刻 MP（v0.7）**：
  - 页头/面包屑/本地存储入口/返回上一级/刷新，样式使用 MoviePilot 主题变量与 Vuetify SVG 图标，深色和浅色主题自动跟随
  - 「目录树」懒加载侧栏：根节点/当前路径自动展开/高亮，可展开子目录并点击导航
  - 工具条：通配符筛选（`*` `?`）、`Aa` 大小写开关、排序（文件名/大小/修改时间）
  - 「选择」进入多选：文件夹和媒体文件都可勾选、全选、Shift 连续选择；选中项「规范命名」，文件夹会递归展开其中媒体文件生成批次预览
  - 每行右侧三点菜单与 MP 一致：本插件只保留唯一的「规范命名」动作；点击文件夹名进入下一级、点击媒体文件或菜单项打开预览
  - 大目录首批显示 200 项，「加载更多」每次追加 200 项并显示已显示/总数；点击「本地」可展开绝对路径输入
- **精简预览与文件夹同步改名（v0.8）**：
  - 预览弹窗去掉重复统计、机器标记、说明文字和多余提示；字段明细/人工纠错默认折叠，只有需要时展开
  - 面板按识别内容决定：电影（单个文件或电影文件夹）不显示电视剧套用；电视剧（单集或文件夹）显示紧凑的「电视剧套用」；不再用「点文件还是点文件夹」来区分面板
  - 文件夹本身可规范命名，可直接手动修改文件夹新名（v0.9 起命名对齐规范文件名，详见下）
  - 点击文件夹「规范命名」= 该文件夹 + 内部媒体文件一起预览；确认时先改内部文件、最后改父文件夹，子项 token/历史/谱系路径自动迁移；电影、电视剧都适用
  - 文件夹改名写入历史记录（类型「文件夹」），支持回滚；批次共享字段、TMDB 修正与季集映射会同步更新电视剧文件夹名
- **文件夹名与规范文件名对齐（v0.9）**：
  - 电影 / 单部电影文件夹：与规范文件名相同，仅去掉扩展名
  - 电视剧单季文件夹：与剧集规范文件名相同，去掉集号但保留季号 `Sxx`，如 `爱情公寓.iPartment.2009.S01.2160p.WEB-DL.H265.AAC-LeagueWEB`
  - 电视剧跨季文件夹：再去掉季号，如 `爱情公寓.iPartment.2009.2160p.WEB-DL.H265.AAC-LeagueWEB`
  - 多部不同电影的合集目录：默认保留原目录名并标记「合集目录」，可手动填写新名；调研见 [文件夹命名规则与电影合集调研](docs/FOLDER_NAMING.md)
- **取消根目录白名单（v0.4）**：MoviePilot 容器内可达的所有绝对路径都可浏览/预览/改名，默认起点 `/mnt/user/media`。插件配置只保留启用开关。
- **改名记录不设上限（v0.4）**：写入不再截断；记录页可按日期 / 作品 / 状态 / 不分组进行折叠分组。
- **电影不输出季集（v0.4.3）**：即使文件名带 `S01E01`，只要 TMDB 最终类型是电影，字段明细和新文件名都不会出现季集。
- **TMDB 链接（v0.4.3）**：预览弹窗中识别成功后显示「在 TMDB 查看 ↗」，新标签页打开对应电影/剧集页面。
- **字段明细始终显示全部字段（v0.4.4）**：20 个标准字段固定显示；没有值/未进入文件名的字段留空，ffprobe 与原文件名候选列仍保留。
- **始终按最初文件名识别（v0.5）**：插件第一次改名后，再次规范同一文件（或从记录点「重新规范」）仍使用最初的原始文件名做识别、provenance 与字段比较；当前物理路径只用于存在性、ffprobe 和实际改名。
- **重新规范更新原记录（v0.5）**：`A→B` 后重新规范为 `C`，记录更新为单条 `A→C`，不保留中间 `B` 的历史；重复重新规范记录 `id` 不变、不新增记录。记录页提供「重新规范」按钮。
- **人工纠错（v0.5 / v0.5.4）**：预览弹窗可输入 TMDB ID 重新识别、手动编辑识别字段（标题/原始标题/英文标题/原语种/年份/类型/季/集）与全部原文件名信息（剪辑版本、平台、来源、REMUX、发布修订、制作组）、手动编辑新文件名；人工字段来源标为「手动修正」，原文件名推断列仍显示真实旧候选。确认改名后修正随文件保存，下次预览自动沿用；可「恢复自动识别」清除修正。
- **外部改名不干预（v0.5）**：插件只记录自己的改名。外部把输出文件改名/移动/删除后，旧记录保留；点击「重新规范」会提示路径已不存在（可能被外部移动、删除或重命名），新名字文件按全新文件处理。
- **电视剧批次基准模式（v0.6）**：多选/递归目录预览完成后出现「电视剧批次基准」面板：
  - 选择基准集，输入 TMDB 电视剧 ID，加载季列表、剧集组与剧集组内季；自动或手动指定输出季号
  - 批次共享原文件名信息（剪辑版本、平台、来源、REMUX、制作组），一次「应用到全部 N 集」重算所有文件
  - 系列 TMDB 信息与季集映射共享；每集的 `season/episode` 独立映射（支持剧集组，如 `庆余年 特别版` 默认输出季 0，将 S01EXX 映射为 S00EXX）
  - 发布修订 `revision` 与 ffprobe 技术参数保持每集独立；与基准集不同时列出差异，并标为「需确认差异」从批量确认中排除（可展开逐集确认）
  - 跨季/批次中检测到不同制作组时显示警告；点应用后要求选择「继续统一应用基准」或「取消，改为分批规范」

> 目前仍未包含：Sample 过滤、合集目录 fallback 收窄、CD/Part 多段命名；这些计划在后续处理。

### 截图

**v0.4 UI：**

- [文件重命名：文件管理式目录列表与多选](docs/screenshots/12-v04-rename-files.png)
- [多选预览弹窗](docs/screenshots/13-v04-preview-modal.png)
- [改名记录：媒体整理式分组卡片](docs/screenshots/14-v04-history.png)
- [改名记录：按作品分组](docs/screenshots/15-v04-history-group-title.png)
- [v0.4.2：长目录滚动到底部时，预览弹窗仍居中在浏览器窗口](docs/screenshots/16-v042-modal-long-dir.png)
- [v0.4.4：字段明细全部 20 行，缺失值留空](docs/screenshots/17-v044-all-fields.png)

**v0.5 功能：**

- [重新规范时仍用最初文件名 + 人工修正字段 + 手动新文件名](docs/screenshots/18-v05-original-basis-correction.png)
- [人工纠错面板：TMDB ID 重新识别 + 手动编辑识别字段](docs/screenshots/19-v05-correction-panel.png)
- [改名记录：多次重新规范只保留最初→最新的一条记录](docs/screenshots/20-v05-history-replaced.png)
- [外部改名后重新规范提示路径不存在](docs/screenshots/21-v05-external-missing.png)
- [v0.5.4：人工纠错补全剪辑版本/平台/来源/REMUX/发布修订/制作组](docs/screenshots/22-v054-provenance-fields.png)

**v0.6 电视剧批次：**

- [批次基准面板：TMDB ID、剧集组/季与共享原文件名信息](docs/screenshots/23-v06-batch-panel.png)
- [应用庆余年特别版：S01EXX → S00EXX，来源标为批次基准](docs/screenshots/24-v06-batch-group-mapped.png)
- [跨季制作组不同：继续统一应用或改为分批规范](docs/screenshots/25-v06-cross-season-confirm.png)

**v0.7 文件管理复刻：**

- [文件管理（深色主题）：面包屑、工具条、表头排序、文件夹/文件图标与行菜单](docs/screenshots/26-v07-filemanager-dark.png)
- [文件管理（浅色主题）](docs/screenshots/27-v07-filemanager-light.png)
- [目录树懒加载侧栏：当前路径自动展开并高亮](docs/screenshots/28-v07-directory-tree.png)
- [行右侧三点菜单只保留「规范命名」](docs/screenshots/29-v07-row-menu.png)
- [选择模式：文件夹可勾选/全选，选中后规范命名递归展开](docs/screenshots/30-v07-select-folders.png)
- [选择模式：媒体文件 Shift 连续多选与通配符过滤](docs/screenshots/31-v07-select-media-range.png)

**v0.8 精简预览与文件夹改名：**

- [电影文件夹规范命名：隐藏电视剧套用，只显示文件夹新名 + 内部文件](docs/screenshots/32-v08-movie-folder-panel.png)
- [电视剧文件夹规范命名：紧凑电视剧套用，文件夹与剧集一起预览](docs/screenshots/33-v08-tv-folder-panel.png)
- [文件夹与剧集全部改名完成：按集确认差异后子项位于新文件夹](docs/screenshots/34-v08-tv-folder-renamed.png)

**v0.9 文件夹名对齐文件名：**

- [电影文件夹名 = 规范文件名去掉扩展名](docs/screenshots/35-v09-movie-folder-name.png)
- [电视剧单季文件夹：保留 S01](docs/screenshots/36-v09-tv-single-season-folder.png)
- [电视剧跨季文件夹：去掉季号](docs/screenshots/37-v09-tv-cross-season-folder.png)
- [多部电影合集：保留原名并标记合集目录](docs/screenshots/38-v09-movie-collection.png)

**v0.3 功能：**

- [任务进度条](docs/screenshots/09-job-progress.png)
- [五列字段 + 音轨/字幕 + 分页紧凑列表](docs/screenshots/10-dir-detail.png)
- [291 个文件的目录分页](docs/screenshots/11-large-dir-291.png)

## 安装（V3）

1. 新建一个 GitHub 仓库，把本仓库内容放到默认分支根目录（`package.v3.json` 与 `plugins.v3/` 必须在根目录）。
2. 在 MoviePilot 的插件市场设置里把该仓库地址追加到插件市场源（多个地址用英文逗号分隔，不要覆盖官方地址）。
3. 刷新插件市场，搜索「视频规范命名」安装；
4. 启用并保存即可。无需设置根目录白名单；默认从 `/mnt/user/media` 开始浏览，可在页面路径栏输入 MoviePilot 容器可达的任意绝对路径。

本地开发：把仓库放到 MoviePilot 容器可读的本地路径，设置 `PLUGIN_LOCAL_REPO_PATHS`，可选 `PLUGIN_AUTO_RELOAD=true`。

## 文档

- [规格说明](docs/SPEC.md)
- [验证报告与截图](docs/TEST_REPORT.md)
- 调研：[V3 后端契约](docs/research/v3-backend.md)、[V3 前端契约](docs/research/v3-frontend.md)

## 开发状态

- [x] M0 规格与环境确认
- [x] M1 V3 脚手架 / 可视化空壳
- [x] M2 识别预览
- [x] M3 ffprobe + 原文件名解析
- [x] M4 命名生成器与预览
- [x] M5 确认改名 + 回滚
- [x] M6 目录级综合识别
- [x] M7 最终面板与发布

## 目录

```text
plugins.v3/videonormalizer/   # 插件后端：__init__.py + naming.py/probe.py/provenance.py + dist/assets
frontend.v3/videonormalizer/  # Vue 联邦前端源码（Page/Config/AppPage/VideoNormalizerPanel）
tests/v3/videonormalizer/     # 235 个测试
docs/                         # SPEC、API_CONTRACT、调研、TEST_REPORT、screenshots/
package.v3.json               # V3 插件市场索引（version=1.1.1）
```
