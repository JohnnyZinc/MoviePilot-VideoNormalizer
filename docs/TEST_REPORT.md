# VideoNormalizer 验证报告

日期：2026-12-24/25 · 宿主：MoviePilot v3.3.8（真实容器 `moviepilot`）· 插件：`VideoNormalizer` v0.9.0（01–08 为 v0.2.0 基线，09–11 为 v0.3.2，12–15 为 v0.4.1，16 为 v0.4.2；v0.4.3–v0.9 见文末）
仓库：https://github.com/JohnnyZinc/MoviePilot-VideoNormalizer

## 安装与注册

- 本地插件仓库挂在 `/config/plugin-src`（`PLUGIN_LOCAL_REPO_PATHS=/config/plugin-src`）。
- 插件市场条目：`installed=true`, `state=true`, `runtime_status=active`, `has_page=true`, `plugin_version=0.2.0`。
- `GET /api/v1/plugin/remotes?token=moviepilot` 返回
  `{"id":"VideoNormalizer","url":"/plugin/file/videonormalizer/dist/assets/remoteEntry.js?v=0.2.0","version":"0.2.0"}`。
- 左侧导航出现「视频规范命名」入口，路由 `#/plugin-app/VideoNormalizer/main`。

## 真实页面验证（无命令行）

| 场景 | 结果 | 截图 |
|---|---|---|
| 面板首屏 | 已启用、根目录 2 个、路径输入、目录浏览、规范格式提示 | `screenshots/01-panel.png` |
| 单文件预览：宝贝计划(2006) | `宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm` → `寶貝計劃.Rob-B-Hood.2006.1080p.BluRay.H265.10bit.24fps.AC3.5.1.3Audio-CMCT.strm`；字段 13 个，值+来源表；ffprobe 3 音轨；来源 BluRay/制作组 CMCT | `screenshots/02-preview-file.png` |
| 准备改名 | 预览状态 `可改名`，有「确认改名」按钮 | `screenshots/03-preview-ready.png` |
| 确认改名 | 页面提示「已改名」；磁盘旧路径消失，新路径存在；历史出现记录 | `screenshots/04-after-rename.png` |
| 回滚 | 页面提示「已回滚」；磁盘恢复旧文件名；历史状态 `已回滚` + 回滚时间 | `screenshots/05-rollback.png` |
| 目录级综合识别 | `孤独摇滚！(2022)/Season 1`：目录识别 `孤独摇滚！ · (2022) · 电视剧 · TMDB 119100`；12 个 `.strm` 全部 `可改名`；新名 `孤独摇滚.ぼっち・ざ・ろっく.2022.S01E01.1080p.BDRip.H265.FLAC-NoGroup.strm` | `screenshots/06-directory-preview.png` |
| 候选选择 | 故意命名 `zzzz_unknown_file.strm` 的副本：`未识别` → 「搜候选」→ 查询「宝贝计划」→ 8 个候选 → 点「用此候选重试」→ 成功识别并生成 `寶貝計劃.Rob-B-Hood.2006.1080p.H265.10bit.24fps.AC3.5.1.3Audio-NoGroup.strm` | `screenshots/07-candidates.png`、`screenshots/08-candidate-result.png` |

## 自动化测试

- 纯核心模块 `test_naming.py` + `test_probe.py` + `test_provenance.py`：**204 passed**。
- `python -m py_compile` 通过（`__init__.py`/`naming.py`/`probe.py`/`provenance.py`）。
- 真实 `ffprobe`（8.1.1）走的 `.strm` URL 可正常解析；`宝贝计划` 探测耗时约 2.6s。
- 真实 API：`/preview`、`/rename`、`/history`、`/rollback`、`/candidates` 均成功；
  `/rename` 的 preview token 只能使用一次，已被测试覆盖。

## 测试清理（重要）

- 隔离测试目录 `/mnt/user/media/_videonormalizer_test` 是临时创建的，v0.2 验收后已删除。v0.3 部署/测试时实机
  `allowed_roots` 为 `["/mnt/user/media"]`；本轮的 v0.3 测试结束后会删除新的临时目录与测试历史。
- 注意：测试时把样例复制进 `pending_scrape` 曾被 MoviePilot 的目录监控自动整理，生成了一个
  `影视库/电影/华语电影/寶貝計劃.Rob-B-Hood.2006` 目录；已立刻删除，并删除了对应的整理历史记录（id 14129），
  原媒体库文件未改。**不要把实验文件放到 `pending_scrape`，它不是安全的暂存目录。**

## 手工复现入口

1. MoviePilot → 左侧「视频规范命名」→ `#/plugin-app/VideoNormalizer/main`。
2. 输入 `/mnt/user/media/影视库/电影/华语电影/宝贝计划(2006)/宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm` → 预览。
3. （可选）用 `/mnt/user/media/_videonormalizer_test` 之类的隔离目录复制样例做确认改名；测试后删除隔离目录。

## v0.3.2 迭代验证

### 1. 字幕与五列字段（真实页面）

- 目录 `孤独摇滚！(2022)/Season 1`（12 个 `.strm`）在页面上点「预览」后进入后台任务：12 项在约 **5–7 秒**内完成，
  每项 `probe.ok=true`、`probe.source=strm`，并对每一项真实执行了 ffprobe。
- 展开第 1 项 `孤独摇滚！-S01E01-1080p-BDRIP-x265-FLAC.strm`：
  - 五列表示例：视频编码 | `H265` | ffprobe | `H265` | `x265`；分辨率 | `1080p` | ffprobe | `1080p` | `1080p`；
    音轨数 | `AC3 3Audio`（电影样例） | ffprobe | `3Audio` | `3Audio`；来源 | `BDRip` | 原文件名 | 空 | `BDRip`。
  - 流信息：**音轨 1 条**（FLAC · 2.0 · jpn · 默认）；**字幕 2 条**（ASS · chi · `[KitaujiSub]CHS` 默认、ASS · chi · `[KitaujiSub]CHT` 默认）。
  - 单独的 ffprobe 摘要块与 provenance 块已移除，原文件名推断值与 ffprobe 值并入同一张表。
  - 截图：`screenshots/09-job-progress.png`（进度条 0/12）、`screenshots/10-dir-detail.png`（五列表 + 音轨 + 字幕 + 12 行分页紧凑列表）。
- 单文件 `宝贝计划(2006)...strm`：五列显示 ffprobe 3 条音轨、字幕 3 条 ASS（国配简体/粤配繁体/导评简体）。
  `确认改名` → 磁盘改名成功；`回滚` → 磁盘恢复旧名（v0.3.2 真机复核）。

### 2. 大目录 291 项的真实后台任务

目录 `龙珠Z(1989)/Season 1`（291 个 `.strm`）：

- `POST /preview` 立即返回 `state=running, total=291`；后台最多 4 并发逐项调用 ffprobe。
- 轮询进度实测：21s=62/291、42s=129/291、63s=196/291、84s=266/291、**93.2s=291/291 done**。
- 最终 `summary={"total":291,"ready":291,"unrecognized":0,"error":0,"same":0,"warning_count":0}`；
  每项 `probe.ok=true`，首项 `audio_count=1, subtitle_count=0`，`video_format=480p` 来自实际 ffprobe（原文件名写的是 720p）。
