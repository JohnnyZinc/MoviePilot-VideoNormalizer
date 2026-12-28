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

### GET `/tasks`（v2.0.0-beta.12）

无查询参数时继续提供旧版的完整 `items`。记录页使用 `?page=1&page_size=20&status=all`，后端在内存 SQLite 中索引有效记录，先检查 MP 的网盘浏览权限和目录范围，再统计、筛选和分页。索引可在重启后重建，不改动任务和文件谱系。

- `page` 从 1 开始，越界时调整至最近的有效页。每页 1 到 100 条。可按 `status=all|active|pending|completed` 筛选，`q` 在任务标题、文件路径、最初名称和错误信息中查找字面子串，忽略大小写。可传 `focus=<任务 ID>` 定位到该任务所在页。
- `data` 包含 `page, page_size, pages, total, counts, polling, order, items`。`counts` 是当前账号可见的各状态总数，`total` 是筛选后的结果数。`order` 是本页所有任务 ID，`items` 只返回摘要，附带 `revision`。失效目录的 `can_reconcile` 指示能否核对单目录。
- 有排队或执行中任务时 `polling=true`。刷新可传 `known=<本页 revision 按顺序用逗号连接>`。客户端按 ID 合并返回的摘要，按 `order` 排序并移除离开本页的项目。整页无变化时返回 `unchanged=true, items=[]`，省略 `order`，仍需更新页数、统计和轮询标志。
- `?detail=<任务 ID>` 返回 `data.item`，包含该任务的 `items` 完整明细。传入该任务的 `known=<revision>` 后，未变化时只返回 `unchanged=true`。可增量合并时，`item` 只包含摘要，`patch` 中的每个 `[从 0 开始的行号, 新行]` 替换对应明细。重启或明细数量变化后返回完整明细。不可见或已失效任务返回相同错误。

#### 任务进度

未结束的任务带有 `progress` 对象。已结束任务省略该字段，旧版客户端仍可用顶层的 `total, prepared, done, success, failed, same, current`。检查进度用 `prepared / total`，进入写入阶段后用 `progress.write_done / progress.write_total`，两者分开显示。

| 字段 | 含义 |
| --- | --- |
| `stage` | 非运行任务使用 `queued, paused, interrupted`。运行阶段有 `prepare, scan, probe, busy, recognize, folder, check, write, verify`。`busy` 表示等待其他探测结束。 |
| `scanned, found` | 仅在扫描中提供，分别表示已扫描目录和已发现视频数量。此时总数尚未确定。 |
| `files, probed, cached, recognized` | 视频数、规格已确认数、其中命中缓存数、识别通过数。文件夹不计入这些数字。恢复和已确认的预览不重新探测。 |
| `write_total, write_done` | 有改名目标且需要修改的项数及其中已处理的项数。写入前检查失败和无需修改的项不重复计入。 |
| `server_time, eta_at` | 分页及详情响应附带服务器时间。可估算时提供预计完成时间。两者均为 Unix 秒。 |
| `wait` | 等待时提供 `reason, until`。原因包括探测间隔 `probe_spacing`、写入间隔 `spacing`、网络异常 `network`、限流 `rate_limit`。自动重试附带从 1 开始的 `attempt` 和上限 `limit`。 |

`wait.until` 是 Unix 秒。客户端用收到响应时的 `server_time` 计算时间偏移，在页面本地更新倒计时。时钟变化不会触发任务版本变化，收到 `unchanged` 时沿用原时间基准。暂停、中断、重启后不沿用运行时的时钟或速度样本。

115 后台任务只自动重试扫描、规格探测和写入前核对中的临时读取故障。每次操作最多重试两次。目录和源目标查询默认等待 3 秒、10 秒，探测网络故障至少等待 60 秒，HTTP 429 至少等待 300 秒。尊重更长的 `Retry-After`，超过一小时则中断。重试前重新核对源和目标。已发出的改名请求及随后对结果的核实不进入自动重试循环。

### 电影附加内容（v2.0.0-beta.17）

插件配置 `extras_mode` 支持 `organize`（默认）和 `preserve`。任务提交后使用当时的配置。预览和任务明细的 `extra` 为分类名，附加视频预览返回 `same` 且没有可执行令牌。任务摘要的 `extras` 是附加内容子集的数量，计数仍按成功、未变和失败汇总。

