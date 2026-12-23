# VideoNormalizer 前端（Vue 3 联邦）

MoviePilot V3 的 Vue 联邦远程组件源码，对应插件后端 `plugins.v3/videonormalizer/`。

## 构建

```bash
npm install
npm run build
```

`vite.config.ts` 把 `build.outDir` 直接指向 `../../plugins.v3/videonormalizer/dist`，
因此构建完成后插件产物位于 `plugins.v3/videonormalizer/dist/assets/remoteEntry.js`。

## Exposes

- `./Page` → `src/components/Page.vue`（插件详情弹窗）
- `./Config` → `src/components/Config.vue`（插件配置弹窗，`emit('save', cfg)` 交宿主保存）
- `./AppPage` → `src/components/AppPage.vue`（主界面侧栏全页，含 `GET /config` 的设置区）

共享主体：`src/components/VideoNormalizerPanel.vue`。它只通过宿主注入的 `props.api`
调用 `plugin/${props.pluginId}/config|roots|browse|preview|candidates|rename|history|rollback`，
不写 `/api/v1/` 前缀；所有响应按 `{success, message, data}` envelope 解包。
