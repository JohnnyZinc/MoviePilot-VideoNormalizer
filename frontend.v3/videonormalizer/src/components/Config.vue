<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  initialConfig: { type: Object, default: () => ({}) },
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
  sourcePluginId: { type: String, default: '' },
})

const emit = defineEmits(['save', 'close', 'switch'])

const enabled = ref(false)
const extrasMode = ref('organize')
const readMode = cfg => cfg?.extras_mode === 'preserve' ? 'preserve' : 'organize'
const submitted = ref('')

watch(
  () => props.initialConfig,
  (cfg) => {
    extrasMode.value = readMode(cfg)
    enabled.value = !!(cfg && cfg.enabled === true)
    submitted.value = ''
  },
  { immediate: true, deep: true },
)

function doSave() {
  const next = { ...(props.initialConfig || {}), enabled: enabled.value, extras_mode: extrasMode.value }
  // v0.4 起取消根目录白名单：所有 MoviePilot 容器可达的绝对路径都可操作。
  delete next.allowed_roots
  emit('save', next)
  submitted.value = '已提交，等待宿主保存…'
}

function reset() {
  extrasMode.value = readMode(props.initialConfig)
  enabled.value = !!(props.initialConfig && props.initialConfig.enabled === true)
  submitted.value = ''
}
</script>

<template>
  <div class="vn-config-root">
    <header class="vn-config-head">
      <div class="vn-config-mark" aria-hidden="true">VN</div>
      <div>
        <h2>视频规范命名 · 插件配置</h2>
        <p>设置后台命名时如何处理电影附加视频。</p>
      </div>
    </header>

    <label class="vn-check">
      <input v-model="enabled" type="checkbox" />
      <span class="vn-check-text">
        <strong>启用 VideoNormalizer</strong>
        <small>关闭后插件不会出现在侧栏，也不会执行浏览、预览或改名。</small>
      </span>
    </label>

    <label class="vn-extra-option">
      <strong>电影附加内容</strong>
      <select v-model="extrasMode">
        <option value="organize">自动归类到影片子目录</option>
        <option value="preserve">保留原位，跳过正片识别</option>
      </select>
      <small>直接命名时，访谈、预告片和花絮可分别移入 Interviews、Trailers 和 Behind The Scenes。样片保留原位。可从任务记录恢复位置。</small>
    </label>
    <p class="vn-config-note vn-config-info">
    默认允许访问 MoviePilot 容器内所有可达路径：以 <code>/</code> 为根的绝对路径都可以在「文件管理」页中点击「本地」输入或通过面包屑、目录树浏览。
      网页端调用接口仍需 MoviePilot 登录权限；插件不会绕过容器的文件系统权限。
    </p>

    <div v-if="submitted" class="vn-config-note">{{ submitted }}</div>

    <div class="vn-config-actions">
      <button type="button" class="vn-btn vn-btn-primary" @click="doSave">保存</button>
      <button type="button" class="vn-btn" @click="emit('close')">取消</button>
      <button type="button" class="vn-btn vn-btn-ghost" @click="reset">恢复已保存的值</button>
    </div>
  </div>
</template>

<style scoped>
.vn-extra-option { display:grid; gap:8px; margin:16px 0 }
.vn-extra-option select { color:inherit; background:transparent; border:1px solid #8888; padding:9px; border-radius:8px; appearance:auto }
.vn-extra-option option { color:CanvasText; background:Canvas }
.vn-extra-option small { opacity:.8; line-height:1.6 }
.vn-config-root {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 4px;
  line-height: 1.55;
  font-size: 14px;
  color: inherit;
  box-sizing: border-box;
  --vn-accent: #7c4dff;
  --vn-accent-soft: rgba(124, 77, 255, 0.13);
}
.vn-config-root * { box-sizing: border-box; }
.vn-config-head { display: flex; align-items: center; gap: 12px; }
.vn-config-mark {
  flex: 0 0 40px; width: 40px; height: 40px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  color: #fff; font-weight: 800;
  background: linear-gradient(135deg, #7c4dff, #4a90d9);
}
.vn-config-head h2 { margin: 0; font-size: 18px; font-weight: 700; }
.vn-config-head p { margin: 2px 0 0; font-size: 12.5px; opacity: 0.68; }
.vn-check {
  display: flex; align-items: flex-start; gap: 9px;
  padding: 12px 14px; border: 1px solid rgba(127, 127, 127, 0.28);
  border-radius: 10px; background: rgba(127, 127, 127, 0.05); cursor: pointer;
}
.vn-check input { margin-top: 3px; width: 17px; height: 17px; accent-color: var(--vn-accent); }
.vn-check-text strong { display: block; font-size: 14px; }
.vn-check-text small { display: block; margin-top: 2px; font-size: 12px; opacity: 0.62; }
.vn-config-note {
  padding: 9px 11px; border: 1px solid rgba(46, 125, 50, 0.35);
  border-radius: 8px; background: rgba(46, 125, 50, 0.1); font-size: 12.5px;
}
.vn-config-info { border-color: rgba(127, 127, 127, 0.28); background: rgba(127, 127, 127, 0.05); line-height: 1.7; }
.vn-config-info code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.vn-config-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.vn-btn {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 8px 16px; border: 1px solid rgba(127, 127, 127, 0.42);
  border-radius: 8px; background: transparent; color: inherit; font: inherit; font-size: 13px;
  cursor: pointer; white-space: nowrap;
}
.vn-btn:hover { background: rgba(127, 127, 127, 0.08); }
.vn-btn-primary { background: var(--vn-accent); border-color: var(--vn-accent); color: #fff; }
.vn-btn-primary:hover { background: #6a3ff0; border-color: #6a3ff0; }
.vn-btn-ghost { border-color: transparent; opacity: 0.72; }
.vn-btn-ghost:hover { border-color: rgba(127, 127, 127, 0.28); }
</style>
