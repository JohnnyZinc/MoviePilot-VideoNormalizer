# MoviePilot V3.3.8 插件后端契约（实机源码调研）

调研对象：NAS 上真实 `moviepilot` 容器（MoviePilot v3.3.8，FFprobe 8.1.1）。
下文所有 `文件:行号` 均指容器 `/app` 下的实际安装源码（即 `app/...`）；所有结论均已按源码核对，只读调研，未改容器。

适用：`VideoNormalizer`（视频规范命名）插件的后端实现。目录约定 `plugins.v3/videonormalizer/__init__.py`。

---

## 0. 一页清单

- 主类继承 `app.sdk.plugin._PluginBase`（不要再从 `app.plugins` 导入 V2 基类）。
- 必须实现的 6 个抽象方法：`init_plugin`、`get_state`、`get_api`、`get_form`、`get_page`、`stop_service`。
- `get_api()` 中 `path` 是相对路径（以 `/` 开头）；最终 URL 是 **`/api/v1/plugin/<插件ID><path>`**。
- `get_api()` 的 `auth` 默认 `"apikey"`（只认 API Key）；**给 Vue 页面调用的接口必须显式写 `"auth": "bear"`**（同时接受网页登录态 JWT 和 API Key）。
- 视频识别最直接的入口是 `await MediaChain().async_recognize_by_path(str(path))`，返回 `Context`（`ctx.media_info` 可能是 None）。
- 或者：`MetaInfoPath(Path(path))` → `await MediaChain().async_recognize_by_meta(metainfo=parsed)` → `MediaInfo | None`。
- `MediaInfo` 没有 `episode` 字段：季集看 `ctx.meta_info.begin_season / begin_episode`（或 `ctx.meta_info.season / episode`）。
- `MediaInfo` 的图是 `poster_path` 等 path，不是 URL；取 URL 用 `media.get_poster_image()` / `get_backdrop_image()`。
- V3 **没有** `tmdbid` 参数：`recognize_media(tmdbid=...)` 会 TypeError；要锁定 TMDB 候选用 `media_source=MediaSource.TMDB, media_id=str(tmdb_id)`。
- FFprobe 参考实现：`app/plugins/ffprobenamingsupplement/__init__.py`（`_run_ffprobe`、`_probe_to_rename_fields` 等，见 §4）。它只挂在整理事件上，不能直接复用为手动调用，但逻辑可照抄。
- 插件数据目录：`self.get_data_path()` → `/config/plugins/<PluginID>/`；`save_data/get_data` 存在数据库 JSON 列（适合少量历史，见 §7）。
- 本地开发：容器 env `PLUGIN_LOCAL_REPO_PATHS` + `PLUGIN_AUTO_RELOAD`（见 §6）。当前容器没有设置这两个 env。

---

## 1. `_PluginBase` 的类属性、抽象方法和生命周期

入口：`from app.sdk.plugin import _PluginBase`（`app/sdk/plugin/__init__.py:37-65` 的 `_EXPORTS` 重导出，`__all__` 声明在 65 行）。
基类：`app/sdk/plugin/base.py:43` 的 `class _PluginBase(metaclass=ABCMeta)`。

### 1.1 必须实现的 6 个抽象方法

| 方法 | 精确签名（v3.3.8） | 出处 |
|---|---|---|
| `init_plugin` | `def init_plugin(self, config: Optional[Dict[str, Any]] = None) -> None` | `base.py:82` |
| `get_state` | `def get_state(self) -> bool` | `base.py:97` |
| `get_api` | `def get_api(self) -> List[Dict[str, Any]]` | `base.py:126` |
| `get_form` | `def get_form(self) -> Tuple[Optional[List[Dict[str, Any]]], Dict[str, Any]]` | `base.py:148` |
| `get_page` | `def get_page(self) -> Optional[List[Dict[str, Any]]]` | `base.py:156` |
| `stop_service` | `def stop_service(self) -> None` | `base.py:358` |

这 6 个都带 `@abstractmethod`，没实现就无法实例化。`init_plugin(config)` 在插件加载/重载时收到当前已保存的配置字典；请把它存到实例状态（如 `self._enabled`）。`get_state()` 返回 False 时，宿主不会注册该插件的命令/服务/侧栏（`projection.py:77-87`、`:328-343` 等都用 `plugin.get_state()` 过滤）。

### 1.2 常用可选钩子（都有默认实现，返回 None/pass）

| 方法 | 签名/说明 | 出处 |
|---|---|---|
| `get_render_mode` | `@staticmethod -> Tuple[str, Optional[str]]`，默认 `("vuetify", None)` | `base.py:118-123` |
| `get_command` | `@staticmethod -> Optional[List[Dict[str, Any]]]`，远程命令 | `base.py:104` |
| `get_service` | `-> Optional[List[Dict[str, Any]]]`，定时任务（cron/interval） | `base.py:164` |
| `get_dashboard_meta` / `get_dashboard` | 仪表板 | `base.py:201` 起 |
| `get_sidebar_nav` | Duck-typed hook：**基类没声明**，但宿主 `projection.contracts` 会识别（`contracts.py:55`），只对 Vue 模式有效 | `projection.py:328-398` |
| `get_database_models` / `get_database_migrations` | 插件自有数据库模型 | `base.py:332/344` |
| `get_agent_tools` | 给内置 AI 的工具 | `base.py` 约 300 行起 |

### 1.3 类属性

基类显式声明的字符串：`plugin_name: Optional[str] = ""`（`base.py:54`）、`plugin_desc: Optional[str] = ""`（`:56`）、`plugin_order: Optional[int] = 9999`（`:58`）、`is_clone: bool = False`（`:60`）、`plugin_source_id: Optional[str] = None`（`:62`）。
插件通常还按官方骨架声明以下**约定类属性**（宿主通过 `getattr` 读取，没有写进基类注解）：`plugin_icon`、`plugin_version`、`plugin_author`、`author_url`、`plugin_config_prefix`、`auth_level`。官方 `ffprobenamingsupplement` 的完整样例在 `app/plugins/ffprobenamingsupplement/__init__.py:23-37`（`plugin_name` 到 `auth_level`）。

**`plugin_version` 与 `package.v3.json` 的关系**：`package.v3.json` 是插件市场索引（根目录，键名 = 插件 ID），其中 `version` 用于市场展示、更新检测和安装；插件类里的 `plugin_version` 是运行态版本。两者必须保持同一个字符串（官方仓库还有 `check_plugin_versions.py` 强制校验）。`package.v3.json` 还可用 `system_version`（pip 版本约束，如 `>=3.3.0,<4`）控制可安装的宿主版本。