- 同一流程在浏览器页面验证过：运行中显示进度条且每完成一个文件就逐步出现，完成后显示
  `第 1 / 15 页 · 匹配 291 项，共 291 项`，一页只渲染 20 条摘要；支持搜索、状态筛选与单条展开。
  点击「下一页」后为 `第 2 / 15 页`，首行 `#21`，仍只渲染 20 个 `<details>`；截图 `screenshots/11-large-dir-291.png`。

### 3. 自动化测试

- 原有 `test_naming.py` + `test_probe.py` + `test_provenance.py`：204 passed。
- 新增 `test_subtitles.py`：内嵌字幕流编码/语言/标题/default/forced/SDH 与无字幕情形；合共 **207 passed**。
- `python -m py_compile` 通过。

### 4. 本轮测试清理

- 临时目录 `/mnt/user/media/_videonormalizer_test` 已删除；临时测试账号 `vn_ui_verifier` 已删除；
- 插件测试历史经 reset 后重新应用了原配置 `enabled=true, allowed_roots=["/mnt/user/media"]`；
- 未改动正式影视库文件。

## v0.3.3 回归修复验证

### 1. 1440x1080 分辨率误判为 720p

- 根因：`_height_to_video_format` 原先只要宽度 `>=1280` 就直接返回 `720p`，把 1440x1080（4:3 全高 1080p）错分到 720p 档。
- 修复：同时按宽度档（处理 3840x1600 这类宽银幕母版）与高度档（按实际纵向像素）映射，取两者中更高的一档；
  1440x1080 → `1080p`；3840x1600 → `2160p`；1920x800 → `1080p`。
- 在真实 MoviePilot 中预览 `[SBSUB][CONAN][100][WEBRIP][1080P][HEVC_AAC][CHS_CHT_JP][PGS](2CE4FF48).mkv`：
  ffprobe 返回 `width=1440, height=1080`，`video_format` 现为 **1080p**。

### 2. 原文件名有制作组却输出 NoGroup

- 根因：`provenance` 解析器针对 `-GROUP` 等结构，未识别该方括号命名；宿主 `MetaInfoPath` 的 `resource_team` 已解析出
  `银色子弹字幕组`，但最终命名只采用了 `provenance.release_group`，为空就退化为 `NoGroup`。
- 修复：`provenance` 的 `release_group / resource_type / web_source` 为空时，用 `MetaInfoPath` 的 `resource_team /
  resource_type / web_source` 补位；不再出现“原文件名推断列有制作组、最终名却写 NoGroup”的矛盾。
- 修复后真实预览结果：
  `名侦探柯南.名探偵コナン.1996.S01E100.1080p.WEBRip.H265.10bit.24fps.AAC.2.0-银色子弹字幕组.mkv`
  （制作组来源 `原文件名`，warnings 为空；本次只调用预览 API，未重命名该真实文件）。

### 3. 自动化测试

- `test_probe.py` 新增 1440x1080、1920x800、1366x768 的分辨率映射用例；
- 全套纯函数测试 **210 passed**；`python -m py_compile` 通过；
- 实机插件 `VideoNormalizer` v0.3.3 `state=true, runtime_status=active`。

## v0.4 界面重构验证（当前版本 v0.4.1）

### 1. 根目录白名单已移除

- `GET /config` 只返回 `{"enabled":true,"start_path":"/mnt/user/media"}`，不再有 `allowed_roots`；`/roots` 路由已移除。
- 直接浏览旧白名单之外的 `/tmp`：`GET /browse?path=/tmp` → `success=true`，能列出 `.X11-unix` 等条目并返回 `mtime`；
  `GET /browse`（省略 path）从 `/mnt/user/media` 开始，列出 9 项。
- 实机插件 `VideoNormalizer` v0.4.1 `state=true, runtime_status=active, has_page=true`。

### 2. 两个标签页 / 文件管理式改名

- 「文件重命名」：面包屑 `根目录 › mnt › user › media › _vn_ui_case`、可编辑路径栏、全选/清空按钮、目录列表
  列为「文件名 / 大小 / 修改时间 / 操作」；两行测试文件均显示 `94 B` 与修改时间；目录行点击进入，文件名点击弹预览。
- 用 `POST /preview_selected` 对 2 个选中文件建立 `mode=selection` 后台任务，返回 `total=2`，完成后 2/2 ready，
  每个文件真实 ffprobe；弹窗「规范命名预览」显示「多选 / 已选择 2 个文件」、两条摘要、分页与「确认改名全部（2）」。
- 展开第一条显示五列字段明细（与 v0.3 一致：主标题/年份/分辨率/编码/位深/帧率/音轨/字幕等）和流信息（内嵌字幕 2 条 ASS）。
- 点「确认改名全部（2）」后，界面显示「已改名 2」；磁盘上两个文件都变为规范名；关闭弹窗后列表自动刷新展示新文件名。
- 点击单个媒体文件名 → 弹窗 `mode=file / 单文件`，显示详情、五列字段、音轨 3 条、字幕 3 条 ASS；未改变真实媒体库文件。
- 截图：`screenshots/12-v04-rename-files.png`、`screenshots/13-v04-preview-modal.png`。

### 3. 媒体整理式改名记录

- 点「改名记录」标签 → `/history` 不分页拉取全部（实测 2 条全部返回，无 limit 截断；后端 `_save_history` 也已移除 200 条上限）。
- 界面显示「共 2 条记录 · 1 页」；每条卡片展示作品名、类型/年份、状态「已完成」、**修改前路径 / 修改后路径**、`94 B`、`2026-12-24 16:30:34` 与「回滚」。
- 分组下拉：默认「按日期」一组（`2026-12-24`）；切换「按作品」后分成 `宝贝计划 (2006)` 与 `孤独摇滚！ (2022)` 两组，可折叠。
- 截图：`screenshots/14-v04-history.png`（按日期）、`screenshots/15-v04-history-group-title.png`（按作品）。
- 记录页点「回滚」→ 状态变「已回滚」并出现回滚时间，磁盘恢复旧文件名；切回「文件重命名」标签后当前目录列表刷新为回滚后的文件名
  （v0.4.1 修复了跨标签列表不刷新的问题，已实测）。

### 4. 自动化测试与清理

- `test_naming.py + test_probe.py + test_provenance.py + test_subtitles.py`：**210 passed**；`python -m py_compile` 通过。
- 本轮测试临时目录 `/mnt/user/media/_vn_ui_case` 已删除；临时账号 `vn_ui_verifier` 已删除；
  插件 reset 后恢复 `enabled=true`（此时配置只有 enabled，无 allowed_roots），测试历史为空；正式影视库文件未改动。

## v0.4.2 弹窗相对窗口居中修复

