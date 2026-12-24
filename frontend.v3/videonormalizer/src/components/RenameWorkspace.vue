<script setup>
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { createClient, errText, formatSize } from '../api.js'

const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
})
const emit = defineEmits(['changed'])
const toast = inject('moviepilot:toast', null)
const client = computed(() => createClient(props.api, props.pluginId))

/* ----------------------------- notifications ----------------------------- */
const flash = ref(null)
let flashSeq = 0
let flashTimer = null
function notify(kind, text) {
  flash.value = { kind, text }
  const seq = ++flashSeq
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => {
    if (seq === flashSeq) flash.value = null
  }, kind === 'error' ? 12000 : 8000)
  try {
    const fn = toast && toast[kind]
    if (typeof fn === 'function') fn(text)
  } catch (e) { /* optional host toast */ }
}

/* ----------------------------- directory browser ----------------------------- */
const currentPath = ref('')
const parentPath = ref(null)
const entries = ref([])
const totalEntries = ref(0)
const truncated = ref(false)
const browsing = ref(false)
const browseError = ref('')
const search = ref('')
const jumpPath = ref('')
const selected = ref([])

const breadcrumbs = computed(() => {
  const s = currentPath.value || '/'
  if (s === '/') return [{ label: '根目录', path: '/' }]
  const parts = s.split('/').filter(Boolean)
  const out = [{ label: '根目录', path: '/' }]
  let acc = ''
  for (const part of parts) {
    acc += '/' + part
    out.push({ label: part, path: acc })
  }
  return out
})

const filteredEntries = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return entries.value
  return entries.value.filter((e) => String(e.name || '').toLowerCase().includes(q))
})

const mediaEntries = computed(() => filteredEntries.value.filter((e) => e.type === 'file' && e.is_media))
const allVisibleSelected = computed(() => {
  if (!mediaEntries.value.length) return false
  return mediaEntries.value.every((e) => selected.value.includes(e.path))
})
const selectionCount = computed(() => selected.value.length)

function formatTime(value) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 16)
}

const STATUS_LABELS = { ready: '可改名', unrecognized: '未识别', same: '名称已规范', error: '错误' }
function statusLabel(status) {
  return STATUS_LABELS[status] || status || '未知'
}
function itemStatusKey(item) {
  if (item && item.needs_review && canRenameNow(item)) return 'unrecognized'
  if (item && item.status === 'same' && canRenameNow(item)) return 'ready'
  return (item && item.status) || 'error'
}
function itemStatusText(item) {
  if (item && item._renamed) return '已改名'
  if (item && item.needs_review && canRenameNow(item)) return '需确认差异'
  if (item && item.status === 'same' && canRenameNow(item)) return '手动改名'
  return statusLabel(item && item.status)
}
function showValue(value) {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (Array.isArray(value)) return value.length ? value.join(' / ') : ''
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
function tmdbUrl(recognition) {
  if (!recognition) return ''
  const id = recognition.tmdb_id
  if (id === null || id === undefined || id === '') return ''
  const kind = recognition.type === '电视剧' ? 'tv' : 'movie'
  return `https://www.themoviedb.org/${kind}/${encodeURIComponent(String(id))}?language=zh-CN`
}

async function loadDirectory(target) {
  if (browsing.value) return
  browsing.value = true
  browseError.value = ''
  try {
    const data = await client.value.get('browse', target ? { path: target } : undefined)
    currentPath.value = (data && data.path) || target || '/'
    parentPath.value = data && data.parent ? data.parent : null
    entries.value = data && Array.isArray(data.entries) ? data.entries : []
    totalEntries.value = data && data.total !== undefined ? data.total : entries.value.length
    truncated.value = !!(data && data.truncated)
    search.value = ''
    jumpPath.value = currentPath.value
    const validPaths = new Set(entries.value.filter((e) => e.type === 'file' && e.is_media).map((e) => e.path))
    selected.value = selected.value.filter((p) => validPaths.has(p))
  } catch (e) {
    browseError.value = errText(e)
    notify('error', '读取目录失败：' + browseError.value)
  } finally {
    browsing.value = false
  }
}

function goParent() {
  if (parentPath.value) loadDirectory(parentPath.value)
}

function submitJump() {
  const p = jumpPath.value.trim()
  if (!p) {
    notify('warning', '请输入服务器上的绝对路径')
    return
  }
  loadDirectory(p)
}

function openDirectory(entry) {
  if (entry && entry.type === 'dir') loadDirectory(entry.path)
}

function toggleSelect(entry) {
  if (!entry || entry.type !== 'file' || !entry.is_media) return
  if (selected.value.includes(entry.path)) selected.value = selected.value.filter((p) => p !== entry.path)
  else selected.value = [...selected.value, entry.path]
}

function toggleSelectAll() {
  const visible = mediaEntries.value.map((e) => e.path)
  if (!visible.length) return
  if (allVisibleSelected.value) {
    const remove = new Set(visible)
    selected.value = selected.value.filter((p) => !remove.has(p))
  } else {
    const merged = new Set([...selected.value, ...visible])
    selected.value = Array.from(merged)
  }
}

function clearSelection() {
  selected.value = []
}

onMounted(async () => {
  await loadDirectory()
})

/* ----------------------------- preview / modal ----------------------------- */
const modalOpen = ref(false)
const preview = ref(null)
const previewLoading = ref(false)
const previewError = ref('')
const previewLabel = ref('')
const renamedAny = ref(false)
const renamingPath = ref('')
const batchRenaming = ref(false)
const batchState = reactive({ done: 0, total: 0 })
const candState = reactive({})
const editState = reactive({})
const batch = reactive({
  jobId: '',
  tmdbId: '',
  options: null,
  loadingOptions: false,
  optionsError: '',
  episodeGroupId: '',
  groupSeason: null,
  season: null,
  baselinePath: '',
  shared: { edition: '', web_source: '', resource_type: '', remux: false, release_group: '' },
  busy: false,
  error: '',
  applied: false,
  appliedInfo: null,
  showConflict: false,
  conflictAnalysis: null,
})
let batchJobId = ''
const dirView = reactive({ page: 1, pageSize: 20, query: '', status: 'all', expanded: '' })
let jobTimer = null
let currentJobId = ''
let previousBodyOverflow = null

function lockBodyScroll() {
  if (previousBodyOverflow !== null) return
  previousBodyOverflow = document.body.style.overflow || ''
  document.body.style.overflow = 'hidden'
}
function unlockBodyScroll() {
  if (previousBodyOverflow === null) return
  document.body.style.overflow = previousBodyOverflow
  previousBodyOverflow = null
}

function clearCandidateStates() {
  for (const key of Object.keys(candState)) delete candState[key]
}
function clearEditStates() {
  for (const key of Object.keys(editState)) delete editState[key]
}
function resetDirView() {
  dirView.page = 1
  dirView.query = ''
  dirView.status = 'all'
  dirView.expanded = ''
}
function stopJobPolling() {
  if (jobTimer) {
    clearTimeout(jobTimer)
    jobTimer = null
  }
  currentJobId = ''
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
      syncBatchDefaults()
      if (snap && snap.state === 'running') {
        scheduleJobPoll(jobId)
      } else if (snap && snap.state === 'error') {
        previewError.value = snap.error || '预览任务失败'
        notify('error', previewError.value)
      }
    } catch (e) {
      if (jobId !== currentJobId) return
      previewError.value = '读取预览进度失败：' + errText(e)
      notify('error', previewError.value)
    }
  }, delay)
}

async function beginPreview(requestFactory, label, fresh = true) {
  stopJobPolling()
  modalOpen.value = true
  lockBodyScroll()
  previewLoading.value = true
  previewError.value = ''
  preview.value = null
  previewLabel.value = label || ''
  if (fresh) {
    renamedAny.value = false
    clearCandidateStates()
  }
  resetDirView()
  try {
    const data = await requestFactory()
    clearEditStates()
    preview.value = data || {}
    syncBatchDefaults()
    if (data && data.job_id && data.state === 'running') {
      currentJobId = data.job_id
      scheduleJobPoll(data.job_id)
    }
  } catch (e) {
    previewError.value = errText(e)
    notify('error', '预览失败：' + previewError.value)
  } finally {
    previewLoading.value = false
  }
}

async function previewSinglePath(path, candidate = null, fresh = true) {
  const body = { path }
  if (candidate) body.candidate = candidate
  return beginPreview(() => client.value.post('preview', body), path, fresh)
}

async function reviseItem(item, options = {}) {
  const body = { path: item.path }
  if (options.candidate) body.candidate = { ...options.candidate }
  if (Object.prototype.hasOwnProperty.call(options, 'overrides')) {
    body.overrides = { ...options.overrides }
  }
  if (options.reset_correction) body.reset_correction = true
  return beginPreview(() => client.value.post('preview', body), item.path, false)
}

/* ----------------------------- manual correction ----------------------------- */
function makeEditState(item) {
  const r = (item && item.recognized) || {}
  const p = (item && item.provenance) || {}
  const type = r.type === '电视剧' ? '电视剧' : '电影'
  return {
    open: true,
    busy: false,
    error: '',
    tmdbId: r.tmdb_id !== null && r.tmdb_id !== undefined ? String(r.tmdb_id) : '',
    tmdbType: r.type === '电视剧' || r.type === '电影' ? r.type : 'auto',
    fields: {
      title: r.title || '',
      original_title: r.original_title || '',
      en_title: r.en_title || '',
      original_language: r.original_language || '',
      year: r.year !== null && r.year !== undefined ? String(r.year) : '',
      type,
      season: r.season !== null && r.season !== undefined ? String(r.season) : '',
      episode: r.episode !== null && r.episode !== undefined ? String(r.episode) : '',
      edition: p.edition || '',
      web_source: p.web_source || '',
      resource_type: p.resource_type || '',
      remux: !!p.remux,
      revision: p.revision || '',
      release_group: p.release_group || '',
    },
  }
}

function toggleCorrection(item) {
  if (!editState[item.path]) editState[item.path] = makeEditState(item)
  else editState[item.path].open = !editState[item.path].open
  if (editState[item.path].open) editState[item.path].error = ''
}

function resetEditForm(item) {
  const st = editState[item.path]
  if (!st) return
  const fresh = makeEditState(item)
  Object.assign(st, fresh, { open: true })
}

async function applyTmdbId(item) {
  const st = editState[item.path] || makeEditState(item)
  editState[item.path] = st
  if (st.busy) return
  const id = String(st.tmdbId || '').trim()
  if (!/^\d+$/.test(id)) {
    st.error = 'TMDB ID 必须是纯数字，例如 226145'
    return
  }
  const candidate = { media_source: 'themoviedb', media_id: id }
  if (st.tmdbType === '电影' || st.tmdbType === '电视剧') candidate.type = st.tmdbType
  st.busy = true
  st.error = ''
  try {
    // 用 TMDB ID 重新取权威元数据，清空之前的手工字段覆盖。
    await reviseItem(item, { candidate, overrides: {} })
  } finally {
    st.busy = false
  }
}

