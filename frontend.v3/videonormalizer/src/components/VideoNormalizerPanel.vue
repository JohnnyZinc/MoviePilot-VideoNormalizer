<script setup>
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { createClient, errText, formatSize, rootsToText, textToRoots } from '../api.js'

const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
  sourcePluginId: { type: String, default: '' },
  view: { type: String, default: 'page' },
  showSettings: { type: Boolean, default: false },
})

const emit = defineEmits(['action'])
const toast = inject('moviepilot:toast', null)

const client = computed(() => createClient(props.api, props.pluginId))
const hasApi = computed(() => !!(props.api && typeof props.api.get === 'function' && typeof props.api.post === 'function'))

const config = ref({ enabled: false, allowed_roots: [] })
const configLoaded = ref(false)
const roots = ref([])
const pathInput = ref('')
const browse = ref(null)
const browseVisible = ref(false)
const browseError = ref('')
const preview = ref(null)
const previewPathUsed = ref('')
const history = ref([])
const renamingPath = ref('')
const rollingId = ref('')
const flash = ref(null)
const candState = reactive({})
const dirView = reactive({ page: 1, pageSize: 20, query: '', status: 'all', expanded: '' })

const loading = reactive({ config: false, roots: false, browse: false, preview: false, history: false })
const settings = reactive({ open: false, enabled: false, rootsText: '', saving: false })

let flashSeq = 0
let flashTimer = null
let jobTimer = null
let currentJobId = ''

function notify(kind, text) {
  flash.value = { kind, text }
  flashSeq += 1
  const seq = flashSeq
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => {
    if (seq === flashSeq) flash.value = null
  }, kind === 'error' ? 12000 : 8000)
  try {
    const fn = toast && toast[kind]
    if (typeof fn === 'function') fn(text)
  } catch (e) {
    /* the host toast is optional */
  }
}

function dismissFlash() {
  flashSeq += 1
  flash.value = null
}

/* ------------------------------------------------------------------ */
/* load: config / roots / history                                      */
/* ------------------------------------------------------------------ */

function normalizeRootsData(data) {
  const arr = Array.isArray(data) ? data : (data && Array.isArray(data.roots) ? data.roots : [])
  return arr
    .map((x) => (typeof x === 'string' ? x : (x && (x.path || x.name)) || ''))
    .filter(Boolean)
}

function syncSettingsFromConfig() {
  settings.enabled = !!config.value.enabled
  settings.rootsText = rootsToText(config.value.allowed_roots)
}

async function loadConfig() {
  loading.config = true
  try {
    const data = await client.value.get('config')
    config.value = {
      enabled: !!(data && data.enabled),
      allowed_roots: data && Array.isArray(data.allowed_roots) ? data.allowed_roots : [],
    }
    configLoaded.value = true
    syncSettingsFromConfig()
  } catch (e) {
    notify('error', '读取配置失败：' + errText(e))
  } finally {
    loading.config = false
  }
}

async function loadRoots() {
  loading.roots = true
  try {
    const data = await client.value.get('roots')
    roots.value = normalizeRootsData(data)
  } catch (e) {
    notify('error', '读取允许根目录失败：' + errText(e))
  } finally {
    loading.roots = false
  }
}

async function loadHistory() {
  loading.history = true
  try {
    const data = await client.value.get('history', { limit: 50 })
    history.value = data && Array.isArray(data.items) ? data.items : []
  } catch (e) {
    notify('error', '读取改名记录失败：' + errText(e))
  } finally {
    loading.history = false
  }
}

async function reloadAll() {
  if (!hasApi.value) return
  await Promise.all([loadConfig(), loadRoots(), loadHistory()])
}

/* ------------------------------------------------------------------ */
/* directory browser                                                    */
/* ------------------------------------------------------------------ */

function baseName(p) {
  const s = String(p || '').replace(/[\\/]+$/, '')
  const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'))
  return i >= 0 ? s.slice(i + 1) : s
}

function normalizeBrowse(data) {
  if (!data) return { path: null, parent: null, entries: [], truncated: false }
  if (Array.isArray(data)) {
    return {
      path: null,
      parent: null,
      entries: data.map((x) => (typeof x === 'string'
        ? { name: baseName(x), path: x, type: 'dir', is_media: false, size: null }
        : x)),
      truncated: false,
    }
  }
  const entries = Array.isArray(data.entries)
    ? data.entries
    : (Array.isArray(data.roots) ? data.roots : [])
  return {
    path: data.path === undefined ? null : data.path,
    parent: data.parent === undefined ? null : data.parent,
    entries: entries.map((x) => (typeof x === 'string'
      ? { name: baseName(x), path: x, type: 'dir', is_media: false, size: null }
      : x)),
    truncated: !!data.truncated,
  }
}

async function doBrowse(target) {
  loading.browse = true
  browseError.value = ''
  try {
    const data = await client.value.get('browse', target ? { path: target } : undefined)
    browse.value = normalizeBrowse(data)
    browseVisible.value = true
  } catch (e) {
    browseError.value = errText(e)
    notify('error', '浏览目录失败：' + browseError.value)
  } finally {
    loading.browse = false
  }
}

function toggleBrowser() {
  if (browseVisible.value) {
    browseVisible.value = false
    return
  }
  browseVisible.value = true
  if (browse.value) return
  if (roots.value.length) doBrowse(roots.value[0])
  else doBrowse()
}

function goParent() {
  if (browse.value && browse.value.parent) doBrowse(browse.value.parent)
}

function onEntry(entry) {
  if (!entry) return
  if (entry.type === 'dir') doBrowse(entry.path)
  else pickEntry(entry)
}

function pickEntry(entry) {
  if (!entry) return
  pathInput.value = entry.path
  browseVisible.value = false
  runPreview(entry.path)
}

function previewCurrentDir() {
  if (!browse.value || !browse.value.path) return
  pathInput.value = browse.value.path
  browseVisible.value = false
  runPreview(browse.value.path)
}

/* ------------------------------------------------------------------ */
/* preview                                                              */
/* ------------------------------------------------------------------ */

function clearCandidateStates() {
  for (const key of Object.keys(candState)) delete candState[key]
}

function stopJobPolling() {
  if (jobTimer) {
    clearTimeout(jobTimer)
    jobTimer = null
  }
  currentJobId = ''
}

function resetDirectoryView() {
  dirView.page = 1
  dirView.query = ''
  dirView.status = 'all'
  dirView.expanded = ''
}

function scheduleJobPoll(jobId, delay = 800) {
  if (jobId !== currentJobId) return
  jobTimer = setTimeout(async () => {
    jobTimer = null
    if (jobId !== currentJobId) return
    try {
      const snap = await client.value.get('preview_job', { id: jobId })
      if (jobId !== currentJobId) return
      preview.value = snap || {}
      if (snap && snap.state === 'running') {
        scheduleJobPoll(jobId)
      } else if (snap && snap.state === 'error') {
        notify('error', snap.error || '目录预览失败')
      } else {
        const total = (snap && snap.summary && snap.summary.total !== undefined)
          ? snap.summary.total
          : ((snap && snap.items) || []).length
        notify('success', `目录预览完成：共 ${total} 项`)
        emit('action')
      }
    } catch (e) {
      if (jobId !== currentJobId) return
      notify('error', '读取目录预览进度失败：' + errText(e))
    }
  }, delay)
}