- 问题：`.vn-modal-mask` 原先用 `position: fixed`，但仍位于会滚动/做过渡的页面祖先内部，fixed 被该祖先的 transform/containing block 影响，弹窗相对整张长页面居中；页面滚到下方时用户要再往下翻才看见。
- 修复：把预览弹窗 `Teleport` 到 `.v-application` 根（保留 Vuetify 主题变量），`position:fixed; inset:0` 相对浏览器视口居中；打开时锁定 `body` 滚动，关闭/卸载时恢复。弹窗内部样式与紫/蓝主题变量随 Teleport 重新声明。
- 真机验证：进入《龙珠Z》目录（页面共 625 行，其中 291 个媒体文件），把页面滚到最底 `scrollY=24824` 后点击最后一个文件打开弹窗：
  `modalTop=29, modalBottom=691, modalCenter=360, viewportCenter=360, fullyVisible=true`；
  `maskPosition=fixed`, mask 的父节点为 `.v-application`，`scrollY` 保持在 24824 且 `bodyOverflow=hidden`。
- 截图：`screenshots/16-v042-modal-long-dir.png`；插件 v0.4.2 `state=true, runtime_status=active`，临时测试账号已清理，历史为空。

## v0.4.3 电影季集误显示修复 / TMDB 链接

### 1. 电影不应出现 SxxEyy

- 现象：`瘦身十律` 被 TMDB 识别为**电影**（TMDB 226145），但 `MetaInfoPath` 从文件名
  `...2009.S01E01.1080p.WEB-DL.AVC.AAC-QHstudIo.mp4` 解析出 `season_episode=S01 E01`；旧 `_recognized_dict` 未看最终类型就带入
  `season / episode / season_episode`，导致 `fields` 出现「季集 S01E01」，新文件名也被插入 `.S01E01.`。
- 修复：
  - 后端 `_recognized_dict` 先计算最终类型；`type == 电影` 时清空 `season / episode / season_episode`，UI 识别行不再显示季集，命名输入也不带季集。
  - `naming._is_movie_media` 作为第二道保护：电影永不生成季集段，也不产生“季或集号不完整”的 warning；电视剧分支保持不变。
- 用同一真实文件 + 候选锁定 TMDB 226145 预览：`recognized.type=电影, season_episode=''`；
  新名为 `瘦身十律.10.Things.You.Need.to.Know.About.Losing.Weight.2009.1080p.WEB-DL.H264.8bit.25fps.AAC.2.0-QHstudIo.mp4`
  （无 S01E01），`fields` 键中无 `episode`，`warnings=[]`。
- 新增 `test_movie_ignores_season_episode_parsed_from_filename`（同时断言电视剧仍保留 S01E01）；
  全套测试 **211 passed**，`python -m py_compile` 通过。

### 2. TMDB 链接

- 预览弹窗里识别成功的每一项，以及目录级识别结果，都会显示「在 TMDB 查看 ↗」链接；
  `tmdbUrl()` 根据 `recognized.type` 生成 `/movie/{tmdb_id}` 或 `/tv/{tmdb_id}`，带 `?language=zh-CN`。
- 真机点击 `宝贝计划` 单文件预览：页面上 anchor 为
  `text="在 TMDB 查看 ↗"`, `href="https://www.themoviedb.org/movie/25676?language=zh-CN"`,
  `target="_blank"`, `rel="noopener noreferrer"`；电影 `fields` 无「季集」。
- 部署后插件 v0.4.3 `state=true, runtime_status=active`；临时验证账号已删除、历史为空、未改动真实媒体文件。

## v0.4.4 字段明细始终显示全部字段

- 需求：字段明细不再因为没值就隐藏整行；所有标准字段都显示，没有值/未进入最终文件名时对应单元格留空。
- 后端：`naming.STANDARD_FIELDS` 定义固定 20 个字段与顺序；`_complete_fields()` 在 `_compose` 末尾补全缺失行，未出现的字段为
  `{"value":"", "source":""}`。`build_filename` 的命名段不受影响；`build_fields` / `build_preview` 现在都返回完整 20 行。
  后端候选比较仍可为空值行填入 `probe_value` / `filename_value`。
- UI：`showValue()` 与来源列对空字符串输出空白（不再显示 `—`）；表格直接渲染后端完整字段。
- 接口实测（真实《宝贝计划》）：`fields=20`；`剪辑版本 / 季集 / 平台 / REMUX / 平台 / Atmos / 发布修订` 等行的 `value` 与 `source` 均为空；
  `HDR 特效` 最终值为空但 `probe_value=SDR` 仍显示；其余字段值、来源、候选列保持原样。
- 浏览器实测：打开该电影预览，`table.vn-field-table-five tbody tr` 为 **20 行**；空行所有单元格 `textContent` 为空字符串。
  截图 `screenshots/17-v044-all-fields.png`。
- 测试更新：固定键测试断言 `STANDARD_FIELDS`；`video_bit` 已含在 codec 时仍保留行且 value/source 为空；电影 `episode` 行保留但为空；全套 **211 passed**。
- 部署后插件 v0.4.4 `state=true, runtime_status=active`；临时验证账号已删除、历史为空、真实媒体文件未改动。

## v0.5 最初文件名基准 + 人工纠错（当前版本 v0.5.2）

### 1. 规则落地

- `_preview_one` 对插件改过名的当前文件（内部记录 `lineage`）使用最初 `origin_path / origin_name` 做：
  `provenance.parse_provenance`、`MediaChain.async_recognize_by_path`/`MetaInfoPath`、原文件名推断列与 `naming.build_preview(original_filename=origin_name)`；
  当前物理 `path` 只用于存在性、ffprobe 和实际 rename。界面不出现“谱系”术语，只显示「最初文件名：A」。
- 记录更新语义：首次插件改名 A→B 新建一条记录；同一文件再次规范时（例如 B→C）**更新原记录**为 A→C，原 `id` 不变、`lineage_step=1`、不新增也不保留 B 的记录。
- 外部改名不关联：插件只跟踪自己改名后的最新 `new_path`；外部 C→D 不写记录；旧记录 A→C 指向 C 不存在时提示
  「路径不存在（可能已被外部移动、删除或重命名）」；D 按全新文件处理（`origin_is_current=true, lineage_id=null`）。
- 人工纠错：`/preview` 增加 `candidate`、`overrides`、`reset_correction`；字段来源标「手动修正」；确认改名后保存到该文件，下次无参预览自动沿用；可清除恢复自动。
  `/rename` 增加可选 `new_name`（手动改名，必须保留扩展名），后端校验同目录/不覆盖/不穿越。
- 记录页新增「重新规范」按钮：找到该文件最新记录路径，切到改名页打开预览；使用最初文件名基准与已保存修正。

### 2. 真实 API 顺序验证（临时目录复制真实 STRM，未碰正式影视库）