### 1.4 最小可运行骨架

```python
from typing import Any, Dict, List, Optional, Tuple
from app.sdk.plugin import _PluginBase

class VideoNormalizer(_PluginBase):
    plugin_name = "视频规范命名"
    plugin_desc = "手动预览并规范化重命名本地视频文件"
    plugin_icon = "https://example.com/icon.png"  # 或复用官方 icons 文件名
    plugin_version = "0.1.0"                       # 必须与 package.v3.json 的 version 相同
    plugin_author = "your-name"
    author_url = "https://github.com/your-name"
    plugin_config_prefix = "videonormalizer_"
    plugin_order = 50
    auth_level = 1

    def init_plugin(self, config: Optional[Dict[str, Any]] = None) -> None:
        cfg = config or {}
        self._enabled = bool(cfg.get("enabled", False))
        self._allowed_roots = list(cfg.get("allowed_roots") or ["/mnt/user/media/影视库"])

    def get_state(self) -> bool:
        return getattr(self, "_enabled", False)

    def get_api(self) -> List[Dict[str, Any]]:
        return [{"path": "/roots", "endpoint": self.api_roots,
                 "methods": ["GET"], "auth": "bear", "summary": "列出允许的根目录"}]

    async def api_roots(self) -> dict:
        return {"success": True, "message": "", "data": {"roots": self._allowed_roots}}

    def get_form(self) -> Tuple[Optional[List[Dict[str, Any]]], Dict[str, Any]]:
        return ([{"component": "VForm", "content": [
                    {"component": "VSwitch", "props": {"model": "enabled", "label": "启用插件"}},
                 ]}],
                {"enabled": False, "allowed_roots": ["/mnt/user/media/影视库"]})

    def get_page(self) -> Optional[List[Dict[str, Any]]]:
        return []

    @staticmethod
    def get_render_mode() -> Tuple[str, Optional[str]]:
        return "vuetify", None   # 先 vuetify，接 Vue 后改成 ("vue", "dist/assets")

    def stop_service(self) -> None:
        pass
```

---

## 2. `get_api()` 注册路由的精确契约

### 2.1 声明项与最终 URL

`get_api()` 返回 `List[Dict[str, Any]]`。每项的键（见 `base.py:126-146` 的 docstring；实现消费见 `projection.py:88-113` 与 `adapters/web/plugin/routes.py:155-169`）：

```python
{
    "path": "/preview",        # 必须以 / 开头，相对插件根
    "endpoint": self.api_preview,  # 可 sync 也可 async；普通函数/方法均可
    "methods": ["POST"],       # FastAPI 的 methods
    "auth": "bear",            # 可选；省略时 = "apikey"
    "summary": "...", "description": "...",
    "response_model": SomeModel,   # 可选，任何 add_api_route 参数会原样传入
    "allow_anonymous": False,  # 可选；True 时无任何鉴权依赖
}
```

- `projection.py:105`：`api["path"] = f"/{plugin_id}{api['path']}"` —— 宿主先拼插件 ID。
- `factory.py:440-449`：`prefix=f"{get_runtime_setting('API_V1_STR')}/plugin"`；`API_V1_STR` 默认 `/api/v1`（`runtime/config.py:320`）。
- 所以 **完整 URL = `http://<MP>:<port>/api/v1/plugin/VideoNormalizer/preview`**。`path` 若写成 `"preview"`（没 `/`）就会拼成 `/VideoNormalizerpreview`，务必以 `/` 开头。
- `routes.py:169` 直接 `self._app.router.add_api_route(**api, tags=["plugin"])`，因此 FastAPI 标准参数（`response_model`、`status_code`、`dependencies` 等）都可用。
- 路由是动态注册的：插件安装/重载后宿主会 `register_plugin_api(plugin_id)`（`api/endpoints/plugin.py:148-157` 的 `register_plugin`；重载调用见 `manager.py:642-653`），**不需要也不应该**自己创建 `APIRouter` 或 `app.include_router`。

### 2.2 endpoint 参数怎么收

因为 route 直接交给 FastAPI，参数按 FastAPI 规则从函数签名推导：

- **GET query**：直接用参数 + `Query` 默认值即可。实机例子 `plugins/p115strmhelper/api.py:196-197`：
  ```python
  from fastapi import Query
  async def api_search(self, page: int = Query(default=1, ge=1), limit: int = Query(default=20)):
      ...
  ```
- **POST JSON（简单）**：声明 `request: Request`，自己 `await request.json()`。实机例子 `plugins/p115strmhelper/__init__.py:2322-2327`（其 `get_api` 在 451-457 声明 `"path": "/save_config", "methods": ["POST"], "auth": "bear"`）：
  ```python
  from fastapi import Request
  async def api_preview(self, request: Request) -> dict:
      data = await request.json()
      path = data.get("path")
      ...
  ```
- **POST JSON（Pydantic）**：FastAPI 也支持在签名里写 `body: PreviewBody`（Pydantic BaseModel）自动解析；但 `Request` 最不容易和宿主包装冲突。V3 官方 FAQ 也只要求普通 JSON endpoint 声明 `response_model`。
- 路径参数（`/file/{name}`）、`Query(...)` 均可，因为走的是标准 `APIRoute`。

### 2.3 返回值：可以直接返回 dict

`routes.py:165-169` 的注释明确：“插件 API 自行决定响应结构，不使用宿主统一 Response 路由”，宿主**不会**替你包一层 `{success,message,data}`。所以：

- 直接 `return {"success": True, "message": "", "data": {...}}` 或 `return {"ok": True, ...}` 都会被 FastAPI 序列化成 JSON。
- 也可以返回 Pydantic model / `JSONResponse`；声明 `response_model` 时 FastAPI 会按它校验。
- 建议自家前后端约定统一 envelope（`success: bool`、`message: str`、`data: ...`），这样 Vue 的 `api` 调用和错误提示最好处理。**注意**：若使用 Vuetify JSON 页面的 `events.click.api`，宿主的普通数据客户端会严格校验三字段 envelope（`success/message/data`）；Vue `api` 收到的是 endpoint 最终 payload，裸 dict 也行。两种都要保证自己前后端一致。