async function applyManualFields(item) {
  const st = editState[item.path] || makeEditState(item)
  editState[item.path] = st
  if (st.busy) return
  const f = st.fields || {}
  const current = {
    title: String(f.title || '').trim(),
    original_title: String(f.original_title || '').trim(),
    en_title: String(f.en_title || '').trim(),
    original_language: String(f.original_language || '').trim(),
    year: String(f.year || '').trim(),
    type: f.type === '电视剧' ? '电视剧' : '电影',
    season: String(f.season || '').trim(),
    episode: String(f.episode || '').trim(),
    edition: String(f.edition || '').trim(),
    web_source: String(f.web_source || '').trim(),
    resource_type: String(f.resource_type || '').trim(),
    remux: !!f.remux,
    revision: String(f.revision || '').trim(),
    release_group: String(f.release_group || '').trim(),
  }
  const base = makeEditState(item).fields
  const overrides = {}
  for (const key of Object.keys(current)) {
    const oldValue = typeof base[key] === 'boolean' ? !!base[key] : String(base[key] || '').trim()
    const newValue = current[key]
    if (newValue !== oldValue || (!item.recognized && key === 'type')) overrides[key] = newValue
  }
  // 保留之前已保存的人工字段修正，避免编辑一个新字段时把旧的覆盖丢掉。
  for (const [key, value] of Object.entries(item.applied_overrides || {})) {
    if (!Object.prototype.hasOwnProperty.call(overrides, key)) overrides[key] = value
  }
  if (!Object.keys(overrides).length) {
    st.error = '没有修改任何字段'
    return
  }
  st.busy = true
  st.error = ''
  try {
    const candidate = item.applied_candidate ? { ...item.applied_candidate } : undefined
    await reviseItem(item, { candidate, overrides })
  } finally {
    st.busy = false
  }
}

async function resetAutoRecognition(item) {
  const st = editState[item.path]
  if (st && st.busy) return
  if (st) {
    st.busy = true
    st.error = ''
  }
  try {
    // 忽略谱系上保存的 TMDB/字段修正，重新按最初文件名自动识别；确认改名后清除已保存修正。
    await reviseItem(item, { reset_correction: true })
  } finally {
    if (st) st.busy = false
  }
}

/* ----------------------------- manual new filename ----------------------------- */
function effectiveNewName(item) {
  if (!item) return ''
  return item._manual_name !== undefined ? item._manual_name : (item.new_name || '')
}
function displayNewName(item) {
  return effectiveNewName(item) || '—（未填写）'
}
function setManualName(item, event) {
  item._manual_name = event.target.value
  delete item._renameError
}
function resetManualName(item) {
  delete item._manual_name
  delete item._renameError
}
function manualNameError(item) {
  const raw = String(effectiveNewName(item) || '')
  const name = raw.trim()
  if (!name) return '新文件名不能为空'
  if (/[\\/]/.test(name) || name === '.' || name === '..' || name.includes('\0')) return '新文件名不能包含路径分隔符'
  const ext = String(item.ext || '')
  if (ext && !name.toLowerCase().endsWith(ext.toLowerCase())) return `必须保留原扩展名 ${ext}`
  if (name === item.old_name) return '与当前文件名相同，无需改名'
  return ''
}
function canRenameNow(item) {
  if (!item || !item.preview_token || item._renamed) return false
  return !manualNameError(item)
}

/* ----------------------------- 电视剧批次基准 ----------------------------- */
const batchAnalysis = computed(
  () => batch.conflictAnalysis || (preview.value && preview.value.batch_analysis) || null,
)

function fillBatchSharedFromItem(item) {
  const prov = (item && item.provenance) || {}
  batch.shared.edition = prov.edition || ''
  batch.shared.web_source = prov.web_source || ''
  batch.shared.resource_type = prov.resource_type || ''
  batch.shared.remux = !!prov.remux
  batch.shared.release_group = prov.release_group || ''
}

function syncBatchDefaults() {
  const p = preview.value
  if (
    !p ||
    p.mode === 'file' ||
    p.state !== 'done' ||
    !Array.isArray(p.items) ||
    !p.items.length ||
    !p.job_id
  ) {
    return
  }
  if (batchJobId === p.job_id && batch.jobId === p.job_id) return
  batchJobId = p.job_id
  batch.jobId = p.job_id
  batch.options = null
  batch.loadingOptions = false
  batch.optionsError = ''
  batch.episodeGroupId = ''
  batch.groupSeason = null
  batch.season = null
  batch.busy = false
  batch.error = ''
  batch.applied = false
  batch.appliedInfo = null
  batch.showConflict = false
  batch.conflictAnalysis = null
  const baseline = p.items[0]
  batch.baselinePath = baseline.path || ''
  fillBatchSharedFromItem(baseline)
  const rec = baseline.recognized || {}
  batch.tmdbId =
    rec.tmdb_id !== null && rec.tmdb_id !== undefined ? String(rec.tmdb_id) : ''
  if (rec.season !== null && rec.season !== undefined) {
    batch.season = Number(rec.season)
  } else {
    batch.season = 1
  }
}

function onBaselineChange() {
  const item = ((preview.value && preview.value.items) || []).find(
    (it) => it.path === batch.baselinePath,
  )
  if (!item) return
  fillBatchSharedFromItem(item)
  const rec = item.recognized || {}
  if (rec.tmdb_id !== null && rec.tmdb_id !== undefined) {
    batch.tmdbId = String(rec.tmdb_id)
    batch.options = null
    batch.optionsError = ''
    batch.episodeGroupId = ''
    batch.groupSeason = null
  }
  batch.applied = false
  batch.showConflict = false
  batch.error = ''
}

function onBatchInput() {
  batch.applied = false
  batch.showConflict = false
  batch.error = ''
}

async function loadTvOptions(options = {}) {
  if (batch.loadingOptions) return
  const id = String(batch.tmdbId || '').trim()
  if (!/^\d+$/.test(id)) {
    batch.optionsError = '请输入纯数字的 TMDB 电视剧 ID'
    return
  }
  batch.loadingOptions = true
  batch.optionsError = ''
  batch.error = ''
  try {
    const body = { tmdb_id: id }
    if (batch.episodeGroupId) body.episode_group_id = batch.episodeGroupId
    const data = await client.value.post('tv_options', body)
    batch.options = data || {}
    const groups = Array.isArray(data && data.episode_groups) ? data.episode_groups : []
    if (
      batch.episodeGroupId &&
      !groups.some((g) => String(g.id) === String(batch.episodeGroupId))
    ) {
      batch.episodeGroupId = ''
      batch.groupSeason = null
    }
    const seasons = Array.isArray(data && data.seasons) ? data.seasons : []
    if (batch.episodeGroupId) {
      const groupSeasons = Array.isArray(data && data.group_seasons) ? data.group_seasons : []
      if (!groupSeasons.length) {
        batch.groupSeason = null
      } else {
        let chosen = groupSeasons.find(
          (g) => Number(g.order) === Number(batch.groupSeason),
        )
        if (!chosen) {
          chosen = groupSeasons[0]
          batch.groupSeason = Number(chosen.order)
        }
        if (options.selectDefaultSeason || batch.season === null || batch.season === undefined) {
          if (chosen.default_season !== null && chosen.default_season !== undefined) {
            batch.season = Number(chosen.default_season)
          } else {
            batch.season = Number(chosen.order)
          }
        }
      }
    } else {
      batch.groupSeason = null
      if (
        options.selectDefaultSeason ||
        batch.season === null ||
        batch.season === undefined ||
        !seasons.some((s) => Number(s.season_number) === Number(batch.season))
      ) {
        const normal = seasons.find((s) => Number(s.season_number) > 0) || seasons[0]
        if (normal) batch.season = Number(normal.season_number)
      }
    }
    batch.applied = false
    batch.showConflict = false
  } catch (e) {
    batch.optionsError = errText(e)
    batch.error = batch.optionsError
  } finally {
    batch.loadingOptions = false
  }
}

async function onBatchGroupChange() {
  batch.applied = false
  batch.showConflict = false
  batch.error = ''
  if (!batch.options) return
  if (batch.episodeGroupId) {
    batch.groupSeason = null
    await loadTvOptions({ selectDefaultSeason: true })
    return
  }
  batch.groupSeason = null
  const seasons = Array.isArray(batch.options.seasons) ? batch.options.seasons : []
  if (!seasons.some((s) => Number(s.season_number) === Number(batch.season))) {
    const normal = seasons.find((s) => Number(s.season_number) > 0) || seasons[0]
    if (normal) batch.season = Number(normal.season_number)
  }
}

function onGroupSeasonChange() {
  batch.applied = false
  batch.showConflict = false
  batch.error = ''
  const groupSeasons = (batch.options && batch.options.group_seasons) || []
  const chosen = groupSeasons.find((g) => Number(g.order) === Number(batch.groupSeason))
  if (!chosen) return
  if (chosen.default_season !== null && chosen.default_season !== undefined) {
    batch.season = Number(chosen.default_season)
  } else {
    batch.season = Number(chosen.order)
  }
}

async function applyBatch(confirm = false) {
  const p = preview.value
  if (!p || !p.job_id || batch.busy) return
  const id = String(batch.tmdbId || '').trim()
  if (!/^\d+$/.test(id)) {
    batch.error = '请输入纯数字的 TMDB 电视剧 ID'
    return
  }
  if (
    batch.season === null ||
    batch.season === undefined ||
    batch.season === '' ||
    Number.isNaN(Number(batch.season)) ||
    Number(batch.season) < 0
  ) {
    batch.error = '请选择或填写非负整数输出季号'
    return
  }
  if (
    batch.episodeGroupId &&
    (batch.groupSeason === null ||
      batch.groupSeason === undefined ||
      batch.groupSeason === '' ||
      Number.isNaN(Number(batch.groupSeason)))
  ) {
    batch.error = '请选择剧集组内的季'
    return
  }
  if (
    !batch.options ||
    String(batch.options.tmdb_id) !== id ||
    (batch.episodeGroupId && !Array.isArray(batch.options.group_seasons))
  ) {
    await loadTvOptions({ selectDefaultSeason: true })
    if (batch.optionsError) return
  }
  batch.busy = true
  batch.error = ''
  try {
    const data = await client.value.post('batch_apply', {
      job_id: p.job_id,
      tmdb_id: Number(id),
      season: Number(batch.season),
      episode_group_id: batch.episodeGroupId || null,
      group_season: batch.episodeGroupId ? Number(batch.groupSeason) : null,
      baseline_path: batch.baselinePath || undefined,
      shared_provenance: {
        edition: String(batch.shared.edition || '').trim(),
        web_source: String(batch.shared.web_source || '').trim(),
        resource_type: String(batch.shared.resource_type || '').trim(),
        remux: !!batch.shared.remux,
        release_group: String(batch.shared.release_group || '').trim(),
      },
      confirm_cross_season: !!confirm,
    })
    if (data && data.requires_confirmation) {
      batch.conflictAnalysis = data.batch_analysis || batchAnalysis.value
      batch.showConflict = true
      batch.applied = false
      return
    }
    preview.value = data || {}
    batch.applied = true
    batch.appliedInfo = data && data.batch_applied ? data.batch_applied : null
    batch.showConflict = false
    batch.conflictAnalysis = null
    batch.error = ''
  } catch (e) {
    batch.error = errText(e)
    notify('error', '应用批次基准失败：' + batch.error)
  } finally {
    batch.busy = false
  }
}