1. 预览最初 A：`status=ready, origin_is_current=true, lineage_id=""`。
2. 手动 `new_name` 把 A 改成故意错误的 `错误中间名.strm`：`updated=false`；历史 `total=1`，record id `573b682e…`，origin=A，new=错误中间名。
3. 重新预览错误名 B：`old_name=错误中间名.strm`，`origin_name=A`，`origin_is_current=false`，使用 A 识别出正确的规范名 Bcanonical；`main_title.filename_value=宝贝计划`（来自最初 A）。
4. 确认改名为规范 Bcanonical：`updated=true`，record id 仍 `573b682e…`，历史 `total=1`，记录变为 origin=A → 规范 Bcanonical；磁盘仅该文件。
5. 再次预览规范名：`status=same`，`origin_name=A`，仍签发 token（支持手动改名）。
6. 手动字段覆盖 `title/original_title=宝贝计划手动版`、`en_title=Manual Cut`、`original_language=zh`、`year=2007`、`type=电影`：
   先得到 `宝贝计划手动版.Manual.Cut.2007…`；`main_title/second_title/year.source=手动修正`，旧候选 `filename_value` 保留为最初 A 的宝贝计划/2006。
   改名后 `updated=true`、同 id；history 仍 `total=1`，A→手动规范名。
7. 对改名后的文件无参再次预览：自动沿用已保存 `applied_overrides`（`correction_touched=false`），识别标题/年份仍为手动值，`status=same`。
8. `reset_correction:true`：忽略保存修正，重新按最初 A 自动识别（标题宝贝计划/2006）并给出规范新名；改名后同 id 更新回 A→规范名，保存修正被清除。
9. TMDB ID：真实 `[瘦身十律]...S01E01...mp4` 以 `candidate={themoviedb,226145,电影}, overrides:{}` 预览，`status=ready`，
   `recognized.title=瘦身十律, tmdb_id=226145, type=电影`，新名无 S01E01，`applied_candidate` 记录正确。
10. 外部改名：把插件最终输出 C 用 SSH `mv` 成 `外部改名D.strm`；再按旧记录路径 C 预览，返回 `success=false` 和外部移动/删除/重命名提示；
    对 D 预览得到 `origin_is_current=true, lineage_id="", origin_name=D`（全新文件）；旧 history 仍为 A→C 未改。
11. TMDB 候选持久化与回滚：用 `candidate=25676/电影` 预览 A → 改名 Bcanonical → 无参预览 Bcanonical 自动沿用该 candidate（`correction_touched=false`）；
    调 `/rollback` 成功 `status=undone`，文件回到 A；再预览 A：`origin_is_current=true, lineage_id="", applied_candidate=null`（关联与修正已随回滚清除）。

### 3. 真机浏览器验证（临时全权账号，仅测临时目录）

- 文件预览弹窗新增「人工纠错」按钮、可编辑新文件名输入框；用该 UI 把 A 手动改成错误 B：确认按钮可用，成功后显示已改名、关闭后目录自动刷新为错误 B。
- 重新点错误 B：弹窗显示「最初文件名」条与 A；默认新名已按 A 重新生成为正确规范名；打开人工纠错面板，TMDB ID 自动回填 25676。
- 点「按 TMDB ID 重新识别」：出现 `TMDB 人工指定` 标签、TMDB 链接正确。修改字段并点「应用字段并重算」：新名为 `宝贝计划手动版.Manual.Cut.2007…`，
  出现 `字段已手动修正` 标签，主标题/第二标题/年份来源均为「手动修正」。
- 点确认改名后切到「改名记录」：**页面只有 1 条记录**，id 未变，规范前是 A，规范后是最终手动规范名；页面完全不包含中间错误名 `错误中间名B`。
- 记录卡片有「重新规范」与「回滚」按钮；点「重新规范」自动切回文件重命名页并打开当前最终路径的预览，仍显示最初文件名 A，人工修正标签/字段值仍在（已随文件保存）。
- 再次用 SSH 外部改名最终 C→D，再点记录「重新规范」：改名页预览弹窗显示
  「路径不存在（可能已被外部移动、删除或重命名）：…/C」，不会自动找回或改记录。
- 截图：`screenshots/18-v05-original-basis-correction.png`、`19-v05-correction-panel.png`、`20-v05-history-replaced.png`、`21-v05-external-missing.png`。
- 期间修复：人工纠错表单输入框被旧 `.vn-input { flex: 1 1 320px }` 在纵向布局下拉伸（v0.5.1 固定高度/禁止 flex 拉伸）；
  从记录页重新规范时同步刷新文件列表（v0.5.2）。

### 4. 自动化、部署与清理

- `test_naming.py + test_probe.py + test_provenance.py + test_subtitles.py + test_corrections.py`：**216 passed**；`python -m py_compile` 通过；Vue 联邦前端 `npm run build` 通过。`test_corrections.py` 用最小 MoviePilot 桩测试 candidate 规整、字段覆盖/电影清季集、TV 季集重算与来源标记。
- 部署 v0.5.2：MoviePilot `state=true, runtime_status=active, plugin_version=0.5.2`；remotes URL `?v=0.5.2`。
- 测试临时目录 `/mnt/user/media/_vn_ui_fixcase` 已删除；临时账号 `vn_ui_verifier` 已删除；插件 reset 后恢复 `enabled=true`；
  当前 `/history` items=[] total=0；MoviePilot 用户列表只剩 Johnny；真实影视库未改动。

## v0.5.3 / v0.5.4 人工纠错补全原文件名推断字段

### 1. 可编辑字段

- 识别字段（已有）：`title / original_title / en_title / original_language / year / type / season / episode` + TMDB ID 重新识别。
- 原文件名推断字段（v0.5.3 新增，全部人工可改）：
  - 剪辑版本 `edition`
  - 平台 `web_source`（API 兼容别名 `platform`）
  - 来源 `resource_type`（API 兼容别名 `source`）
  - REMUX `remux`（布尔；UI 为勾选框）
  - 发布修订 `revision`
  - 制作组 `release_group`
- ffprobe 技术参数保持只读：分辨率、视频编码、位深、HDR 特效、帧率、音频编码、声道、Atmos、音轨数。
- 人工字段 `source` 显示「手动修正」；清空字段也作为有效修正（制作组清空回退 `NoGroup`）。
- UI 提交时只发送实际改动的字段，并保留该文件之前已保存的人工字段覆盖，避免改一个字段把旧覆盖丢掉。

### 2. API 实测（真实《宝贝计划》副本）

- 仅传原文件名覆盖 `edition=Director's Cut, web_source=NF, resource_type=WEB-DL, remux=true, revision=PROPER, release_group=MYGROUP`：
  新名 `寶貝計劃.Rob-B-Hood.2006.Director's.Cut.1080p.NF.WEB-DL.REMUX.H265.10bit.24fps.AC3.5.1.3Audio.PROPER-MYGROUP.strm`；
  6 个字段 `value` 正确、`source=手动修正`；`resolution/video_codec/fps` 仍为 `source=ffprobe`。
- 修改前原文件名真实候选仍保留：`source.filename_value=BluRay`、`release_group.filename_value=CMCT`（不会显示成人工的 WEB-DL/MYGROUP）；v0.5.4 修复前会误显示人工值，现已修复。
- 改名确认后 `history total=1`；对改名结果无参再预览自动沿用 6 个覆盖（`correction_touched=false`），新名/字段值一致，候选列仍是原始值。

### 3. 浏览器实测（临时账号，临时目录）

