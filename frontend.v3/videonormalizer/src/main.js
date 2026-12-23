import { createApp } from 'vue'
import Page from './components/Page.vue'

// 仅用于本机 vite 预览；MoviePilot 会通过 Module Federation 直接加载各 expose 组件。
createApp(Page).mount('#app')
