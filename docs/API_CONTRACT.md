# VideoNormalizer API 契约（前后端共用）

后端端点由 `get_api()` 注册，完整 URL = `/api/v1/plugin/VideoNormalizer/<path>`。
Vue 页面用宿主注入的 `props.api`，baseURL 已包含 `/api/v1/`，所以写
`plugin/${props.pluginId}/<path>`（不要写 `api/v1`）。

所有 JSON API 统一返回 envelope：

```json
{"success": true, "message": "", "data": {}}
```

- 所有给 Vue 页面用的接口 `auth` 必须是 `"bear"`（也用 `X-API-KEY` 测试）。
- 错误返回 `success:false` + 中文 `message`；不抛裸 500 给 UI。
- 文件写操作仅在 `allowed_roots` 内允许；不接受任意相对 `..` 路径。

## 端点

### GET `/config`

返回 `{enabled: bool, allowed_roots: [str, ...]}`。

### GET `/roots`

返回 `{roots: ["/mnt/user/media/影视库", ...]}`。

### GET `/browse?path=<可选绝对路径>`

- `path` 省略：返回允许根目录列表。
- `path` 为目录：返回该目录的直接子项：
  `{path, parent: str|null, entries: [{name, path, type: "dir"|"file", is_media: bool, size: int|null}]}`
- 按 `dir` 在前、再按名称排序；超过 500 项截断并在 `truncated: true`。
- 不允许越出 `allowed_roots`。

### POST `/preview`

请求 JSON：`{"path": "/abs/path/to/file.strm" 或 "/abs/dir", "candidate": null | {"media_source": "themoviedb", "media_id": "25676"}}`

单文件调用返回 `data`（立刻返回完整 `items`）：

```json
{
  "mode": "file",
  "directory": "/abs/dir",
  "directory_recognition": { ...同 recognized 结构，目录级识别... } | null,
  "items": [PreviewItem, ...],
  "summary": {"total": 1, "ready": 1, "unrecognized": 0, "error": 0, "warning_count": 0}
}
```

目录调用会立刻返回一个**后台任务快照**（`state=running`；随后用 `/preview_job` 轮询）：

```json
{
  "mode": "directory",
  "job_id": "uuid-hex",
  "state": "running" | "done" | "error",
  "directory": "/abs/dir",
  "directory_recognition": { ... } | null,
  "items": [PreviewItem, ...],
  "summary": {"total": 12, "ready": 12, "unrecognized": 0, "error": 0, "same": 0, "warning_count": 0},
  "total": 291,
  "processed": 0,
  "batch_limit": 500,
  "error": null
}
```

`PreviewItem`：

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
  "meta": {"name": "...", "year": "...", "begin_season": null, "begin_episode": null,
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
- 目录 preview：递归最多 500 个媒体文件（`.strm`, `.mkv` 等），**每个文件都真实调用 ffprobe**；
  后台任务以最多 4 个并发处理，结果随完成逐步追加到 `items`。`total` 是计划处理总数，`processed` 是已完成数。
  `summary` 只统计当前已完成的 `items`。`state` 变为 `done` 后表示全部完成。
  `directory_recognition` 为对目录路径做识别的结果，用于「文件名没信息时用目录名」；是展示/兜底参考。
- 目录模式中，`probe.audio_tracks` 列出全部音轨；`probe.subtitle_count` / `probe.subtitle_tracks` 列出内嵌字幕
  （`index, codec, codec_name, language, title, default, forced, hearing_impaired`）。外挂 `.srt/.ass` 不属于视频流。
- `fields` 五列对比：`value` + `source` 是最终采用的值/来源；`probe_value` 是 ffprobe 候选；`filename_value` 是原文件名/目录名推断候选；没有就是空字符串。
- 传 `candidate` 时：用该 `(media_source, media_id)` 锁定候选，重新做媒体详情；只对单文件。

### GET `/preview_job?id=<job_id>`

返回目录 preview 的当前快照，结构与 `POST /preview` 的目录响应相同（`mode=directory`）。
前端约每 0.8s 轮询直到 `state=done/error`；任务只保存在插件实例内存中（TTL 约 30 分钟）。
重启/重载插件后任务丢失，需要重新预览。

### POST `/candidates`

请求：`{"path": "/abs/file", "query": ""}`
`data`: `{"query": "孤独摇滚！", "candidates": [{media_source, media_id, tmdb_id, title, en_title, original_title, year, type}, ...]}`
（用 `MediaChain().async_search`；query 默认取 `MetaInfoPath(path).name`）。

### POST `/rename`

请求：`{"path": "/abs/old.strm", "preview_token": "<上次 preview 的 token>"}`
`data`: `{"id": "记录id", "original_path": "...", "new_path": "...", "new_name": "..."}`
- 必须先有匹配的 preview_token，且重新校验：allowed root、存在、旧名==预览 old_name、目标不存在、new_name 合法不跨目录。
- 执行 `Path.rename`；成功后写历史。token 只能成功使用一次。

### GET `/history?limit=50`

`data`: `{"items": [{"id","ts","original_path","new_path","original_name","new_name",
"title","tmdb_id","status":"completed"|"undone","undone_at": null|"...", "warnings":[]}, ...]}`（新在前）

### POST `/rollback`

请求：`{"id": "记录id"}`
`data`: 同一条 history item；把 `new_path` 改回 `original_path`，状态 `undone`，补 `undone_at`。
校验 original 不存在、new 存在。

## 前端组件

- `Page.vue`：插件详情弹窗（主要交互页）。
- `Config.vue`：插件配置（enable、allowed_roots 多行文本 / tags；`emit('save', {enabled, allowed_roots: [..]})`）。
- `AppPage.vue`：侧栏独立全页（和 Page 共用主体组件）。
- `src/components/VideoNormalizerPanel.vue`：共享主体：
  1. 根目录/路径输入 + 目录浏览（`/browse`）；可以选文件，也可以选目录。
  2. 点「预览」→ `/preview` → 列表：旧名 vs 新名、状态徽标、每个字段的 value + source 表格、warnings；未识别给候选择。
  3. 「确认改名」→ `/rename` → 成功 toast + 刷新 history。
  4. 历史区：`/history`，每条「回滚」→ `/rollback`。
  5. 错误 toast 友好显示；所有调用用 `props.api`。
  6. 不依赖外部 CDN；样式 scoped；尽量用普通 HTML+小量 Vuetify 标签（宿主已全局注册）。

## 状态/错误约定

- 所有时间用 `datetime.now().astimezone().isoformat(timespec="seconds")`。
- 所有路径比较用 `Path.resolve()`；限制 root 用 `is_relative_to`。
- 重命名仅改文件名（同目录），不允许目录穿越或换目录。