- 打开已保存 provenance 覆盖的文件 → 人工纠错面板出现 6 个新控件（剪辑版本、平台 web_source、来源 resource_type、发布修订、制作组、REMUX checkbox）；
  回填值 `Director's Cut / NF / WEB-DL / PROPER / MYGROUP / 已勾选`。
- 在 UI 改为 `Extended / DSNP / REPACK / NEWGROUP` 并取消 REMUX，点「应用字段并重算」：
  新名变为 `寶貝計劃.Rob-B-Hood.2006.Extended.1080p.DSNP.WEB-DL.H265.10bit.24fps.AC3.5.1.3Audio.REPACK-NEWGROUP.strm`（REMUX 段消失）；
  字段明细 6 行来源均「手动修正」，`filename_value` 仍保留 `BluRay / CMCT` 等真实旧候选；点确认改名成功。
- 截图：`screenshots/22-v054-provenance-fields.png`。

### 4. 自动化、部署与清理

- 新增 `test_corrections.py` 的 provenance 覆盖测试：`platform/source` 别名、`remux` 是/否解析、清空、来源标记、候选列使用 raw provenance；
  全套 **218 passed**，`py_compile` 通过，Vue 联邦前端 build 通过。
- v0.5.4 已部署：MoviePilot `state=true, runtime_status=active, plugin_version=0.5.4`，remotes URL `?v=0.5.4`。
- 临时目录 `/mnt/user/media/_vn_ui_fixcase` 已删除、临时账号已删除、插件 reset 并恢复 `enabled=true`、`/history` 为空；真实影视库未改动。

## v0.6 电视剧批次基准模式（当前版本 v0.6.1）

### 1. 新增能力

- 多选 / 递归目录任务完成后提供 `batch_analysis` 与「电视剧批次基准」面板：
  - 选择基准集，TMDB 电视剧 ID → `/tv_options` 读取季列表、剧集组列表；选择剧集组后读取组内季、集数、默认输出季；
  - 输出季号可覆盖（例如资源 S01EXX 但实际是 TMDB 特别篇 S00EXX）；无剧集组时按输出季 + 原集号；有剧集组时按 TMDB 组内 `order`
    合并同逻辑集并从 1 重新编号后映射目标集号；
  - 批次共享原文件名信息 `edition / web_source / resource_type / remux / release_group`，字段来源标「批次基准」；
  - `revision` 不共享、保留每集原值；ffprobe 每集仍真实探测不复制；两者与基准集不同时列入 `batch_differences`、标记 `needs_review`，
    前端汇总「需确认差异」、该筛选分类，并从「确认一致项」批量按钮中排除（单集「确认改名」仍可用）；
  - 跨季/批内 `release_group` 不同时 `batch_analysis.group_conflict=true`，警告列明各季制作组；首次 `/batch_apply` 返回
    `requires_confirmation=true` 不改 items，用户选择「继续统一应用基准」或「取消，改为分批规范」。
- `/batch_apply` 用任务初始快照重算，不重跑 ffprobe；旧 preview token 作废并签发新 token。批次人工共享字段/所选 TV ID/目标季集
  写入每一项的 `applied_candidate/applied_overrides` 与谱系修正，确认改名后逐集保存，后续预览仍沿用。
- 纯函数模块 `batch.py`（`source_episode / group_episode_map / select_group_season / default_output_season / map_episode_to_group /
  analyze_batch / probe_signature / diff_batch_item`）与 `test_batch.py` 固定季集映射、合并规则、冲突分析和差异判定。

### 2. 真实 TMDB / API 实测

- `/tv_options {tmdb_id:95842}`：`《庆余年》2019`，4 季（S0 特别篇 25、S1 46、S2 36、S3 1），1 个剧集组
  `庆余年 特别版` id `68847d7b65f0807e59d9abe7`（61 集 / 2 季）。
- 带该组 ID：组内季 order=1「第一季 特别版」25 集，`default_season=0`；order=2「第二季」36 集，`default_season=2`。
- 临时目录 `/mnt/user/media/_vn_batch_case` 两集 `庆余年.S01E01.strm` / `S01E02.strm`：
  `/preview_selected` 后 `/batch_apply` 传 `tmdb_id=95842, season=0, episode_group_id=68847…, group_season=1`，
  共享 `edition=Director's Cut, web_source=NF, resource_type=WEB-DL, release_group=BATCHGROUP`。
  两项 ready，新名为
  `庆余年.Joy.of.Life.2019.Director's.Cut.S00E01.1080p.NF.WEB-DL.H265.10bit.24fps.AC3.5.1.3Audio-BATCHGROUP.strm`
  与 `…S00E02…strm`；识别 `title=庆余年, original_language=zh, year=2019, type=电视剧, tmdb_id=95842`；
  `edition/platform/source/release_group` 来源均「批次基准」，`video_codec/bit/fps/audio` 来源仍 `ffprobe`；
  `filename_value` 保留各自原文件名的真实旧候选（如制作组为空、视频编码 `x265 10bit`）。
- 浏览器同款流程：选择两个文件 → 批次面板 → 输入 95842 加载 → 剧集组下拉出现「庆余年 特别版（61 集 / 2 季）」→ 选择组后
  自动选中组内第 1 季且「输出季号」默认 0 → 填写共享字段 →「应用到全部 2 集」→ 页面出现 `批次基准已应用` 与 `S01E01 → S00E01` /
  `S01E02 → S00E02`，字段列显示批次基准；点「确认改名全部（2）」后磁盘确为两个 S00 文件，历史写入 2 条独立记录。
  对改名后文件无参 `/preview`：`status=same`，沿用 95842 候选、共享 provenance、season0/episode1 映射（`correction_touched=false`）。
- 截图：`screenshots/23-v06-batch-panel.png`、`24-v06-batch-group-mapped.png`。

### 3. 跨季制作组冲突与差异确认实测

- 临时目录 `/mnt/user/media/_vn_batch_conflict`：
  `庆余年.S01E01.1080p.WEB-DL.H265-AAA.strm`（S1，组 AAA，无 revision）与
  `庆余年.S02E01.1080p.WEB-DL.H265.PROPER-BBB.strm`（S2，组 BBB，revision PROPER）。
- `/preview_selected` 返回 `batch_analysis`: `season_count=2, group_conflict=true, cross_season_group_conflict=true`，
  message `检测到跨季且制作组不同：第1季 AAA；第2季 BBB…`。
- 首次 `/batch_apply` 未带确认：`success=true, applied=false, requires_confirmation=true`，items 未变。
- 带 `confirm_cross_season=true` 再次调用：应用成功；第 1 集 ready；第 2 集保留 `revision=PROPER`（与基准集空不同），
  `needs_review=true`，`batch_differences` 列出「制作组 BBB → 基准 AAA（已按基准统一）」与「发布修订 PROPER（保留本集值）」。
- 浏览器：面板即显示跨季警告；点「应用到全部 2 集」出现确认块，按钮「继续统一应用基准」「取消，改为分批规范」；
  点取消后关闭弹窗且未改文件；重试并继续统一应用后，顶部汇总 `可改名 1 / 需确认差异 1`，筛选栏出现「需确认差异 1」，
  底部按钮为「确认一致项（1）」，第 2 集展示差异列表。v0.6.1 在用户确认并应用后隐藏已解决的未决冲突提示。