async function continueBatchUnified() {
  if (batch.busy) return
  batch.showConflict = false
  await applyBatch(true)
}

function splitBatchInstead() {
  batch.showConflict = false
  batch.error = ''
  notify('info', '已取消统一应用；请关闭弹窗后缩小选择范围，只保留同一季或同一制作组的剧集再预览。')
  closeModal()
}

function batchMappingLabel(item) {
  if (!item || !item.batch_applied) return ''
  const pad = (v) => String(v).padStart(2, '0')
  const ss = item.batch_source_season
  const se = item.batch_source_episode
  const ts = item.batch_target_season
  const te = item.batch_target_episode
  const src =
    ss !== null && ss !== undefined && se !== null && se !== undefined
      ? `S${pad(ss)}E${pad(se)}`
      : se !== null && se !== undefined
        ? `E${pad(se)}`
        : '?'
  const dst =
    ts !== null && ts !== undefined && te !== null && te !== undefined
      ? `S${pad(ts)}E${pad(te)}`
      : '?'
  return `${src} → ${dst}`
}

function openFile(entry) {
  if (!entry || entry.type !== 'file') return
  if (!entry.is_media) {
    notify('warning', '不是受支持的媒体文件')
    return
  }
  previewSinglePath(entry.path)
}

function previewSelected() {
  const paths = selected.value.slice()
  if (!paths.length) return
  beginPreview(
    () => client.value.post('preview_selected', { paths }),
    `已选择 ${paths.length} 个文件`,
    true,
  )
}

function previewCurrentDir() {
  if (!currentPath.value) return
  beginPreview(
    () => client.value.post('preview', { path: currentPath.value }),
    currentPath.value,
    true,
  )
}

function closeModal() {
  stopJobPolling()
  unlockBodyScroll()
  modalOpen.value = false
  preview.value = null
  previewError.value = ''
  if (renamedAny.value) {
    selected.value = []
    renamedAny.value = false
    if (currentPath.value) loadDirectory(currentPath.value)
  }
}

const isJobRunning = computed(() => !!(preview.value && preview.value.state === 'running'))
const isMultiMode = computed(() => !!(preview.value && preview.value.mode !== 'file'))
const previewModeLabel = computed(() => {
  const mode = preview.value && preview.value.mode
  if (mode === 'file') return '单文件'
  if (mode === 'selection') return '多选'
  if (mode === 'directory') return '整目录递归'
  return ''
})
const jobPercent = computed(() => {
  const p = preview.value || {}
  const total = Number(p.total || 0)
  const done = Number(p.processed || 0)
  if (!total) return 0
  return Math.max(0, Math.min(100, Math.round((done * 100) / total)))
})
const previewSummary = computed(() => {
  const p = preview.value || {}
  const items = p && Array.isArray(p.items) ? p.items : []
  return {
    total: p.total !== undefined && p.total !== null ? p.total : items.length,
    ready: items.filter((x) => canRenameNow(x) && !x.needs_review).length,
    review: items.filter((x) => canRenameNow(x) && x.needs_review).length,
    unrecognized: items.filter((x) => x.status === 'unrecognized').length,
    same: items.filter((x) => x.status === 'same' && !canRenameNow(x)).length,
    error: items.filter((x) => x.status === 'error').length,
    renamed: items.filter((x) => x._renamed).length,
    warning_count: items.reduce((n, x) => n + ((x.warnings && x.warnings.length) || 0), 0),
  }
})
const dirStatusCounts = computed(() => {
  const items = (preview.value && preview.value.items) || []
  const counts = { all: items.length, ready: 0, review: 0, unrecognized: 0, same: 0, error: 0 }
  for (const item of items) {
    if (canRenameNow(item) && item.needs_review) counts.review += 1
    else if (canRenameNow(item)) counts.ready += 1
    else if (item.status === 'same') counts.same += 1
    else if (item.status === 'unrecognized') counts.unrecognized += 1
    else if (item.status === 'error') counts.error += 1
  }
  return counts
})
const filteredItems = computed(() => {
  const items = preview.value && Array.isArray(preview.value.items) ? preview.value.items : []
  if (!isMultiMode.value) return items
  const q = dirView.query.trim().toLowerCase()
  return items.filter((it) => {
    if (dirView.status === 'ready' && (!canRenameNow(it) || it.needs_review)) return false
    if (dirView.status === 'review' && (!canRenameNow(it) || !it.needs_review)) return false
    if (dirView.status === 'same' && (it.status !== 'same' || canRenameNow(it))) return false
    if ((dirView.status === 'unrecognized' || dirView.status === 'error') && it.status !== dirView.status) return false
    if (!q) return true
    return [it.old_name, it.new_name, effectiveNewName(it), it.path].some((v) => String(v || '').toLowerCase().includes(q))
  })
})
const pageCount = computed(() => {
  if (!isMultiMode.value) return 1
  return Math.max(1, Math.ceil(filteredItems.value.length / dirView.pageSize))
})
const currentPage = computed(() => Math.min(Math.max(1, dirView.page), pageCount.value))
const displayedItems = computed(() => {
  if (!isMultiMode.value) return (preview.value && preview.value.items) || []
  const start = (currentPage.value - 1) * dirView.pageSize
  return filteredItems.value.slice(start, start + dirView.pageSize)
})
const readyItems = computed(() => {
  const items = preview.value && Array.isArray(preview.value.items) ? preview.value.items : []
  return items.filter((x) => canRenameNow(x) && !x.needs_review)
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
  dirView.page = Math.min(Math.max(1, currentPage.value + delta), pageCount.value)
  dirView.expanded = ''
}
function isDetailOpen(item) {
  return dirView.expanded === item.path
}
function onItemToggle(item, event) {
  if (event.target.open) dirView.expanded = item.path
  else if (dirView.expanded === item.path) dirView.expanded = ''
}

/* ----------------------------- candidates ----------------------------- */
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
  await reviseItem(item, { candidate: candidateBody, overrides: {} })
}

/* ----------------------------- rename ----------------------------- */
async function confirmRename(item, opts = {}) {
  const silent = !!opts.silent
  if (!item || !canRenameNow(item)) return false
  if (renamingPath.value || (batchRenaming.value && !silent)) return false
  renamingPath.value = item.path
  try {
    const requestedName = String(effectiveNewName(item) || '').trim()
    const data = await client.value.post('rename', {
      path: item.path,
      preview_token: item.preview_token,
      new_name: requestedName,
    })
    const actualName = (data && data.new_name) || requestedName
    item.new_name = actualName
    delete item._manual_name
    item._renamed = true
    item.preview_token = ''
    delete item._renameError
    renamedAny.value = true
    if (!silent) {
      notify('success', `已改名：${actualName}`)
      emit('changed')
    }
    return true
  } catch (e) {
    const message = errText(e)
    item._renameError = message
    if (!silent) notify('error', '改名失败：' + message)
    return false
  } finally {
    if (renamingPath.value === item.path) renamingPath.value = ''
  }
}

async function confirmAllReady() {
  if (batchRenaming.value || isJobRunning.value) return
  const items = readyItems.value.slice()
  if (!items.length) return
  batchRenaming.value = true
  batchState.done = 0
  batchState.total = items.length
  let success = 0
  let failed = 0
  try {
    for (const item of items) {
      const ok = await confirmRename(item, { silent: true })
      if (ok) success += 1
      else failed += 1
      batchState.done += 1
    }
    if (success) {
      notify(failed ? 'warning' : 'success', failed
        ? `改名完成：成功 ${success} 项，失败 ${failed} 项`
        : `已改名 ${success} 项`)
      emit('changed')
    } else if (failed) {
      const firstError = items.find((x) => x._renameError && x._renameError) || {}
      notify('error', `改名失败 ${failed} 项：${firstError._renameError || '请重试'}`)
    }
  } finally {
    batchRenaming.value = false
  }
}

/* ----------------------------- cleanup ----------------------------- */
defineExpose({
  refresh: () => {
    if (currentPath.value) return loadDirectory(currentPath.value)
  },
  openRecord: (payload) => {
    const path = payload && typeof payload === 'object' ? payload.path : payload
    if (!path) return
    return previewSinglePath(String(path), null, true)
  },
})

onBeforeUnmount(() => {
  stopJobPolling()
  unlockBodyScroll()
  if (flashTimer) clearTimeout(flashTimer)
})
</script>