### 2.4 认证：`auth` 默认 `apikey` 到底怎么验；Vue 页面怎么调

`routes.py:158-163`：

```python
allow_anonymous = api.pop("allow_anonymous", False)
auth_mode = api.pop("auth", "apikey")          # 省略时是 apikey
if not allow_anonymous:
    authentication = Depends(self._verify_token if auth_mode == "bear" else self._verify_apikey)
    ...
```

- `apikey`（默认）→ `verify_apikey`（`adapters/web/security/access.py:397`）：只接受固定 API Token，读取 `X-API-KEY` header（`access.py:48-51`）或 `apikey` query 参数（`:53-56`）。适合外部脚本/curl，**不接受网页登录的 Bearer JWT**。
- `bear` → `verify_token`（`access.py:307`）：依次接受 JWT Bearer（网页登录态）、API Key、`api_token` 兼容令牌。**Vue 远程组件（Page/AppPage）通过宿主注入的 `api` 调用时，后端必须用 `auth: "bear"`**——官方 FAQ 明确这么建议，`p115strmhelper` 等所有 UI 接口也都用 `"bear"`（`p115strmhelper/__init__.py:323-355`）。
- `allow_anonymous: True` → 不挂任何认证依赖，只用于公开的 302 跳转等；**重命名/文件操作绝不能加**。
- 外部手工测试：
  ```powershell
  curl.exe -H "X-API-KEY: <API_TOKEN>" "http://<mp>:3000/api/v1/plugin/VideoNormalizer/roots"
  curl.exe -H "X-API-KEY: <API_TOKEN>" -H "Content-Type: application/json" `
    -d '{\"path\":\"/mnt/user/media/影视库/...\"}' `
    "http://<mp>:3000/api/v1/plugin/VideoNormalizer/preview"
  ```
  `API_TOKEN` 在 `/config/app.env`（键名，不输出值）。Vue 页面用 `props.api.get("plugin/VideoNormalizer/roots")`；`baseURL` 已经包含 `/api/v1/`，不要重复拼 `api/v1`（官方 FAQ 17）。

---

## 3. 媒体识别：当前 v3.3.8 的精确签名与返回对象

### 3.1 `MediaChain.async_recognize_by_meta` / `async_recognize_by_path`

`from app.chain.media import MediaChain`（`chain/media/facade.py:162`，Singleton）。以下签名与 `inspect.signature` 实测一致：

```python
# app/chain/media/recognition.py:443
async def async_recognize_by_meta(
    self,
    metainfo: MetaBase,
    media_source: Optional[MediaSource] = None,
    episode_group: Optional[str] = None,
    obtain_images: bool = False,
    mtype: Optional[MediaType] = None,
    music_type: Optional[str] = None,
    *,
    media_id: Optional[str] = None,
) -> Optional[MediaInfo]: ...
```

```python
# app/chain/media/path.py:1099
async def async_recognize_by_path(
    self,
    path: str,
    media_source: Optional[MediaSource] = None,
    episode_group: Optional[str] = None,
    obtain_images: bool = False,
) -> Optional[Context]: ...
```

同步版存在（`recognition.py:318`、`path.py:1058`），但 API endpoint 里请用 `await` 版。`MediaChain` 门面把上述方法重新绑在类上：`facade.py:387-394`。

**另一条直接按身份查的入口**（来自 `chain/_recognition.py:802/841`，`inspect.signature` 实测）：

```python
async def async_recognize_media(
    self,
    meta: Optional[MetaBase] = None,
    mtype: Optional[MediaType] = None,
    media_source: Optional[MediaSource] = None,
    media_id: Optional[str] = None,
    episode_group: Optional[str] = None,
    cache: bool = True,
    share_meta: Optional[MetaBase] = None,
    music_type: Optional[str] = None,
) -> Optional[MediaInfo]: ...
```

**V3 的关键变化**：签名里**没有 `tmdbid`**。V2 的 `recognize_media(tmdbid=...)`/`media_source` 之外传 `tmdbid` 在 v3.3.8 会 `TypeError: got an unexpected keyword argument 'tmdbid'`。要按 TMDB 锚定：`media_source=MediaSource.TMDB, media_id=str(tmdb_id)`（成对传）。`MediaSource.TMDB.value == "themoviedb"`，不要拿字符串 `"TMDB"` 当值（`MediaSource` 枚举见 `app/schemas/types.py`；实测打印为 `themoviedb`）。

### 3.2 `async_recognize_by_path` 的返回：`Context`

`path.py:649-688`：内部先 `file_meta = MetaInfoPath(Path(request.path))`（679 行），再 `_async_recognize_with_fallback_by_meta(...)`，最后 `_path_context(file_meta, mediainfo)`。

`_path_context` (`path.py:723-732`)：有结果返回 `Context(meta_info=meta, media_info=info)`；**没识别到也返回 `Context(meta_info=meta)`，`media_info` 为 None**。所以：

```python
ctx = await MediaChain().async_recognize_by_path(str(path), obtain_images=False)
if ctx is None or ctx.media_info is None:      # 不能只判断 ctx
    ...  # 识别失败 → 走候选搜索
media = ctx.media_info                           # 对视频通常是 MediaInfo
parsed = ctx.meta_info                           # MetaInfoPath 的解析结果（季/集在它这里）
```

`Context` dataclass 的字段（`app/domain/context.py:2407` 起，`inspect.signature`）：`meta_info: MetaBase|None`、`media_info: MediaInfo|MusicInfo|None`、`torrent_info`、`media_recognize_fail_count`、`resource_source`、`match_source`、`candidate_recognized`、`media_info_is_target`、`match_status`、`match_reason`、`allowed_episodes`、`selected_episodes`、`confirmed_full_coverage` 等。我们能用的是前两个。

### 3.3 `MetaInfoPath`：它是函数，不是类；返回 MetaBase/MetaVideo

`from app.sdk.media import MetaInfoPath`（`app/sdk/media.py` 在 `__all__` 里导出了 `MetaInfoPath`，同文件导出 `MediaInfo`、`MetaInfo`、`MetaVideo`、`MetaBase`）。

准确签名（`app/domain/metainfo.py:647`，`inspect.signature` 验证）：

```python
def MetaInfoPath(path: Path, custom_words: Optional[List[str]] = None, force_video: bool = False) -> MetaBase
```

它**不联网**，只做本地文件名/目录名解析。实测：