- 截图：`screenshots/25-v06-cross-season-confirm.png`。

### 4. 自动化、部署与清理

- 新增 `test_batch.py`：季集来源解析、同 order 合并/重编号、特别版组 S01→S00 映射、组内季选择、跨季冲突分析、
  `revision`/ffprobe 差异需确认而共享字段差异仅提示；`test_corrections.py` 增加批次来源标记测试。
- 全套 **224 passed**（`test_naming.py + test_probe.py + test_provenance.py + test_subtitles.py + test_corrections.py + test_batch.py`），
  `python -m py_compile` 通过，Vue 联邦前端 `npm run build` 通过。
- 部署 v0.6.1：MoviePilot `state=true, runtime_status=active, plugin_version=0.6.1`，remotes URL `?v=0.6.1`。
- 临时目录 `_vn_batch_case` / `_vn_batch_conflict` 已删除；临时账号已删除；插件 reset 并恢复 `enabled=true`，当前 `/history` 为空；真实影视库未改动。

## v0.7 文件管理界面复刻 MP（当前版本 v0.7.3）

### 1. 实现内容

- 外壳：页标题 + 标签改为「文件管理」「改名记录」；文件管理页标题右侧新增刷新图标；配置/空状态相关文案同步改为「文件管理」。
- 文件管理器按 MoviePilot `FileBrowser/FileList/FileNavigator` 结构复刻：
  - 面包屑：`本地`（存储入口，带下拉箭头/文件夹图标）+ `mdi-chevron-right` + 各路径段 + 右侧 `mdi-arrow-up-bold-outline` 返回上一级；点击「本地」展开绝对路径输入（保留任意可达路径能力）。
  - 工具条：`目录树`（描边按钮 + 树图标）、搜索（放大镜 + 通配符占位 `筛选当前目录（支持 * ? 通配符）`）、`Aa` 大小写开关、`选择/完成选择`。
  - 列表：图标 + 文件名 / 大小 / 修改时间 / 每行横向三点按钮；表头 文件名/大小/修改时间均可点击升降序，活动列显示箭头；行高 58px、分隔线、hover/active 圆角高亮、目录图标主题色。
  - 目录树：桌面打开左侧 240px 懒加载侧栏，根节点 `本地`（home 图标），节点折叠箭头/加载旋转图标；当前路径自动展开并高亮，点子目录加载并导航。
  - 首批显示 200 项，底部显示 `已显示 200 / 625 条 · 排序作用于当前目录` + 「加载更多」；再次点击变 400。
  - 行三点菜单 Teleport 到 `.v-application`，只有一个动作「规范命名」：文件夹=递归预览该目录，媒体文件=单文件预览，非媒体文件置灰；不使用识别/刮削/整理/删除等其它 MP 动作。
  - 选择模式：行首出现复选框（文件夹与媒体文件可勾，非媒体文件无复选框）；选择栏 `全选/取消全选`、`已选 N 项`、右侧「规范命名」；Shift 点击连续多选；普通模式点击文件夹名进入下一级、点击媒体文件名预览。
  - 主题：新样式使用 `--mp-fg / --mp-muted-fg / --mp-list-row-divider / --mp-list-row-hover / --app-grouped-list-active-background / --v-theme-primary` 等宿主变量；深色、浅色主题自动跟随。图标使用宿主全局注册的 Vuetify `v-icon`（MDI SVG），与 MP 实际渲染一致。
- 后端 `/preview_selected` 扩展：`paths` 可混合媒体文件与目录；目录递归收集媒体文件、忽略非媒体、合并去重、合计最多 500；空结果/超限返回中文提示。选择文件夹点规范命名生成 `mode=selection` 任务，`total` 为展开后的文件数。

### 2. 真实浏览器验收（Playwright MCP，1440×900，深/浅主题）

- 主题：深色下 `.vn-file-manager` 前景 `rgb(244,244,246)`、应用背景 `rgb(13,14,17)`、主色 `rgb(141,81,249)`；浅色前景 `rgb(24,24,27)`、背景 `rgb(242,242,247)`。两种主题下 SVG 图标均显示（首轮用 `.mdi` 字体时插件作用域不显示图标，v0.7.1 已改 `v-icon` 并复验）。
- 导航：根 `/mnt/user/media` 显示 9 个文件夹；点击「影视库」行名称后面包屑到 `本地 > mnt > user > media > 影视库`，列出 `电视剧/电影`；右侧三点菜单只显示 `规范命名`，点该菜单打开单文件预览弹窗（龙珠Z-S01E01…）显示旧名→新名及字段明细；无改动磁盘。
- 目录树：点击「目录树」打开侧栏，展开 `/` 及当前 `/mnt/user/media` 路径，当前节点 `media` active；点树节点可导航（点击根 `/media` 后路径变为 `本地 > media`）。
- 路径输入 + 大目录：点「本地」展开输入，提交 `/mnt/user/media/影视库/电视剧/日本动画/龙珠Z(1989)/Season 1`；
  行数 200、底部 `已显示 200 / 625 条 · 排序作用于当前目录`；点「加载更多」行数 400、底部 `已显示 400 / 625 条`。
- 搜索：`*s01e01*` 默认忽略大小写匹配 3 项（jpg/nfo/strm）；点 `Aa` 改为区分大小写后 0 项并显示 `没有匹配“*s01e01*”的项目`；改 `*S01E01*` 再匹配 3 项。`?` 通配符 `*S01E0?*.strm` 匹配 9 项。
- 排序：点「大小」表头首次 `aria-sort=ascending`，首行为最小 94 B 的 `.strm`；再次点击 `descending`，首行为最大 387 KB 的 `.jpg`。
- 多选（媒体）：选择模式过滤后的 9 个 `.strm` 均有复选框；点第 1 行 `已选 1 项`，Shift 点第 3 行 `已选 3 项`、3 行 active、底部「规范命名」启用；文本选中为空（v0.7.2 加 `user-select:none` 修复 Shift 蓝色选区）；点「规范命名」打开 `已选择 3 个文件` 多选预览（v0.7.2 时标签，后续统一为 `已选择 N 项`）。
- 多选（文件夹）：临时目录 `/mnt/user/media/_vn_ui_fmcase` 放 2 个 `.strm`；选择模式下 `/mnt/user/media` 的 10 行均有复选框，点临时文件夹行不进入目录（模拟 MP 勾选），`已选 1 项`；点「规范命名」打开 `已选择 1 项`、`共 2 项` 的多选预览，后端成功展开文件夹内 2 个媒体文件。文件夹行三点「规范命名」也能打开 `整目录递归 /mnt/user/media/_vn_ui_fmcase / 共 2 项`。
- 截图：`screenshots/26-v07-filemanager-dark.png`、`27-v07-filemanager-light.png`、`28-v07-directory-tree.png`、`29-v07-row-menu.png`、`30-v07-select-folders.png`、`31-v07-select-media-range.png`。

### 3. 自动化、部署与清理

