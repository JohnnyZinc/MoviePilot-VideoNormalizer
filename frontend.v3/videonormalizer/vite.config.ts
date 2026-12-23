import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { federation } from '@module-federation/vite'

export default defineConfig({
  plugins: [
    vue(),
    federation({
      name: 'VideoNormalizer',
      // 纯 UI，不需要远程类型声明，避免构建时 fork dts 子进程。
      dts: false,
      // 该路径相对 build.outDir：最终得到 plugins.v3/videonormalizer/dist/assets/remoteEntry.js
      filename: 'assets/remoteEntry.js',
      exposes: {
        './Page': './src/components/Page.vue',
        './Config': './src/components/Config.vue',
        './AppPage': './src/components/AppPage.vue',
      },
      shared: {
        vue: { requiredVersion: false, singleton: true },
        vuetify: { requiredVersion: false, singleton: true },
        'vuetify/styles': { requiredVersion: false, singleton: true },
      },
    }),
  ],
  build: {
    // 直接构建到插件目录，避免临时拷贝漏掉 chunk/CSS。
    outDir: fileURLToPath(new URL('../../plugins.v3/videonormalizer/dist', import.meta.url)),
    emptyOutDir: true,
    target: 'esnext',
    minify: false,
    cssCodeSplit: true,
  },
})