async function runPreview(target, candidate) {
  const p = (typeof target === 'string' ? target : pathInput.value).trim()
  if (!p) {
    notify('warning', '请先输入或选择一个文件/目录路径')
    return
  }
  if (loading.preview) return
  stopJobPolling()
  loading.preview = true
  try {
    const body = { path: p }
    if (candidate) body.candidate = candidate
    const data = await client.value.post('preview', body)
    preview.value = data || {}
    previewPathUsed.value = p
    if (!candidate) {
      clearCandidateStates()
      resetDirectoryView()
    }
    if (data && data.job_id && data.state === 'running') {
      currentJobId = data.job_id
      scheduleJobPoll(data.job_id)
      notify('info', '目录预览已开始：正在逐个运行 ffprobe…')
    } else {
      const total = (data && data.summary && data.summary.total !== undefined)
        ? data.summary.total
        : ((data && data.items) || []).length
      notify('success', candidate ? '已用所选候选重新预览' : `预览完成：共 ${total} 项`)
      emit('action')
    }
    return data
  } catch (e) {
    notify('error', (candidate ? '候选预览失败：' : '预览失败：') + errText(e))
  } finally {
    loading.preview = false
  }
}

function clearPreview() {
  stopJobPolling()
  preview.value = null
  previewPathUsed.value = ''
  clearCandidateStates()
  resetDirectoryView()
}

const previewSummary = computed(() => {
  const items = preview.value && Array.isArray(preview.value.items) ? preview.value.items : []
  const s = (preview.value && preview.value.summary) || {}
  const plannedTotal = preview.value && preview.value.total !== undefined ? preview.value.total : null
  const count = (st) => items.filter((x) => x.status === st).length
  return {
    total: plannedTotal !== null ? plannedTotal : (s.total !== undefined ? s.total : items.length),
    ready: s.ready !== undefined ? s.ready : count('ready'),
    unrecognized: s.unrecognized !== undefined ? s.unrecognized : count('unrecognized'),
    error: s.error !== undefined ? s.error : count('error'),
    same: s.same !== undefined ? s.same : count('same'),
    warning_count: s.warning_count !== undefined
      ? s.warning_count
      : items.reduce((n, x) => n + ((x.warnings && x.warnings.length) || 0), 0),
  }
})

const isDirectoryMode = computed(() => !!(preview.value && (preview.value.mode === 'directory' || preview.value.job_id)))
const isJobRunning = computed(() => isDirectoryMode.value && !!preview.value && preview.value.state === 'running')
const jobPercent = computed(() => {
  const p = preview.value || {}
  const total = Number(p.total || 0)
  const done = Number(p.processed || 0)
  if (!total) return 0
  return Math.max(0, Math.min(100, Math.round((done * 100) / total)))
})
const dirStatusCounts = computed(() => {
  const counts = { all: 0, ready: 0, unrecognized: 0, same: 0, error: 0 }
  for (const item of (preview.value && preview.value.items) || []) {
    counts.all += 1
    if (item && Object.prototype.hasOwnProperty.call(counts, item.status)) counts[item.status] += 1
  }
  return counts
})

const filteredItems = computed(() => {
  const items = preview.value && Array.isArray(preview.value.items) ? preview.value.items : []
  if (!isDirectoryMode.value) return items
  const q = dirView.query.trim().toLowerCase()
  return items.filter((it) => {
    if (dirView.status !== 'all' && it.status !== dirView.status) return false
    if (!q) return true
    return [it.old_name, it.new_name, it.path].some((v) => String(v || '').toLowerCase().includes(q))
  })
})

const pageCount = computed(() => {
  if (!isDirectoryMode.value) return 1
  return Math.max(1, Math.ceil(filteredItems.value.length / dirView.pageSize))
})

const currentPage = computed(() => {
  return Math.min(Math.max(1, dirView.page), pageCount.value)
})

const displayedItems = computed(() => {
  if (!isDirectoryMode.value) {
    return (preview.value && preview.value.items) || []
  }
  const page = currentPage.value
  const start = (page - 1) * dirView.pageSize
  return filteredItems.value.slice(start, start + dirView.pageSize)
})

function itemNumber(item) {
  const arr = (preview.value && preview.value.items) || []
  const idx = arr.indexOf(item)
  return idx >= 0 ? idx + 1 : '?'
}

function setDirFilter(status) {
  dirView.status = status
  dirView.page = 1
  dirView.expanded = ''
}

function onDirSearch() {
  dirView.page = 1
  dirView.expanded = ''
}

function onDirPageSize() {
  dirView.page = 1
  dirView.expanded = ''
}

function goDirPage(delta) {
  const next = Math.min(Math.max(1, dirView.page + delta), pageCount.value)
  dirView.page = next
  dirView.expanded = ''
}

function isDetailOpen(item) {
  if (!isDirectoryMode.value) return true
  return dirView.expanded === item.path
}

function onItemToggle(item, event) {
  if (!isDirectoryMode.value) return
  if (event.target.open) dirView.expanded = item.path
  else if (dirView.expanded === item.path) dirView.expanded = ''
}

/* ------------------------------------------------------------------ */
/* display helpers                                                      */
/* ------------------------------------------------------------------ */

const STATUS_LABELS = { ready: '可改名', unrecognized: '未识别', same: '名称已规范', error: '错误' }

function statusLabel(status) {
  return STATUS_LABELS[status] || status || '未知'
}

function showValue(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (Array.isArray(value)) return value.length ? value.join(' / ') : '—'
  return String(value)
}

function recognitionLine(r) {
  if (!r) return '未识别'
  const parts = []
  if (r.title) parts.push(r.title)
  if (r.year) parts.push(`(${r.year})`)
  if (r.type) parts.push(r.type)
  if (r.season_episode) parts.push(r.season_episode)
  else {
    if (r.season !== null && r.season !== undefined) parts.push(`S${String(r.season).padStart(2, '0')}`)
    if (r.episode !== null && r.episode !== undefined) parts.push(`E${String(r.episode).padStart(2, '0')}`)
  }
  if (r.tmdb_id) parts.push(`TMDB ${r.tmdb_id}`)
  return parts.length ? parts.join(' · ') : '未识别'
}

function recognitionAlt(r) {
  if (!r) return ''
  const list = [r.en_title, r.original_title].filter(Boolean)
  return Array.from(new Set(list)).filter((x) => x !== r.title).join(' / ')
}

function recognitionRows(r) {
  if (!r) return []
  return [
    ['标题', r.title], ['英文标题', r.en_title], ['原语种标题', r.original_title],
    ['原语种', r.original_language], ['年份', r.year], ['类型', r.type],
    ['TMDB ID', r.tmdb_id], ['IMDb ID', r.imdb_id],
    ['季', r.season], ['集', r.episode], ['季集', r.season_episode],
    ['媒体源', r.media_source], ['媒体 ID', r.media_id],
  ].filter(([, value]) => value !== null && value !== undefined && value !== '')
}

function probeChips(p) {
  if (!p || p.ok !== true) return []
  const out = [
    ['分辨率', p.video_format],
    ['视频编码', p.video_codec],
    ['位深', p.video_bit],
    ['特效', Array.isArray(p.effects) && p.effects.length ? p.effects.join(' / ') : p.dynamic_range],
    ['帧率', p.fps !== null && p.fps !== undefined ? `${p.fps}fps` : null],
    ['主音轨', [p.audio_codec, p.audio_channels].filter(Boolean).join(' ')],
    ['Atmos', p.atmos ? '是' : null],
    ['音轨数', p.audio_count !== null && p.audio_count !== undefined ? `${p.audio_count} 条` : null],
    ['探测方式', p.source],
  ]
  return out.filter(([, value]) => value !== null && value !== undefined && value !== '')
}

function provenanceRows(p) {
  const q = p || {}
  return [
    { label: '剪辑版本', value: showValue(q.edition) },
    { label: '平台', value: showValue(q.web_source) },
    { label: '来源', value: showValue(q.resource_type) },
    { label: 'REMUX', value: q.remux ? '是' : '否' },
    { label: '发布修订', value: showValue(q.revision) },
    { label: '制作组', value: showValue(q.release_group) },
  ]
}