- 前端 `npm run build` 通过；后端 `py_compile` 通过；原有纯函数/桩测试 **224 passed**（文件管理为 UI + `/preview_selected` 目录展开逻辑，用真机 API/浏览器验证）。
- 部署 v0.7.3：MoviePilot `state=true, runtime_status=active, plugin_version=0.7.3`，remotes URL `?v=0.7.3`。
- 临时目录 `_vn_ui_fmcase` 已删除；临时账号已删除；插件已 reset 并恢复 `enabled=true`，当前 `/history` 为空；真实影视库文件未改动。

## v0.8 精简预览与文件夹同步改名（当时版本 v0.8.2）

### 1. 实现内容

- **弹窗精简**：标题统一「规范命名」+ 路径；删除顶部重复统计、目录级识别重复行、长段说明、零值校验/筛选项；单电影不再出现搜索/分页；字段明细与人工纠错默认折叠；标签精简为识别行、TMDB 链接、差异/人工修正等必要信息。
- **按内容而非入口决定面板**：
  - `showBatchPanel` 取文件夹/目录/首项识别类型：电影（单文件或电影文件夹）隐藏电视剧套用；电视剧（单集或文件夹）显示紧凑「电视剧套用」；无法判定类型的多项任务才显示。
  - 单文件 `/preview` 也创建完成态内存 job（`job_id`），因此单集电视剧文件同样可调用 `/batch_apply`；文件夹项不进入 `_base_items`，批次只作用于媒体集。
  - 电视剧套用只保留：基准集、TMDB ID + 加载、剧集组、组内季、输出季、系列标题/年份/TMDB 行、剪辑版本/平台/来源/制作组/REMUX、应用到本批、必要差异/冲突提示。
- **文件夹同步改名**：
  - 新增 `naming.build_folder_name`：`{主标题}[.{第二标题}].{年份}`；不含季集/分辨率/制作组等发布信息。新增 `_preview_folder` 生成独立 FolderItem，`/preview` 目录 job 与 `/preview_selected` 目录项写入 `folders`。
  - `/batch_apply` 对 `folders` 同步套用 TMDB 电视剧信息与共享识别覆盖，重算规范文件夹名、签发新 token 并作废旧文件夹 token；剧集文件夹 `庆余年.S01...` → `庆余年.Joy.of.Life.2019`。
  - `/rename` 支持 `is_folder=true` 的 token：同父目录改目录名，写 `kind=folder` 历史；迁移未消费子项 token 的 path/new_path、已有子项历史 new_path 与谱系 current_path；子项路径仍可逐集确认。
  - `/rollback` 支持文件夹记录：新目录改回旧目录并迁移子项历史/谱系；普通文件回滚在原父目录已不存在时提示先回滚父文件夹。
  - 前端 `confirmAllReady` 顺序为媒体文件（`readyItems` 先 files）→ 文件夹最后；`confirmRename` 文件夹成功后更新自身 path/new_path 并更新尚未改名子项的 path/new_path/directory；修复文件夹改名后 `renamingPath` 未清理导致逐集确认被拦截的问题（v0.8.1）。
- 前端在 `mediaItems.length <= 5` 时不显示搜索/筛选条，筛选只显示非零状态；窄屏共享字段两列布局（v0.8.2）。

### 2. 后端真机 API 验证

- **真实电影目录只读预览** `/mnt/user/media/downloads/pt/爱情万岁.1994.1080p.国语.简繁中字￡CMCT星辰`（未改名）：
  `mode=directory, total=1, items=1, folders=1`；FolderItem `status=ready, old=爱情万岁.1994.1080p.国语.简繁中字￡CMCT星辰, new=愛情萬歲.Vive.L'Amour.1994, recognized.title=爱情万岁, type=电影, year=1994, tmdb_id=11985`；
  内部文件 ready，`type=电影`，新文件 `愛情萬歲.Vive.L'Amour.1994.1080p.BluRay.H264.8bit.24fps.AC3.2.0-CMCT.mkv`。
- **临时电影文件夹** `/mnt/user/media/_vn_ui_case/爱情万岁...`（2 个 `.strm` 镜像中的 1 个）：
  首次 `/preview` 后先 `/rename` 文件，再 `/rename` 父文件夹成功；文件夹 `kind=folder,newPath=/mnt/user/media/_vn_ui_case/愛情萬歲.Vive.L'Amour.1994`；
  `/history` 新增 2 条：文件夹记录 `media_type=文件夹`，子文件记录 `new_path` 已迁到新文件夹下。
  随后 `/rollback` 文件夹：目录恢复原名，子文件历史 `new_path` 回到旧目录下；再 `/rollback` 文件：原 `.strm` 文件名恢复。磁盘 `find` 与 `/history` 核对通过。
- **临时电视剧文件夹** `/mnt/user/media/_vn_ui_case/庆余年.S01.1080p.WEB-DL.H265-ABC`：`/preview` 得到 `folders=1, items=2`；`/batch_apply tmdb_id=95842, season=1, shared_provenance={resource_type:WEB-DL, release_group:ABC}` 成功，FolderItem 更新为 `庆余年.Joy.of.Life.2019`、`type=电视剧`、`batch_applied=true` 且签发新 token；两项媒体保持各自 S/E 并生成规范文件名。

### 3. 浏览器真机验收（Playwright MCP，1440×960，深色）

- **电影文件夹面板（v0.8.0 截图，v0.8.1/0.8.2 保持）**：从 `_vn_ui_case` 行菜单「规范命名」打开《爱情万岁》目录：
  弹窗只有「规范命名 + 路径」；无「电视剧套用」、无目录级识别重复行、无搜索/筛选/分页/顶部重复统计；FolderItem 卡片 `爱情万岁.1994... → 愛情萬歲.Vive.L'Amour.1994`，可编辑「文件夹新名」，内部 `.strm` 行默认折叠；底部 `确认改名（2）`。
- **电视剧文件夹面板**：从 `_vn_ui_case` 行菜单「规范命名」打开《庆余年》S01 目录：
  顶部为紧凑「电视剧套用」，基准集/ TMDB ID 95842 / 加载 / 输出季 1 / 剪辑版本/平台/来源/制作组/REMUX；点「加载」显示《庆余年》·2019·TMDB 95842、剧集组选项「默认季顺序、庆余年 特别版 · 61 集」、输出季列表；无默认大段提示；两项媒体不显示搜索/筛选。FolderItem 新名 `庆余年.Joy.of.Life.2019`。
- **批次应用 + 文件夹/文件全部改名**：
  点击「应用到本批」出现绿色 `已应用`；因第 2 集 .strm 实际视频编码 H264/无 HDR 与基准 H265/SDR 不同，系统正确标「需确认差异」，底部为 `确认一致项（2）`（第 1 集 + 文件夹，排除差异集）。
  点 `确认一致项（2）`：先改第 1 集再改父文件夹；磁盘变为 `/mnt/user/media/_vn_ui_case/庆余年.Joy.of.Life.2019/庆余年.Joy.of.Life.2019.S01E01...strm` 与仍在旧名 `庆余年.S01E02....strm`；`/history` 出现文件夹记录 + 第 1 集记录，两者 `new_path` 均在新文件夹；点第 2 集「详情」→ 单项「确认改名」成功（v0.8.1 修复后），最终新文件夹内两集均为规范名，历史 3 条（文件夹 + 两集）均指向新文件夹。截图 `34-v08-tv-folder-renamed.png`。
