# 视频规范命名（VideoNormalizer）

MoviePilot V3 独立第三方插件。在 MoviePilot 的「视频规范命名」侧栏面板里，手动选择文件或目录：
复用 MoviePilot 的识别与 TMDB，调用 `ffprobe` 读取真实技术参数，从原始文件名/目录名解析 provenance，
预览「旧名 → 新名」与每个字段的来源，确认后执行同目录改名；保留改名历史并可一键回滚。

## 用法

- 在 MoviePilot 插件市场中添加本仓库地址，安装「视频规范命名」；
- 设置 `allowed_roots`（默认 `/mnt/user/media/影视库`、`/mnt/user/media/downloads/pending_scrape`）；
- 打开左侧「视频规范命名」：
  1. 选择允许的根目录，浏览文件/目录，或直接输入绝对路径；
  2. 点「预览」看旧名→新名、字段明细（值+来源）、ffprobe 摘要、原文件名推断；未识别时可「搜候选」；
  3. 确认后点「确认改名」；可在下方「改名记录」里「回滚」；
- 目录预览会批量识别目录内最多 60 个媒体文件；批量预览的技术参数来自原文件名（未做 ffprobe），
  单文件预览会用 ffprobe 校准。

## 说明

- 只改同一目录下的文件名，不移动目录，不改扩展名；不覆盖已存在目标。
- 不做 115 网盘内改名、不做目录监控/自动整理。
- 本目录下的 `naming.py` / `probe.py` / `provenance.py` 是不依赖 MoviePilot 的纯函数，可单元测试。