function showDetailsByDefault() {
  const n = preview.value && Array.isArray(preview.value.items) ? preview.value.items.length : 0
  return n <= 1
}

/* ------------------------------------------------------------------ */
/* candidates                                                           */
/* ------------------------------------------------------------------ */

function ensureCand(path) {
  if (!candState[path]) {
    candState[path] = { open: false, query: '', loading: false, searched: false, error: '', list: [] }
  }
  return candState[path]
}

async function searchCandidates(item) {
  const st = ensureCand(item.path)
  st.loading = true
  st.error = ''
  try {
    const data = await client.value.post('candidates', { path: item.path, query: st.query || '' })
    st.list = data && Array.isArray(data.candidates) ? data.candidates : []
    if (data && data.query !== undefined) st.query = data.query || st.query
    st.searched = true
  } catch (e) {
    st.error = errText(e)
    notify('error', '搜索候选失败：' + st.error)
  } finally {
    st.loading = false
  }
}

async function toggleCandidates(item) {
  const st = ensureCand(item.path)
  if (st.open) {
    st.open = false
    return
  }
  st.open = true
  await searchCandidates(item)
}

function candidateAlt(c) {
  if (!c) return ''
  return Array.from(new Set([c.en_title, c.original_title].filter(Boolean))).join(' / ')
}

function candidateKey(c, i) {
  return `${c.media_source || ''}-${c.media_id || ''}-${c.tmdb_id || ''}-${i}`
}

async function useCandidate(item, candidate) {
  const source = candidate.media_source || candidate.mediaSource || 'themoviedb'
  const id = candidate.media_id !== undefined && candidate.media_id !== null
    ? candidate.media_id
    : (candidate.tmdb_id !== undefined && candidate.tmdb_id !== null ? candidate.tmdb_id : '')
  const st = ensureCand(item.path)
  st.open = false
  const candidateBody = { media_source: String(source), media_id: String(id) }
  if (candidate.type) candidateBody.type = candidate.type
  await runPreview(item.path, candidateBody)
}

/* ------------------------------------------------------------------ */
/* rename / rollback                                                    */
/* ------------------------------------------------------------------ */

async function confirmRename(item) {
  if (!item || item.status !== 'ready' || item._renamed || renamingPath.value) return
  renamingPath.value = item.path
  try {
    const data = await client.value.post('rename', { path: item.path, preview_token: item.preview_token })
    item._renamed = true
    notify('success', `已改名：${(data && data.new_name) || item.new_name}`)
    await loadHistory()
    emit('action')
  } catch (e) {
    notify('error', '改名失败：' + errText(e))
  } finally {
    renamingPath.value = ''
  }
}

async function rollback(record) {
  if (!record || rollingId.value) return
  rollingId.value = record.id
  try {
    await client.value.post('rollback', { id: record.id })
    notify('success', '已回滚：' + (record.new_name || record.new_path || record.id))
    await loadHistory()
    emit('action')
  } catch (e) {
    notify('error', '回滚失败：' + errText(e))
  } finally {
    rollingId.value = ''
  }
}

/* ------------------------------------------------------------------ */
/* settings (AppPage, loaded from GET /config)                         */
/* ------------------------------------------------------------------ */

function toggleSettings() {
  if (!settings.open) syncSettingsFromConfig()
  settings.open = !settings.open
}

async function saveSettings() {
  if (settings.saving) return
  settings.saving = true
  try {
    const payload = {
      ...(config.value || {}),
      enabled: !!settings.enabled,
      allowed_roots: textToRoots(settings.rootsText),
    }
    await client.value.putConfig(payload)
    config.value = { enabled: payload.enabled, allowed_roots: payload.allowed_roots }
    configLoaded.value = true
    notify('success', '设置已保存，宿主会重新初始化插件')
    await Promise.all([loadConfig(), loadRoots()])
    emit('action')
  } catch (e) {
    notify('error', '保存设置失败：' + errText(e))
  } finally {
    settings.saving = false
  }
}

onMounted(async () => {
  if (!hasApi.value) return
  await reloadAll()
})

onBeforeUnmount(() => {
  stopJobPolling()
  if (flashTimer) clearTimeout(flashTimer)
})
</script>