- **入口无关性**：进入改名后的文件夹，直接点击单个电视剧文件（`/preview` mode=file）：仍显示紧凑「电视剧套用」、无文件夹卡片、单条折叠、底部 `确认改名（0）`（已规范）；返回上一级进入电影文件夹，直接点击单个电影文件：不显示电视剧套用、只有单条电影新名、底部 `确认改名（1）`、无筛选分页。确认面板按类型而非文件/文件夹入口决定。
- **过程修复**：v0.8.0 首次真机时，文件夹改名后前端 `renamingPath` 仍保留旧路径，导致差异集单独确认被 `if (renamingPath.value)` 拦截；v0.8.1 改为 finally 无条件清空，并复验第 2 集成功确认；v0.8.2 仅补窄屏共享字段列数。

### 4. 自动化、部署与清理

- 新增 `naming.build_folder_name` 单元测试（标题/第二标题/年份；季集与技术信息不进入文件夹名；缺主标题返回空）；测试总数 **225 passed**，`py_compile` 通过，前端 `npm run build` 通过。
- 部署 v0.8.2：MoviePilot `state=true, runtime_status=active, plugin_version=0.8.2`，remotes URL `?v=0.8.2`。
- 临时目录 `_vn_ui_case` 已删除；临时账号已删除；插件 reset 并恢复 `enabled=true`，`/history` 为空；真实影视库文件未改动。
- 截图：`screenshots/32-v08-movie-folder-panel.png`、`33-v08-tv-folder-panel.png`、`34-v08-tv-folder-renamed.png`。

## v0.9 文件夹名对齐规范文件名（当前版本 v0.9.0）

### 1. 修改规则

- 新增 `naming.build_folder_name_from_file(filename, media_type, cross_season=False)`：
  - 电影：返回规范文件名 stem（去掉最后一个扩展名），保留全部版本/技术/制作组字段；
  - 电视剧单季：对 stem 的 `.SxxEyy` / `.SxxEyy-Ezz` 仅删除 E 部分，保留 `Sxx`；
  - 电视剧跨季：同时删除 `Sxx` 段；无季集标记时原样返回 stem。
- 新增 `naming.build_folder_name_for_items(items, fallback_media)`：
  - 从内部规范后媒体项的 `new_name` + `recognized` 推导：主电影/主剧集项为模板；剧集按所有电视媒体项的 `recognized.season` 去重判断跨季；
  - 多部不同电影（按 TMDB/媒体 ID 或片名区分）→ `collection=True`、`name=""`，后端文件夹项 `status=collection, new_name=old_name`，仍签发 token 允许手动改名；
  - 无可用子项时退回 `build_folder_name`（标题/第二标题/年份）。
- 任务时点调整：文件夹项改到子媒体项预览完成后生成（目录 job / 选择目录 job）；`/batch_apply` 对新媒体项重算后调用 `_preview_folder(..., children=child_items, recognized=series_rec)` 更新文件夹名与 token。前端为 `collection` 增加状态「合集目录」及提示，不计入默认确认数量。
- 调研结论与来源：见 `docs/FOLDER_NAMING.md`。主流 Plex/Jellyfin/Kodi 官方规则只规定单部电影文件夹（`Movie Name (Year)` 或 `Title (Year)`），合集是库内元数据/标签/box set 功能；Radarr/TRaSH 只定义单电影 Movie Folder Format，没有统一电影合集父目录标准。

### 2. 真机 API 验证（临时目录 `/mnt/user/media/_vn_rule_case`）

- **电影**（内部 `爱情万岁...` `.strm`）：FolderItem `type=电影,status=ready`；
  新文件夹 `愛情萬歲.Vive.L'Amour.1994.720p.BluRay.H265.8bit.24fps.AAC.2.0-CMCT`；
  对应媒体项新文件名 `...CMCT.strm`，文件夹名 == 文件名去掉 `.strm`。
- **电视剧单季 S01**（两集 S01E01/S01E02）：`type=电视剧, season=1,status=ready`；
  新文件夹 `庆余年.Joy.of.Life.2019.S01.720p.WEB-DL.H265.8bit.24fps.AAC.2.0-ABC`；
  首集新名 `庆余年.Joy.of.Life.2019.S01E01.720p.WEB-DL.H265.8bit.24fps.AAC.2.0-ABC.strm`：保留 `S01`、去掉 `E01`。
- **电视剧跨季 S01+S02**（S01E01 与 S02E01）：`status=ready`，`recognized.season=null`（跨季）；
  新文件夹 `庆余年.Joy.of.Life.2019.720p.WEB-DL.H265.8bit.24fps.AAC.2.0-ABC`：单季 S01 规则再去掉季号。
- **电影合集**（两部不同 TMDB：宝贝计划 25676 + 爱情万岁 11985）：FolderItem `status=collection, new_name=旧名 爱情万岁与宝贝计划电影合集`；两项媒体可改名；UI 显示「合集目录」和默认保留提示。
- **批次同步**：对单季 S01 文件夹应用 `/batch_apply tmdb_id=95842, season=1, shared_provenance={}`，文件夹项更新为 `庆余年.Joy.of.Life.2019.S01.720p.WEB-DL.H265.8bit.24fps.AAC.2.0-ABC`，与新文件 S01E01/E02 保持同一模板，新 token 已签发。

### 3. 真实浏览器 UI（Playwright MCP 1440×960 深色）

- 电影文件夹卡片新名 `愛情萬歲...CMCT`，可编辑「文件夹新名」内同值；底部 `确认改名（2）`。
- 单季文件夹新名含 `.S01.`；跨季文件夹新名无 `S01`；二者均带完整技术/制作组段，只是季集处理不同。
- 合集文件夹卡片 badge 「合集目录」，新名保持 `爱情万岁与宝贝计划电影合集`，提示「多部电影合集，默认保留目录名；可手动填写新名。」；底部 `确认改名（2）` 只含两部电影文件，不自动改合集父目录。
- 截图：`screenshots/35-v09-movie-folder-name.png`、`36-v09-tv-single-season-folder.png`、`37-v09-tv-cross-season-folder.png`、`38-v09-movie-collection.png`。

### 4. 自动化、部署与清理

- 新增 `test_folder_name_follows_normalized_filenames`、`test_folder_name_for_items_by_type_and_seasons`：覆盖电影去扩展名、单季保留 Sxx、跨季去 Sxx、多集区间去 E、电影合集识别；测试总数 **227 passed**，`py_compile` 通过，前端 `npm run build` 通过。
- 部署 v0.9.0：MoviePilot `state=true, runtime_status=active, plugin_version=0.9.0`，remotes URL `?v=0.9.0`。
- 临时目录 `_vn_rule_case` 已删除；临时账号已删除；插件 reset 并恢复 `enabled=true`，`/history` 为空；真实影视库文件未改动。