```python
from pathlib import Path
from app.sdk.media import MetaInfoPath
m = MetaInfoPath(Path("/mnt/user/media/影视库/电影/华语电影/宝贝计划(2006)/宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm"))
type(m)               # app.domain.meta.metavideo.MetaVideo（MetaBase 子类）
m.name                # '宝贝计划'
m.cn_name             # '宝贝计划'
m.year                # '2006'（str）
m.begin_season, m.begin_episode
m.resource_pix        # '1080p'
m.video_encode        # 'x265 10bit'
m.video_bit           # '10bit'
m.audio_encode        # 'AC3 3Audios'
m.resource_type       # 'BluRay'
m.resource_team       # 'CMCT'
m.resource_effect     # None
m.web_source          # None
```

**字段名（来自 dataclass fields 实测，不要猜）**：

| 分组 | 属性 |
|---|---|
| 标题 | `name`（解析出的标题/`cn_name` 的中文名或外文名），`cn_name`，`en_name`，`original_name`，`type`（`MediaType`） |
| 年份 | `year`（`str \| int \| None`） |
| 季集 | `begin_season` / `end_season` / `total_season`，`begin_episode` / `end_episode` / `total_episode`，`season`，`episode`，`season_episode`，`episode_list`，`episode_group` |
| 文件名资源标签 | `resource_type`（BluRay/WEB-DL...），`resource_pix`（1080p），`resource_effect`（HDR 等），`video_encode`，`video_bit`，`audio_encode`，`web_source`，`resource_team`（制作组），`part`，`fps`，`content_variant`，`customization` |
| 原始 | `org_string`，`subtitle`，`isfile`，`apply_words`，`media_source`，`media_id`（解析出的 `{tmdbid=...}` 等，可为 None） |

- **坑：`m.title` 是原始整串（包扩展名），不是解析后的标题**（实测上面例子 `m.title == '宝贝计划(2006)-...-CMCT.strm'`）。用 `m.name` / `m.cn_name` 作为「文件名识别标题」；最终输出标题仍用 `MediaInfo`（TMDB）的 `title` 等。
- `m.to_dict()` 里还会额外出现 `season_episode`、`edition`、`name`、`episode_list`（`to_dict` 实测 keys），方便直接 JSON。
- `MetaInfoPath` 会把父目录名字也纳入解析（所以目录名 `孤独摇滚！(2022)` 会被参考）；但同一个路径如果同时有年份/季集冲突，以它自己的规则为准。传入必须 `Path` 对象，不要传 str（签名是 `Path`）。

### 3.4 `MediaInfo` 可用的准确字段（`app/domain/context.py:1907` 的 dataclass）

以下按 `dataclasses.fields(MediaInfo)` 实测（共 72 个字段），常用：

| 用途 | 字段（准确名） | 行号 |
|---|---|---:|
| 身份 | `media_source: MediaSource \| None`，`media_id: str \| None`，`tmdb_id: int \| None`，`imdb_id: str \| None`，`tvdb_id`，`douban_id`，`bangumi_id`，`anilist_id`，`anidb_id`，`collection_id` | 1988-2007 |
| 类型 | `type: MediaType \| None`（值如 `MediaType.TV` / `.MOVIE`；`str(type)` 显示中文 `电视剧`） | 1991 |
| 标题 | `title`，`en_title`，`hk_title`，`tw_title`，`sg_title`，`original_title`，`original_name` | 1992-1996, 2009, 2046 |
| 年份/语言 | `year: str \| None`，`original_language: str \| None`，`release_date`，`first_air_date` | 1997, 2008, 2010, 2038 |
| 季 | `season: int \| None`（**只有这一个，没有 episode**） | 1998 |
| 图片 | `poster_path`，`backdrop_path`，`logo_path`（是 TMDB path，不是 URL） | 2011-2013 |
| 其他 | `vote_average`，`overview`，`genres`，`actors`，`directors`，`number_of_episodes`，`number_of_seasons`，`seasons: dict[int,list[int]]`，`season_info` 等 | 2015-2059 |

- **`MediaInfo` 没有 `episode` / `episode_title` 字段**（`'episode' in MediaInfo.__dataclass_fields__` → False）。季集从 `ctx.meta_info.begin_season` / `begin_episode` 或 `ctx.meta_info.season_episode` 取。
- 取图 URL 用方法：`media.get_poster_image(default=None)`、`media.get_backdrop_image(default=False)`、`media.get_message_image(default=None)`（`inspect.signature` 实测；均返回 `str | bool`）；或者 `media.poster_path` 自己拼 TMDB 图片域名。
- `media.to_dict()` 可 JSON 序列化；`MediaInfo.from_dict()` 也可用。`media.media_source` 是枚举，若要 JSON，用 `.value`（`MediaSource.TMDB.value == "themoviedb"`）。`media.year` 是字符串；`media.tmdb_id` 是 int。
- 也可以用 `m2 = await MediaChain().async_recognize_by_meta(metainfo=parsed, obtain_images=False)` 直接拿这个 `MediaInfo`。

### 3.5 候选搜索与用 `media_source`+`media_id` 锁定候选

```python
# app/chain/media/search.py:97
async def async_search(
    self, title: str,
    media_source: Optional[MediaSource | Tuple[MediaSource, ...]] = None,
    mtype: Optional[MediaType] = None,
    limit: int = 20,
) -> Tuple[Optional[MetaBase], List[MediaInfo] | List[MusicInfo]]: ...
```

`search.py:98-113` 的实现：`_build_media_search_request(title, mtype)` 会把标题里的年份/季集拆开；影视分支走 `async_search_medias(meta=..., media_source=...)`。注意 **`limit` 只传给音乐分支**（94-95/111-112），影视分支的 `limit` 参数实际上没被转发（`search_medias` 签名只有 `meta, media_source`）；就算传 50 也是默认结果。

候选选定后：

```python
cand = candidates[0]                    # MediaInfo
media = await MediaChain().async_recognize_media(
    meta=parsed, mtype=cand.type,
    media_source=cand.media_source, media_id=cand.media_id,
)
# 或等价：
# media = await MediaChain().async_recognize_by_meta(
#     metainfo=parsed, mtype=cand.type,
#     media_source=cand.media_source, media_id=cand.media_id)
```