<template>
  <div class="vn-rename">
    <div v-if="flash" class="vn-flash" :class="'vn-flash-' + flash.kind" role="status">
      <span>{{ flash.text }}</span>
      <button type="button" class="vn-flash-close" aria-label="关闭提示" @click="flash = null">×</button>
    </div>

    <!-- 改名页：复用 MP 文件管理的工作方式 -->
    <section class="vn-card vn-browser-card">
      <div class="vn-path-bar">
        <nav class="vn-crumbs" aria-label="当前目录">
          <template v-for="(crumb, ci) in breadcrumbs" :key="crumb.path">
            <span v-if="ci > 0" class="vn-crumb-sep" aria-hidden="true">›</span>
            <button
              type="button"
              class="vn-crumb"
              :class="{ 'is-current': ci === breadcrumbs.length - 1 }"
              @click="loadDirectory(crumb.path)"
            >{{ crumb.label }}</button>
          </template>
        </nav>
        <div class="vn-path-actions">
          <button type="button" class="vn-icon-btn" :disabled="!parentPath || browsing" title="上一级目录" aria-label="上一级目录" @click="goParent">↑</button>
          <button type="button" class="vn-icon-btn" :disabled="browsing || !currentPath" title="刷新当前目录" aria-label="刷新当前目录" @click="loadDirectory(currentPath)">↻</button>
        </div>
      </div>

      <div class="vn-path-jump">
        <input
          v-model="jumpPath"
          class="vn-input vn-mono vn-jump-input"
          type="text"
          placeholder="输入 MoviePilot 容器可达的绝对路径，例如 /mnt/user/media"
          aria-label="前往路径"
          spellcheck="false"
          @keyup.enter="submitJump"
        />
        <button type="button" class="vn-btn" :disabled="browsing" @click="submitJump">前往</button>
      </div>

      <div class="vn-browser-toolbar">
        <div class="vn-selection-tools">
          <button type="button" class="vn-btn vn-btn-sm" :disabled="!mediaEntries.length" @click="toggleSelectAll">
            {{ allVisibleSelected ? '取消全选' : '全选当前媒体' }}
          </button>
          <button v-if="selected.length" type="button" class="vn-btn vn-btn-sm vn-btn-ghost" @click="clearSelection">清空选择</button>
          <button
            type="button"
            class="vn-btn vn-btn-sm vn-btn-primary"
            :disabled="!selected.length || !selected.length"
            @click="previewSelected"
          >规范重命名选中<span v-if="selected.length">（{{ selected.length }}）</span></button>
          <button type="button" class="vn-btn vn-btn-sm" :disabled="!currentPath || browsing" title="递归扫描此目录及其子目录下的全部媒体文件" @click="previewCurrentDir">递归预览当前目录</button>
        </div>
        <label class="vn-search-box">
          <span class="vn-search-icon" aria-hidden="true">⌕</span>
          <input v-model="search" class="vn-input vn-search-input" type="search" placeholder="筛选当前目录文件名" aria-label="筛选当前目录" />
        </label>
      </div>

      <p class="vn-hint vn-browser-hint">点击媒体文件名打开预览；勾选多个文件可批量预览并确认改名。目录只作为浏览导航，本轮不会改名目录。所有插件进程可达的绝对路径均可浏览，不再需要根目录白名单。</p>

      <div v-if="browseError" class="vn-error">{{ browseError }}</div>
      <div v-if="browsing" class="vn-empty">读取目录中…</div>
      <template v-else>
        <div v-if="!entries.length" class="vn-empty">此目录为空。</div>
        <template v-else>
          <div class="vn-table-wrap">
            <table class="vn-file-table">
              <thead>
                <tr>
                  <th class="vn-col-check">
                    <input
                      type="checkbox"
                      :checked="allVisibleSelected"
                      :disabled="!mediaEntries.length"
                      aria-label="全选当前可见媒体文件"
                      @change="toggleSelectAll"
                    />
                  </th>
                  <th>文件名</th>
                  <th class="vn-col-size">大小</th>
                  <th class="vn-col-time">修改时间</th>
                  <th class="vn-col-action"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="entry in filteredEntries" :key="entry.path" :class="{ 'is-selected': selected.includes(entry.path), 'is-dir': entry.type === 'dir' }">
                  <td class="vn-col-check">
                    <input
                      v-if="entry.type === 'file' && entry.is_media"
                      type="checkbox"
                      :checked="selected.includes(entry.path)"
                      :aria-label="'选择 ' + entry.name"
                      @change="toggleSelect(entry)"
                    />
                  </td>
                  <td class="vn-col-name">
                    <button v-if="entry.type === 'dir'" type="button" class="vn-file-link" :title="entry.path" @click="openDirectory(entry)">
                      <span class="vn-file-icon vn-folder-icon" aria-hidden="true">▸</span>
                      <span class="vn-file-name">{{ entry.name }}</span>
                    </button>
                    <button v-else-if="entry.is_media" type="button" class="vn-file-link" :title="entry.path" @click="openFile(entry)">
                      <span class="vn-file-icon vn-video-icon" aria-hidden="true">▶</span>
                      <span class="vn-file-name">{{ entry.name }}</span>
                    </button>
                    <span v-else class="vn-file-link is-static">
                      <span class="vn-file-icon vn-other-icon" aria-hidden="true">·</span>
                      <span class="vn-file-name">{{ entry.name }}</span>
                    </span>
                  </td>
                  <td class="vn-col-size">{{ entry.type === 'file' ? (formatSize(entry.size) || '—') : '—' }}</td>
                  <td class="vn-col-time">{{ formatTime(entry.mtime) }}</td>
                  <td class="vn-col-action">
                    <button v-if="entry.type === 'file' && entry.is_media" type="button" class="vn-link-btn" @click="openFile(entry)">预览</button>
                    <button v-else-if="entry.type === 'dir'" type="button" class="vn-link-btn" @click="openDirectory(entry)">打开</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="filteredEntries.length === 0 && search" class="vn-empty">没有匹配“{{ search }}”的目录项。</p>
          <p v-if="truncated" class="vn-warn-line">此目录共有 {{ totalEntries }} 项，只显示前 {{ entries.length }} 项；可用文件名筛选，或进入子目录处理。</p>
        </template>
      </template>
    </section>

    <!-- 预览弹窗：移到 body 下，position:fixed 才是相对浏览器窗口而不是被页面滚动/transform 的祖先影响 -->
    <Teleport to=".v-application">
    <div v-if="modalOpen" class="vn-modal-mask" role="presentation" @click.self="closeModal">
      <section class="vn-modal" role="dialog" aria-modal="true" aria-label="规范命名预览">
        <header class="vn-modal-head">
          <div class="vn-modal-title">
            <h3>规范命名预览</h3>
            <span v-if="previewModeLabel" class="vn-pill">{{ previewModeLabel }}</span>
            <span v-if="previewLabel" class="vn-modal-source vn-mono" :title="previewLabel">{{ previewLabel }}</span>
          </div>
          <button type="button" class="vn-icon-btn vn-modal-close" aria-label="关闭预览" @click="closeModal">✕</button>
        </header>

        <div class="vn-modal-body">
          <div v-if="previewLoading" class="vn-empty">正在识别并调用 ffprobe…</div>
          <div v-if="previewError" class="vn-error">{{ previewError }}</div>

          <template v-if="preview">
            <div class="vn-modal-summary">
              <span class="vn-stat">共 <strong>{{ previewSummary.total }}</strong> 项</span>
              <span class="vn-stat vn-stat-ready">可改名 <strong>{{ previewSummary.ready }}</strong></span>
              <span v-if="previewSummary.review" class="vn-stat vn-stat-warn">需确认差异 <strong>{{ previewSummary.review }}</strong></span>
              <span v-if="previewSummary.renamed" class="vn-stat vn-stat-done">已改名 <strong>{{ previewSummary.renamed }}</strong></span>
              <span class="vn-stat vn-stat-unrec">未识别 <strong>{{ previewSummary.unrecognized }}</strong></span>
              <span class="vn-stat vn-stat-same">已规范 <strong>{{ previewSummary.same }}</strong></span>
              <span class="vn-stat vn-stat-error">错误 <strong>{{ previewSummary.error }}</strong></span>
              <span v-if="previewSummary.warning_count" class="vn-stat vn-stat-warn">警告 <strong>{{ previewSummary.warning_count }}</strong></span>
              <span v-if="isMultiMode" class="vn-modal-hint">每个文件都会真实运行 ffprobe</span>
            </div>

            <div v-if="isJobRunning" class="vn-jobbar">
              <div class="vn-job-head">
                <span><strong>正在逐个运行 ffprobe</strong> <span class="vn-muted vn-small">已完成 {{ preview.processed || 0 }} / {{ preview.total || 0 }} 项</span></span>
                <span class="vn-job-pct">{{ jobPercent }}%</span>
              </div>
              <div class="vn-progress" role="progressbar" :aria-valuenow="jobPercent" aria-valuemin="0" aria-valuemax="100">
                <span :style="{ width: jobPercent + '%' }"></span>
              </div>
              <p class="vn-hint">结果随进度逐步出现，不必等全部完成；已完成的项可以先确认改名。</p>
            </div>
            <div v-if="preview.state === 'error'" class="vn-error">{{ preview.error || '预览任务失败' }}</div>

            <section
              v-if="isMultiMode && preview.state === 'done' && preview.items && preview.items.length"
              class="vn-batch-panel"
              aria-label="电视剧批次基准"
            >
              <div class="vn-batch-head">
                <div class="vn-batch-title">
                  <strong>电视剧批次基准</strong>
                  <span>确认一个基准集，批量共享 TMDB 与原文件名信息；季集、发布修订和 ffprobe 技术参数仍各集独立。</span>
                </div>
                <span v-if="batch.applied" class="vn-tag vn-tag-accent">已应用到本批</span>
              </div>

              <div class="vn-batch-row">
                <label class="vn-edit-field vn-batch-baseline">
                  <span>基准集</span>
                  <select v-model="batch.baselinePath" class="vn-input" :disabled="batch.busy || batch.loadingOptions" @change="onBaselineChange">
                    <option v-for="(bi, bii) in preview.items" :key="bi.path || bii" :value="bi.path">#{{ bii + 1 }} {{ bi.old_name }}</option>
                  </select>
                </label>
                <label class="vn-edit-field vn-batch-tmdb-id">
                  <span>TMDB 电视剧 ID</span>
                  <input
                    v-model.trim="batch.tmdbId"
                    class="vn-input"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    placeholder="例如 95842"
                    :disabled="batch.busy || batch.loadingOptions"
                    @input="onBatchInput"
                    @keydown.enter.prevent="loadTvOptions({ selectDefaultSeason: true })"
                  />
                </label>
                <button
                  type="button"
                  class="vn-btn vn-btn-sm vn-btn-primary vn-batch-load"
                  :disabled="batch.loadingOptions || batch.busy"
                  @click="loadTvOptions({ selectDefaultSeason: true })"
                >{{ batch.loadingOptions ? '加载中…' : '加载 TMDB 剧集' }}</button>
              </div>
              <p v-if="batch.options" class="vn-batch-series">
                <strong>《{{ batch.options.title }}》</strong>
                <span v-if="batch.options.first_air_date">{{ String(batch.options.first_air_date).slice(0, 4) }} · </span>
                <span>TMDB {{ batch.options.tmdb_id }} · {{ (batch.options.seasons || []).length }} 季 · {{ (batch.options.episode_groups || []).length }} 个剧集组</span>
              </p>
              <p v-if="batch.optionsError" class="vn-banner vn-banner-error">{{ batch.optionsError }}</p>

              <div class="vn-batch-row vn-batch-row-second">
                <label class="vn-edit-field vn-batch-group">
                  <span>剧集组</span>
                  <select
                    v-model="batch.episodeGroupId"
                    class="vn-input"
                    :disabled="!batch.options || batch.loadingOptions || batch.busy"
                    @change="onBatchGroupChange"
                  >
                    <option value="">TMDB 默认季顺序</option>
                    <option v-for="g in (batch.options && batch.options.episode_groups) || []" :key="g.id" :value="g.id">{{ g.name }}（{{ g.episode_count }} 集 / {{ g.group_count }} 季）</option>
                  </select>
                </label>
                <template v-if="batch.episodeGroupId">
                  <label class="vn-edit-field vn-batch-group-season">
                    <span>剧集组内季</span>
                    <select
                      v-model.number="batch.groupSeason"
                      class="vn-input"
                      :disabled="batch.loadingOptions || batch.busy"
                      @change="onGroupSeasonChange"
                    >
                      <option v-for="gs in (batch.options && batch.options.group_seasons) || []" :key="gs.order" :value="gs.order">第{{ gs.order }}季 · {{ gs.name || '未命名' }}（{{ gs.episode_count }} 集）</option>
                    </select>
                  </label>
                  <label class="vn-edit-field vn-batch-season-output">
                    <span>输出季号（可覆盖）</span>
                    <input v-model.number="batch.season" class="vn-input" type="number" min="0" step="1" :disabled="batch.loadingOptions || batch.busy" @input="onBatchInput" />
                  </label>
                </template>
                <label v-else-if="batch.options" class="vn-edit-field vn-batch-season">
                  <span>本批对应 TMDB 季</span>
                  <select v-model.number="batch.season" class="vn-input" :disabled="batch.loadingOptions || batch.busy" @change="onBatchInput">
                    <option v-for="s in batch.options.seasons || []" :key="s.season_number" :value="s.season_number">第{{ s.season_number }}季 · {{ s.name || '未命名' }}（{{ s.episode_count }} 集）</option>
                  </select>
                </label>
                <label v-else class="vn-edit-field vn-batch-season-output">
                  <span>输出季号</span>
                  <input v-model.number="batch.season" class="vn-input" type="number" min="0" step="1" :disabled="batch.busy" @input="onBatchInput" />
                </label>
              </div>
              <p
                v-if="batch.episodeGroupId && batch.options && (batch.options.group_seasons || []).length"
                class="vn-hint vn-batch-hint"
              >选择剧集组后，先确认「剧集组内季」；「输出季号」默认取该组季常见的 TMDB 原始季号，可手动覆盖（例如资源写 S01EXX 但实际是特别篇第 0 季时改为 0，生成 S00EXX）。</p>

              <fieldset class="vn-batch-shared" :disabled="batch.busy || batch.loadingOptions">
                <div class="vn-batch-subhead">
                  <strong>批次共享的原文件名信息</strong>
                  <span>会套用到本批所有剧集；发布修订仍按每集原文件名保留，季/集由所选季与剧集组独立映射。</span>
                </div>
                <div class="vn-edit-grid">
                  <label class="vn-edit-field">
                    <span>剪辑版本 edition</span>
                    <input v-model="batch.shared.edition" class="vn-input" type="text" autocomplete="off" placeholder="Director's Cut / Extended…" @input="onBatchInput" />
                  </label>
                  <label class="vn-edit-field">
                    <span>平台 web_source</span>
                    <input v-model="batch.shared.web_source" class="vn-input" type="text" autocomplete="off" placeholder="NF / DSNP / AMZN…" @input="onBatchInput" />
                  </label>
                  <label class="vn-edit-field">
                    <span>来源 resource_type</span>
                    <input v-model="batch.shared.resource_type" class="vn-input" type="text" autocomplete="off" placeholder="WEB-DL / BluRay / BDRip…" @input="onBatchInput" />
                  </label>
                  <label class="vn-edit-field">
                    <span>制作组 release_group</span>
                    <input v-model="batch.shared.release_group" class="vn-input" type="text" autocomplete="off" placeholder="留空则 NoGroup" @input="onBatchInput" />
                  </label>
                  <label class="vn-edit-check">
                    <input v-model="batch.shared.remux" type="checkbox" @change="onBatchInput" />
                    <span>REMUX</span>
                  </label>
                </div>
              </fieldset>

              <div class="vn-batch-actions">
                <button
                  type="button"
                  class="vn-btn vn-btn-sm vn-btn-primary"
                  :disabled="batch.busy || batch.loadingOptions || !preview.items.length"
                  @click="applyBatch(false)"
                >{{ batch.busy ? '处理中…' : `应用到全部 ${preview.items.length} 集` }}</button>
                <span class="vn-batch-action-hint">只重算预览，不会自动改名；确认改名后各集仍独立保存自己的修正。</span>
              </div>
              <p v-if="batch.error" class="vn-banner vn-banner-error">{{ batch.error }}</p>
              <p
                v-if="batchAnalysis && batchAnalysis.group_conflict && !batch.showConflict && !(batch.applied && batch.appliedInfo && batch.appliedInfo.confirmed_group_conflict)"
                class="vn-batch-warning"
              >⚠ {{ batchAnalysis.message }}</p>
              <p v-if="batch.applied && batch.appliedInfo" class="vn-batch-applied">
                已应用：TMDB {{ batch.appliedInfo.tmdb_id }} · 输出第 {{ batch.appliedInfo.season }} 季<template v-if="batch.appliedInfo.episode_group_id"> · 剧集组 {{ batch.appliedInfo.episode_group_id }} 内第 {{ batch.appliedInfo.group_season }} 季</template>
              </p>
              <p v-if="batch.applied && previewSummary.review" class="vn-batch-warning">
                有 {{ previewSummary.review }} 集与基准集在发布修订或 ffprobe 上不同，已标为「需确认差异」并从批量确认中排除；请展开逐集确认或单独改名。
              </p>
              <div v-if="batch.showConflict" class="vn-batch-conflict">
                <strong>需要确认制作组差异</strong>
                <p>{{ (batchAnalysis && batchAnalysis.message) || '本批存在不同制作组，统一应用基准制作组会覆盖其他制作组。' }}</p>
                <div class="vn-batch-conflict-actions">
                  <button type="button" class="vn-btn vn-btn-sm vn-btn-primary" :disabled="batch.busy" @click="continueBatchUnified">{{ batch.busy ? '处理中…' : '继续统一应用基准' }}</button>
                  <button type="button" class="vn-btn vn-btn-sm" :disabled="batch.busy" @click="splitBatchInstead">取消，改为分批规范</button>
                </div>
              </div>
            </section>

        <section v-if="preview.directory_recognition" class="vn-dirrec">
          <span class="vn-tag vn-tag-accent">目录级识别</span>
          <strong>{{ recognitionLine(preview.directory_recognition) }}</strong>
          <span v-if="recognitionAlt(preview.directory_recognition)" class="vn-muted vn-small">{{ recognitionAlt(preview.directory_recognition) }}</span>
          <a
            v-if="tmdbUrl(preview.directory_recognition)"
            class="vn-tmdb-link"
            :href="tmdbUrl(preview.directory_recognition)"
            target="_blank"
            rel="noopener noreferrer"
            title="在新标签页打开 TMDB"
          >在 TMDB 查看 ↗</a>
        </section>

            <div v-if="isMultiMode && (preview.items || []).length" class="vn-preview-tools">
              <div class="vn-preview-tools-row">
                <input v-model="dirView.query" class="vn-input vn-preview-search" type="search" placeholder="搜索旧名或新名…" aria-label="搜索预览项" @input="onDirSearch" />
                <select v-model.number="dirView.pageSize" class="vn-input vn-page-size" aria-label="每页条数" @change="onDirPageSize">
                  <option :value="20">20 条/页</option>
                  <option :value="50">50 条/页</option>
                  <option :value="100">100 条/页</option>
                </select>
              </div>
              <div class="vn-filter-row">
                <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'all' }" @click="setDirFilter('all')">全部 {{ dirStatusCounts.all }}</button>
                <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'ready' }" @click="setDirFilter('ready')">可改名 {{ dirStatusCounts.ready }}</button>
                <button v-if="dirStatusCounts.review" type="button" class="vn-filter-btn vn-filter-review" :class="{ 'vn-filter-on': dirView.status === 'review' }" @click="setDirFilter('review')">需确认差异 {{ dirStatusCounts.review }}</button>
                <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'unrecognized' }" @click="setDirFilter('unrecognized')">未识别 {{ dirStatusCounts.unrecognized }}</button>
                <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'same' }" @click="setDirFilter('same')">已规范 {{ dirStatusCounts.same }}</button>
                <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'error' }" @click="setDirFilter('error')">错误 {{ dirStatusCounts.error }}</button>
              </div>
            </div>

            <div v-if="!isJobRunning && (!preview.items || !preview.items.length)" class="vn-empty">这个路径下没有可预览的媒体文件。</div>
            <div v-else-if="!isJobRunning && isMultiMode && !filteredItems.length" class="vn-empty">没有符合当前搜索或筛选条件的项目。</div>

            <div class="vn-item-list">
              <details
                v-for="(item, idx) in displayedItems"
                :key="item.path || idx"
                class="vn-item"
                :class="['vn-item-' + (item.status || 'error'), { 'vn-item-renamed': item._renamed, 'vn-dir-item': isMultiMode }]"
                :open="isMultiMode ? isDetailOpen(item) : true"
                @toggle="isMultiMode && onItemToggle(item, $event)"
              >
                <summary class="vn-item-summary">
                  <span class="vn-status-badge" :class="'vn-st-' + itemStatusKey(item)">{{ itemStatusText(item) }}</span>
                  <span class="vn-num">#{{ itemNumber(item) }}</span>
                  <span class="vn-sum-old vn-mono" :title="item.old_name">{{ item.old_name }}</span>
                  <span class="vn-sum-arrow" aria-hidden="true">→</span>
                  <span class="vn-sum-new vn-mono" :class="{ 'vn-filename-empty': !effectiveNewName(item) }" :title="effectiveNewName(item)">{{ effectiveNewName(item) || '（未生成）' }}</span>
                  <span class="vn-open-hint">{{ isMultiMode ? (isDetailOpen(item) ? '收起' : '详情') : '' }}</span>
                </summary>

                <div class="vn-item-head">
                  <div class="vn-item-id">
                    <span class="vn-status-badge" :class="'vn-st-' + itemStatusKey(item)">{{ itemStatusText(item) }}</span>
                    <span class="vn-item-dir vn-mono" :title="item.path">{{ item.directory || '' }}</span>
                  </div>
                  <div class="vn-item-actions">
                    <button v-if="item.status === 'unrecognized' && !item._renamed" type="button" class="vn-btn vn-btn-sm" @click="toggleCandidates(item)">
                      {{ candState[item.path] && candState[item.path].open ? '收起候选' : '搜候选' }}
                    </button>
                    <button v-if="!item._renamed" type="button" class="vn-btn vn-btn-sm" @click="toggleCorrection(item)">
                      {{ editState[item.path] && editState[item.path].open ? '收起纠错' : '人工纠错' }}
                    </button>
                    <button
                      v-if="item.preview_token && !item._renamed"
                      type="button"
                      class="vn-btn vn-btn-sm vn-btn-primary"
                      :disabled="!canRenameNow(item) || renamingPath === item.path || isJobRunning || batchRenaming"
                      @click="confirmRename(item)"
                    >{{ renamingPath === item.path ? '改名中…' : '确认改名' }}</button>
                    <span v-if="item._renamed" class="vn-done-mark">✓ 已改名</span>
                  </div>
                </div>

                <div v-if="!isMultiMode" class="vn-name-block">
                  <div class="vn-name-row">
                    <span class="vn-name-tag">旧名</span>
                    <span class="vn-filename vn-mono">{{ item.old_name || '' }}</span>
                  </div>
                  <div class="vn-name-arrow" aria-hidden="true">↓</div>
                  <div class="vn-name-row vn-name-new">
                    <span class="vn-name-tag">新名</span>
                    <span class="vn-filename vn-mono" :class="{ 'vn-filename-empty': !effectiveNewName(item) }">{{ effectiveNewName(item) || '—（未生成）' }}</span>
                  </div>
                </div>

                <div v-if="item.origin_name && item.origin_name !== item.old_name" class="vn-lineage-note">
                  <span class="vn-lineage-tag">最初文件名</span>
                  <span>识别与字段比较仍使用最初文件名：</span>
                  <span class="vn-mono vn-lineage-name" :title="item.origin_path">{{ item.origin_name }}</span>
                </div>

                <div v-if="item.preview_token && !item._renamed" class="vn-manual-name">
                  <label class="vn-manual-label" :for="'vn-manual-name-' + idx">新文件名 <span>可手动编辑</span></label>
                  <div class="vn-manual-row">
                    <input
                      :id="'vn-manual-name-' + idx"
                      class="vn-input vn-mono vn-manual-input"
                      type="text"
                      spellcheck="false"
                      autocomplete="off"
                      :value="effectiveNewName(item)"
                      @input="setManualName(item, $event)"
                    />
                    <button type="button" class="vn-btn vn-btn-sm vn-btn-ghost" @click="resetManualName(item)">恢复自动</button>
                  </div>
                  <p v-if="manualNameError(item)" class="vn-manual-error">{{ manualNameError(item) }}</p>
                  <p v-else-if="item._manual_name !== undefined && effectiveNewName(item) !== item.new_name" class="vn-manual-hint">正在使用手动文件名；确认改名后以它为准。</p>
                </div>

                <p v-if="item.error || item._renameError" class="vn-banner vn-banner-error">{{ item.error || item._renameError }}</p>
                <ul v-if="item.warnings && item.warnings.length" class="vn-warn-list">
                  <li v-for="(w, wi) in item.warnings" :key="wi">⚠ {{ w }}</li>
                </ul>
                <ul v-if="item.batch_differences && item.batch_differences.length" class="vn-batch-diff-list">
                  <li v-for="(d, di) in item.batch_differences" :key="di">⚑ {{ d }}</li>
                </ul>

                <div class="vn-tags">
                  <span v-if="item.recognized" class="vn-tag vn-tag-accent">识别 · {{ recognitionLine(item.recognized) }}</span>
                  <span v-else class="vn-tag">未识别</span>
                  <span v-if="item.recognized && item.recognized.original_language" class="vn-tag">原语种 {{ item.recognized.original_language }}</span>
                  <a
                    v-if="tmdbUrl(item.recognized)"
                    class="vn-tmdb-link"
                    :href="tmdbUrl(item.recognized)"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="在新标签页打开 TMDB"
                  >在 TMDB 查看 ↗</a>
                  <span v-if="item.probe && item.probe.ok === false" class="vn-tag vn-tag-amber">ffprobe 未成功</span>
                  <span v-if="item.batch_applied" class="vn-tag vn-tag-accent">批次基准已应用</span>
                  <span v-if="item.batch_applied && batchMappingLabel(item)" class="vn-tag vn-tag-accent">{{ batchMappingLabel(item) }}</span>
                  <span v-if="item.applied_candidate && !item.batch_applied" class="vn-tag vn-tag-accent">TMDB 人工指定</span>
                  <span v-if="item.applied_overrides && Object.keys(item.applied_overrides).length && !item.batch_applied" class="vn-tag vn-tag-manual">字段已手动修正</span>
                </div>

                <div v-if="editState[item.path] && editState[item.path].open" class="vn-correct">
                  <div class="vn-correct-head">
                    <strong>人工纠错</strong>
                    <span>用 TMDB ID 重新识别，或直接编辑识别字段与原文件名信息（剪辑版本、平台、来源、REMUX、发布修订、制作组）。ffprobe 技术参数保持只读；确认改名后修正随这个文件保存。</span>
                  </div>

                  <div class="vn-correct-tmdb">
                    <label class="vn-edit-field vn-edit-tmdb-id">
                      <span>TMDB ID</span>
                      <input
                        v-model.trim="editState[item.path].tmdbId"
                        class="vn-input"
                        type="text"
                        inputmode="numeric"
                        autocomplete="off"
                        placeholder="例如 226145"
                        @keydown.enter.prevent="applyTmdbId(item)"
                      />
                    </label>
                    <label class="vn-edit-field">
                      <span>类型</span>
                      <select v-model="editState[item.path].tmdbType" class="vn-input">
                        <option value="auto">自动（先电影后剧集）</option>
                        <option value="电影">电影</option>
                        <option value="电视剧">电视剧</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      class="vn-btn vn-btn-sm vn-btn-primary vn-correct-submit"
                      :disabled="editState[item.path].busy || previewLoading || isJobRunning || batchRenaming"
                      @click="applyTmdbId(item)"
                    >{{ editState[item.path].busy ? '处理中…' : '按 TMDB ID 重新识别' }}</button>
                  </div>

                  <div class="vn-correct-rule"><span>或手动编辑识别字段与原文件名信息</span></div>

                  <div class="vn-edit-grid">
                    <label class="vn-edit-field vn-edit-wide">
                      <span>标题 title</span>
                      <input v-model="editState[item.path].fields.title" class="vn-input" type="text" autocomplete="off" />
                    </label>
                    <label class="vn-edit-field vn-edit-wide">
                      <span>原始标题 original_title</span>
                      <input v-model="editState[item.path].fields.original_title" class="vn-input" type="text" autocomplete="off" />
                    </label>
                    <label class="vn-edit-field vn-edit-wide">
                      <span>英文标题 en_title</span>
                      <input v-model="editState[item.path].fields.en_title" class="vn-input" type="text" autocomplete="off" />
                    </label>
                    <label class="vn-edit-field">
                      <span>原语种 original_language</span>
                      <input v-model="editState[item.path].fields.original_language" class="vn-input" type="text" autocomplete="off" placeholder="zh / en / ja…" />
                    </label>
                    <label class="vn-edit-field">
                      <span>年份 year</span>
                      <input v-model="editState[item.path].fields.year" class="vn-input" type="text" inputmode="numeric" autocomplete="off" />
                    </label>
                    <label class="vn-edit-field">
                      <span>类型 type</span>
                      <select v-model="editState[item.path].fields.type" class="vn-input">
                        <option value="电影">电影</option>
                        <option value="电视剧">电视剧</option>
                      </select>
                    </label>
                    <label class="vn-edit-field">
                      <span>季 season（仅电视剧）</span>
                      <input
                        v-model="editState[item.path].fields.season"
                        class="vn-input"
                        type="number"
                        min="0"
                        step="1"
                        :disabled="editState[item.path].fields.type === '电影'"
                      />
                    </label>
                    <label class="vn-edit-field">
                      <span>集 episode（仅电视剧）</span>
                      <input
                        v-model="editState[item.path].fields.episode"
                        class="vn-input"
                        type="number"
                        min="0"
                        step="1"
                        :disabled="editState[item.path].fields.type === '电影'"
                      />
                    </label>
                    <div class="vn-edit-section-title">原文件名信息（provenance）</div>
                    <label class="vn-edit-field">
                      <span>剪辑版本 edition</span>
                      <input v-model="editState[item.path].fields.edition" class="vn-input" type="text" autocomplete="off" placeholder="Director's Cut / Extended / Uncut…" />
                    </label>
                    <label class="vn-edit-field">
                      <span>平台 web_source</span>
                      <input v-model="editState[item.path].fields.web_source" class="vn-input" type="text" autocomplete="off" placeholder="NF / DSNP / AMZN / TVB…" />
                    </label>
                    <label class="vn-edit-field">
                      <span>来源 resource_type</span>
                      <input v-model="editState[item.path].fields.resource_type" class="vn-input" type="text" autocomplete="off" placeholder="WEB-DL / BluRay / BDRip / HDTV…" />
                    </label>
                    <label class="vn-edit-field">
                      <span>发布修订 revision</span>
                      <input v-model="editState[item.path].fields.revision" class="vn-input" type="text" autocomplete="off" placeholder="PROPER / REPACK / RERIP…" />
                    </label>
                    <label class="vn-edit-field vn-edit-wide">
                      <span>制作组 release_group</span>
                      <input v-model="editState[item.path].fields.release_group" class="vn-input" type="text" autocomplete="off" placeholder="留空则使用 NoGroup" />
                    </label>
                    <label class="vn-edit-check">
                      <input v-model="editState[item.path].fields.remux" type="checkbox" />
                      <span>REMUX</span>
                    </label>
                  </div>

                  <div class="vn-correct-actions">
                    <button
                      type="button"
                      class="vn-btn vn-btn-sm vn-btn-primary"
                      :disabled="editState[item.path].busy || previewLoading || isJobRunning || batchRenaming"
                      @click="applyManualFields(item)"
                    >{{ editState[item.path].busy ? '重算中…' : '应用字段并重算' }}</button>
                    <button type="button" class="vn-btn vn-btn-sm" :disabled="editState[item.path].busy" @click="resetEditForm(item)">重置表单</button>
                    <button
                      type="button"
                      class="vn-btn vn-btn-sm vn-btn-ghost"
                      :disabled="editState[item.path].busy || previewLoading || isJobRunning || batchRenaming"
                      title="忽略保存的人工修正，重新按最初文件名自动识别"
                      @click="resetAutoRecognition(item)"
                    >恢复自动识别</button>
                  </div>
                  <p v-if="editState[item.path].error" class="vn-banner vn-banner-error">{{ editState[item.path].error }}</p>
                  <p class="vn-correct-hint">人工修改的字段来源会标为「手动修正」；清空是有效的修正（制作组清空后回退为 NoGroup）。重置表单只还原输入框；恢复自动识别才会丢弃已保存的修正。分辨率、视频编码、位深、HDR 特效、帧率、音频编码、声道、Atmos、音轨数由 ffprobe 读取，不提供人工修改。</p>
                </div>

                <details class="vn-details" open>
                  <summary>字段明细 <span class="vn-count">{{ item.fields ? item.fields.length : 0 }}</span></summary>
                  <div class="vn-table-scroll">
                    <table v-if="item.fields && item.fields.length" class="vn-field-table vn-field-table-five">
                      <thead>
                        <tr><th>字段</th><th>值</th><th>来源</th><th>ffprobe 获得的值</th><th>原文件名推断获得的值</th></tr>
                      </thead>
                      <tbody>
                        <tr v-for="(field, fi) in item.fields" :key="field.key || fi">
                          <td class="vn-field-label">{{ field.label || field.key }}</td>
                          <td class="vn-field-value vn-mono">{{ showValue(field.value) }}</td>
                          <td><span class="vn-source">{{ field.source || '' }}</span></td>
                          <td class="vn-field-candidate vn-mono">{{ field.probe_value || '' }}</td>
                          <td class="vn-field-candidate vn-mono">{{ field.filename_value || '' }}</td>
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
                    <input v-model="candState[item.path].query" class="vn-input" type="text" placeholder="可修改查询词后重新搜索" @keydown.enter.prevent="searchCandidates(item)" />
                    <button type="button" class="vn-btn vn-btn-sm" :disabled="candState[item.path].loading" @click="searchCandidates(item)">
                      {{ candState[item.path].loading ? '搜索中…' : '搜索候选' }}
                    </button>
                    <button type="button" class="vn-btn vn-btn-sm vn-btn-ghost" @click="candState[item.path].open = false">收起</button>
                  </div>
                  <p v-if="candState[item.path].error" class="vn-banner vn-banner-error">{{ candState[item.path].error }}</p>
                  <p v-else-if="!candState[item.path].loading && candState[item.path].searched && !candState[item.path].list.length" class="vn-muted vn-pad">没有找到候选，可以换个查询词再试。</p>
                  <ul v-if="candState[item.path].list.length" class="vn-cand-list">
                    <li v-for="(c, ci) in candState[item.path].list" :key="candidateKey(c, ci)" class="vn-cand-item">
                      <div class="vn-cand-main">
                        <div><strong>{{ c.title || '（无标题）' }}</strong> <span v-if="c.year">({{ c.year }})</span></div>
                        <div v-if="candidateAlt(c)" class="vn-muted vn-small">{{ candidateAlt(c) }}</div>
                        <div class="vn-muted vn-small">{{ c.type || '未知类型' }} · {{ c.media_source }} · ID {{ c.media_id }}<template v-if="c.tmdb_id"> · TMDB {{ c.tmdb_id }}</template></div>
                      </div>
                      <button type="button" class="vn-btn vn-btn-sm vn-btn-primary" :disabled="previewLoading || isJobRunning || batchRenaming" @click="useCandidate(item, c)">用此候选重试</button>
                    </li>
                  </ul>
                </div>
              </details>
            </div>

            <nav v-if="isMultiMode && filteredItems.length" class="vn-pager" aria-label="预览分页">
              <button type="button" class="vn-btn vn-btn-sm" :disabled="currentPage <= 1" @click="goDirPage(-1)">上一页</button>
              <span class="vn-pager-info">第 <strong>{{ currentPage }}</strong> / {{ pageCount }} 页 <span class="vn-muted vn-small">· 匹配 {{ filteredItems.length }} 项，共 {{ previewSummary.total }} 项</span></span>
              <button type="button" class="vn-btn vn-btn-sm" :disabled="currentPage >= pageCount" @click="goDirPage(1)">下一页</button>
            </nav>
          </template>
        </div>

        <footer v-if="preview && isMultiMode" class="vn-modal-foot">
          <span class="vn-muted vn-small">已选择文件会逐项生成预览；确认后将依次改名。</span>
          <span class="vn-grow"></span>
          <button
            type="button"
            class="vn-btn vn-btn-primary"
            :disabled="!readyItems.length || isJobRunning || batchRenaming"
            @click="confirmAllReady"
          >{{ batchRenaming ? `改名中 ${batchState.done}/${batchState.total}` : `${previewSummary.review ? '确认一致项' : '确认改名全部'}（${readyItems.length}）` }}</button>
          <button type="button" class="vn-btn" @click="closeModal">关闭</button>
        </footer>
      </section>
    </div>
    </Teleport>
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

