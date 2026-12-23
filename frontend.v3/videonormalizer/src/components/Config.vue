<script setup>
import { computed, ref, watch } from 'vue'
import { rootsToText, textToRoots } from '../api.js'

const props = defineProps({
  initialConfig: { type: Object, default: () => ({}) },
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
  sourcePluginId: { type: String, default: '' },
})

const emit = defineEmits(['save', 'close', 'switch'])

const enabled = ref(false)
const rootsText = ref('')
const submitted = ref('')

watch(
  () => props.initialConfig,
  (cfg) => {
    const c = cfg || {}
    enabled.value = c.enabled === true
    rootsText.value = rootsToText(c.allowed_roots)
    submitted.value = ''
  },
  { immediate: true, deep: true },
)

const rootList = computed(() => textToRoots(rootsText.value))
const invalidRoots = computed(() => rootList.value.filter((p) => !p.startsWith('/')))

function doSave() {
  const allowed_roots = textToRoots(rootsText.value)
  emit('save', {
    ...(props.initialConfig || {}),
    enabled: enabled.value,
    allowed_roots,
  })
  submitted.value = `已提交 ${allowed_roots.length} 个允许根目录，等待宿主保存…`
}

function reset() {
  const c = props.initialConfig || {}
  enabled.value = c.enabled === true
  rootsText.value = rootsToText(c.allowed_roots)
  submitted.value = ''
}
</script>

<template>
  <div class="vn-config-root">
    <header class="vn-config-head">
      <div class="vn-config-mark" aria-hidden="true">VN</div>
      <div>
        <h2>视频规范命名 · 插件配置</h2>
        <p>设置是否启用，以及允许预览与重命名的根目录。</p>
      </div>
    </header>

    <label class="vn-check">
      <input v-model="enabled" type="checkbox" />
      <span class="vn-check-text">
        <strong>启用 VideoNormalizer</strong>
        <small>关闭后仍可查看页面，但不会执行改名。</small>
      </span>
    </label>

    <div class="vn-config-field">
      <label class="vn-config-label" for="vn-config-roots">
        允许操作的根目录 <span class="vn-config-count">{{ rootList.length }} 个</span>
      </label>
      <textarea
        id="vn-config-roots"
        v-model="rootsText"
        class="vn-config-textarea vn-config-mono"
        rows="7"
        spellcheck="false"
        placeholder="/mnt/user/media/影视库&#10;/mnt/user/media/downloads/pending_scrape"
      ></textarea>
      <p class="vn-config-hint">每行一个绝对路径。只有这些目录及其子目录下的文件可以被预览和改名。留空时无法预览或改名。</p>
      <p v-if="invalidRoots.length" class="vn-config-warn">
        以下路径不是以 / 开头的绝对路径，请确认：{{ invalidRoots.join('、') }}
      </p>
    </div>

    <div v-if="submitted" class="vn-config-note">{{ submitted }}</div>

    <div class="vn-config-actions">
      <button type="button" class="vn-btn vn-btn-primary" @click="doSave">保存</button>
      <button type="button" class="vn-btn" @click="emit('close')">取消</button>
      <button type="button" class="vn-btn vn-btn-ghost" @click="reset">恢复已保存的值</button>
    </div>
  </div>
</template>

<style scoped>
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
}

.vn-config-root * { box-sizing: border-box; }

.vn-config-head { display: flex; align-items: center; gap: 12px; }
.vn-config-mark {
  flex: 0 0 40px;
  width: 40px; height: 40px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  color: #fff; font-weight: 800;
  background: linear-gradient(135deg, #1976d2, #00897b);
}
.vn-config-head h2 { margin: 0; font-size: 18px; font-weight: 700; }
.vn-config-head p { margin: 2px 0 0; font-size: 12.5px; opacity: 0.68; }

.vn-check {
  display: flex; align-items: flex-start; gap: 9px;
  padding: 12px 14px; border: 1px solid rgba(127, 127, 127, 0.28);
  border-radius: 10px; background: rgba(127, 127, 127, 0.05); cursor: pointer;
}
.vn-check input { margin-top: 3px; width: 17px; height: 17px; accent-color: #1976d2; }
.vn-check-text strong { display: block; font-size: 14px; }
.vn-check-text small { display: block; margin-top: 2px; font-size: 12px; opacity: 0.62; }

.vn-config-field { display: flex; flex-direction: column; gap: 5px; }
.vn-config-label { font-size: 13px; font-weight: 600; }
.vn-config-count { margin-left: 4px; font-weight: 400; font-size: 12px; opacity: 0.65; }
.vn-config-textarea {
  width: 100%; min-height: 155px; padding: 9px 10px;
  border: 1px solid rgba(127, 127, 127, 0.4); border-radius: 8px;
  background: rgba(127, 127, 127, 0.06); color: inherit;
  font: inherit; font-size: 12.5px; line-height: 1.65; resize: vertical; outline: none;
}
.vn-config-textarea:focus { border-color: #1976d2; box-shadow: 0 0 0 2px rgba(25, 118, 210, 0.12); }
.vn-config-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; }
.vn-config-hint { margin: 0; font-size: 12px; opacity: 0.64; }
.vn-config-warn {
  margin: 0; padding: 6px 9px; font-size: 12px;
  border-left: 3px solid rgba(178, 106, 0, 0.7); border-radius: 4px;
  background: rgba(178, 106, 0, 0.1); overflow-wrap: anywhere;
}
.vn-config-note { padding: 7px 10px; border: 1px solid rgba(46, 125, 50, 0.4); border-radius: 7px; background: rgba(46, 125, 50, 0.1); font-size: 12.5px; }
.vn-config-actions { display: flex; flex-wrap: wrap; gap: 8px; }

.vn-btn {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 8px 16px; border: 1px solid rgba(127, 127, 127, 0.42);
  border-radius: 8px; background: transparent; color: inherit; font: inherit; font-size: 13px;
  cursor: pointer; white-space: nowrap;
}
.vn-btn:hover { background: rgba(127, 127, 127, 0.08); }
.vn-btn-primary { background: #1976d2; border-color: #1976d2; color: #fff; }
.vn-btn-primary:hover { background: #1565c0; border-color: #1565c0; }
.vn-btn-ghost { border-color: transparent; opacity: 0.72; }
.vn-btn-ghost:hover { border-color: rgba(127, 127, 127, 0.28); }
</style>
