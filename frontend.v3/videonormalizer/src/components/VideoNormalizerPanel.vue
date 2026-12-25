<script setup>
import { computed, nextTick, ref } from 'vue'
import RenameWorkspace from './RenameWorkspace.vue'
import HistoryWorkspace from './HistoryWorkspace.vue'

const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
  sourcePluginId: { type: String, default: '' },
  view: { type: String, default: 'page' },
  showSettings: { type: Boolean, default: false },
})

const emit = defineEmits(['action'])
const taskId = new URLSearchParams(location.hash.split('?')[1] || location.search).get('task')
const tab = ref(taskId ? 'history' : 'rename')
const renameRef = ref(null)
const hasApi = computed(() => !!(props.api && typeof props.api.get === 'function' && typeof props.api.post === 'function'))

function onChanged() {
  emit('action')
}
function onHistoryChanged() {
  emit('action')
  // 记录页回滚后，文件列表可能还停留在旧文件名；回到改名页时刷新当前目录。
  renameRef.value?.refresh?.()
}
function selectTab(next) {
  tab.value = next
  if (next === 'rename') renameRef.value?.refresh?.()
}
function onHistoryReopen(payload) {
  tab.value = 'rename'
  nextTick(() => {
    renameRef.value?.openRecord?.(payload)
  })
}
function refreshRename() {
  renameRef.value?.refresh?.()
}
</script>

<template>
  <div class="vn-shell" :class="'vn-view-' + view">
    <div v-if="!hasApi" class="vn-api-missing">
      宿主 API 不可用。请从 MoviePilot 的插件页面打开「视频规范命名」。
    </div>

    <template v-else>
      <header class="vn-shell-head">
        <h2 class="vn-page-title">视频规范命名</h2>
        <div class="vn-shell-tools">
          <div class="vn-tabs" role="tablist" aria-label="视频规范命名标签页">
            <button
              type="button"
              class="vn-tab"
              :class="{ 'is-active': tab === 'rename' }"
              role="tab"
              :aria-selected="tab === 'rename'"
              @click="selectTab('rename')"
            >文件浏览</button>
            <button
              type="button"
              class="vn-tab"
              :class="{ 'is-active': tab === 'history' }"
              role="tab"
              :aria-selected="tab === 'history'"
              @click="selectTab('history')"
            >任务记录</button>
          </div>
          <button
            v-if="tab === 'rename'"
            type="button"
            class="vn-shell-refresh"
            title="刷新当前目录"
            aria-label="刷新当前目录"
            @click="refreshRename"
          ><v-icon icon="mdi-refresh" size="24" /></button>
        </div>
      </header>

      <!-- 保留改名工作区，切到记录页再回来时目录与选择状态还在。 -->
      <RenameWorkspace
        ref="renameRef"
        v-show="tab === 'rename'"
        :api="props.api"
        :plugin-id="props.pluginId"
        @changed="onChanged"
        @history="selectTab('history')"
      />
      <!-- 每次进入记录页都重新拉取，改名后立刻能看到最新记录。 -->
      <HistoryWorkspace
        v-if="tab === 'history'"
        :api="props.api"
        :plugin-id="props.pluginId"
        :task-id="taskId"
        @changed="onHistoryChanged"
        @reopen="onHistoryReopen"
        @inspect="renameRef.inspectRecords($event)"
      />
    </template>
  </div>
</template>

<style scoped>
.vn-shell {
  --vn-accent: #7c4dff;
  --vn-accent-strong: #5e35b1;
  --vn-accent-soft: rgba(124, 77, 255, 0.13);
  --vn-blue: var(--vn-accent);
  --vn-blue-soft: var(--vn-accent-soft);
  --vn-line: rgba(127, 127, 127, 0.24);
  --vn-soft: rgba(127, 127, 127, 0.08);
  --vn-soft2: rgba(127, 127, 127, 0.045);
  --vn-ok: #2e7d32;
  --vn-warn: #b26a00;
  --vn-red: #c62828;
  --vn-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  color: inherit;
  line-height: 1.5;
  font-size: 14px;
  box-sizing: border-box;
}
.vn-shell *,
.vn-shell *::before,
.vn-shell *::after {
  box-sizing: border-box;
}
.vn-shell-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 24px;
  flex-wrap: wrap;
  min-width: 0;
}
.vn-shell-tools {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.vn-shell-refresh {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  margin-bottom: 1px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: rgb(var(--v-theme-on-surface, 33, 33, 33));
  cursor: pointer;
  opacity: 0.82;
}
.vn-shell-refresh:hover { background: rgba(var(--v-theme-on-surface, 33, 33, 33), 0.08); opacity: 1; }
.vn-shell-refresh .v-icon { flex: 0 0 auto; }
.vn-page-title {
  margin: 0 0 2px;
  font-size: 28px;
  line-height: 1.25;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: var(--vn-accent);
}
.vn-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  border-bottom: 1px solid var(--vn-line);
  min-width: 0;
}
.vn-tab {
  appearance: none;
  border: 0;
  border-bottom: 3px solid transparent;
  margin-bottom: -1px;
  padding: 10px 18px 9px;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  opacity: 0.58;
  cursor: pointer;
  white-space: nowrap;
  transition: opacity 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.vn-tab:hover { opacity: 0.95; }
.vn-tab.is-active {
  opacity: 1;
  color: var(--vn-accent);
  border-bottom-color: var(--vn-accent);
}
.vn-api-missing {
  padding: 14px 16px;
  border: 1px solid rgba(198, 40, 40, 0.4);
  border-radius: 10px;
  background: rgba(198, 40, 40, 0.1);
}
@media (max-width: 700px) {
  .vn-page-title { font-size: 23px; }
  .vn-tab { padding: 9px 12px 8px; }
}
</style>