/* ------------------------------------------------------------------ */
/* v0.4：MP 文件管理式重命名工作区 + 预览弹窗                             */
/* ------------------------------------------------------------------ */

.vn-rename,
.vn-rename *,
.vn-rename *::before,
.vn-rename *::after {
  box-sizing: border-box;
}
.vn-rename {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  width: 100%;
}
.vn-rename button,
.vn-rename input,
.vn-rename select {
  font-family: inherit;
}

.vn-flash {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border: 1px solid var(--vn-line);
  border-radius: 10px;
  background: var(--vn-soft);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.vn-flash-success { border-color: rgba(46, 125, 50, 0.4); background: rgba(46, 125, 50, 0.11); }
.vn-flash-error { border-color: rgba(198, 40, 40, 0.4); background: rgba(198, 40, 40, 0.11); }
.vn-flash-warning { border-color: rgba(178, 106, 0, 0.4); background: rgba(178, 106, 0, 0.11); }
.vn-flash-info { border-color: rgba(124, 77, 255, 0.35); background: var(--vn-accent-soft); }
.vn-flash-close {
  flex: 0 0 auto;
  border: 0;
  background: none;
  color: inherit;
  font-size: 18px;
  line-height: 1;
  padding: 0 2px;
  cursor: pointer;
  opacity: 0.6;
}
.vn-flash-close:hover { opacity: 1; }

/* --- path bar + browser card --- */
.vn-browser-card {
  padding: 14px 18px 16px;
  border-radius: 16px;
}
.vn-path-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}
.vn-crumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1px;
  min-width: 0;
  font-size: 14px;
}
.vn-crumb {
  appearance: none;
  border: 0;
  background: none;
  color: inherit;
  padding: 4px 8px;
  border-radius: 6px;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
  opacity: 0.82;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vn-crumb:hover { background: var(--vn-soft); opacity: 1; }
.vn-crumb.is-current { font-weight: 700; opacity: 1; cursor: default; }
.vn-crumbs > .vn-crumb:first-child { padding-left: 2px; }
.vn-crumb-sep { opacity: 0.4; font-size: 13px; user-select: none; }
.vn-path-actions { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; }
.vn-icon-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: inherit;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 19px;
  line-height: 1;
  opacity: 0.72;
  cursor: pointer;
}
.vn-icon-btn:hover:not(:disabled) { background: var(--vn-soft); opacity: 1; }
.vn-icon-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.vn-modal-close { font-size: 17px; }