<template>
  <div class="vn-root" :class="['vn-view-' + view]">
    <div v-if="!hasApi" class="vn-banner vn-banner-error">
      宿主 API 不可用。请从 MoviePilot 的插件页面打开「视频规范命名」。
    </div>

    <template v-else>
      <header class="vn-header">
        <div class="vn-brand">
          <div class="vn-mark" aria-hidden="true">VN</div>
          <div class="vn-head-text">
            <div class="vn-title-row">
              <h2>视频规范命名</h2>
              <span class="vn-ver">VideoNormalizer</span>
            </div>
            <p>预览旧名 → 新名 · 核对每个字段与来源 · 确认后重命名，可回滚</p>
          </div>
        </div>
        <div class="vn-status-row">
          <span class="vn-pill" :class="configLoaded ? (config.enabled ? 'vn-pill-ok' : 'vn-pill-off') : 'vn-pill-unk'">
            <span class="vn-dot" aria-hidden="true"></span>
            {{ configLoaded ? (config.enabled ? '已启用' : '未启用') : '状态未知' }}
          </span>
          <span class="vn-muted">允许根目录 {{ roots.length }} 个</span>
          <button type="button" class="vn-btn vn-btn-ghost vn-btn-sm" :disabled="loading.config || loading.roots" @click="reloadAll">
            刷新状态
          </button>
        </div>
      </header>

      <div v-if="flash" class="vn-banner" :class="'vn-banner-' + flash.kind" role="status" aria-live="polite">
        <span class="vn-banner-text">{{ flash.text }}</span>
        <button type="button" class="vn-banner-close" aria-label="关闭提示" @click="dismissFlash">×</button>
      </div>

      <!-- 1. pick a path -->
      <section class="vn-card">
        <div class="vn-section-head">
          <span class="vn-step">1</span>
          <h3>选择文件或目录</h3>
          <span class="vn-grow"></span>
          <span class="vn-hint-inline">MoviePilot 容器里可见的本地路径（含 .strm）</span>
        </div>

        <div class="vn-roots">
          <div class="vn-label">允许的根目录</div>
          <div v-if="roots.length" class="vn-root-chips">
            <button
              v-for="r in roots"
              :key="r"
              type="button"
              class="vn-root-chip"
              :title="'浏览 ' + r"
              @click="doBrowse(r)"
            >
              <span aria-hidden="true">▸</span>
              <span class="vn-root-path">{{ r }}</span>
            </button>
          </div>
          <p v-else class="vn-muted vn-small">
            还没有允许的根目录。
            <template v-if="showSettings">在下方「根目录设置」里添加。</template>
            <template v-else>请到插件配置里填写 allowed_roots，保存并启用。</template>
          </p>
        </div>

        <label class="vn-label" for="vn-path-input">文件或目录路径</label>
        <div class="vn-path-row">
          <input
            id="vn-path-input"
            v-model="pathInput"
            class="vn-input vn-mono"
            type="text"
            autocomplete="off"
            spellcheck="false"
            placeholder="/mnt/user/media/影视库/电影/..."
            @keydown.enter.prevent="runPreview()"
          />
          <button type="button" class="vn-btn" :disabled="loading.browse" @click="toggleBrowser">
            {{ browseVisible ? '收起浏览' : '浏览目录' }}
          </button>
          <button
            type="button"
            class="vn-btn vn-btn-primary"
            :disabled="loading.preview || !pathInput.trim()"
            @click="runPreview()"
          >
            {{ loading.preview ? '预览中…' : '预览' }}
          </button>
        </div>
          <p class="vn-hint">可以填写一个文件，也可以填写一个目录。目录预览最多扫描 500 个媒体文件，并对每个文件真实运行 ffprobe；结果会随进度逐步显示。</p>

        <div v-if="browseVisible" class="vn-browser">
          <div class="vn-browser-head">
            <div class="vn-browser-path">
              <span class="vn-browser-label">目录浏览</span>
              <span class="vn-mono vn-browser-current">{{ browse && browse.path ? browse.path : '允许的根目录' }}</span>
            </div>
            <div class="vn-browser-actions">
              <button type="button" class="vn-btn vn-btn-sm" :disabled="loading.browse || !browse || !browse.parent" @click="goParent">
                ← 上一级
              </button>
              <button
                type="button"
                class="vn-btn vn-btn-sm vn-btn-primary"
                :disabled="loading.preview || !browse || !browse.path"
                @click="previewCurrentDir"
              >
                选此目录并预览
              </button>
            </div>
          </div>

          <p v-if="browseError" class="vn-banner vn-banner-error vn-banner-inline">{{ browseError }}</p>
          <p v-if="loading.browse" class="vn-muted vn-pad">读取目录中…</p>
          <template v-else-if="browse">
            <p v-if="!browse.entries.length" class="vn-muted vn-pad">此目录没有可显示的内容。</p>
            <ul v-else class="vn-entry-list">
              <li v-for="e in browse.entries" :key="e.path" class="vn-entry">
                <button type="button" class="vn-entry-main" :title="e.path" @click="onEntry(e)">
                  <span class="vn-entry-icon" aria-hidden="true">{{ e.type === 'dir' ? '▸' : '·' }}</span>
                  <span class="vn-entry-name vn-mono">{{ e.name || e.path }}</span>
                </button>
                <span class="vn-entry-meta">
                  <template v-if="e.type === 'dir'">目录</template>
                  <template v-else>{{ e.is_media ? '媒体文件' : '文件' }}<template v-if="e.size !== null && e.size !== undefined"> · {{ formatSize(e.size) }}</template></template>
                </span>
                <button
                  v-if="e.type !== 'dir'"
                  type="button"
                  class="vn-btn vn-btn-sm vn-btn-ghost"
                  @click="pickEntry(e)"
                >
                  选它预览
                </button>
              </li>
            </ul>
            <p v-if="browse.truncated" class="vn-muted vn-pad">目录项太多，只显示了前 500 项。</p>
          </template>
        </div>
      </section>

      <!-- 2. preview result -->
      <template v-if="preview">
        <section class="vn-card vn-preview-head">
          <div class="vn-section-head">
            <span class="vn-step">2</span>
            <h3>预览结果</h3>
            <span class="vn-pill vn-pill-file">{{ preview.mode === 'directory' ? '目录模式' : '单文件' }}</span>
            <span class="vn-grow"></span>
            <button type="button" class="vn-btn vn-btn-sm vn-btn-ghost" @click="clearPreview">放弃预览</button>
          </div>
          <div class="vn-preview-path vn-mono">{{ previewPathUsed }}</div>
          <div class="vn-summary">
            <span class="vn-sum-item">共 <strong>{{ previewSummary.total }}</strong> 项</span>
            <span class="vn-sum-item vn-sum-ready">可改名 <strong>{{ previewSummary.ready }}</strong></span>
            <span class="vn-sum-item vn-sum-unrec">未识别 <strong>{{ previewSummary.unrecognized }}</strong></span>
            <span class="vn-sum-item vn-sum-same">已规范 <strong>{{ previewSummary.same }}</strong></span>
            <span class="vn-sum-item vn-sum-error">错误 <strong>{{ previewSummary.error }}</strong></span>
            <span class="vn-sum-item vn-sum-warn">警告 <strong>{{ previewSummary.warning_count }}</strong></span>
          </div>
        </section>

        <section v-if="preview.directory_recognition" class="vn-card vn-dirrec">
          <div class="vn-dirrec-line">
            <span class="vn-tag vn-tag-blue">目录级识别</span>
            <strong>{{ recognitionLine(preview.directory_recognition) }}</strong>
            <span v-if="recognitionAlt(preview.directory_recognition)" class="vn-muted vn-small">{{ recognitionAlt(preview.directory_recognition) }}</span>
          </div>
          <details class="vn-details">
            <summary>目录识别字段</summary>
            <div class="vn-chip-grid">
              <div v-for="row in recognitionRows(preview.directory_recognition)" :key="row[0]" class="vn-kv-item">
                <span class="vn-kv-key">{{ row[0] }}</span><span class="vn-kv-val">{{ showValue(row[1]) }}</span>
              </div>
            </div>
          </details>
        </section>

        <section v-if="isJobRunning" class="vn-card vn-jobbar">
          <div class="vn-job-head">
            <span><strong>正在逐个运行 ffprobe</strong> <span class="vn-muted vn-small">已完成 {{ preview.processed || 0 }} / {{ preview.total || 0 }} 项</span></span>
            <span class="vn-job-pct">{{ jobPercent }}%</span>
          </div>
          <div class="vn-progress" role="progressbar" :aria-valuenow="jobPercent" aria-valuemin="0" aria-valuemax="100">
            <span :style="{ width: jobPercent + '%' }"></span>
          </div>
          <p class="vn-hint">每个文件都会真实调用 ffprobe。结果随进度逐步出现，无需等全部完成即可查看已识别项。</p>
        </section>
        <div v-if="preview.state === 'error'" class="vn-banner vn-banner-error">{{ preview.error || '目录预览失败' }}</div>

        <section v-if="isDirectoryMode && (preview.items || []).length" class="vn-card vn-dir-tools">
          <div class="vn-dir-tools-row">
            <input
              v-model="dirView.query"
              class="vn-input vn-dir-search"
              type="search"
              placeholder="搜索旧名或新名…"
              aria-label="搜索预览项"
              @input="onDirSearch"
            />
            <select v-model.number="dirView.pageSize" class="vn-input vn-page-size" aria-label="每页条数" @change="onDirPageSize">
              <option :value="20">20 条/页</option>
              <option :value="50">50 条/页</option>
              <option :value="100">100 条/页</option>
            </select>
          </div>
          <div class="vn-filter-row">
            <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'all' }" @click="setDirFilter('all')">全部 {{ dirStatusCounts.all }}</button>
            <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'ready' }" @click="setDirFilter('ready')">可改名 {{ dirStatusCounts.ready }}</button>
            <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'unrecognized' }" @click="setDirFilter('unrecognized')">未识别 {{ dirStatusCounts.unrecognized }}</button>
            <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'same' }" @click="setDirFilter('same')">已规范 {{ dirStatusCounts.same }}</button>
            <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'error' }" @click="setDirFilter('error')">错误 {{ dirStatusCounts.error }}</button>
          </div>
          <p class="vn-hint">大目录分页显示，每页最多 100 项；点击某项展开字段明细。单个目录最多扫描 500 个媒体文件。</p>
        </section>

        <div v-if="!isJobRunning && (!preview.items || !preview.items.length)" class="vn-card vn-empty">
          这个路径下没有可预览的文件。
        </div>
        <div v-else-if="!isJobRunning && isDirectoryMode && !filteredItems.length" class="vn-card vn-empty">
          没有符合当前搜索或状态筛选条件的项目。
        </div>

        <details
          v-for="(item, idx) in displayedItems"
          :key="item.path || idx"
          class="vn-card vn-item"
          :class="['vn-item-' + (item.status || 'error'), { 'vn-item-renamed': item._renamed, 'vn-dir-item': isDirectoryMode }]"
          :open="isDetailOpen(item)"
          @toggle="onItemToggle(item, $event)"
        >
          <summary class="vn-item-summary">
            <span class="vn-status-badge" :class="'vn-st-' + (item.status || 'error')">{{ item._renamed ? '已改名' : statusLabel(item.status) }}</span>
            <span class="vn-num">#{{ itemNumber(item) }}</span>
            <span class="vn-sum-old vn-mono" :title="item.old_name">{{ item.old_name }}</span>
            <span class="vn-sum-arrow" aria-hidden="true">→</span>
            <span class="vn-sum-new vn-mono" :class="{ 'vn-filename-empty': !item.new_name }" :title="item.new_name">{{ item.new_name || '（未生成）' }}</span>
            <span class="vn-open-hint">{{ isDirectoryMode ? (isDetailOpen(item) ? '收起' : '详情') : '' }}</span>
          </summary>
          <div class="vn-item-head">
            <div class="vn-item-id">
              <span class="vn-status-badge" :class="'vn-st-' + (item.status || 'error')">
                {{ item._renamed ? '已改名' : statusLabel(item.status) }}
              </span>
              <span class="vn-num">#{{ itemNumber(item) }}</span>
              <span class="vn-item-dir vn-mono" :title="item.path">{{ item.directory || "" }}</span>
            </div>
            <div class="vn-item-actions">
              <button
                v-if="item.status === 'unrecognized' && !item._renamed"
                type="button"
                class="vn-btn vn-btn-sm"
                @click="toggleCandidates(item)"
              >
                {{ candState[item.path] && candState[item.path].open ? '收起候选' : '搜候选' }}
              </button>
              <button
                v-if="item.status === 'ready' && !item._renamed"
                type="button"
                class="vn-btn vn-btn-sm vn-btn-primary"
                :disabled="renamingPath === item.path || isJobRunning"
                @click="confirmRename(item)"
              >
                {{ renamingPath === item.path ? '改名中…' : '确认改名' }}
              </button>
              <span v-if="item._renamed" class="vn-done-mark">✓ 已改名</span>
            </div>
          </div>

          <div v-if="!isDirectoryMode" class="vn-name-block">
            <div class="vn-name-row">
              <span class="vn-name-tag">旧名</span>
              <span class="vn-filename vn-mono">{{ item.old_name || '' }}</span>
            </div>
            <div class="vn-name-arrow" aria-hidden="true">↓</div>
            <div class="vn-name-row vn-name-new">
              <span class="vn-name-tag">新名</span>
              <span class="vn-filename vn-mono" :class="{ 'vn-filename-empty': !item.new_name }">
                {{ item.new_name || '—（未生成）' }}
              </span>
            </div>
          </div>

          <p v-if="item.error" class="vn-banner vn-banner-error vn-banner-inline">{{ item.error }}</p>
          <ul v-if="item.warnings && item.warnings.length" class="vn-warn-list">
            <li v-for="(w, wi) in item.warnings" :key="wi">⚠ {{ w }}</li>
          </ul>

          <div class="vn-tags">
            <span v-if="item.recognized" class="vn-tag vn-tag-blue" :title="recognitionLine(item.recognized)">
              识别 · {{ recognitionLine(item.recognized) }}
            </span>
            <span v-else class="vn-tag">未识别</span>
            <span v-if="item.recognized && item.recognized.original_language" class="vn-tag">
              原语种 {{ item.recognized.original_language }}
            </span>
            <span v-if="item.probe && item.probe.ok === false" class="vn-tag vn-tag-amber">ffprobe 未成功</span>
          </div>

          <details class="vn-details" open>
            <summary>字段明细 <span class="vn-count">{{ item.fields ? item.fields.length : 0 }}</span></summary>
            <div class="vn-table-scroll">
              <table v-if="item.fields && item.fields.length" class="vn-field-table vn-field-table-five">
                <thead>
                  <tr>
                    <th>字段</th><th>值</th><th>来源</th><th>ffprobe 获得的值</th><th>原文件名推断获得的值</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(f, fi) in item.fields" :key="f.key || fi">
                    <td class="vn-field-label">{{ f.label || f.key }}</td>
                    <td class="vn-field-value vn-mono">{{ showValue(f.value) }}</td>
                    <td><span class="vn-source">{{ f.source || '—' }}</span></td>
                    <td class="vn-field-candidate vn-mono">{{ f.probe_value || '' }}</td>
                    <td class="vn-field-candidate vn-mono">{{ f.filename_value || '' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="!item.fields || !item.fields.length" class="vn-muted vn-pad">没有字段明细。</p>
          </details>

          <div class="vn-streams">
            <template v-if="item.probe && item.probe.ok">
              <div class="vn-stream-title">音轨 <span class="vn-count">{{ item.probe.audio_count !== undefined && item.probe.audio_count !== null ? item.probe.audio_count : ((item.probe.audio_tracks || []).length) }}</span></div>
              <ul v-if="item.probe.audio_tracks && item.probe.audio_tracks.length" class="vn-audio-list">
                <li v-for="(t, ti) in item.probe.audio_tracks" :key="ti">
                  <span class="vn-muted">音轨 {{ ti + 1 }}</span>
                  {{ [t.codec, t.audio_channels, t.language, t.title].filter(Boolean).join(' · ') || '—' }}
                  <span v-if="t.default" class="vn-tag">默认</span>
                  <span v-if="t.atmos" class="vn-tag">Atmos</span>
                </li>
              </ul>
              <p v-else class="vn-muted vn-small">没有检测到音轨。</p>

              <div class="vn-stream-title">字幕 <span class="vn-count">{{ item.probe.subtitle_count || 0 }}</span></div>
              <ul v-if="item.probe.subtitle_tracks && item.probe.subtitle_tracks.length" class="vn-audio-list vn-subtitle-list">
                <li v-for="(t, ti) in item.probe.subtitle_tracks" :key="t.index !== undefined ? t.index : ti">
                  <span class="vn-muted">字幕 {{ ti + 1 }}</span>
                  {{ [t.codec, t.language, t.title].filter(Boolean).join(' · ') || '—' }}
                  <span v-if="t.default" class="vn-tag">默认</span>
                  <span v-if="t.forced" class="vn-tag">强制</span>
                  <span v-if="t.hearing_impaired" class="vn-tag">SDH</span>
                </li>
              </ul>
              <p v-else class="vn-muted vn-small">没有内嵌字幕（外挂 .srt/.ass 文件不在视频流里，ffprobe 对视频看不出来）。</p>
              <p class="vn-hint">探测方式：{{ item.probe.source || '—' }}</p>
            </template>
            <p v-else class="vn-muted vn-pad">{{ (item.probe && item.probe.error) || 'ffprobe 未运行或没有返回结果。' }}</p>
          </div>

          <div v-if="candState[item.path] && candState[item.path].open" class="vn-candidates">
            <div class="vn-cand-head">
              <strong>搜索 TMDB 候选</strong>
              <span v-if="candState[item.path].query" class="vn-muted vn-small">查询词：{{ candState[item.path].query }}</span>
            </div>
            <div class="vn-cand-search">
              <input
                v-model="candState[item.path].query"
                class="vn-input"
                type="text"
                placeholder="可修改查询词后重新搜索"
                @keydown.enter.prevent="searchCandidates(item)"
              />
              <button
                type="button"
                class="vn-btn vn-btn-sm"
                :disabled="candState[item.path].loading"
                @click="searchCandidates(item)"
              >
                {{ candState[item.path].loading ? '搜索中…' : '搜索候选' }}
              </button>
              <button type="button" class="vn-btn vn-btn-sm vn-btn-ghost" @click="candState[item.path].open = false">收起</button>
            </div>
            <p v-if="candState[item.path].error" class="vn-banner vn-banner-error vn-banner-inline">{{ candState[item.path].error }}</p>
            <p
              v-else-if="!candState[item.path].loading && candState[item.path].searched && !candState[item.path].list.length"
              class="vn-muted vn-pad"
            >
              没有找到候选，可以换个查询词再试。
            </p>
            <ul v-if="candState[item.path].list.length" class="vn-cand-list">
              <li v-for="(c, ci) in candState[item.path].list" :key="candidateKey(c, ci)" class="vn-cand-item">
                <div class="vn-cand-main">
                  <div><strong>{{ c.title || '（无标题）' }}</strong> <span v-if="c.year">({{ c.year }})</span></div>
                  <div v-if="candidateAlt(c)" class="vn-muted vn-small">{{ candidateAlt(c) }}</div>
                  <div class="vn-muted vn-small">
                    {{ c.type || '未知类型' }} · {{ c.media_source }} · ID {{ c.media_id }}
                    <template v-if="c.tmdb_id"> · TMDB {{ c.tmdb_id }}</template>
                  </div>
                </div>
                <button
                  type="button"
                  class="vn-btn vn-btn-sm vn-btn-primary"
                  :disabled="loading.preview"
                  @click="useCandidate(item, c)"
                >
                  用此候选重试
                </button>
              </li>
            </ul>
          </div>
        </details>

        <nav v-if="isDirectoryMode && filteredItems.length" class="vn-card vn-pager" aria-label="目录预览分页">
          <button type="button" class="vn-btn vn-btn-sm" :disabled="currentPage <= 1" @click="goDirPage(-1)">上一页</button>
          <span class="vn-pager-info">第 <strong>{{ currentPage }}</strong> / {{ pageCount }} 页 <span class="vn-muted vn-small">· 匹配 {{ filteredItems.length }} 项，共 {{ previewSummary.total }} 项</span></span>
          <button type="button" class="vn-btn vn-btn-sm" :disabled="currentPage >= pageCount" @click="goDirPage(1)">下一页</button>
        </nav>
      </template>

      <!-- 3. history -->
      <section class="vn-card vn-history">
        <div class="vn-section-head">
          <span class="vn-step">3</span>
          <h3>改名记录</h3>
          <span class="vn-grow"></span>
          <button type="button" class="vn-btn vn-btn-sm vn-btn-ghost" :disabled="loading.history" @click="loadHistory">
            {{ loading.history ? '读取中…' : '刷新记录' }}
          </button>
        </div>
        <p class="vn-hint">最近 50 条。回滚会把新路径改回旧路径；回滚前请确认旧路径没有被占用。</p>
        <p v-if="!history.length" class="vn-muted vn-pad">暂无改名记录。</p>
        <div v-else class="vn-hist-list">
          <article
            v-for="h in history"
            :key="h.id"
            class="vn-hist-item"
            :class="{ 'vn-hist-undone': h.status === 'undone' }"
          >
            <div class="vn-hist-main">
              <div class="vn-hist-meta">
                <span class="vn-status-badge" :class="h.status === 'completed' ? 'vn-st-ready' : 'vn-st-same'">
                  {{ h.status === 'completed' ? '已完成' : (h.status === 'undone' ? '已回滚' : h.status) }}
                </span>
                <span class="vn-muted vn-small">#{{ h.id }}</span>
                <span class="vn-muted vn-small">{{ h.ts }}</span>
                <span v-if="h.title" class="vn-small">《{{ h.title }}》</span>
                <span v-if="h.tmdb_id" class="vn-muted vn-small">TMDB {{ h.tmdb_id }}</span>
              </div>
              <div class="vn-hist-path vn-mono" :title="h.original_path">{{ h.original_name || h.original_path }}</div>
              <div class="vn-hist-path vn-hist-new vn-mono" :title="h.new_path">→ {{ h.new_name || h.new_path }}</div>
              <div v-if="h.undone_at" class="vn-muted vn-small">回滚时间：{{ h.undone_at }}</div>
            </div>
            <button
              v-if="h.status === 'completed'"
              type="button"
              class="vn-btn vn-btn-sm"
              :disabled="rollingId === h.id"
              @click="rollback(h)"
            >
              {{ rollingId === h.id ? '回滚中…' : '回滚' }}
            </button>
          </article>
        </div>
      </section>

      <!-- optional settings loaded from GET /config (AppPage) -->
      <section v-if="showSettings" class="vn-card vn-settings">
        <div class="vn-section-head">
          <span class="vn-step">⚙</span>
          <h3>根目录设置</h3>
          <span class="vn-grow"></span>
          <button type="button" class="vn-btn vn-btn-sm vn-btn-ghost" @click="toggleSettings">
            {{ settings.open ? '收起设置' : '展开设置' }}
          </button>
        </div>
        <template v-if="settings.open">
          <label class="vn-check">
            <input v-model="settings.enabled" type="checkbox" />
            <span>启用 VideoNormalizer</span>
          </label>
          <label class="vn-label" for="vn-settings-roots">允许操作的根目录（每行一个）</label>
          <textarea
            id="vn-settings-roots"
            v-model="settings.rootsText"
            class="vn-textarea vn-mono"
            rows="5"
            spellcheck="false"
            placeholder="/mnt/user/media/影视库&#10;/mnt/user/media/downloads/pending_scrape"
          ></textarea>
          <p class="vn-hint">只有这些目录及其子目录下的文件可以被预览和改名。保存后宿主会重新初始化插件。</p>
          <div class="vn-form-actions">
            <button type="button" class="vn-btn vn-btn-primary" :disabled="settings.saving" @click="saveSettings">
              {{ settings.saving ? '保存中…' : '保存设置' }}
            </button>
            <button type="button" class="vn-btn" @click="settings.open = false">取消</button>
          </div>
        </template>
      </section>

      <footer class="vn-foot">
        规范格式：主标题.第二标题.年份.剪辑版本.SxxEyy.分辨率.平台.来源.REMUX.视频编码.位深.特效.帧率.音频.声道.音轨数.发布修订-制作组.ext
      </footer>
    </template>
  </div>
</template>

<style scoped>
.vn-root {
  --vn-line: rgba(127, 127, 127, 0.26);
  --vn-soft: rgba(127, 127, 127, 0.08);
  --vn-soft2: rgba(127, 127, 127, 0.05);
  --vn-blue: #1976d2;
  --vn-blue-soft: rgba(25, 118, 210, 0.12);
  --vn-ok: #2e7d32;
  --vn-warn: #b26a00;
  --vn-red: #c62828;
  --vn-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  line-height: 1.55;
  font-size: 14px;
  color: inherit;
  box-sizing: border-box;
}

.vn-root *,
.vn-root *::before,
.vn-root *::after {
  box-sizing: border-box;
}

.vn-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding: 16px 20px;
  border: 1px solid rgba(25, 118, 210, 0.28);
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(25, 118, 210, 0.13), rgba(0, 150, 136, 0.09));
}