仅后台直接命名根据电影同级关系生成固定子目录。客户端不能提交移动路径。恢复操作依据保存的归类记录和当前电影目录定位，保留空目录。本地移动要求文件系统支持无覆盖移动。原生 115 依次核对身份、创建或核实目录、移动并核对目标，写入间隔与原改名任务共用。

### POST `/cloud_probe`

提交 `storage, path, fileid, size, mtime`，可选布尔字段 `force`。普通请求可复用同一 MP 存储实例、文件 ID、大小和修改时间的成功实测结果，受限账号额外匹配路径。传 `force=true` 会跳过缓存，但仍执行权限、文件身份、限流和并发检查。成功实测规格最多保留 30 天、10,000 项，失败结果不覆盖成功缓存。缓存读取失败会尝试正常探测。

自 v2.0.0-beta.13 起，MKV 和 WebM 的首段最多读取 4 MiB。若首个 Cluster 前的 [Attachments](https://www.rfc-editor.org/rfc/rfc9559.html#section-6.7) 或 Void 跨过首段，且能从 Segment 直接子元素的长度确定边界，则从该元素末尾补读。临时样本使用原始 EBML 头、[未知长度的 Segment](https://www.rfc-editor.org/rfc/rfc8794.html#section-6.2)、完整的 Info 和 Tracks 及从 Cluster 开始的实际数据。无法定位时保留顺序探测逻辑。每次探测最多发起两次分段读取，合计不超过 16 MiB。预览和后台命名共用这一逻辑，接口字段不变。

自 v2.0.0-beta.14 起，MP 原生 115 明确抛出登录检查异常时，预览按名称推断并返回 `cloud_error: "auth_required"`，`cloud_status` 和 `warnings` 给出操作提示。随后 60 秒内，该存储实例的手动预览可读缓存，未命中或强制实测时仍返回授权提示。其他存储实例不受这次授权异常影响。后台任务遇到该异常会中断，等待手动继续。普通网络错误、视频流的 HTTP 401/403 及空列表不会被归为该异常。

自 v2.0.0-beta.15 起，预览和后台任务根据文件结构选择探测方式。EBML 文件头优先进入 Matroska 探测。对 [ISO 基础媒体文件的顶层数据块](https://mp4ra.org/registered-types/boxes)，插件验证完整的 `ftyp` 和 `moov` 或 `mdat` 的边界，支持 32 位及 64 位长度。若 `mdat` 跨过首段且剩余内容在预算内，直接补读其后的数据，在临时稀疏文件里保留原偏移，再交给 ffprobe。最多读取两段，错标为 `.mkv` 的 MP4 仍限制在 16 MiB 内。

实测结果和缓存中的可选字段 `probe.container` 只记录 ffprobe 确认的封装系列 `mp4` 或 `matroska`。与当前文件扩展名不符时，预览的 `warnings` 会说明差异。不根据后缀补齐旧缓存，也不自动改动扩展名。

自 v2.0.0-beta.16 起，仅在请求视频分段或读取响应体时捕获该视频流的 TLS 异常。预览通过 `cloud_status` 和 `warnings` 提示 HTTPS 连接失败，保留名称推断。后台任务将该视频标为失败，保留受影响的父目录，继续处理其他视频。失败结果不写入规格缓存，不触发全局暂停。仍遵守探测间隔，保留证书校验。查询文件、获取播放地址、网盘授权及 HTTP 限流的处理逻辑不变。

### 直接命名入队去重（v2.0.0-beta.10）

文件浏览通过 `POST /task` 或 `POST /cloud_task` 提交普通 `direct` 请求时，自动跳过未结束的命名任务已覆盖的项目。响应的 `data.skipped` 是跳过的输入项数，没有重复项时省略。全部重复返回 `success: true` 和 `data: {id: null, total: 0, skipped: N}`，不会创建空任务。部分重复时 `id` 和 `total` 只对应新任务。预览、纠错、恢复以及未被完整覆盖的父目录仍执行冲突检查。

### 115 目录失效处理（v2.0.0-beta.9）

- `POST /cloud_task` 提交的旧名称与同一网盘、同一 ID 的历史记录不符时，先查询所选路径。核对失败返回 `success: false` 和 `code: "stale_selection"`，不创建任务。
- `GET /tasks` 对扫描时发现目录已变化的任务返回 `stale_selection: true`。这类记录不能用于重新命名或恢复原名。
- `POST /cloud_task` 传入 `{storage, id, action: "reconcile"}`，仅核对单个失效目录。匹配唯一原任务且 115 ID 一致时，在一次数据库事务中恢复原任务明细并结束重复记录。核对失败保留待处理状态。
- `POST /cloud_task` 传入 `{storage, id, action: "dismiss"}`，将失效提醒标为已处理，保留明细。两项操作都沿用 MP 浏览、重命名权限和路径范围检查，不写入网盘。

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

请求 JSON（单文件）：

```json
{
  "path": "/abs/path/to/file.strm",
  "candidate": null,
  "overrides": {"title": "…", "original_title": "…", "en_title": "…", "original_language": "zh", "year": "2006", "type": "电影", "season": "", "episode": ""},
  "reset_correction": false
}
```

- `candidate`：`{"media_source":"themoviedb","media_id":"25676","type":"电影"|"电视剧"}`（type 可省略，省略按电影后剧集尝试）。
- `overrides`：人工编辑字段；接受识别字段 `title, original_title, en_title, original_language, year, type, season, episode` 与原文件名推断字段 `edition, web_source, resource_type, remux, revision, release_group`（`platform`→`web_source`、`source`→`resource_type` 为兼容别名）；`remux` 布尔或 `是/否、true/false、1/0`。
  `type` 只接受电影/电视剧；季/集为空或非负整数；人工字段来源为「手动修正」；电影忽略季/集；清空字段是有效修正（例如制作组清空→NoGroup）。
- `reset_correction:true`：忽略该文件已保存的人工修正，重新按最初文件名自动识别。`overrides:{}` 表示清除已保存的人工字段；
  没有 `candidate/overrides` 时沿用该文件上次确认改名时保存的修正。
- 传候选、字段覆盖或 reset 只对单文件有效；目录/多选任务自动沿用谱系保存的修正。

- 单文件：**同步**返回一个已完成的 job 快照 `data`（v0.8 起也存入内存 job 表，因此单集电视剧可直接调用 `/batch_apply`）：

```json
{
  "mode": "file",
  "job_id": "uuid-hex",
  "state": "done",
  "directory": "/abs/dir",
  "directory_recognition": null,
  "folders": [],
  "items": [PreviewItem],
  "total": 1,
  "processed": 1,
  "batch_analysis": { ... },
  "summary": {"total": 1, "ready": 1, "unrecognized": 0, "error": 0, "warning_count": 0}
}
```

- 目录预览立刻返回 `state=running, scanning=true`。扫描完成后 `scanning=false` 并提供总数，发现第 501 个视频时以 `state=error` 结束，不签发部分预览令牌。上限内每个文件真实 ffprobe，4 并发。
  前端用 `/preview_job` 轮询。快照包含 `folders: [FolderItem]`（当前目录自身的规范改名项）与 `items: [PreviewItem]`（目录内媒体文件）；
  v0.8 起 `directory_recognition` 仍保留用于兼容，但 UI 不再重复显示目录识别行，而是展示文件夹项。

### POST `/preview_selected`

请求 JSON：`{"paths": ["/abs/file1.mkv", "/abs/folder"]}`（1–500 个绝对路径；v0.7 起每项可为媒体文件或目录）。
目录会递归收集其中媒体文件（忽略非媒体文件），与直接选择的媒体文件合并去重；合计媒体文件超过 500、路径不存在、文件不是受支持媒体、或最终没有可处理媒体时报错。

立刻返回一个**多选后台任务快照**：`mode="selection"`、`job_id`、`state="running"`、`total`、`processed`、`items`。
`total` 是展开后的媒体文件数（例如只选 1 个目录里有 2 个 `.strm`，`total=2`）；每个文件真实 ffprobe；如果文件父目录能被 `MetaInfoPath` / `MediaChain` 识别，会作为该文件文件名缺信息时的识别兜底。
v0.8 起直接选择的目录还会出现在快照 `folders: [FolderItem]`，点「规范命名」时目录自身和内部文件一起改名；仅选择文件时 `folders=[]`。
结果同样用 `/preview_job` 轮询，`items` 随完成项逐步追加。

### GET `/preview_job?id=<job_id>`

返回预览任务当前快照（`mode: "file" | "directory" | "selection"`）：

```json
{
  "mode": "selection",
  "job_id": "uuid-hex",
  "state": "running" | "done" | "error",
  "directory": "/common/parent" | null,
  "directory_recognition": { ... } | null,
  "items": [PreviewItem],
  "folders": [FolderItem],
  "summary": {"total": 2, "ready": 2, "unrecognized": 0, "error": 0, "same": 0, "warning_count": 0},
  "total": 291,
  "processed": 62,
  "batch_limit": 500,
  "error": null
}
```

`total` 是计划处理总数，`processed` 是已完成数；`summary` 只统计当前已完成的 `items`。`state=done` 表示全部完成。
任务只存在插件实例内存中，TTL 约 30 分钟；重启/重载插件后需重新预览。
多选/目录任务完成后的快照额外包含 `batch_analysis`（源季与制作组分析；`group_conflict` / `cross_season_group_conflict` / `message` / `seasons`）与 `batch_applied`（最近一次批次配置，未应用为 null）。

#### FolderItem（v0.8）

`folders` 元素结构与 `PreviewItem` 类似，额外有 `kind:"folder", is_folder:true`，`ext=""`、`probe:{}`、`fields:[]`。
`recognized` 是目录/主媒体项的识别（v0.9 起优先与内部规范后的媒体项一致）。`new_name` 由 `naming.build_folder_name_for_items` / `build_folder_name_from_file` 从规范文件名推导：
电影文件夹 = 规范文件名去扩展名；电视剧单季 = 去集号保留 `Sxx`；电视剧跨季（内部 season>1 种）= 再去掉 `Sxx`；多部不同电影的合集默认 `status:"collection"`、`new_name=old_name`（保留原名，可手动覆盖改名）。所有文件夹项仍可通过 `/rename` 的 `new_name` 手动覆盖。
`status` 可为 `ready | same | collection | unrecognized | error`，同级 `preview_token`；目录名与内部 `items` 的 token 独立。文件夹项在子媒体预览完成（或批次重算后）生成/更新。

### POST `/tv_options`

读取 TMDB 电视剧选项（v0.6）。请求：

```json
{"tmdb_id": 95842, "episode_group_id": "可选，剧集组 id"}
```

`data`: `{"tmdb_id", "title", "original_name", "first_air_date", "original_language", "seasons": [{"season_number", "name", "episode_count", "air_date"}], "episode_groups": [{"id", "name", "type", "group_count", "episode_count", "description"}]}`。
传 `episode_group_id` 时额外返回 `group_seasons: [{"order", "name", "episode_count", "default_season"}]`：
`order` 是剧集组内的季号；`default_season` 是该组季单集常见的 TMDB 原始季号（用于 UI 默认输出季）。
例如《庆余年》`tmdb_id=95842` 有 4 季、1 个剧集组「庆余年 特别版」`68847d7b65f0807e59d9abe7`，组内 order=1 为「第一季 特别版」25 集、默认输出季 0。

### POST `/batch_apply`

按批次基准重新计算一个已完成的多选/目录预览任务（v0.6）。请求：

```json
{
  "job_id": "预览任务 id",
  "tmdb_id": 95842,
  "season": 0,
  "episode_group_id": "68847d7b65f0807e59d9abe7 或 null",
  "group_season": 1,
  "baseline_path": "/abs/基准集.strm",
  "shared_provenance": {"edition": "", "web_source": "NF", "resource_type": "WEB-DL", "remux": false, "release_group": "CMCT"},
  "shared_recognition": {"可选：title/original_title/en_title/original_language/year"},
  "confirm_cross_season": false
}
```

- 仅当原任务 `state=done`，使用任务初始快照（`_base_items`）重算，不重新 ffprobe；旧预览 token 全部失效。
- 系列 TMDB 字段按 `tmdb_id` 获取并共享（标题、原始标题、英文标题、原语种、年份、类型=电视剧），可再叠加 `shared_recognition`。
- 每集季集：无剧集组时 `target_season=season`、`target_episode` 取该集原集号；有剧集组时用 `episode_group_id + group_season` 定位组内季，
  按剧集组同 `order` 合并规则（逻辑集号从 1 递增）映射目标集号，`target_season` 仍为显式 `season`（输出季号可覆盖）。
- `shared_provenance` 只共享 `edition / web_source / resource_type / remux / release_group`（来源列标「批次基准」）；
  `revision` 不共享、保留每集原值；ffprobe 每项独立实测。
- 每项返回 `batch_applied=true, batch_source_season, batch_source_episode, batch_target_season, batch_target_episode, needs_review, batch_differences[]`；
  `revision` 或 ffprobe 与基准集不同时 `needs_review=true` 并列入差异，UI 从批量确认中排除，可逐集确认。
- 若 `batch_analysis.group_conflict=true` 且不是 `confirm_cross_season=true`：返回 `data.applied=false, requires_confirmation=true, batch_analysis`，不改动 items。
  确认后再次调用 `confirm_cross_season=true` 才应用；跨季制作组不同会在 `batch_analysis.message` 给出各季制作组。
- 成功返回 `data` 为更新后的任务快照，`applied=true, requires_confirmation=false`；确认改名仍走 `/rename`（每集独立 token/记录），
  批次人工字段保存在各集谱系修正中，后续预览继续生效。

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
  "candidates": [],
  "origin_path": "/abs/最初的原始文件.strm",
  "origin_name": "最初的原始文件.strm",
  "origin_directory": "/abs",
  "lineage_id": "内部关联 id 或 null",
  "lineage_rename_count": 1,
  "origin_is_current": false,
  "applied_candidate": null,
  "applied_overrides": {},
  "correction_touched": false,
  "batch_applied": false,
  "batch_source_season": null,
  "batch_source_episode": null,
  "batch_target_season": null,
  "batch_target_episode": null,
  "needs_review": false,
  "batch_differences": []
}
```

- 插件改名过的文件再次预览时，`recognized / provenance / filename_value / new_name` 都按 `origin_path/origin_name`（最初文件名）计算；
  `path` 是当前物理文件，用于 ffprobe 和实际 rename。`old_name` 仍是当前实际文件名。
- `status=ready` 可 `rename`；`same` 表示自动生成新名与当前名相同（仍签发 token，支持手动改名）；`unrecognized` 时 `new_name` 为空。
- `applied_candidate/applied_overrides` 是本次生效的人工修正（显式传入或沿用已保存）；`correction_touched` 表示本次是否显式覆盖，
  确认改名时把生效修正保存到该文件。
- `recognized.type == "电影"` 时，`recognized.season / episode / season_episode` 一律为 `null/null/""`（即使 `meta.season_episode` 从文件名解析到了 SxxEyy），`fields` 也不会出现季集。
- `provenance.release_group` 等为空时，可用 `MetaInfoPath.resource_team / resource_type / web_source` 兜底。
- `probe.audio_tracks` 列出全部音轨；`probe.subtitle_count` / `probe.subtitle_tracks` 列出内嵌字幕
  （`index, codec, codec_name, language, title, default, forced, hearing_impaired`）。外挂 `.srt/.ass` 不属于视频流。
- `fields` 五列对比：`value` + `source` 是最终采用的值/来源（人工编辑字段 `source` 为「手动修正」，批次共享原文件名信息为「批次基准」）；`probe_value` 是 ffprobe 候选；`filename_value` 是原文件名/目录名推断候选；没有就是空字符串。人工覆盖识别字段或原文件名推断字段时，`filename_value` 仍保留修改前从原文件名/宿主 meta 得到的真实候选，不会变成人工值（v0.5.4）。
- 字段明细固定返回 20 行，顺序为：`main_title, second_title, year, edition, episode, resolution, platform, source, remux, video_codec, video_bit, effect, fps, audio_codec, audio_channels, atmos, audio_count, revision, release_group, file_ext`。没有值或未进入最终文件名的字段 `value` / `source` 为空字符串（`probe_value` / `filename_value` 可仍有候选值）。
- 传 `candidate` 时：用该 `(media_source, media_id)` 锁定候选，重新做媒体详情；只对单文件。
- 分辨率：同时求宽度档和高度档取较高档（1440x1080 → `1080p`，3840x1600 → `2160p`）。

### POST `/candidates`

请求：`{"path": "/abs/file", "query": ""}`
`data`: `{"query": "孤独摇滚！", "candidates": [{media_source, media_id, tmdb_id, title, en_title, original_title, year, type}, ...]}`
（用 `MediaChain().async_search`；query 默认取 `MetaInfoPath(path).name`）。

### POST `/rename`

请求：`{"path": "/abs/old.strm 或 /abs/old_folder", "preview_token": "<上次 preview 的 token>", "new_name": "可选，手动新文件名/文件夹名"}`
`data`: `{"id": "记录id", "original_path": "...", "new_path": "...", "new_name": "...", "origin_path": "...", "origin_name": "...", "updated": false}`

- 必须先有匹配的 preview_token（只能成功使用一次，TTL 30 分钟），且重新校验：存在、旧名==预览 old_name、目标不存在、new_name 合法且不跨目录。
- `new_name` 可选：用于手动文件名覆盖（文件必须保留原扩展名，不得含 `/ \ NUL`、不得为 `.`/`..`）；文件夹不要求扩展名；不传则使用预览生成的新名。
- **取消根目录白名单校验**；只要求绝对路径 resolved 且仍在同一父目录内。
- 执行 `Path.rename`。第一次由插件改名某文件：新建一条记录（最初 A→新名），保存其人工修正。
- 同一文件（插件自己改过名的当前路径）再次规范命名：**更新原记录**为「最初 A→最新名」，`updated=true`、记录 `id` 不变；
  不保留中间错误名的记录。接口返回的 `original_path/original_name` 仍是最初基准 A，`origin_path/origin_name` 同值。
- 文件夹 token（`is_folder=true`）：校验源为目录、目标不存在、同父目录后改名；写入 `kind:"folder", media_type:"文件夹"` 的历史记录；同时把未消费子项 preview token 的 `path/new_path` 和已有子项历史 `new_path`、谱系 `current_path` 从旧目录迁移到新目录。
  前端批量确认必须按「内部文件在前、文件夹最后」顺序调用，文件夹改名后其子项仍可用更新后的 token 逐集确认。

### GET `/history`（可带 `?limit=N`，省略即全部）

本地旧版历史接口也支持 `page`、`page_size` 和 `q`。指定 `page` 时按页返回记录及匹配总数，忽略 `limit`。本地与网盘合并的任务记录请使用 `/tasks`。

`data`: `{"items": [...全部记录...], "total": 总记录数}`（按 `ts` 新在前）。
记录字段：`id, ts, original_path, new_path, original_name, old_name, new_name, title, tmdb_id, media_source, media_id, year, media_type, size, status:"completed"|"undone", undone_at, warnings, lineage_id, origin_path, origin_name, origin_directory, lineage_step`；v0.8 文件夹记录额外 `kind:"folder"`、`media_type:"文件夹"`、`size:null`、`lineage_id:null`。

- v0.4 起不再把存储截断到 200 条，`/history` 默认返回全部记录（`limit` 可选，仅用于 API 调用方自行限制）。
- `size` 为改名时源文件字节数（旧记录可能没有）。
- v0.5 起一条记录代表某个插件管理文件的**最新状态**：`original_path/original_name` 永远是插件第一次接手时的 A，
  `new_path/new_name` 是当前最新名；多次重新规范只更新这一条（`lineage_step` 为 1），不保留中间名。
- 插件不记录外部改名：若外部把输出文件改名/移动/删除，旧记录仍指向原 `new_path`；再次按旧路径预览会返回路径不存在提示，
  不会自动关联新名字文件。外部改名后的新文件按全新文件首次处理。

### POST `/rollback`

请求：`{"id": "记录id"}`
`data`: 同一条 history item；把当前最新 `new_path` 改回最初的 `original_path`（A），状态 `undone`，补 `undone_at`；
同时移除该文件的最初文件名关联与保存的人工修正（下次再规范 A 视为全新首次）。校验 original 不存在、new 存在。
v0.8 文件夹记录（`kind:"folder"`）：把新目录改回原目录，并把其下子项历史的 `new_path` 与谱系 `current_path` 从新目录迁回原目录。普通文件回滚时若原父目录不存在，会提示先回滚父文件夹。

## 前端组件

- `VideoNormalizerPanel.vue` 提供「文件浏览」和「任务记录」两个标签。`RenameWorkspace` 用 `v-show` 保留浏览状态，`HistoryWorkspace` 每次进入时查询 `/tasks`。
- `RenameWorkspace.vue`：**v0.7 复刻 MP 文件管理**：深/浅主题跟随；「本地」+ 面包屑 + 返回上一级，点击「本地」展开绝对路径输入；
  工具条含「目录树」懒加载侧栏（展开当前路径并高亮）、通配符搜索（`*` `?`）、`Aa` 忽略大小写开关、「选择」多选模式；
  列表列文件名/大小/修改时间/三点菜单，表头可排序，首批 200 项、加载更多每次 +200；
  普通模式点击文件夹名进入下一级、点击媒体文件或行菜单「规范命名」打开单文件预览；文件夹行菜单「规范命名」为递归目录预览；
  选择模式可勾选文件夹和媒体文件、全选、Shift 连续选择，工具条「规范命名」调用 `/preview_selected`（文件夹由后端递归展开）；
  行菜单仅保留「规范命名」一项。
  v0.8 预览弹窗精简为统一「规范命名」：去掉顶部重复统计、目录级识别行、长段说明与零值筛选；媒体项/字段明细默认折叠，文件夹作为独立卡片展示旧名→新名与可编辑的「文件夹新名」。
  面板按内容显示：电影（文件或文件夹）不显示电视剧套用；电视剧单集/文件夹显示紧凑「电视剧套用」（基准集按需、TMDB ID、加载、剧集组、组内季、输出季、共享字段、应用到本批、差异/制作组冲突确认）。
  多选超过 5 个媒体项才显示搜索/状态筛选，分页只在超过一页时显示；底部「确认改名（N）/确认一致项（N）」包含可改名的文件夹项，执行顺序内部文件→文件夹。
  v0.9 文件夹卡片显示从规范文件名推导的新名；多部电影合集显示「合集目录」并提示默认保留原名、可手动填写新名，未手动改名时不计入「确认改名（N）」。
  关闭有改名发生的弹窗后自动刷新当前目录。
  识别成功的预览项（以及目录级识别）会显示「在 TMDB 查看 ↗」链接：`target="_blank"`，电影用 `/movie/{tmdb_id}`、剧集用 `/tv/{tmdb_id}`。
  v0.5 预览弹窗增加「人工纠错」面板（TMDB ID + 类型 → 重新识别；手动编辑识别字段 → 应用并重算；恢复自动识别）
  与可编辑的新文件名输入框；保存过修正后显示 `TMDB 人工指定` / `字段已手动修正` 标签。
  v0.6 在多选/递归目录任务完成后增加「电视剧批次基准」面板：基准集选择、TMDB 剧集 ID 加载、剧集组与组内季选择、输出季号、
  共享原文件名信息、应用到全部；跨季制作组冲突时显示继续统一/取消分批二选一；应用后显示批次标签、映射标签与差异列表；
  需确认差异项在筛选栏单独计数并从「确认一致项」批量按钮中排除。
- `HistoryWorkspace.vue` 提供状态筛选、跨页搜索、任务树、规格例外、重新命名和恢复原名。每页 20、50 或 100 条。运行期间每 1.8 秒增量更新当前页和已展开的任务，切到后台暂停轮询，恢复可见后立即更新。
- `Config.vue`：只有启用开关；不再编辑根目录。
- `Page.vue` / `AppPage.vue`：复用上述面板，分别用于插件详情弹窗与侧栏全页。

## 状态/错误约定

- 所有时间用 `datetime.now().astimezone().isoformat(timespec="seconds")`。
- 所有路径比较用 `Path.resolve()`；普通重命名仅改文件名（同目录），后台附加内容归类及其恢复使用服务端固定路径，不允许目录穿越或换目录。
- 所有文件操作受 MoviePilot 进程的操作系统权限约束。

## v1.0 操作分组

同一次确认发出的各个 `POST /rename` 请求共享可选的 `operation_id`（32 位小写十六进制字符串）。缺失或格式不符时服务器逐条生成。该值随记录由 `GET /history` 返回，旧记录可缺省。重复改名仍按文件谱系合并，保留最新操作标识和最初名称。

`POST /rollback` 可附加 `operation_id`，如与记录不符则拒绝。客户端按父目录、子目录、文件的顺序逐条撤销，出现失败立即停止。此操作不具备跨请求原子性。

## v1.1 剧集纠错

- `POST /candidates` 可传 `tv_only: true`，按电视剧类型搜索。
- `POST /batch_apply` 的可选 `episode` 仅适用于单文件且未使用剧集组的预览，接受正整数。缺省或 null 延续原映射。
- `POST /preview` 对单个文件纠错时可附 `parent_job_id`，返回原任务更新后的快照，仅重算原任务中包含该文件的文件夹。多作品保留目录原名。客户端保留手填目录名和勾选状态。