.vn-path-jump {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 9px;
}
.vn-jump-input {
  flex: 1 1 280px;
  min-width: 0;
  border-radius: 22px;
  padding: 6px 13px;
  font-size: 12.5px;
}

.vn-browser-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
}
.vn-selection-tools { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
.vn-search-box {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 1 1 260px;
  max-width: 380px;
  min-width: 190px;
}
.vn-search-box .vn-search-icon { opacity: 0.55; font-size: 17px; }
.vn-search-input {
  flex: 1 1 auto;
  min-width: 0;
  border-radius: 22px;
  padding: 6px 12px 6px 4px;
  font-size: 12.5px;
}
.vn-browser-hint { margin-top: 0; }
.vn-error {
  margin-top: 9px;
  padding: 8px 10px;
  border: 1px solid rgba(198, 40, 40, 0.4);
  border-radius: 7px;
  background: rgba(198, 40, 40, 0.1);
  font-size: 12.5px;
  overflow-wrap: anywhere;
}
.vn-warn-line {
  margin: 8px 0 0;
  padding: 6px 9px;
  border-left: 3px solid rgba(178, 106, 0, 0.7);
  border-radius: 4px;
  background: rgba(178, 106, 0, 0.1);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.vn-table-wrap { width: 100%; overflow-x: auto; margin-top: 3px; }
.vn-file-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.vn-file-table th {
  padding: 10px 6px;
  border-bottom: 1px solid var(--vn-line);
  text-align: left;
  font-size: 11.5px;
  font-weight: 600;
  opacity: 0.68;
  white-space: nowrap;
}
.vn-file-table td {
  padding: 9px 6px;
  border-bottom: 1px solid rgba(127, 127, 127, 0.12);
  vertical-align: middle;
}
.vn-file-table tbody tr:last-child td { border-bottom: 0; }
.vn-file-table tbody tr:hover { background: var(--vn-soft); }
.vn-file-table tbody tr.is-selected { background: var(--vn-accent-soft); }
.vn-col-check { width: 30px; }
.vn-col-check input { accent-color: var(--vn-accent); width: 16px; height: 16px; }
.vn-col-name { min-width: 0; width: 100%; }
.vn-col-size { width: 100px; white-space: nowrap; opacity: 0.72; }
.vn-col-time { width: 150px; white-space: nowrap; opacity: 0.68; font-size: 12px; }
.vn-col-action { width: 52px; text-align: right; white-space: nowrap; }

.vn-file-link {
  appearance: none;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.vn-file-link:hover .vn-file-name { text-decoration: underline; }
.vn-file-link.is-static { cursor: default; opacity: 0.58; }
.vn-file-link.is-static:hover .vn-file-name { text-decoration: none; }
.vn-file-icon { flex: 0 0 18px; width: 18px; text-align: center; line-height: 1.5; }
.vn-folder-icon { color: var(--vn-accent); font-size: 18px; font-weight: 700; }
.vn-video-icon { color: var(--vn-accent); font-size: 11px; padding-top: 2px; }
.vn-other-icon { opacity: 0.4; }
.vn-file-name { min-width: 0; overflow-wrap: anywhere; line-height: 1.42; }
.vn-link-btn {
  appearance: none;
  border: 0;
  background: none;
  color: var(--vn-accent);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  padding: 2px 0;
  white-space: nowrap;
  opacity: 0.9;
}
.vn-link-btn:hover { text-decoration: underline; opacity: 1; }

.vn-tag-accent { border-color: rgba(124, 77, 255, 0.4); background: var(--vn-accent-soft); }
.vn-tmdb-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px 10px;
  border: 1px solid rgba(1, 180, 228, 0.48);
  border-radius: 999px;
  color: #01b4e4;
  background: rgba(1, 180, 228, 0.08);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.45;
  text-decoration: none;
  white-space: nowrap;
}
.vn-tmdb-link:hover {
  background: rgba(1, 180, 228, 0.18);
  border-color: rgba(1, 180, 228, 0.8);
  text-decoration: underline;
}

/* --- modal --- */
.vn-modal-mask {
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
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.55);
}
.vn-modal-mask,
.vn-modal-mask *,
.vn-modal-mask *::before,
.vn-modal-mask *::after {
  box-sizing: border-box;
}
.vn-modal-mask button,
.vn-modal-mask input,
.vn-modal-mask select {
  font-family: inherit;
}
.vn-modal {
  display: flex;
  flex-direction: column;
  width: min(1120px, calc(100vw - 24px));
  max-height: min(92vh, 940px);
  overflow: hidden;
  border: 1px solid rgba(127, 127, 127, 0.28);
  border-radius: 18px;
  background: rgb(var(--v-theme-surface, 255, 255, 255));
  color: rgb(var(--v-theme-on-surface, 33, 33, 33));
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.45);
  font-size: 14px;
  line-height: 1.5;
}
.vn-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 15px 18px 12px 20px;
  border-bottom: 1px solid var(--vn-line);
  flex: 0 0 auto;
}
.vn-modal-title { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 10px; min-width: 0; }
.vn-modal-title h3 { margin: 0; font-size: 18px; font-weight: 700; }
.vn-modal-source {
  min-width: 0;
  max-width: 60vw;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  opacity: 0.58;
}
.vn-modal-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 13px 20px 16px;
}
.vn-modal-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 15px;
  margin-bottom: 6px;
  font-size: 13px;
}
.vn-stat { white-space: nowrap; }
.vn-stat-ready { color: #2e7d32; }
.vn-stat-done { color: var(--vn-accent-strong); }
.vn-stat-unrec { color: #b26a00; }
.vn-stat-error { color: #c62828; }
.vn-stat-warn { color: #b26a00; opacity: 0.83; }
.vn-modal-hint { margin-left: auto; font-size: 12px; opacity: 0.58; white-space: nowrap; }
.vn-jobbar {
  margin: 10px 0 4px;
  padding: 11px 14px;
  border: 1px solid rgba(124, 77, 255, 0.35);
  border-radius: 10px;
  background: var(--vn-accent-soft);
}
.vn-dirrec {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px 10px;
  margin: 9px 0 6px;
  font-size: 12.5px;
}
.vn-preview-tools {
  margin: 10px 0 8px;
  padding: 10px 12px;
  border: 1px solid var(--vn-line);
  border-radius: 10px;
  background: var(--vn-soft2);
}
.vn-preview-tools-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.vn-preview-search { flex: 1 1 230px; min-width: 0; border-radius: 22px; padding: 6px 12px; font-size: 12.5px; }
.vn-preview-tools .vn-page-size { flex: 0 0 auto; width: auto; border-radius: 20px; padding: 5px 9px; }
.vn-item-list { display: flex; flex-direction: column; gap: 9px; margin-top: 10px; }
.vn-modal .vn-item {
  border-radius: 10px;
  background: var(--vn-soft2);
  color: inherit;
}
.vn-modal .vn-item-summary { color: inherit; }
.vn-modal .vn-details,
.vn-modal .vn-streams { background: var(--vn-soft2); }
.vn-modal .vn-status-badge { color: inherit; }
.vn-modal .vn-field-table td { color: inherit; }
.vn-modal .vn-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
  padding: 6px 10px;
  border-top: 1px solid var(--vn-line);
  font-size: 12.5px;
}
.vn-modal-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  flex: 0 0 auto;
  padding: 12px 20px;
  border-top: 1px solid var(--vn-line);
}
.vn-modal-foot .vn-btn { padding: 8px 16px; }

/* --- v0.5：谱系基准 + 人工纠错 + 手动新文件名 --- */
.vn-tag-manual {
  border-color: rgba(178, 106, 0, 0.45);
  background: rgba(178, 106, 0, 0.12);
  color: #b26a00;
}
.vn-lineage-note {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px 8px;
  margin-top: 10px;
  padding: 8px 10px;
  border-left: 3px solid var(--vn-accent);
  border-radius: 6px;
  background: var(--vn-accent-soft);
  font-size: 12px;
  line-height: 1.55;
}
.vn-lineage-tag {
  padding: 1px 7px;
  border: 1px solid rgba(124, 77, 255, 0.4);
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: var(--vn-accent);
  white-space: nowrap;
}
.vn-lineage-name {
  font-size: 11.5px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.vn-manual-name {
  margin-top: 10px;
  padding: 9px 11px;
  border: 1px solid var(--vn-line);
  border-radius: 8px;
  background: var(--vn-soft2);
}
.vn-manual-label {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 5px;
  font-size: 12px;
  font-weight: 600;
}
.vn-manual-label span {
  font-size: 11px;
  font-weight: 400;
  opacity: 0.58;
}
.vn-manual-row { display: flex; align-items: center; gap: 8px; }
.vn-manual-input {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  border-radius: 8px;
}
.vn-manual-error { margin: 5px 0 0; color: var(--vn-red); font-size: 11.5px; }
.vn-manual-hint { margin: 5px 0 0; font-size: 11.5px; opacity: 0.66; }

.vn-correct {
  margin-top: 10px;
  padding: 12px 13px;
  border: 1px solid rgba(124, 77, 255, 0.32);
  border-radius: 10px;
  background: var(--vn-soft2);
}
.vn-correct-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px 9px;
  margin-bottom: 10px;
  font-size: 12px;
  line-height: 1.55;
  opacity: 0.8;
}
.vn-correct-head strong { color: var(--vn-accent); font-size: 13px; opacity: 1; }
.vn-correct-tmdb { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 8px; }
.vn-edit-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: 11.5px; }
.vn-edit-field > span { opacity: 0.68; }
.vn-edit-field .vn-input {
  flex: 0 0 auto;
  width: 100%;
  min-width: 0;
  height: 32px;
  padding: 6px 9px;
  border-radius: 7px;
  font-size: 12px;
}
.vn-edit-field .vn-input:disabled { opacity: 0.45; cursor: not-allowed; }
.vn-edit-tmdb-id { flex: 0 1 160px; }
.vn-correct-submit { padding: 6px 11px; height: 31px; }
.vn-correct-rule {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 11px 0 8px;
  font-size: 11.5px;
  opacity: 0.58;
}
.vn-correct-rule::before,
.vn-correct-rule::after {
  content: "";
  flex: 1 1 auto;
  height: 1px;
  background: var(--vn-line);
}
.vn-edit-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px 10px;
}
.vn-edit-wide { grid-column: span 2; }
.vn-edit-section-title {
  grid-column: 1 / -1;
  margin-top: 3px;
  padding-top: 9px;
  border-top: 1px dashed var(--vn-line);
  font-size: 11.5px;
  font-weight: 700;
  color: var(--vn-accent);
  letter-spacing: 0.01em;
}
.vn-edit-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: end;
  height: 32px;
  padding: 0 3px;
  font-size: 12px;
  cursor: pointer;
  user-select: none;
}
.vn-edit-check input {
  width: 16px;
  height: 16px;
  accent-color: var(--vn-accent);
}
.vn-correct-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 10px;
}
.vn-correct-hint { margin: 7px 0 0; font-size: 11px; line-height: 1.55; opacity: 0.6; }