.vn-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.vn-mark {
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  letter-spacing: 0.5px;
  color: #fff;
  background: linear-gradient(135deg, #1976d2, #00897b);
  box-shadow: 0 4px 12px rgba(25, 118, 210, 0.28);
}

.vn-head-text {
  min-width: 0;
}

.vn-title-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.vn-title-row h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.2px;
}

.vn-ver {
  font-family: var(--vn-mono);
  font-size: 12px;
  opacity: 0.55;
}

.vn-head-text p {
  margin: 3px 0 0;
  font-size: 12.5px;
  opacity: 0.72;
}

.vn-status-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.vn-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border: 1px solid var(--vn-line);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.vn-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.8;
}

.vn-pill-ok { border-color: rgba(46, 125, 50, 0.45); background: rgba(46, 125, 50, 0.14); }
.vn-pill-ok .vn-dot { background: #2e7d32; }
.vn-pill-off { border-color: rgba(198, 40, 40, 0.35); background: rgba(198, 40, 40, 0.08); }
.vn-pill-off .vn-dot { background: #c62828; }
.vn-pill-unk { opacity: 0.7; }
.vn-pill-file { background: var(--vn-blue-soft); border-color: rgba(25, 118, 210, 0.35); }

.vn-grow { flex: 1 1 auto; }
.vn-muted { opacity: 0.68; }
.vn-small { font-size: 12px; }
.vn-mono { font-family: var(--vn-mono); }
.vn-hint { margin: 7px 0 0; font-size: 12px; opacity: 0.68; }
.vn-hint-inline { font-size: 12px; opacity: 0.6; }

.vn-card {
  padding: 16px 18px;
  border: 1px solid var(--vn-line);
  border-radius: 12px;
  background: var(--vn-soft2);
}

.vn-section-head {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.vn-section-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.vn-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: var(--vn-blue);
}

.vn-label {
  display: block;
  margin-bottom: 5px;
  font-size: 12.5px;
  font-weight: 600;
  opacity: 0.85;
}

.vn-roots {
  margin-bottom: 12px;
}

.vn-root-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.vn-root-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  max-width: 100%;
  padding: 4px 9px;
  border: 1px dashed rgba(25, 118, 210, 0.45);
  border-radius: 6px;
  background: var(--vn-blue-soft);
  color: inherit;
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  text-align: left;
  overflow-wrap: anywhere;
}

.vn-root-chip:hover { border-style: solid; }
.vn-root-path { font-family: var(--vn-mono); }

.vn-path-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: stretch;
}