为什么这样能锁定：`recognition.py:445-447`（async 在 570-572）说 `request.media_id is not None` 时直接走原生识别、跳过标题辅助识别；`_accepted_recognition`（`recognition.py:316-344`）会比对 `resolve_media_identity(media=mediainfo)` 是否等于传入的 `(media_source, media_id)` 且 type 一致，不一致返回 None。`media_id` 必须与 `media_source` 成对；`media_id` 是 keyword-only（`*, media_id`）。

其它可调：`MediaSource.TMDB` / `MediaSource.Douban` 等枚举；`media_source` 也支持 tuple 表示多个来源（`search` 的标注）。直接按 TMDB ID：`media_source=MediaSource.TMDB, media_id=str(tmdb_id)`。

---

## 4. FFprobe 参考实现（官方 `ffprobenamingsupplement`）

路径：`app/plugins/ffprobenamingsupplement/__init__.py`（v3.3.8 已内置）。容器里 `which ffprobe` → `/usr/local/bin/ffprobe`，`ffprobe -version` 首行 `ffprobe version 8.1.1`。它只注册 `@eventmanager.register(ChainEventType.TransferRenameBuild)`（1060 起），**只在整理流程触发**；我们的手动插件要自己调用同样的函数/复制同样逻辑（不要依赖该插件启用）。

### 4.1 执行命令与超时

`_run_ffprobe` 在 `:995`；`FFPROBE_TIMEOUT_SEC = 30`（`:35`）：

```python
cmd = ["ffprobe", "-v", "error", "-print_format", "json",
       "-show_streams", "-show_format", "-i", probe_target]
proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
# returncode != 0 → None；json.loads(proc.stdout)
```

在 async API endpoint 里要用 `await asyncio.to_thread(...)`（或 `run_in_executor`）包一下，别让 30 秒子进程阻塞事件循环。

### 4.2 `.strm` 解析入口

- `_resolve_probe_target(source_path: str) -> Optional[str]` 在 `:951-972`：非 `.strm` 直接返回路径；`.strm` 用 `p.read_text(encoding="utf-8-sig", errors="replace")`，`splitlines()` 找第一条非空且不以 `#` 开头的行。
- `_normalize_strm_target(raw)` 在 `:931-949`：`strip()` → 若首尾是 `"` 或 `'` 去掉 → 有 `%` 时 `urllib.parse.unquote` → `strip()`。
- 其它文件读失败/空文件返回 None，不抛异常。

### 4.3 字段映射

`_probe_to_rename_fields(probe_json) -> Dict[str,str]` 在 `:880-930` 只产生 6 个键：`videoFormat、videoCodec、videoBit、fps、effect、audioCodec`。映射函数：

| 输出键 | 逻辑 | 函数位置 |
|---|---|---:|
| `videoFormat` | `_height_to_video_format(height,width)`：先按 width 标准档（兼容 21:9 宽屏），否则 height 吸附 `_HEIGHT_SNAP_TIERS` 后分档，否则 `{height}p`；`_snap_height_to_standard` 是容差吸附（如 2158→2160） | `:559`，`:546` |
| `videoCodec` | `codec_name.lower()` → `h264/avc→H264`、`hevc/h265→H265`、`av1→AV1`、`vp9→VP9`、`vp8→VP8`、`mpeg2video→MPEG2`、`vc1→VC1`、`mpeg4→MPEG4`；否则 `codec_name.upper()` | `:595`，映射表 `:80-91` |
| `videoBit` | 依次取 `bits_per_raw_sample` → `pix_fmt` 正则 `(\d+)(le|be)`（如 yuv420p10le→10bit） → `profile` 的 `main/high N` → 有 pix_fmt 则 `8bit` → 无则 None | `:853-878` |
| `fps` | `avg_frame_rate` 优先，其次 `r_frame_rate`；`a/b` 除后 `round` 成整数（24000/1001→24；30→30）；`0/0`/`N/A`→None | `:517-545` |
| `effect` | `side_data_list` 中 dovi→DoVi；smpte2094-40/HDR10+→HDR10+；否则 `color_transfer == smpte2084`→HDR10；`arib-std-b67`→HLG；若最终仍无且 primaries/transfer 是 bt709（或空）→ `SDR` | `:789-824`，`:761-787` |
| `audioCodec` | `_format_audio_codec_label(codec_name, channel_layout, channels, dolby_atmos=...)` → "编码名[ Dolby Atmos] 声道"，如 `DTS-HD MA 5.1`、`Dolby TrueHD Dolby Atmos 7.1`、`EAC3 5.1`。DTS 档位从 `profile/codec_tag_string/tags` 的 `_audio_profile_hint` 还原：DTS-X / DTS-HD MA / DTS-HD HR / DTS-ES / DTS 96-24 / DTS Express（`:602-651`）；编码表 `:93-103`；声道标签 `_normalize_audio_channel_tag`（`:653-696`）→ `2.0/5.1/7.1` 等；Atmos 看 profile/codec_long_name/codec_tag_string/tags 含 `atmos` 或 `全景声`（`:698-725`） | `:727-760` |

### 4.4 流选择（与 MP 对齐）

`_pick_video_audio_streams(streams)` 在 `:825-851`：视频取 **第一个** `codec_type == "video"`；音频收集所有 audio，优先 `disposition.default == 1`，没有就取 `audios[0]`。

**音轨数**官方插件**没有输出**：它只取主音轨填 `audioCodec`。要 `3Audio` 需自己数：

```python
audio_streams = [s for s in probe_json.get("streams", []) if s.get("codec_type") == "audio"]
audio_count = len(audio_streams)             # → f"{audio_count}Audio"（N>1 时）
```

`_should_apply_key` (`:974-993`) 的默认「仅补全缺失」对 `audioCodec` 有特例：若已有 audioCodec 没有声道尾缀 (`\d+\.\d+$`) 会覆盖。

---

## 5. 页面、渲染模式和侧栏导航契约

### 5.1 `get_render_mode()`

`base.py:118-123`：签名 `@staticmethod def get_render_mode() -> Tuple[str, Optional[str]]`，默认 `("vuetify", None)`。`projection.remotes` (`:209-222`) 只对 `render_mode == "vue"` 生成 remote：`_remote_descriptor`（`:223-259`）找 `plugins_root/<plugin_id.lower()>/<dist_path>/remoteEntry.js`（`:271-275`）。所以：

