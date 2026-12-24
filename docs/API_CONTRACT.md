# VideoNormalizer API 契约（v0.4 前后端共用）

后端端点由 `get_api()` 注册，完整 URL = `/api/v1/plugin/VideoNormalizer/<path>`。
Vue 页面用宿主注入的 `props.api`，baseURL 已包含 `/api/v1/`，所以写
`plugin/${props.pluginId}/<path>`（不要写 `api/v1`）。

所有 JSON API 统一返回 envelope：

```json
{"success": true, "message": "", "data": {}}
```

- 所有给 Vue 页面用的接口 `auth` 必须是 `"bear"`（也用 `X-API-KEY` 测试）。
- 错误返回 `success:false` + 中文 `message`；不抛裸 500 给 UI。
- **v0.4 起取消 `allowed_roots` / `/roots`**：插件进程可达的任意绝对路径都可以浏览、预览、改名；
  仍拒绝相对路径与未解析的 `..` 绕过。网页端调用仍需 MoviePilot 登录权限 / API 凭据，受容器文件系统权限约束。
- `/browse` 默认起始路径是 `/mnt/user/media`（存在时），否则 `/`；这只是便捷起点，不是权限边界。

## 端点

### GET `/config`

返回 `{enabled: bool, start_path: str}`。不再返回 `allowed_roots`（旧配置里的该字段会被忽略）。

### GET `/browse?path=<可选绝对路径>`

- `path` 省略：列出启动目录 `/mnt/user/media`（无则 `/`）。
- `path` 为目录：返回该目录的直接子项：
  `{path, parent: str|null, entries: [{name, path, type: "dir"|"file", is_media: bool, size: int|null, mtime: str|null}], truncated: bool, total: int}`
- `parent` 在根目录 `/` 时为 `null`。
- 按目录在前、再按名称排序；最多返回 1000 项，超出 `truncated=true` 且 `total` 为实际项数。
- 不存在 / 非目录 / 无法读取返回 `success:false`。

### POST `/preview`

请求 JSON：`{"path": "/abs/path/to/file.strm" 或 "/abs/dir", "candidate": null | {"media_source": "themoviedb", "media_id": "25676"}}`

- 单文件：**同步**返回 `data`：

```json
{
  "mode": "file",
  "directory": "/abs/dir",
  "directory_recognition": null,
  "items": [PreviewItem],
  "summary": {"total": 1, "ready": 1, "unrecognized": 0, "error": 0, "warning_count": 0}
}
```

- 目录：立刻返回后台任务快照（`state=running`），递归最多 500 个媒体文件，每个文件真实 ffprobe，4 并发；
  前端用 `/preview_job` 轮询。

### POST `/preview_selected`

请求 JSON：`{"paths": ["/abs/file1.mkv", "/abs/file2.strm"]}`（1–500 个绝对文件路径；非媒体/不存在会报错）。

立刻返回一个**多选后台任务快照**：`mode="selection"`、`job_id`、`state="running"`、`total`、`processed`、`items`。
每个文件真实 ffprobe；如果文件父目录能被 `MetaInfoPath` / `MediaChain` 识别，会作为该文件文件名缺信息时的识别兜底。
结果同样用 `/preview_job` 轮询，`items` 随完成项逐步追加。

### GET `/preview_job?id=<job_id>`

返回预览任务当前快照（`mode: "directory" | "selection"`）：

```json
{
  "mode": "selection",
  "job_id": "uuid-hex",
  "state": "running" | "done" | "error",
  "directory": "/common/parent" | null,
  "directory_recognition": { ... } | null,
  "items": [PreviewItem],
  "summary": {"total": 2, "ready": 2, "unrecognized": 0, "error": 0, "same": 0, "warning_count": 0},
  "total": 291,
  "processed": 62,
  "batch_limit": 500,
  "error": null
}
```

`total` 是计划处理总数，`processed` 是已完成数；`summary` 只统计当前已完成的 `items`。`state=done` 表示全部完成。
任务只存在插件实例内存中，TTL 约 30 分钟；重启/重载插件后需重新预览。

### PreviewItem 与字段

```json
{
  "path": "/abs/file.strm",
  "directory": "/abs",
  "old_name": "旧文件名.strm",
  "new_name": "新文件名.strm",
  "new_path": "/abs/新文件名.strm",
  "ext": ".strm",
  "status": "ready" | "unrecognized" | "same" | "error",
  "error": null | "中文错误",
  "warnings": ["..."],
  "recognized": {
    "title": "宝贝计划", "en_title": "Rob-B-Hood", "original_title": "寶貝計劃",
    "original_language": "cn", "year": "2006", "type": "电影",
    "tmdb_id": 25676, "imdb_id": "tt0485976",
    "media_source": "themoviedb", "media_id": "25676",
    "season": null, "episode": null, "season_episode": "",
    "poster_path": "...", "overview": "..."
  },
  "meta": {"name": "...", "en_name": "...", "year": "...", "begin_season": null, "begin_episode": null,
           "resource_type": "BluRay", "resource_pix": "1080p", "resource_effect": null,
           "video_encode": "x265 10bit", "video_bit": "10bit", "audio_encode": "AC3 3Audios",
           "web_source": null, "resource_team": "CMCT"},
  "probe": { ...probe.probe_media 的返回... },
  "provenance": {"edition": null, "web_source": null, "resource_type": "BluRay",
                 "remux": false, "revision": null, "release_group": "CMCT"},
  "fields": [{"key": "...", "label": "中文标签", "value": "...", "source": "TMDB|ffprobe|原文件名|默认值",
              "probe_value": "ffprobe 这一列的值（可为空）", "filename_value": "原文件名推断这一列的值（可为空）"}],
  "preview_token": "uuid-hex",
  "candidates": []
}
```