.vn-input,
.vn-textarea {
  flex: 1 1 320px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid rgba(127, 127, 127, 0.4);
  border-radius: 8px;
  background: var(--vn-soft);
  color: inherit;
  font: inherit;
  outline: none;
}

.vn-textarea { width: 100%; flex-basis: 100%; resize: vertical; }

.vn-input:focus,
.vn-textarea:focus {
  border-color: var(--vn-blue);
  box-shadow: 0 0 0 2px var(--vn-blue-soft);
}

.vn-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px 14px;
  border: 1px solid rgba(127, 127, 127, 0.42);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.12s ease, border-color 0.12s ease;
}

.vn-btn:hover:not(:disabled) { background: var(--vn-soft); border-color: rgba(127, 127, 127, 0.65); }
.vn-btn:disabled { opacity: 0.48; cursor: not-allowed; }
.vn-btn-sm { padding: 5px 9px; font-size: 12px; }
.vn-btn-ghost { border-color: transparent; opacity: 0.8; }
.vn-btn-ghost:hover:not(:disabled) { border-color: var(--vn-line); }
.vn-btn-primary { background: var(--vn-blue); border-color: var(--vn-blue); color: #fff; }
.vn-btn-primary:hover:not(:disabled) { background: #1565c0; border-color: #1565c0; }

.vn-browser {
  margin-top: 14px;
  border: 1px solid var(--vn-line);
  border-radius: 10px;
  overflow: hidden;
  background: var(--vn-soft2);
}

.vn-browser-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: var(--vn-soft);
  border-bottom: 1px solid var(--vn-line);
}

.vn-browser-path { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.vn-browser-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.55; }
.vn-browser-current { font-size: 12.5px; overflow-wrap: anywhere; }
.vn-browser-actions { display: flex; gap: 6px; flex-wrap: wrap; }

.vn-entry-list,
.vn-cand-list,
.vn-audio-list,
.vn-warn-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.vn-entry {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  padding: 3px 12px;
  border-bottom: 1px solid rgba(127, 127, 127, 0.13);
}
.vn-entry:last-child { border-bottom: 0; }
.vn-entry:hover { background: var(--vn-soft); }

.vn-entry-main {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1 1 auto;
  min-width: 0;
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.vn-entry-main:hover .vn-entry-name { text-decoration: underline; }
.vn-entry-icon { flex: 0 0 12px; width: 12px; opacity: 0.55; }
.vn-entry-name { overflow-wrap: anywhere; }
.vn-entry-meta { flex: 0 0 auto; font-size: 12px; opacity: 0.55; white-space: nowrap; }

.vn-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 12px;
  border: 1px solid var(--vn-line);
  border-radius: 8px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.vn-banner-success { border-color: rgba(46, 125, 50, 0.45); background: rgba(46, 125, 50, 0.12); }
.vn-banner-error { border-color: rgba(198, 40, 40, 0.45); background: rgba(198, 40, 40, 0.1); }
.vn-banner-warning { border-color: rgba(178, 106, 0, 0.45); background: rgba(178, 106, 0, 0.12); }
.vn-banner-info { border-color: rgba(25, 118, 210, 0.4); background: var(--vn-blue-soft); }
.vn-banner-inline { margin: 8px 0 0; }
.vn-banner-text { flex: 1 1 auto; }
.vn-banner-close {
  border: 0;
  background: transparent;
  color: inherit;
  opacity: 0.6;
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
}
.vn-pad { padding: 7px 12px; margin: 0; }

.vn-preview-path {
  font-size: 12px;
  opacity: 0.65;
  overflow-wrap: anywhere;
  margin: -2px 0 9px;
}

.vn-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.vn-sum-item {
  padding: 4px 10px;
  border: 1px solid var(--vn-line);
  border-radius: 7px;
  font-size: 12.5px;
  background: var(--vn-soft);
}
.vn-sum-ready { border-color: rgba(46, 125, 50, 0.4); background: rgba(46, 125, 50, 0.12); }
.vn-sum-unrec { border-color: rgba(178, 106, 0, 0.4); background: rgba(178, 106, 0, 0.12); }
.vn-sum-same { opacity: 0.72; }
.vn-sum-error { border-color: rgba(198, 40, 40, 0.4); background: rgba(198, 40, 40, 0.1); }
.vn-sum-warn { border-color: rgba(178, 106, 0, 0.4); background: rgba(178, 106, 0, 0.08); }

.vn-dirrec-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.vn-tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 0; }
.vn-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border: 1px solid var(--vn-line);
  border-radius: 5px;
  font-size: 11.5px;
  line-height: 1.5;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.vn-tag-blue { border-color: rgba(25, 118, 210, 0.4); background: var(--vn-blue-soft); }
.vn-tag-amber { border-color: rgba(178, 106, 0, 0.45); background: rgba(178, 106, 0, 0.13); }

.vn-item { padding: 14px 16px; }
.vn-item-ready { border-left: 3px solid rgba(46, 125, 50, 0.7); }
.vn-item-unrecognized { border-left: 3px solid rgba(178, 106, 0, 0.75); }
.vn-item-error { border-left: 3px solid rgba(198, 40, 40, 0.75); }
.vn-item-renamed { opacity: 0.72; }

.vn-jobbar { padding: 12px 16px; border-color: rgba(25, 118, 210, 0.35); }
.vn-job-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.vn-job-pct { font-family: var(--vn-mono); font-size: 12px; opacity: 0.75; }
.vn-progress { height: 7px; margin: 9px 0 2px; overflow: hidden; border-radius: 999px; background: var(--vn-soft); }
.vn-progress > span { display: block; height: 100%; border-radius: inherit; background: var(--vn-blue); transition: width 0.3s ease; }

.vn-dir-tools { padding: 12px 16px; }
.vn-dir-tools-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.vn-dir-search { flex: 1 1 260px; }
.vn-page-size { flex: 0 0 auto; width: auto; padding: 5px 8px; }
.vn-filter-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
.vn-filter-btn {
  padding: 4px 10px;
  border: 1px solid var(--vn-line);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
}
.vn-filter-btn:hover { background: var(--vn-soft); }
.vn-filter-on { border-color: var(--vn-blue); background: var(--vn-blue-soft); color: var(--vn-blue); font-weight: 600; }

.vn-item { overflow: hidden; contain: inline-size; }
.vn-item > .vn-item-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  cursor: pointer;
  list-style: none;
  user-select: none;
}
.vn-item > .vn-item-summary::-webkit-details-marker { display: none; }
.vn-item > .vn-item-summary::before {
  content: "▸";
  flex: 0 0 auto;
  opacity: 0.5;
  font-size: 12px;
}
.vn-item[open] > .vn-item-summary::before { content: "▾"; }
.vn-item > .vn-item-summary::after { content: none; }
.vn-item-summary .vn-status-badge { flex: 0 0 auto; }
.vn-item-summary .vn-num { flex: 0 0 auto; }
.vn-sum-old, .vn-sum-new {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
}
.vn-sum-old { opacity: 0.62; }
.vn-sum-new { font-weight: 600; }
.vn-sum-arrow { flex: 0 0 auto; opacity: 0.45; }
.vn-open-hint { flex: 0 0 auto; margin-left: 4px; font-size: 11.5px; opacity: 0.55; white-space: nowrap; }
.vn-item[open] > .vn-item-summary { margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid var(--vn-line); }