- 先用 Vuetify JSON：不覆盖 `get_render_mode`（默认 `vuetify`），`get_form/get_page` 返回组件 JSON。
- 用 Vue 联邦：`@staticmethod def get_render_mode(): return "vue", "dist/assets"`（`p115strmhelper/__init__.py:962-967` 这样写）。构建产物必须放在 `plugins.v3/videonormalizer/dist/assets/remoteEntry.js`（目录名相对插件目录，`projection.py:271` 验证 `plugin_dir/dist_path` 下有 remoteEntry.js）。此时 `get_form()` 返回 `(None, default_dict)`、`get_page()` 返回 `[]`（实机例子 `mediaoverviewenhancer/__init__.py:78-92`：`get_render_mode`→`"vue","dist/assets"`，`get_page`→`[]`）。
- `get_render_mode()` 不是 `("vue", ...)` 时，`get_sidebar_nav` 会被过滤，`projection.remotes` 也不会加载前端。

### 5.2 `get_page()`（Vuetify JSON）最小结构

`get_page` 每次调用返回一个 Vuetify JSON `list[dict]`，不是 tuple。宿主 `api/endpoints/plugin.py:707-729` 会自行 `{"render_mode": ..., "page": page or []}`。实机 例子 `mediadownloadfolder/__init__.py:193-215`：直接构建 `page = [{"component":"VAlert","props":{...}}]` 并 append，最后 `return page`。

```python
def get_page(self) -> Optional[List[Dict[str, Any]]]:
    return [
        {"component": "VAlert", "props": {"type": "info", "variant": "tonal",
                                           "text": "选择文件并预览"}},
        {"component": "VCard", "props": {"title": "预览"},
         "content": [{"component": "VTextarea",
                      "props": {"model": "preview", "label": "新文件名"}}]},
    ]
```

- `get_form()` 返回 `(页面 JSON, 默认配置 dict)`（`base.py:148`）。宿主 `plugin_form` (`api/endpoints/plugin.py:671-696`) 会把默认和已保存配置合并：`merged_model = {**model, **(stored_config or {})}`（691）——所以默认 dict 要把所有 key 都放齐（尤其是 `v-show` 条件会用到的 key）。
- Vuetify 页面配置是 dict 树：`component`、`props`（`model` 是 v-model；`show` 控制显隐）、`content`（子组件 list）、`events`（如 `click: {api: "plugin/VideoNormalizer/preview", method: "post", params: {...}}`）。Vuetify JSON 的 `events.click.api` 走宿主普通数据客户端，**要求 `{success, message, data}` 三字段 envelope**（见官方 V3 API 响应适配指南）。
- `get_form` / `get_page` 的异常会被宿主 catch 并记日志、返回 `{}`（`plugin_form`/`plugin_page` 的 `except`）——不会给你明显的报错，所以务必自己调试。

### 5.3 侧栏全页 `get_sidebar_nav`（Vue only）

`projection.py:328-398` 的 `sidebar()`：

- 只有 `plugin.get_state()` 为真、实现了 `get_sidebar_nav` 且 `get_render_mode() == "vue"` 的插件才被采集（`:337-346`）。
- 返回 `List[Dict]`；一项合法字段（默认值在括号）：
  - `nav_key`（取 `key` 或默认 `"main"`；**不能含 `/`、`?`、`#`、空格**）
  - `title`（默认 `plugin_name`）
  - `icon`（默认 `mdi-puzzle`）
  - `section` ∈ `{"start","discovery","subscribe","organize","system"}`（非法→`system`）
  - `permission` ∈ `{"subscribe","discovery","search","manage","admin"}`（非法→`admin`）
  - `order`（int，默认 0）
- 输出排序 `(section, order, plugin_id, nav_key)`（`:391-398`）。
- 前端 `AppPage.vue` 会收到 `api`、`pluginId`、`navKey`（官方 FAQ 17）；多 nav_key 时对应 `./AppPage{Name}`，`nav_key="main"` 时尝试 `AppPage` → `Page`（frontend module-federation guide）。

```python
def get_sidebar_nav(self) -> List[Dict[str, Any]]:
    if not self.get_state():
        return []
    return [{"nav_key": "main", "title": "视频规范命名", "icon": "mdi-rename-box",
             "section": "organize", "permission": "manage", "order": 70}]
```

---

## 6. 本地开发、挂载与热重载

### 6.1 需要的设置（runtime settings）

- `PLUGIN_LOCAL_REPO_PATHS: Optional[str]`，默认 `None`（`runtime/config.py:939`）；多个路径用逗号分隔。
- `PLUGIN_AUTO_RELOAD: bool`，默认 `False`（`runtime/config.py:929`）。`DEV` 也可触发（`manager.py:589,603` 判断 `get_runtime_setting('DEV') or get_runtime_setting('PLUGIN_AUTO_RELOAD')`）。
- `VERSION_FLAG` 恒为 `"v3"`（`runtime/config.py:1535` 的 property）→ 本地仓库读 **`package.v3.json`**，源码目录 **`plugins.v3/<插件ID小写>/`**。
- 解析本地仓库：`adapters/external/plugin/client.py:606-621` `get_local_repo_paths`：按 `,` 拆，`expanduser()`，相对路径基于 `ROOT_PATH`，最后 `resolve()`。
- 读取本地索引：`__get_local_package` `:624-655`；本地插件目录：`__get_local_plugin_dir` `:657-663`（`repo/plugins.v3/<pid.lower()>`）；候选扫描 `get_local_plugin_candidates` `:665-729`。条目 `system_version` 不满足会被跳过（`is_package_plugin_compatible`），用如 `">=3.3.0,<4"`。
- 当前实机：`docker inspect moviepilot` 的 `Config.Env` 只看到 `CONFIG_DIR/PATH/VENV_PATH`，**没有 PLUGIN_* 项**；`docker inspect` 挂载包含 `/mnt/user/media -> /mnt/user/media` 和 `/mnt/user/appdata/moviepilot-v3/config -> /config`。因此要本地开发需：
  1. 在宿主机（如 `/mnt/user/appdata/moviepilot-v3/plugin-src`）放仓库，把它 bind 到容器内（如 `/config/plugin-src`）；
  2. 在 Unraid 容器模板的环境变量中加 `PLUGIN_LOCAL_REPO_PATHS=/config/plugin-src`（多路径用逗号），可加 `PLUGIN_AUTO_RELOAD=true`；**容器需重建/重启让 env 生效**；
  3. 插件市场会读到本地源，安装一次（`local://` repo_url）；已安装的插件码在容器 **`/app/app/plugins/<插件ID小写>/`**（`manager.py:625` 的 `runtime_root=get_runtime_setting('ROOT_PATH')/"app"/"plugins"`；实测 `/app/app/plugins` 有 84 个目录、含 p115strmhelper）。
