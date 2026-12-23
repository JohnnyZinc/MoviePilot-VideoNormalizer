# VideoNormalizer 验证报告

日期：2026-12-24 · 宿主：MoviePilot v3.3.8（真实容器 `moviepilot`）· 插件：`VideoNormalizer` v0.2.0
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

- 隔离测试目录 `/mnt/user/media/_videonormalizer_test` 是临时创建的，验收后已删除；插件 `allowed_roots` 已恢复为
  `["/mnt/user/media/影视库", "/mnt/user/media/downloads/pending_scrape"]`；插件测试历史已 reset 为空。
- 注意：测试时把样例复制进 `pending_scrape` 曾被 MoviePilot 的目录监控自动整理，生成了一个
  `影视库/电影/华语电影/寶貝計劃.Rob-B-Hood.2006` 目录；已立刻删除，并删除了对应的整理历史记录（id 14129），
  原媒体库文件未改。**不要把实验文件放到 `pending_scrape`，它不是安全的暂存目录。**

## 手工复现入口

1. MoviePilot → 左侧「视频规范命名」→ `#/plugin-app/VideoNormalizer/main`。
2. 输入 `/mnt/user/media/影视库/电影/华语电影/宝贝计划(2006)/宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm` → 预览。
3. （可选）用 `/mnt/user/media/_videonormalizer_test` 之类的隔离目录复制样例做确认改名；测试后删除隔离目录。