.vn-item-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.vn-item-id { display: flex; align-items: center; gap: 7px; min-width: 0; }
.vn-item-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.vn-num { font-size: 12px; opacity: 0.45; }
.vn-item-dir { font-size: 11.5px; opacity: 0.52; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 520px; }
.vn-done-mark { font-size: 12.5px; font-weight: 600; color: #2e7d32; }

.vn-status-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid var(--vn-line);
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.vn-st-ready { border-color: rgba(46, 125, 50, 0.5); background: rgba(46, 125, 50, 0.16); }
.vn-st-unrecognized { border-color: rgba(178, 106, 0, 0.5); background: rgba(178, 106, 0, 0.16); }
.vn-st-error { border-color: rgba(198, 40, 40, 0.5); background: rgba(198, 40, 40, 0.13); }
.vn-st-same { border-color: var(--vn-line); background: var(--vn-soft); opacity: 0.8; }

.vn-name-block {
  padding: 10px 0 2px;
}
.vn-name-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.vn-name-tag {
  flex: 0 0 auto;
  font-size: 11px;
  font-weight: 600;
  opacity: 0.55;
  padding: 1px 5px;
  border: 1px solid var(--vn-line);
  border-radius: 4px;
}
.vn-filename { font-size: 13px; overflow-wrap: anywhere; }
.vn-filename-empty { opacity: 0.45; }
.vn-name-arrow { padding-left: 26px; margin: 3px 0; opacity: 0.4; font-size: 12px; line-height: 1.2; }
.vn-name-new .vn-filename { font-weight: 600; }

.vn-warn-list { margin: 8px 0 0; padding: 0; }
.vn-warn-list li {
  padding: 5px 9px;
  margin-bottom: 4px;
  border-left: 3px solid rgba(178, 106, 0, 0.7);
  border-radius: 4px;
  background: rgba(178, 106, 0, 0.1);
  font-size: 12.5px;
  overflow-wrap: anywhere;
}

.vn-details {
  margin-top: 9px;
  padding: 7px 10px;
  border: 1px solid var(--vn-line);
  border-radius: 8px;
  background: var(--vn-soft2);
}
.vn-details > summary {
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 600;
  opacity: 0.85;
  user-select: none;
}
.vn-count {
  display: inline-block;
  margin-left: 2px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--vn-soft);
  font-size: 11px;
  font-weight: 400;
  opacity: 0.7;
}

