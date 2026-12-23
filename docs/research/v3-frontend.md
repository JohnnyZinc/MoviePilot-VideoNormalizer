# MoviePilot V3 Vue 联邦前端契约与最小构建配方

调研对象：NAS 上真实 `moviepilot` 容器（MoviePilot v3.3.8），2026-12-24 只读检查，未修改容器。
下文 `文件:行号` 均指容器 `/app` 下的安装源码（即 `app/...`）。本地构建验证放在
`tmp/research-frontend/build-test/`，只用了 `npm`，没有安装进容器。

关键外部文档：
[MoviePilot 前端远程模块开发指南（module-federation-guide.md）](https://github.com/jxxghp/MoviePilot-Frontend/blob/main/docs/module-federation-guide.md)、
[MoviePilot 插件开发指南（V3）](https://github.com/jxxghp/MoviePilot-Plugins/blob/main/docs/Plugin_Development.md)、
[FAQ 17：把插件页面注册到主界面左侧导航栏](https://github.com/jxxghp/MoviePilot-Plugins/blob/main/docs/faq/17-register-plugin-sidebar-nav.md)。

---

## 0. 一页速查

| 项 | v3.3.8 的真实约定 |
|---|---|
| 渲染模式 | `@staticmethod def get_render_mode(): return "vue", "dist/assets"` |
| 产物位置 | 插件目录下 `dist/assets/remoteEntry.js`（`/app/app/runtime/extensions/plugin/paths.py:72-95` 会检查它存在） |
| 暴露名 | `./Page`、`./Config`、`./Dashboard`、`./AppPage`，可选 `./AppPage{PascalCase(nav_key)}` |
| 页面调用 API | 用组件 `props.api`（宿主按实例注入，`baseURL` 已含 `/api/v1/`），路径写 `plugin/${props.pluginId}/xxx`，**不要**再写 `/api/v1/` |
| 侧栏入口 | 实现 `get_sidebar_nav()`（**没有** `get_nav` 这个方法），只对已启用、`get_state()==True`、`get_render_mode()=="vue"` 的插件生效 |
| 最小构建 | Node 20+、Vite 5–8（`@module-federation/vite` 要求 Node `^20.19.0` 或 `>=22.12.0`）、`build.target: 'esnext'`、`filename` 要落在 `dist/assets/remoteEntry.js` |
| 推荐写法 | 官方现行指南用的是 `import { federation } from '@module-federation/vite'`；容器里现有插件（brushflow 等）实际用的是 `@originjs/vite-plugin-federation`，两者都能产出 `remoteEntry.js`（见 §5.7） |

---

## 1. V3 Vue 联邦的完整约定

### 1.1 `get_render_mode()`

`app/sdk/plugin/base.py:118-123` 的基类默认返回 `("vuetify", None)`；要用 Vue 联邦必须覆盖为：

```python
@staticmethod
def get_render_mode() -> Tuple[str, str]:
    """声明插件使用 Vue 联邦组件渲染。"""
    return "vue", "dist/assets"
```

容器里的真实实现（静态方法）：

- `app/plugins/brushflow/__init__.py:320-322` → `return "vue", "dist/assets"`
- `app/plugins/p115strmhelper/__init__.py:962-967` → `return "vue", "dist/assets"`
- `app/plugins/mediaoverviewenhancer/__init__.py:78-80` → `return "vue", "dist/assets"`
- 变体：`app/plugins/subtitleassistant/__init__.py:59-62` → `return "vue", "frontend/dist/assets"`（只要是相对插件目录、目录里确实有 `remoteEntry.js` 就行）

Vue 模式下 `get_form()` / `get_page()` 不画 JSON 页面了：`get_form()` 返回 `([], 默认配置字典)`，
`get_page()` 返回 `[]`（`/app/skills/create-moviepilot-plugin/SKILL.md` 的 "Vue Federation UI" 节）。

### 1.2 暴露名与各自作用

官方指南与内置 skill 的组件契约（`/app/skills/create-moviepilot-plugin/SKILL.md` "Vue Federation UI" 节）：

| 暴露名 | 组件文件 | 用途 | 宿主传入的 props | 可 emit |
|---|---|---|---|---|
| `./Page` | `Page.vue` | 插件管理里点开插件的**详情弹窗** | `api`、`pluginId`、`sourcePluginId`、`nativeSubscribe` | `action`、`switch`、`close` |
| `./Config` | `Config.vue` | 插件**配置弹窗** | `initialConfig`、`api`、`pluginId`、`sourcePluginId` | `save`、`close`、`switch` |
| `./Dashboard` | `Dashboard.vue` | 仪表盘小组件 | `config`、`allowRefresh`（实际插件也常取 `api`，见 `brushflow/src/components/Dashboard.vue:5-8`） | — |
| `./AppPage` | `AppPage.vue` | 主界面左侧导航的**独立全页** | `api`、`pluginId`、`navKey` | `action` |
| `./AppPage{Xxx}`（可选） | 如 `AppPageSettings.vue` | 多个 `nav_key` 时的专属全页 | 同上 | 同上 |

- 侧栏 `nav_key == main` 时，前端按 `./AppPage` → `./Page` 的顺序找。
- 非 `main` 的 `nav_key` 按 `./AppPage{PascalCase(nav_key)}` → `./AppPage` → `./Page` 找。例如
  `settings` → `AppPageSettings`，`my_tool` → `AppPageMyTool`。
- 没有一个统一的「这几个必须全有」：`Page`、`Config` 是常规标配；`Dashboard` 要有仪表盘才暴露；`AppPage` 有侧栏入口才暴露。
  实际样本 `mediaoverviewenhancer/vite.config.js` 只暴露了 `./Page`、`./Config`、`./AppPage`；`brushflow` 四个都暴露。
- 容器里 `brushflow/README.md:35-46` 的口径与上表一致：AppPage=主界面侧栏工作台，Page=插件详情弹窗，Config=插件配置弹窗，Dashboard=仪表板。

### 1.3 前端代码里可用的宿主注入

- `props.api`：宿主注入的主框架 axios（按插件实例作用域）；**V3 官方指南推荐优先用它**。
- `window.MoviePilotAPI`：宿主也把主框架 axios 挂在全局；旧插件常用它。**V3 指南明确说不要只读全局**，
  因为克隆实例要用当前实例的 `pluginId`/`sourcePluginId` 和实例作用域的 `api`（见 `Plugin_Development.md` 的 Vue 联邦节）。
- `inject('moviepilot:toast', null)`：宿主 Toast（`success/info/warning/error`），没有可用就静默降级。
- 组件 `props.pluginId` 对分身也有值；用 `props.pluginId` 而非写死 `VideoNormalizer` 拼 API 路径。

---

## 2. 宿主如何加载 remoteEntry / 插件文件 URL 如何拼

### 2.1 后端数据源与真实响应

`app/api/endpoints/plugin.py:634-641`：

```python
@router.get("/remotes", summary="获取插件联邦组件列表", ...)
async def remotes(token: str, ...):
    if token != "moviepilot":
        raise HTTPException(status_code=403, detail="Forbidden")
    return get_plugin_manager().get_plugin_remotes()
```

这条接口挂在 `/api/v1/plugin` 下，所以调试可直接在容器内读：

```text
GET http://127.0.0.1:3000/api/v1/plugin/remotes?token=moviepilot
```

2026-12-24 的实测响应（`success/message/data` 是宿主普通 REST envelope）：

```json
{"success": true, "message": "", "data": [
  {"id": "P115StrmHelper",
   "url": "/plugin/file/p115strmhelper/dist/assets/remoteEntry.js?v=3.1.0",
   "name": "115网盘STRM助手",
   "source_plugin_id": null,
   "version": "3.1.0",
   "bundle_hash": "6e1e340de36c"},
  {"id": "Savept",
   "url": "/plugin/file/savept/dist/assets/remoteEntry.js?v=3.0.0",
   "name": "Vue-PT监护室",
   "source_plugin_id": null,
   "version": "3.0.0",
   "bundle_hash": "f48cc77b626e"}
]}
```

> 实测当时只返回 2 个 remote，是因为这台机器里当时只有这两个 Vue 插件处于可被投影的状态；不代表只支持这两个。
> **注意这里 `url` 的字面值没有 `/api/v1` 前缀**（v3.3.8 的实现如此），前端自己按 API base 解析；不要凭字面当根路径，也不要自己二次拼 `/api/v1/`。

### 2.2 源码里的 URL 拼法

1. `app/runtime/extensions/plugin/manager.py:1203-1221` 的 `get_plugin_remote_entry(plugin_id, dist_path)`：

   ```text
   /plugin/file/{plugin_id.lower()}/{dist_path.strip('/')}/remoteEntry.js
   ```

2. `app/runtime/extensions/plugin/projection.py:209-221` 的 `remotes()` 遍历插件，只取 `get_render_mode()` 返回 `"vue"` 的项。
3. `projection.py:223-258` 的 `_remote_descriptor()` 构造：

   ```json
   {"id": "<PluginID>", "url": "<入口>?v=<plugin_version>", "name": "<plugin_name>",
    "source_plugin_id": "<分身才有>", "version": "<plugin_version>", "bundle_hash": "<sha256前12>"}
   ```

   - `projection.py:281-289` 的 `_versioned_url()` 追加 `?v=<plugin_version>`。
   - `projection.py:260-278` 的 `_remote_bundle_hash()` 是 `remoteEntry.js` 内容 sha256 的前 12 位。
4. 前端 Module Federation 的加载器拿到这个 URL 后加载 ESM 的 `remoteEntry.js`，再按 §1.2 的暴露名取组件。
5. 实际静态文件路由：`app/api/endpoints/plugin.py:835` `GET /api/v1/plugin/file/{plugin_id}/{filepath:path}` →
   `plugin_static_file()`（`:851` 起）。它用 `plugin_id.lower()` 找安装目录 `/app/app/plugins/<source_plugin_id.lower()>/<filepath>`，
   所以：`get_render_mode()` 的 `dist/assets` 必须与实际产物目录一致。
6. 只有 `dist/assets/remoteEntry.js` 存在，才算联邦产物 ready（`app/runtime/extensions/plugin/paths.py:90`）。

### 2.3 缓存相关（v3.3.8 比旧 issue 说的要好）

旧 issue [#6748](https://github.com/jxxghp/MoviePilot/issues/6748) 描述的是 v3.0.6 时「remoteEntry URL 固定、没有版本参数、Service Worker 更新后仍拿旧 Page」。
本次读到的 v3.3.8 代码已加入：descriptor 带 `version` 与 `bundle_hash`、URL 带 `?v=plugin_version`；
`plugin.py:903-906` 对 `v` 与当前 `plugin_version` 匹配的请求给 `private, max-age=31536000, immutable`，
不匹配给 `private, no-cache`。仍要注意：

- **改前端产物后必须同时 bump `plugin_version`（及 `package.v3.json` 的 version）**，否则 `?v=` 不变，浏览器/Service Worker 仍可能用旧缓存。
- 只复制 `remoteEntry.js` 不行；它引用的所有 chunk/CSS 都要在 `dist/assets` 下。
- 改完后在插件管理里重新加载插件（`PLUGIN_AUTO_RELOAD` 只代表 Python 源码）并刷新页面；必要时硬刷新/清缓存。

---

## 3. Vue 页面里如何调用插件 API

### 3.1 相对路径与 baseURL（最容易踩的坑）

- 宿主注入的 `api` 客户端 `baseURL` 已经是 `/api/v1/`，所以组件里只写相对路径：

  ```js
  const pluginBase = `plugin/${props.pluginId}`          // 例如 plugin/VideoNormalizer
  const res = await props.api.post(`${pluginBase}/preview`, { path })
  ```

- **绝对不能**再写 `api/v1/plugin/...`。容器里 `fullscreenposterwall/src/Config.vue:188-190` 的注释原话：
  「在 baseURL='api/v1/' 的 axios 下，绝对不能在组件里写 'api/v1/plugin/...'，否则会变成 'api/v1/api/v1/plugin/...'（404 双前缀）。」
- 自己用 `fetch`/EventSource 时才要写 `/api/v1/plugin/...` 全路径（见 `courseorganizer/src/components/Page.vue:153`）。
- 插件 `get_api()` 声明的 `path` 是相对插件 ID 的 `/preview`（`projection.apis` 会补 `/{plugin_id}`）；最终宿主路由是
  `/api/v1/plugin/VideoNormalizer/preview`，Vue 里就是 `plugin/VideoNormalizer/preview`（用 `props.pluginId` 替 `VideoNormalizer`）。
- `get_api()` 里前端要用的接口**必须显式 `"auth": "bear"`**（默认 `"apikey"` 会让网页登录态调用 401）；见 `/app/app/sdk/plugin/base.py:126-146` 的 docstring。

### 3.2 返回值与错误形状

- 宿主 axios 的 response interceptor 已经把 AxiosResponse 解包，`props.api.get()` 返回的就是响应 body 本身（不是 `{data: ...}` 的 axios 包装）。
  `fullscreenposterwall/src/Page.vue:304-312` 的注释证实：「api.get() 返回的就是后端 {...} 字段本体」。
- 插件 `get_api()` endpoint **宿主不会替你包 envelope**（`routes.py`：插件 API 自行决定响应结构）。所以自己选一种，全插件前后端一致：
  - 推荐（跟真实插件一致）：返回 `{success: bool, message: str, data: T | null}`。`success=false` 要自己抛错。
  - 也可以裸返回 dict/array/Pydantic model（Vue 的 api 可接收；只是 Vuetify JSON 页面的 `events.click.api` 才强制三字段 envelope）。
- 真实插件里的通用解包函数（`brushflow/src/utils.js:50-56`，可直接照抄）：

  ```js
  export function unwrapResponse(response) {
    if (response && Object.prototype.hasOwnProperty.call(response, 'success')) {
      if (response.success === false) throw new Error(response.message || '操作失败')
      return response.data
    }
    return response?.data ?? response
  }
  ```

- 失败：HTTP 非 2xx 由 axios reject（`err.message` 可读）；envelope 的 `success:false` 要自己 throw。
- 可选参数：`props.api.get(url, { params, feedback: 'silent' })` 可关闭宿主默认的失败 toast（轮询时避免重复弹窗）；
  宿主 toast 用 `inject('moviepilot:toast', null)`。
- 类型（来自 `torrentblacklist/src/types.ts:1-8`，实际类型定义）：`Envelope<T> = {success:boolean; message:string; data:T|null}`，
  `api.get/post/delete` 返回 `Promise<Envelope<T>>`；真实插件还使用 `api.put`（`brushflow`）。

### 3.3 最小 Page.vue（`api` 注入，可直接照抄）

```vue
<!-- src/components/Page.vue -->
<script setup>
import { inject, ref } from 'vue'

const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
  sourcePluginId: { type: String, default: '' },
})
const emit = defineEmits(['action', 'switch', 'close'])
const toast = inject('moviepilot:toast', null)

const loading = ref(false)
const previewText = ref('')

function unwrap(res) {
  if (res && Object.prototype.hasOwnProperty.call(res, 'success')) {
    if (res.success === false) throw new Error(res.message || '操作失败')
    return res.data
  }
  return res?.data ?? res
}

async function doPreview() {
  loading.value = true
  try {
    const data = unwrap(await props.api.post(`plugin/${props.pluginId}/preview`, {
      path: '/mnt/user/media/影视库/电影/华语电影/宝贝计划(2006)/宝贝计划(2006)-1080p-BluRay-x265 10bit-AC3 3Audios-CMCT.strm',
    }))
    previewText.value = JSON.stringify(data)
    emit('action')                    // 通知宿主刷新
    toast?.success('预览完成')
  } catch (err) {
    toast?.error(err?.message || '预览失败')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="vn-page">
    <h2>视频规范命名</h2>
    <v-btn color="primary" :loading="loading" @click="doPreview">预览</v-btn>
    <pre class="vn-preview">{{ previewText }}</pre>
  </div>
</template>
```

`Config.vue` 的关键约定：接收 `initialConfig`、`api`，保存不要自己发请求——`emit('save', cfg)`，宿主会
`api.put('plugin/{id}', cfg)` 持久化并重新初始化插件；`emit('close')` 关闭。
`AppPage.vue` 接收 `api`、`pluginId`、`navKey`。

---

## 4. 侧栏导航：`get_sidebar_nav()`（没有 `get_nav`）

`app/runtime/extensions/plugin/contracts.py:55` 的 `PluginHookContract("get_sidebar_nav", requires_enabled=True)`
就是 V3 的侧栏钩子；并不存在 `get_nav`。聚合代码在 `projection.py:328-396` 的 `sidebar()`。
入口 API 是 `GET /api/v1/plugin/sidebar_nav`（`app/api/endpoints/plugin.py:644-651`，需登录态）。

只有同时满足才聚合：`plugin.get_state()` 为 True、有 `get_sidebar_nav`、有 `get_render_mode`、`get_render_mode() == "vue"`。
（`projection.py:336-344`）

### 4.1 返回的 dict 字段（按 `projection.py:349-383` 的规整逻辑）

| 字段 | 必填 | 规则 |
|---|---|---|
| `nav_key` | 否 | 默认 `raw.get("nav_key") or raw.get("key") or "main"`；不能含 `/`、`?`、`#`、空格；会进 URL 段 |
| `title` | 否 | 默认 `plugin.plugin_name` |
| `icon` | 否 | 默认 `"mdi-puzzle"`（Material Design Icon 名） |
| `section` | 否 | 只允许 `start` / `discovery` / `subscribe` / `organize` / `system`；无效回退 `system` |
| `permission` | 否 | 只允许 `subscribe` / `discovery` / `search` / `manage` / `admin`；缺省或非法回退 `admin` |
| `order` | 否 | int，缺省 0；越小越前（最终按 section 字符串→order→plugin_id→nav_key 排序） |

`plugin_id` 由宿主补；自己返回的同名字段会被覆盖。`projection.py` 还会丢弃空项、非 dict 项。

### 4.2 容器里 p115strmhelper 的真实样例

`app/plugins/p115strmhelper/sidebar_nav.py` 全文的核心：

```python
SIDEBAR_NAV_ITEMS = {
    "start": {
        "plugin_id": "P115StrmHelper",
        "nav_key": "start",
        "title": "115助手仪表盘",
        "icon": "mdi-speedometer",
        "section": "start",
        "order": 10,
    },
}

def build_sidebar_nav(keys):
    return [dict(SIDEBAR_NAV_ITEMS[k]) for k in keys if k in SIDEBAR_NAV_ITEMS]
```

`app/plugins/p115strmhelper/__init__.py:1055-1059`：

```python
@staticmethod
def get_sidebar_nav() -> List[Dict[str, Any]]:
    """侧栏全页导航项（联邦），由配置 sidebar_nav_keys 决定显示项与顺序"""
    return build_sidebar_nav(list(configer.sidebar_nav_keys))
```

### 4.3 给 VideoNormalizer 的最小实现（建议）

```python
@staticmethod
def get_sidebar_nav() -> List[Dict[str, Any]]:
    return [{
        "nav_key": "main",
        "title": "视频规范命名",
        "icon": "mdi-rename-box",
        "section": "organize",
        "permission": "manage",
        "order": 20,
    }]
```

- 选 `nav_key: "main"` 时，只需暴露 `./AppPage`（前端还会回退 `./Page`）。
- 前端路由是 `#/plugin-app/<PluginID>/<nav_key>`（FAQ 17），如 `#/plugin-app/VideoNormalizer/main`。
- 不想上侧栏就**不要实现** `get_sidebar_nav`；实现时要保证 `get_state()` 在启用后为 True，否则被过滤。
- 若要多入口（例如 `main` + `settings`），对应暴露 `./AppPageSettings`，`nav_key` 用 `settings`。

---

## 5. 最小可构建项目

### 5.1 目录

```text
你的仓库/
├── frontend/                          # 前端源码（也可以叫 frontend.v3/videonormalizer）
│   ├── package.json
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│       ├── main.js
│       └── components/
│           ├── Page.vue
│           ├── Config.vue
│           ├── Dashboard.vue
│           └── AppPage.vue
└── plugins.v3/
    └── videonormalizer/
        ├── __init__.py                # VideoNormalizer 主类
        ├── dist/
        │   └── assets/                # ← 构建后把 frontend/dist/assets 整个拷到这里
        │       ├── remoteEntry.js
        │       └── ...（它引用的所有 js/css）
        └── README.md
```

后端 `get_render_mode()` 返回 `("vue", "dist/assets")`，所以 `remoteEntry.js` 必须在
`plugins.v3/videonormalizer/dist/assets/remoteEntry.js`。`paths.py:90` 和 `plugin.py` 的静态文件路由都按这个目录找。

### 5.2 package.json（本机已实测可 build，2026-12-24）

```json
{
  "name": "videonormalizer-frontend",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": { "build": "vite build" },
  "dependencies": { "vue": "^3.5.13", "vuetify": "3.7.3" },
  "devDependencies": {
    "@module-federation/vite": "^1.26.2",
    "@vitejs/plugin-vue": "^6.1.2",
    "vite": "^8.4.5"
  }
}
```

实测锁定到：`@module-federation/vite@1.26.2`、`@vitejs/plugin-vue@6.1.2`、`vite@8.4.5`、`vue@3.5.48`、`vuetify@3.7.3`，
Node `v24.22.3`。requirements 里不要写前端依赖（那是 Node 的 `package.json` 的事）。

### 5.3 vite.config.ts（按官方指南的新写法，已在本机构建通过）

```ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { federation } from '@module-federation/vite'

export default defineConfig({
  plugins: [
    vue(),
    federation({
      name: 'VideoNormalizer',
      // 这个 filename 相对 build.outDir 解析！要落在 dist/assets/remoteEntry.js
      filename: 'assets/remoteEntry.js',
      // @module-federation/vite 默认会 fork dts 子进程；本机受限环境报 spawn EPERM。纯 UI 不需要 dts：
      dts: false,
      exposes: {
        './Page': './src/components/Page.vue',
        './Config': './src/components/Config.vue',
        './Dashboard': './src/components/Dashboard.vue',
        './AppPage': './src/components/AppPage.vue',
      },
      shared: {
        // 用宿主的 Vue/Vuetify 单例，remote 不重复加载；requiredVersion:false 避免版本不匹配
        vue: { requiredVersion: false, singleton: true },
        vuetify: { requiredVersion: false, singleton: true },
        'vuetify/styles': { requiredVersion: false, singleton: true },
      },
    }),
  ],
  build: {
    outDir: 'dist',        // 默认就是 dist；构建后 dist/assets → plugins.v3/videonormalizer/dist/assets
    target: 'esnext',      // 联邦依赖顶层 await，必须 esnext
    minify: false,
    cssCodeSplit: true,
  },
})
```

`index.html`（@module-federation/vite 用普通 Vite 构建入口；本机实测有这个就能 build）：

```html
<!doctype html>
<html lang="zh-CN"><body>
  <div id="app"></div>
  <script type="module" src="/src/main.js"></script>
</body></html>
```

`src/main.js` 可以只为本地预览用：`import { createApp } from 'vue'; import Page from './components/Page.vue'; createApp(Page).mount('#app')`。

**本地实测**（2026-12-24，`tmp/research-frontend/build-test/`）：按上面 package.json + vite.config.ts build，
`vite v8.4.5 ... ✓ 130 modules transformed ... ✓ built in 505ms`，生成
`dist/assets/remoteEntry.js`（59,148 字节），并且 `remoteEntry.js` 内包含 `./Page`、`./Config`、`./Dashboard`、`./AppPage`
四个 expose key（我再机械 grep 过全是 True）。**未在容器里安装验证（本次要求只读）**；按 §1/§2 的契约，
它 `get_render_mode` 对上的 `dist/assets` 会被 `/api/v1/plugin/remotes` 投影出来。

### 5.4 最小 Page.vue

见 §3.3 的整段（`props.api.post('plugin/${props.pluginId}/preview', ...)`）——可原样用。
注意组件里用 `<v-btn>` 等 Vuetify 标签不需要自己 import（宿主 `app.use(vuetify)` 全局注册）；缺组件时用普通 HTML 也可以。

### 5.5 最小 Config / AppPage 骨架

```vue
<!-- Config.vue -->
<script setup>
const props = defineProps({
  initialConfig: { type: Object, default: () => ({}) },
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
})
const emit = defineEmits(['save', 'close', 'switch'])
</script>
<template>
  <div>
    <v-switch :model-value="!!initialConfig.enabled" label="启用" />
    <v-btn color="primary" @click="emit('save', { enabled: true })">保存</v-btn>
    <v-btn variant="text" @click="emit('close')">取消</v-btn>
  </div>
</template>
```

```vue
<!-- AppPage.vue -->
<script setup>
const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
  navKey: { type: String, default: 'main' },
})
const emit = defineEmits(['action'])
</script>
<template><div>视频规范命名 · {{ navKey }}</div></template>
```

### 5.6 构建与拷贝的一条命令

```powershell
# 在 frontend/ 下
npm install
npm run build
# 把整个 assets 目录拷到插件目录（不要只拷 remoteEntry.js）
Copy-Item -Recurse -Force .\dist\assets ..\plugins.v3\videonormalizer\dist\assets
```

或者 `package.json` 的 `build` 脚本接 `vite build && node -e "...copy..."`。放进 repo 后
`GET /api/v1/plugin/remotes?token=moviepilot` 应该能看到：

```json
{"id":"VideoNormalizer","url":"/plugin/file/videonormalizer/dist/assets/remoteEntry.js?v=0.1.0", ...}
```

（这是成功信号之一，另一个是打开插件详情能看到 Page 渲染。）

### 5.7 备选：@originjs/vite-plugin-federation（容器现有插件实际在用的版本）

容器里「真在生产跑」的 brushflow、mediaoverviewenhancer、fullscreenposterwall 都用 **@originjs/vite-plugin-federation**。
如果官方新插件 @module-federation/vite 的产物在宿主上有任何兼容问题，最稳是直接照抄 brushflow：

- `brushflow/package.json`：`vue ^3.5.13`、`vuetify 3.7.3`、`@originjs/vite-plugin-federation ^1.4.1`、
  `@vitejs/plugin-vue ^5.0.4`、`vite ^5.4.11`
- `brushflow/vite.config.js`：`import federation from '@originjs/vite-plugin-federation'`、
  `federation({ name:'BrushFlow', filename:'remoteEntry.js', exposes:{...},
  shared:{ vue:{requiredVersion:false,generate:false,singleton:true}, vuetify:{...}, 'vuetify/styles':{...} }, format:'esm' })`、
  `build:{target:'esnext',minify:false,cssCodeSplit:true}`。
- 它还会用 postcss 插件删掉 `.v-*`、`.mdi-*` CSS（主框架已有 Vuetify 完整样式，重复会有优先级/重复规则冲突）；
  可参考 `brushflow/vite.config.js` 的 `vuetify-filter` / `internal:charset-removal` 两段。
- 重要差异：**@originjs 的 filename 写 `'remoteEntry.js'` 就会产出 `dist/assets/remoteEntry.js`**（vite 会放 assetsDir）；
  **@module-federation/vite 的 filename 是相对 outDir 的，要写 `'assets/remoteEntry.js'`**。别把两者的写法搞反。

---

## 6. 构建工具 / 版本

官方 module-federation-guide 技术要求（摘自官方文档，引用见文首）：

- Node.js 20+、Vue 3、Vite 5–8、TypeScript 5+
- `@module-federation/vite` 的 engines：`node ^20.19.0 || >=22.12.0`（npm 实测 `@module-federation/vite@1.26.2` peer `vite ^5.1.0 || ^6 || ^7 || ^8`）
- 本会话 `load_workspace_dependencies` 给出的自带 Node：
  `C:\Users\johnn\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`；
  pnpm：`C:\Users\johnn\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.mjs`；
  系统 node `v24.22.3`、npm `11.19.1`（本机 build 实测可用）。
- 输出：`dist/assets/remoteEntry.js`；整目录拷到 `plugins.v3/videonormalizer/dist/assets/`。

---

## 7. 容易踩的坑清单

1. **filename 与 outDir 的换算**：`@module-federation/vite` 的 `filename` 相对 `outDir`（默认 `dist`）→ 写
   `assets/remoteEntry.js`。写 `remoteEntry.js` 会得到 `dist/remoteEntry.js`，`get_render_mode()` 的 `dist/assets` 对不上，
   `paths.py:90` 认为未就绪。`@originjs` 的 `filename:'remoteEntry.js'` 反而会落进 `dist/assets/`。用哪个先想清楚。
2. **`/api/v1` 重复**：Vue 的 `props.api` baseURL 已经是 `/api/v1/` → 只写 `plugin/${props.pluginId}/xxx`。
   自己 `fetch` 时才写 `/api/v1/plugin/...`。见 `fullscreenposterwall/src/Config.vue:188-190` 的现场注释。
3. **`window.MoviePilotAPI` 不是官方首选**：V3 指南要求优先 `props.api`（还有 `pluginId`/`sourcePluginId`），
   否则分身/实例作用域会错。旧代码直接取 `window.MoviePilotAPI` 也能用（`fullscreenposterwall/src/Page.vue:193-194`），但新插件别只写全局。
4. **`get_sidebar_nav` 的 `get_state()`**：要求 `plugin.get_state()` 为 True、`get_render_mode()=="vue"`，否则侧栏项被过滤；
   不要实现 `get_nav`（不存在）。`section` 无效回 `system`，`permission` 缺省回 `admin`，`nav_key` 含 `/ ? # 空格` 会被跳过。
5. **缓存失效**：改前端产物后要 bump `plugin_version`（`?v=` 来自它；`bundle_hash` 来自 remoteEntry 文件内容），否则旧 `v` 的
   immutable 缓存/Service Worker 可能仍给旧 Page。历史 issue #6748 说的旧版（v3.0.6）问题，v3.3.8 已有 `?v=`+`bundle_hash` 缓解。
   只拷 `remoteEntry.js` 不拷它引用的 chunk 也会白页。
6. **Vue/Vuetify 版本冲突**：`shared` 必须设 `requiredVersion:false`（至少 `vue`、`vuetify`、`vuetify/styles`；
   真实 brushflow 还 `singleton:true`，`generate:false` 那是 originjs 的 key，@module-federation/vite 的配置可以只写
   `requiredVersion:false, singleton:true`）。控制台常见「Module name 'vue' does not resolve to a valid URL」就是这个没配好。
7. **top-level await**：`build.target: 'esnext'`；否则 build 报 top-level await unavailable。
8. **`dts: false`**：`@module-federation/vite` 默认 fork `@module-federation/dts-plugin` 子进程；本机受限环境会打印
   `[Module Federation] Error: spawn EPERM`（但 build 仍退出 0）。插件只用 Vue UI、不需要远程类型，写 `dts:false` 消除。
9. **不要自己给 remoteEntry 拼 `/api/v1`**：`/api/v1/plugin/remotes?token=moviepilot` 返回的 `url` 字面是
   `/plugin/file/.../remoteEntry.js?v=...`（v3.3.8 实测）；前端自己解析。你只需检查接口里包含 `id: VideoNormalizer`。
10. **不要用 Vite 绝对 base `/`**：仓库里真实插件没设 `base`；用 `import.meta.url` 相对解析（本机构建已确认 remoteEntry 用
    `new URL(..., import.meta.url)` 解析 CSS）。设绝对 `/` 在子路径反代下会断；保持默认或在确有需要时用相对。
11. **`auth: "bear"`**：所有给 Vue 页面用的 `get_api` 入口都要明写，否则 401。
12. **不要把 frontend 的 npm 依赖写进 Python `requirements.txt` / `pyproject.toml`**，也不要 `npm run dev` 的 dev server 当生产；
    宿主只读构建产物。
13. **`Dashboard` 传参**：官方指南列 `config`/`allowRefresh`；实际 brushflow 还从 `props.api` 拉数据，
    所以需要 api 的 Dashboard 就定义 `api` prop（宿主会传）。

---

## 8. 复现命令（只读）

```sh
# 1) 看渲染模式实现（真实插件）
docker exec moviepilot sh -lc 'sed -n "318,323p" /app/app/plugins/brushflow/__init__.py'
docker exec moviepilot sh -lc 'sed -n "960,968p" /app/app/plugins/p115strmhelper/__init__.py'

# 2) 看 remoteEntry URL 的拼法
docker exec moviepilot sh -lc 'sed -n "1203,1221p" /app/app/runtime/extensions/plugin/manager.py'
docker exec moviepilot sh -lc 'sed -n "209,289p" /app/app/runtime/extensions/plugin/projection.py'

# 3) 看 sidebar 的合法字段与默认值
docker exec moviepilot sh -lc 'sed -n "328,396p" /app/app/runtime/extensions/plugin/projection.py'
docker exec moviepilot sh -lc 'cat /app/app/plugins/p115strmhelper/sidebar_nav.py'

# 4) 实时 remotes 响应（不需要登录，token=moviepilot 是代码里的固定调试 token，不是秘密）
docker exec -i moviepilot python - <<'PY'
import json, urllib.request
print(json.dumps(json.loads(urllib.request.urlopen(
  "http://127.0.0.1:3000/api/v1/plugin/remotes?token=moviepilot", timeout=10).read().decode()),
  ensure_ascii=False, indent=2)[:2000])
PY

# 5) 本机临时构建（不影响容器）
cd tmp/research-frontend/build-test
npm install
npm run build
ls dist/assets/remoteEntry.js
```

**验收待办**（因只读限制没做）：把构建产物拷进 `plugins.v3/videonormalizer/dist/assets/` 并按插件市场方式安装后，
确认 `GET /api/v1/plugin/remotes?token=moviepilot` 返回 `id: VideoNormalizer`，插件详情弹窗能渲染 Page，
侧栏能看到 `AppPage`（若实现 get_sidebar_nav）。