- `PLUGIN_AUTO_RELOAD` 开启后 `PluginChangeMonitor` 同时 watch `runtime_root` 与 `local_roots`（`manager.py:625-626`）。本地 `plugins.v3/.../*.py` 改动 → `monitor.py:233-285` → `_sync_local` → `LocalPluginSyncService.sync`（`sync.py:235`）→ `_reload_plugin_tree_from_monitor`（`manager.py:642`）。**注意 `LocalPluginSyncService.sync` 先检查 installed：未安装的插件会提示“尚未安装，跳过自动同步和热重载”并不加载（`sync.py:250-259`）** → 必须先在市场安装一次；之后的改源码才会自动同步/重载。
- 关闭 auto reload 时，手工刷新：`POST /api/v1/plugin/reload/{plugin_id}`（`api/endpoints/plugin.py:459-460`）或 UI 的重新加载；`manager.reload_plugin_tree(plugin_id)` 会连带刷新虚拟实例。改 `package.v3.json`/`pyproject.toml` 依赖文件不会自动装依赖（monitor 只警告“请重新安装本地插件” `monitor.py:300-320`）。

---

## 7. 数据目录、`save_data/get_data`、配置

### 7.1 `get_data_path()`

`base.py:387-399`：`get_data_path(plugin_id=None)` → `resolve_plugin_data_directory(plugin_id or self.__class__.__name__)` 并 `mkdir(parents=True, exist_ok=True)`。
`datadir.py:19-25`：`plugin_data_root()` = `Path(get_runtime_setting("PLUGIN_DATA_PATH"))`；`runtime/config.py:1616-1620`：`PLUGIN_DATA_PATH = CONFIG_PATH / "plugins"`；容器 `CONFIG_DIR=/config` 实测 → **`/config/plugins/VideoNormalizer`**（类名大小写；注意与安装代码 `/app/app/plugins/<id.lower()>` 不同）。实测 `/config/plugins/P115StrmHelper` 存在。

适合放：`history.json`、临时预览 cache 等（所在 `/config` 是持久化挂载，`docker inspect` 显示来自 `/mnt/user/appdata/moviepilot-v3/config`）。不要放大型媒体。

### 7.2 `save_data` / `get_data`：是数据库 JSON 列，不是文件

`base.py:413-460`：`save_data(key, value)` → `PluginDataOper.save(plugin_id, key, value)`；`get_data(key=None)` 有 key 返回单个 `data.value`，无 key 返回该 plugin 的全部记录。`get_data` 值来自 `app/db/models/plugindata.py:16-25` 的 `PluginData` 表：`id`、`plugin_id`、`key`、`value: JSON`、唯一索引 `(plugin_id,key)`。`PluginDataOper._save_statement`（`db/oper/plugindata.py`）是 upsert：`on_conflict_do_update` 覆盖整个 `value`。

**用途建议**：`save_data` 适合保存几百条以内的历史（整个 `list[dict]` 一个 key，一次写覆盖全部）；不要无限增长。V1 可 `save_data("history", [...])`，只保留最近 N 条（如 200），每条建议：`time, original_path, new_path, tmdb_id, media_source, original_name, new_name, fields, ok, error`。历史很长或需要查询分页→ 用 `get_data_path()/history.jsonl` 自己追加或 `self.get_database()` 插件自有表（`base.py:401`；但要声明模型/迁移，V1 不必须）。`save_data` 要求值可 JSON 序列化（Path 要先 str）。`del_data(key)` 删除。

### 7.3 配置读写

- `init_plugin(config)` 收到已持久化配置的 dict（`base.py:82`）。`get_config()`/`update_config(config)` 在 `base.py:364-385`（`update_config` 调 `_plugininstance.save_config_data(instance_id=plugin_id, source_plugin_id=plugin_id, config_data=config)`）。
- 宿主页面 `plugin_form` 调 `get_form()` 拿 `(conf, model)`，然后 `stored = get_plugin_config(plugin_id)`，`merged_model={**model, **(stored_config or {})}` 返回（`api/endpoints/plugin.py:671-696`）。所以 `get_form` 的第二项是**默认模型**，要包含所有键。
- 保存配置的宿主 REST：`PUT /api/v1/plugin/{plugin_id}` → `set_plugin_config`（`api/endpoints/plugin.py:1046`）；也可以用 `self.update_config({...})` 在插件内部保存。`get_config()` 读回的是 `dict`（未经校验，自行校验）。
- 读只读的全局配置：`from app.sdk.config import settings`（例如 `settings.RMT_MEDIAEXT` 等；官方 ffprobe 插件也这么用）。

### 7.4 路径白名单

宿主没有一个通用的「插件可访问 path 白名单」设置；这是插件自己要加的**业务配置**。我们在插件配置里设 `allowed_roots`（列表/多行文本，可默认 `["/mnt/user/media/影视库", "/mnt/user/media/downloads/pending_scrape"]`）。每次接 path 时做：

```python
from pathlib import Path
p = Path(user_path).resolve()
roots = [Path(r).resolve() for r in self._allowed_roots]
if not any(p.is_relative_to(r) for r in roots):
    raise ValueError("path not allowed")
```

（`Path.is_relative_to` 是 Python 3.9+。拒绝 `..` 通过 `resolve()` + contains。只接受存在的文件，避免覆盖：目标 `not target.exists()`。）
宿主目录配置可以通过 `app.application.directory.DirectoryHelper.get_library_dirs()/get_local_library_dirs()` 等取（`application/directory.py:419-558`），但 V1 自建 `allowed_roots` 更简单、可预期。不要修改或删除这些目录之外的东西。

---

## 8. 坑 / 已验证差异（实现前必读）