- `status=ready` 才可 `rename`；`same` 表示新名与旧名相同；`unrecognized` 时 `new_name` 为空。
- `recognized.type == "电影"` 时，`recognized.season / episode / season_episode` 一律为 `null/null/""`（即使 `meta.season_episode` 从文件名解析到了 SxxEyy），`fields` 也不会出现季集。
- `provenance.release_group` 等为空时，可用 `MetaInfoPath.resource_team / resource_type / web_source` 兜底。
- `probe.audio_tracks` 列出全部音轨；`probe.subtitle_count` / `probe.subtitle_tracks` 列出内嵌字幕
  （`index, codec, codec_name, language, title, default, forced, hearing_impaired`）。外挂 `.srt/.ass` 不属于视频流。
- `fields` 五列对比：`value` + `source` 是最终采用的值/来源；`probe_value` 是 ffprobe 候选；`filename_value` 是原文件名/目录名推断候选；没有就是空字符串。
- 字段明细固定返回 20 行，顺序为：`main_title, second_title, year, edition, episode, resolution, platform, source, remux, video_codec, video_bit, effect, fps, audio_codec, audio_channels, atmos, audio_count, revision, release_group, file_ext`。没有值或未进入最终文件名的字段 `value` / `source` 为空字符串（`probe_value` / `filename_value` 可仍有候选值）。
- 传 `candidate` 时：用该 `(media_source, media_id)` 锁定候选，重新做媒体详情；只对单文件。
- 分辨率：同时求宽度档和高度档取较高档（1440x1080 → `1080p`，3840x1600 → `2160p`）。

### POST `/candidates`

请求：`{"path": "/abs/file", "query": ""}`
`data`: `{"query": "孤独摇滚！", "candidates": [{media_source, media_id, tmdb_id, title, en_title, original_title, year, type}, ...]}`
（用 `MediaChain().async_search`；query 默认取 `MetaInfoPath(path).name`）。

### POST `/rename`

请求：`{"path": "/abs/old.strm", "preview_token": "<上次 preview 的 token>"}`
`data`: `{"id": "记录id", "original_path": "...", "new_path": "...", "new_name": "..."}`

- 必须先有匹配的 preview_token（只能成功使用一次，TTL 30 分钟），且重新校验：存在、旧名==预览 old_name、目标不存在、new_name 合法且不跨目录。
- **取消根目录白名单校验**；只要求绝对路径 resolved 且仍在同一父目录内。
- 执行 `Path.rename`；成功后写历史（内容不截断）。

### GET `/history`（可带 `?limit=N`，省略即全部）

`data`: `{"items": [...全部记录...], "total": 总记录数}`（按 `ts` 新在前）。
记录字段：`id, ts, original_path, new_path, original_name, old_name, new_name, title, tmdb_id, media_source, media_id, year, media_type, size, status:"completed"|"undone", undone_at, warnings`。

- v0.4 起不再把存储截断到 200 条，`/history` 默认返回全部记录（`limit` 可选，仅用于 API 调用方自行限制）。
- `size` 为改名时源文件字节数（旧记录可能没有）。

### POST `/rollback`

请求：`{"id": "记录id"}`
`data`: 同一条 history item；把 `new_path` 改回 `original_path`，状态 `undone`，补 `undone_at`。
校验 original 不存在、new 存在。

## 前端组件（v0.4）

- `VideoNormalizerPanel.vue`：外壳 → 页标题 + 两个标签「文件重命名」「改名记录」；
  `RenameWorkspace` 用 `v-show` 保留浏览状态，`HistoryWorkspace` 每次进入重新拉取 `/history`。
- `RenameWorkspace.vue`：**像 MP 文件管理**：面包屑 + 可编辑路径 + 目录列表（文件名 / 大小 / 修改时间）；
  点击目录进入；点击媒体文件名弹出**单文件预览弹窗**；勾选多个文件 →「规范重命名选中」→ 多选预览任务；
  另有「递归预览当前目录」。弹窗内显示进度、五列字段表、音轨/字幕、候选选择、单条确认与「确认改名全部」。
  关闭有改名发生的弹窗后自动刷新当前目录。
  识别成功的预览项（以及目录级识别）会显示「在 TMDB 查看 ↗」链接：`target="_blank"`，电影用 `/movie/{tmdb_id}`、剧集用 `/tv/{tmdb_id}`。
- `HistoryWorkspace.vue`：**像 MP 媒体整理**：顶部统计 + 搜索 + 分组（按日期/按作品/按状态/不分组，可折叠）；
  每条记录卡片展示作品名、类别/年份、状态、修改前路径 → 修改后路径、文件大小、时间与「回滚」；
  每页 20/50/100 条，底部分页。回滚后切回改名页会刷新当前目录。
- `Config.vue`：只有启用开关；不再编辑根目录。
- `Page.vue` / `AppPage.vue`：复用上述面板，分别用于插件详情弹窗与侧栏全页。

## 状态/错误约定

- 所有时间用 `datetime.now().astimezone().isoformat(timespec="seconds")`。
- 所有路径比较用 `Path.resolve()`；重命名仅改文件名（同目录），不允许目录穿越或换目录。
- 所有文件操作受 MoviePilot 进程的操作系统权限约束。