.vn-field-table {
  width: 100%;
  margin-top: 8px;
  border-collapse: collapse;
  font-size: 12.5px;
}
.vn-field-table th {
  padding: 4px 8px;
  border-bottom: 1px solid var(--vn-line);
  text-align: left;
  font-size: 11px;
  font-weight: 600;
  opacity: 0.65;
}
.vn-field-table td {
  padding: 4px 8px;
  border-bottom: 1px solid rgba(127, 127, 127, 0.12);
  vertical-align: top;
  overflow-wrap: anywhere;
}
.vn-field-table tr:last-child td { border-bottom: 0; }
.vn-field-label { white-space: nowrap; font-weight: 600; }
.vn-field-value { word-break: break-word; }
.vn-source { font-size: 11.5px; opacity: 0.75; white-space: nowrap; }
.vn-table-scroll { overflow-x: auto; }
.vn-field-table-five { min-width: 720px; }
.vn-field-table-five th, .vn-field-table-five td { white-space: normal; }
.vn-field-table-five th:nth-child(4), .vn-field-table-five th:nth-child(5) { min-width: 145px; }
.vn-field-candidate { opacity: 0.88; word-break: break-word; }

.vn-chip-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 5px 12px;
  margin-top: 8px;
}
.vn-kv-item { font-size: 12.5px; min-width: 0; }
.vn-kv-key { display: block; font-size: 11px; opacity: 0.55; }
.vn-kv-val { display: block; overflow-wrap: anywhere; }

.vn-audio-list { margin-top: 8px; font-size: 12px; }
.vn-audio-list li { padding: 3px 0; border-bottom: 1px solid rgba(127, 127, 127, 0.12); }
.vn-audio-list li:last-child { border-bottom: 0; }
.vn-streams { margin-top: 11px; padding: 9px 11px; border: 1px solid var(--vn-line); border-radius: 8px; background: var(--vn-soft2); }
.vn-stream-title { margin-top: 7px; font-size: 12.5px; font-weight: 600; }
.vn-stream-title:first-child { margin-top: 0; }
.vn-subtitle-list { margin-top: 5px; }
.vn-pager { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 10px; padding: 10px 14px; }
.vn-pager-info { font-size: 12.5px; }

.vn-candidates {
  margin-top: 11px;
  padding: 11px 12px;
  border: 1px solid rgba(25, 118, 210, 0.33);
  border-radius: 9px;
  background: var(--vn-blue-soft);
}
.vn-cand-head { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; margin-bottom: 6px; }
.vn-cand-search { display: flex; gap: 6px; flex-wrap: wrap; }
.vn-cand-search .vn-input { flex: 1 1 220px; padding: 5px 8px; font-size: 12.5px; }
.vn-cand-list { margin-top: 7px; }
.vn-cand-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 7px 0;
  border-top: 1px solid rgba(127, 127, 127, 0.18);
}
.vn-cand-main { min-width: 0; }

.vn-hist-list { display: flex; flex-direction: column; gap: 7px; }
.vn-hist-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 9px 10px;
  border: 1px solid var(--vn-line);
  border-radius: 8px;
  background: var(--vn-soft2);
}
.vn-hist-undone { opacity: 0.62; }
.vn-hist-main { min-width: 0; }
.vn-hist-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.vn-hist-path { font-size: 12.5px; overflow-wrap: anywhere; margin-top: 2px; }
.vn-hist-new { opacity: 0.75; }

.vn-check { display: inline-flex; align-items: center; gap: 7px; margin-bottom: 10px; font-size: 13px; cursor: pointer; }
.vn-form-actions { display: flex; gap: 8px; margin-top: 10px; }

.vn-empty { text-align: center; opacity: 0.65; }

.vn-foot { font-size: 11.5px; opacity: 0.45; text-align: center; overflow-wrap: anywhere; padding: 2px 4px 8px; }

@media (max-width: 640px) {
  .vn-header { padding: 12px 14px; }
  .vn-card { padding: 12px 12px; }
  .vn-item-dir { max-width: 100%; }
  .vn-hist-item { align-items: flex-start; flex-direction: column; }
}
</style>