/* --- v0.6：电视剧批次基准 --- */
.vn-batch-panel {
  margin: 10px 0 12px;
  padding: 12px 14px;
  border: 1px solid rgba(124, 77, 255, 0.35);
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(124, 77, 255, 0.08), var(--vn-soft2));
}
.vn-batch-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px 12px;
  flex-wrap: wrap;
}
.vn-batch-title { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.vn-batch-title strong { font-size: 13.5px; color: var(--vn-accent); }
.vn-batch-title span { font-size: 11.5px; line-height: 1.55; opacity: 0.66; }
.vn-batch-row {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin-top: 9px;
}
.vn-batch-baseline { flex: 1 1 260px; max-width: 100%; }
.vn-batch-tmdb-id { flex: 0 1 160px; }
.vn-batch-load { height: 31px; padding: 6px 12px; }
.vn-batch-series {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 7px;
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.5;
}
.vn-batch-series strong { font-size: 12.5px; }
.vn-batch-group { flex: 1 1 280px; }
.vn-batch-group-season { flex: 1 1 250px; }
.vn-batch-season { flex: 1 1 260px; }
.vn-batch-season-output { flex: 0 1 150px; }
.vn-batch-hint { margin-top: 5px; line-height: 1.55; }
.vn-batch-shared {
  min-width: 0;
  margin: 11px 0 0;
  padding: 0;
  border: 0;
}
.vn-batch-shared:disabled { opacity: 0.62; }
.vn-batch-subhead {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 11.5px;
  line-height: 1.5;
}
.vn-batch-subhead strong { font-size: 12px; }
.vn-batch-subhead span { opacity: 0.62; }
.vn-batch-shared .vn-edit-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  margin-top: 7px;
}
.vn-batch-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--vn-line);
}
.vn-batch-action-hint { font-size: 11px; line-height: 1.5; opacity: 0.6; }
.vn-batch-warning {
  margin: 8px 0 0;
  padding: 7px 9px;
  border-left: 3px solid var(--vn-warn);
  border-radius: 5px;
  background: rgba(178, 106, 0, 0.12);
  font-size: 12px;
  line-height: 1.55;
}
.vn-batch-applied {
  margin: 8px 0 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--vn-accent-strong);
  opacity: 0.9;
}
.vn-batch-conflict {
  margin-top: 9px;
  padding: 10px 11px;
  border: 1px solid rgba(178, 106, 0, 0.55);
  border-radius: 8px;
  background: rgba(178, 106, 0, 0.12);
}
.vn-batch-conflict strong { font-size: 12.5px; }
.vn-batch-conflict p { margin: 5px 0 8px; font-size: 12px; line-height: 1.55; }
.vn-batch-conflict-actions { display: flex; flex-wrap: wrap; gap: 7px; }
.vn-batch-diff-list {
  margin: 8px 0 0;
  padding: 8px 10px 8px 26px;
  border-left: 3px solid var(--vn-warn);
  border-radius: 5px;
  background: rgba(178, 106, 0, 0.1);
  font-size: 12px;
  line-height: 1.55;
}
.vn-batch-diff-list li { margin: 1px 0; overflow-wrap: anywhere; }
.vn-filter-review { border-color: rgba(178, 106, 0, 0.5); }
.vn-filter-review.vn-filter-on {
  border-color: #b26a00;
  background: rgba(178, 106, 0, 0.16);
  color: #b26a00;
}

@media (max-width: 760px) {
  .vn-browser-card { padding: 12px; }
  .vn-col-size, .vn-col-time { display: none; }
  .vn-col-action { width: 44px; }
  .vn-modal-mask { padding: 6px; }
  .vn-modal { width: calc(100vw - 12px); max-height: 96vh; border-radius: 13px; }
  .vn-modal-head { padding: 12px 10px 10px 14px; }
  .vn-modal-body { padding: 10px 12px 12px; }
  .vn-modal-foot { padding: 10px 12px; }
  .vn-modal-hint { margin-left: 0; }
  .vn-modal-source { max-width: 80vw; }
  .vn-edit-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .vn-batch-shared .vn-edit-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .vn-batch-baseline, .vn-batch-group, .vn-batch-group-season, .vn-batch-season { flex-basis: 100%; }
  .vn-batch-season-output, .vn-batch-tmdb-id { flex: 1 1 120px; }
}

</style>