1. **V3 不接受 `tmdbid=`**：`async_recognize_media` 的签名无此参数（`chain/_recognition.py:841`；`inspect.signature` 验证）。用 `media_source=MediaSource.TMDB, media_id=str(tmdb_id)`。
2. **一定用 async 版**；sync 在 HTTP 事件循环里会卡。FFprobe 用 `asyncio.to_thread` 包。
3. `async_recognize_by_path` 即使失败也返回 `Context(meta_info=...)`，判断 `ctx.media_info is None`，不要只看 `ctx`（`path.py:723-732`）。
4. `MetaInfoPath` 是**函数**，不是类；必须传 `pathlib.Path`；其 `.title` 是原始整串（含扩展名），不是解析标题，用 `.name` / `.cn_name`（实测 sample：`m.title='宝贝计划(2006)-...-CMCT.strm'`、`m.name='宝贝计划'`）。
5. `MediaInfo` 无 `episode`、无 `episode_title`；`season` 只有 int。季集来自 `ctx.meta_info.begin_season/begin_episode` / `ctx.meta_info.season_episode`。`MediaInfo` 无 `tmdbid` 无 `poster` 无 `backdrop`：是 `tmdb_id`, `poster_path`, `backdrop_path`，URL 用 `get_poster_image()/get_backdrop_image()/get_message_image()`。
6. `MediaInfo.media_source` 是 enum 不是 str；JSON 用 `.value`；`MediaSource.TMDB.value == "themoviedb"`。`MediaInfo.type` 是 `MediaType` enum（`MediaType.TV` 等），不是中文 str（打印显示中文但比较请用 enum）。`MediaInfo.year` 是 str。
7. `async_search` 的 `limit` 对影视分支不生效（`search.py:94-95,111-112` 只把 limit 给音乐）；别指望靠它增大影视候选数。要传 `mtype=MediaType.MOVIE/TV`。返回的 candidates 还可能是 `MusicInfo`，要 `isinstance(c, MediaInfo)` 过滤。
8. **`auth` 默认 `"apikey"` 只认 `X-API-KEY` / `?apikey=`**；浏览器登录态（Vue 注入的 `api`）调用要 `"auth": "bear"`，否则 401。`allow_anonymous: True` 不要用于写操作。`auth`/`allow_anonymous` 是宿主扩展字段，会被 pop 掉，不要放进 `dependencies` 自己伪造。
9. `get_api` 的 `path` 要以 `/` 开头；最终 URL = `/api/v1/plugin/<PluginID><path>`。不要再手写 `/api/v1` 或用 `APIRouter` 注册（宿主会动态注册/重载）。
10. `get_api` 返回值不会自动包 `{success,message,data}`；直接 dict 合法。若给 Vuetify 页面 `events.click.api` 用，需要三字段 envelope；Vue 的 `api` 可自行约定。`response_model` 存在时 FastAPI 会校验。
11. `get_render_mode()` 不是 `"vue"` 时即使有 `get_sidebar_nav`/dist 也不会显示。Vue 模式：`get_page` 返回 `[]`，`get_form` 返回 `(None, default_dict)`，`dist/assets` 放在插件目录。
12. `get_data_path()` 是 `/config/plugins/<PluginClassName>`，不是安装代码目录；`save_data` 是 DB JSON（whole value upsert，需小量），不是文件。值要 JSON 可序列化。
13. 容器 env 目前没有 `PLUGIN_LOCAL_REPO_PATHS`/`PLUGIN_AUTO_RELOAD`；`PLUGIN_LOCAL_REPO_PATHS` 有改动需重启/重建容器。`PLUGIN_AUTO_RELOAD` 只对**已安装**的本地插件自动同步并重载，未安装的改动会被跳过。
14. `get_form` / `get_page` 抛异常会被宿主吞掉且只记日志；调试时先检查返回值。
15. 读取 `settings.RMT_MEDIAEXT` 判断是否媒体文件（官方插件 `__init__.py:680-685` 的模式）；`.strm` 在 `RMT_MEDIAEXT` 中，`.srt` 等在 RMT_SUBEXT。只处理 allowed 的本地路径（`source_item.storage == "local"` 的约束只是官方 transfer 插件，不适用于你手动 path API）。

---

## 9. 参考出处（只读）

- 基类：`/app/app/sdk/plugin/base.py`
- 插件导出：`/app/app/sdk/plugin/__init__.py`；`/app/app/sdk/media.py`
- 动态路由：`/app/app/runtime/extensions/plugin/projection.py:88-113`；`/app/app/adapters/web/plugin/routes.py:155-169`；`/app/app/factory.py:440-449`；`/app/app/runtime/config.py:320`
- 认证：`/app/app/adapters/web/security/access.py:48-56,307,397`
- 识别：`/app/app/chain/media/recognition.py:318,443`；`/app/app/chain/media/path.py:1058,1099,723-732`；`/app/app/chain/media/search.py:80,97`；`/app/app/chain/media/facade.py:162,387-394`；`/app/app/chain/_recognition.py:802,841`
- 领域对象：`/app/app/domain/context.py:1907-2059,2407`；`/app/app/domain/metainfo.py:647`；`/app/app/domain/meta/metavideo.py:160`
- FFprobe 参考：`/app/app/plugins/ffprobenamingsupplement/__init__.py:35,517,559,595,626,727,789,825,853,880,931,951,974,995,1040,1060`
- 页面/侧栏：`/app/app/runtime/extensions/plugin/projection.py:209-259,328-398`；`/app/app/api/endpoints/plugin.py:459-460,644-651,671-729`
- 本地开发：`/app/app/runtime/config.py:929,939,1535,1609,1616`；`/app/app/adapters/external/plugin/client.py:606-621,624-663,665-729`；`/app/app/runtime/extensions/plugin/manager.py:589,603,625,642-653`；`/app/app/runtime/extensions/plugin/monitor.py:233-285`；`/app/app/runtime/extensions/plugin/sync.py:212-300`
- 数据：`/app/app/runtime/extensions/plugin/datadir.py:19-25,53`；`/app/app/db/models/plugindata.py:16-25`；`/app/app/db/oper/plugindata.py`
- 官方文档（可外网看）：[Plugin_Development.md](https://github.com/jxxghp/MoviePilot-Plugins/blob/main/docs/Plugin_Development.md)、[V3_API_Response_Adaptation.md](https://github.com/jxxghp/MoviePilot-Plugins/blob/main/docs/V3_API_Response_Adaptation.md)、[FAQ 03 暴露 API](https://github.com/jxxghp/MoviePilot-Plugins/blob/main/docs/faq/03-expose-plugin-api.md)、[FAQ 17 侧栏导航](https://github.com/jxxghp/MoviePilot-Plugins/blob/main/docs/faq/17-register-plugin-sidebar-nav.md)、[前端 module-federation guide](https://github.com/jxxghp/MoviePilot-Frontend/blob/main/docs/module-federation-guide.md)
