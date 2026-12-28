<script setup>
import { cloudOptions, cloudDirectory, cloudInput, probeInput, cloudSelection, cloudAuthNotice } from '../cloud.js'
import { compareEpisodes } from '../nameDiff.js'
import NamingDialog from './NamingDialog.vue'
import PreviewHeading from './PreviewHeading.vue'
import { computed, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { createClient, errText, formatSize, submissionNotice } from '../api.js'

const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
})
const emit = defineEmits(['changed', 'history'])
const toast = inject('moviepilot:toast', null)
const client = computed(() => createClient(props.api, props.pluginId))

/* ----------------------------- notifications ----------------------------- */
const flash = ref(null)
let flashSeq = 0
let flashTimer = null
function notify(kind, text, showTask = kind === 'success') {
  flash.value = { kind, text, showTask }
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
const stores = ref([])
const storage = ref('')
const cloud = computed(() => !!storage.value)
const cloudIds = new Map()
const storageError = ref('')
let localPath = ''
let browseVersion = 0
function switchStorage(id, target) {
  forceProbe.value = false
  if (!cloud.value) localPath = currentPath.value
  storage.value = id
  cloudIds.clear()
  showTree.value = false
  clearSelection()
  search.value = ''
  entries.value = []
  parentPath.value = null
  currentPath.value = ''
  totalEntries.value = 0
  truncated.value = false
  browseVersion++
  browsing.value = false
  return loadDirectory(target || (id ? '/' : localPath))
}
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

const ignoreCase = ref(true)
const sortKey = ref('name')
const sortOrder = ref('asc')
const displayLimit = ref(200)
const showTree = ref(false)
const treeChildren = reactive({})
const treeExpanded = reactive(new Set())
const treeLoading = reactive({})
const pathEditing = ref(false)

let lastSelectedIndex = -1

const FILE_ICONS = {
  mp4: 'mdi-file-video-outline',
  mkv: 'mdi-file-video-outline',
  avi: 'mdi-file-video-outline',
  wmv: 'mdi-file-video-outline',
  mov: 'mdi-file-video-outline',
  m4v: 'mdi-file-video-outline',
  flv: 'mdi-file-video-outline',
  rmvb: 'mdi-file-video-outline',
  ts: 'mdi-file-video-outline',
  m2ts: 'mdi-file-video-outline',
  strm: 'mdi-file-video-outline',
  iso: 'mdi-file-video-outline',
  mp3: 'mdi-music',
  flac: 'mdi-music',
  m4a: 'mdi-music',
  wav: 'mdi-music',
  aac: 'mdi-music',
  srt: 'mdi-subtitles-outline',
  ass: 'mdi-subtitles-outline',
  ssa: 'mdi-subtitles-outline',
  sub: 'mdi-subtitles-outline',
  jpg: 'mdi-file-jpg-box',
  jpeg: 'mdi-file-jpg-box',
  png: 'mdi-file-png-box',
  gif: 'mdi-file-gif-box',
  webp: 'mdi-file-image-box',
  bmp: 'mdi-file-image-box',
  pdf: 'mdi-file-pdf-box',
  txt: 'mdi-file-document-outline',
  nfo: 'mdi-file-document-outline',
  md: 'mdi-file-document-outline',
  json: 'mdi-file-document-outline',
  zip: 'mdi-folder-zip-outline',
  rar: 'mdi-folder-zip-outline',
  '7z': 'mdi-folder-zip-outline',
}

const breadcrumbs = computed(() => {
  const s = currentPath.value || '/'
  if (s === '/') return [{ label: '本地', path: '/' }]
  const parts = s.split('/').filter(Boolean)
  const out = [{ label: '本地', path: '/' }]
  let acc = ''
  for (const part of parts) {
    acc += '/' + part
    out.push({ label: part, path: acc })
  }
  return out
})

function wildcardMatcher(query) {
  const q = String(query || '')
  if (!q) return () => true
  const caseSensitive = !ignoreCase.value
  if (!q.includes('*') && !q.includes('?')) {
    const needle = caseSensitive ? q : q.toLowerCase()
    return (name) => {
      const value = String(name || '')
      return (caseSensitive ? value : value.toLowerCase()).includes(needle)
    }
  }
  let pattern = '^'
  for (const ch of q) {
    if (ch === '*') pattern += '.*'
    else if (ch === '?') pattern += '.'
    else pattern += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  pattern += '$'
  let rx
  try {
    rx = new RegExp(pattern, caseSensitive ? '' : 'i')
  } catch (e) {
    return () => false
  }
  return (name) => rx.test(String(name || ''))
}

const filteredEntries = computed(() => {
  const matcher = wildcardMatcher(search.value.trim())
  const list = entries.value.filter((entry) => matcher(entry.name))
  const dirFirst = (a, b) => {
    if (a.type === b.type) return 0
    return a.type === 'dir' ? -1 : 1
  }
  const cmp = (a, b) => {
    const d = dirFirst(a, b)
    if (d !== 0) return d
    let result = 0
    if (sortKey.value === 'size') {
      result = (Number(a.size) || 0) - (Number(b.size) || 0)
    } else if (sortKey.value === 'time') {
      result = String(a.mtime || '').localeCompare(String(b.mtime || ''))
    } else {
      result = String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN', {
        numeric: true,
        sensitivity: 'base',
      })
    }
    if (result === 0) {
      result = String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN', {
        numeric: true,
      })
    }
    return sortOrder.value === 'asc' ? result : -result
  }
  return list.slice().sort(cmp)
})

const displayedEntries = computed(() => filteredEntries.value.slice(0, displayLimit.value))
const hasMoreEntries = computed(() => filteredEntries.value.length > displayLimit.value)
const selectableEntries = computed(
  () => displayedEntries.value.filter((e) => e.type === 'dir' || (e.type === 'file' && e.is_media)),
)
const allVisibleSelected = computed(() => {
  if (!selectableEntries.value.length) return false
  return selectableEntries.value.every((e) => selected.value.includes(e.path))
})
const selectionCount = computed(() => selected.value.length)
const treeItems = computed(() => {
  const out = []
  const walk = (parent, level) => {
    for (const dir of treeChildren[parent] || []) {
      out.push({ ...dir, level })
      if (treeExpanded.has(dir.path)) walk(dir.path, level + 1)
    }
  }
  walk('/', 0)
  return out
})

function formatTime(value) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 16)
}

const STATUS_LABELS = { ready: '可改名', unrecognized: '未识别', same: '名称已规范', collection: '合集目录', error: '错误' }
function statusLabel(status) {
  return STATUS_LABELS[status] || status || '未知'
}
function itemStatusKey(item) {
  if (item && item.needs_review && canRenameNow(item)) return 'unrecognized'
  if (item && item.status === 'collection') return canRenameNow(item) ? 'ready' : 'same'
  if (item && item.status === 'same' && canRenameNow(item)) return 'ready'
  return (item && item.status) || 'error'
}
function itemStatusText(item) {
  if (item?.extra) return '附加内容 · ' + item.extra
  if (item && item._renamed) return '已改名'
  if (item && item.needs_review && canRenameNow(item)) return '需确认差异'
  if (item && item.status === 'collection') return canRenameNow(item) ? '可改名' : '合集目录'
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
  const version = ++browseVersion
  browsing.value = true
  browseError.value = ''

  pathEditing.value = false
  displayLimit.value = 200
  lastSelectedIndex = -1
  try {
    const data = cloud.value
      ? await cloudDirectory(props.api, storage.value, target || '/', cloudIds.get(target))
      : await client.value.get('browse', target ? { path: target } : undefined)
    if (version !== browseVersion) return
    if (cloud.value) {
      for (const entry of data.entries) if (entry.type === 'dir') cloudIds.set(entry.path, entry.fileid)
    }
    currentPath.value = (data && data.path) || target || '/'
    if (!cloud.value) try { sessionStorage.setItem('vn.lastDirectory', currentPath.value) } catch {}
    parentPath.value = data && data.parent ? data.parent : null
    entries.value = data && Array.isArray(data.entries) ? data.entries : []
    totalEntries.value = data && data.total !== undefined ? data.total : entries.value.length
    truncated.value = !!(data && data.truncated)
    search.value = ''
    jumpPath.value = currentPath.value
    const validPaths = new Set(entries.value.filter((e) => e.type === 'dir' || e.is_media).map((e) => e.path))
    selected.value = selected.value.filter((p) => validPaths.has(p))
    if (showTree.value) revealTreePath(currentPath.value)
  } catch (e) {
    if (version !== browseVersion) return
    browseError.value = cloud.value ? '网盘目录读取失败，请检查 MP 存储授权或稍后重试' : errText(e)
    notify('error', '读取目录失败：' + browseError.value)
  } finally {
    if (version === browseVersion) browsing.value = false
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
  pathEditing.value = false
  loadDirectory(p)
}

function openDirectory(entry) {
  if (entry && entry.type === 'dir') loadDirectory(entry.path)
}

function togglePathEditing() {
  pathEditing.value = !pathEditing.value
  if (pathEditing.value) {
    jumpPath.value = currentPath.value
  } else {
    jumpPath.value = currentPath.value
  }
}

function cancelPathEditing() {
  pathEditing.value = false
  jumpPath.value = currentPath.value
}

function toggleSelect(entry, shiftKey = false) {
  if (!entry || !(entry.type === 'dir' || (entry.type === 'file' && entry.is_media))) return
  const visible = selectableEntries.value
  const index = visible.findIndex((e) => e.path === entry.path)
  const targetSelected = !selected.value.includes(entry.path)
  const next = new Set(selected.value)
  if (shiftKey && lastSelectedIndex >= 0 && index >= 0) {
    const start = Math.min(lastSelectedIndex, index)
    const end = Math.max(lastSelectedIndex, index)
    for (let i = start; i <= end; i += 1) {
      const item = visible[i]
      if (!item) continue
      if (targetSelected) next.add(item.path)
      else next.delete(item.path)
    }
  } else if (targetSelected) {
    next.add(entry.path)
  } else {
    next.delete(entry.path)
  }
  selected.value = Array.from(next)
  lastSelectedIndex = index
}

function toggleSelectAll() {
  const visible = selectableEntries.value.map((e) => e.path)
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
  lastSelectedIndex = -1
}

function handleRowClick(entry, event) {
  if (!entry) return

  if (entry.type === 'dir') {
    loadDirectory(entry.path)
    return
  }
  if (entry.type === 'file' && entry.is_media) {
    toggleSelect(entry, event.shiftKey)
  }
}

function onSearchInput() {
  displayLimit.value = 200
  lastSelectedIndex = -1
}

function toggleSort(key) {
  if (sortKey.value === key) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = key
    sortOrder.value = 'asc'
  }
  displayLimit.value = 200
  lastSelectedIndex = -1
}

function sortIcon(key) {
  return sortKey.value === key && sortOrder.value === 'desc'
    ? 'mdi-arrow-down'
    : 'mdi-arrow-up'
}

function loadMoreEntries() {
  displayLimit.value += 200
}

function fileIcon(entry) {
  if (entry && entry.type === 'dir') return 'mdi-folder'
  const name = String((entry && entry.name) || '')
  const dot = name.lastIndexOf('.')
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : ''
  if (FILE_ICONS[ext]) return FILE_ICONS[ext]
  return entry && entry.is_media ? 'mdi-file-video-outline' : 'mdi-file-outline'
}

function fileSizeText(entry) {
  if (!entry || entry.type !== 'file') return ''
  return formatSize(entry.size) || ''
}

/* ----------------------------- directory tree ----------------------------- */
async function loadTreeChildren(path) {
  if (treeChildren[path] || treeLoading[path]) return
  treeLoading[path] = true
  try {
    const data = await client.value.get('browse', { path })
    treeChildren[path] = (data && Array.isArray(data.entries) ? data.entries : []).filter(
      (entry) => entry.type === 'dir',
    )
  } catch (e) {
    treeChildren[path] = []
  } finally {
    delete treeLoading[path]
  }
}

async function revealTreePath(path) {
  if (!showTree.value) return
  const parts = String(path || '/').split('/').filter(Boolean)
  treeExpanded.add('/')
  await loadTreeChildren('/')
  let acc = ''
  for (let i = 0; i < parts.length - 1; i += 1) {
    acc += '/' + parts[i]
    treeExpanded.add(acc)
    await loadTreeChildren(acc)
  }
}

async function toggleTree() {
  showTree.value = !showTree.value
  if (showTree.value) {
    await revealTreePath(currentPath.value)
  }
}

async function toggleTreeNode(dir) {
  if (!dir || dir.type !== 'dir') return
  const path = dir.path
  if (treeExpanded.has(path)) {
    treeExpanded.delete(path)
    return
  }
  treeExpanded.add(path)
  await loadTreeChildren(path)
  if (!(treeChildren[path] || []).length) treeExpanded.delete(path)
}

function navigateTreeRoot() {
  loadDirectory('/')
}

function onDocumentKeydown(event) {
  if (event.key === 'Escape') {
    if (modalOpen.value) return closeModal()
    if (pathEditing.value) cancelPathEditing()
  }
}

onMounted(async () => {

  document.addEventListener('keydown', onDocumentKeydown)

  cloudOptions(props.api).then(list => { stores.value = list }).catch(() => { storageError.value = '无法读取 MP 存储列表' })
  let saved = ''
  try { saved = sessionStorage.getItem('vn.lastDirectory') || '' } catch {}
  await loadDirectory(saved)
  if (saved && browseError.value) await loadDirectory()
})

/* ----------------------------- preview / modal ----------------------------- */
const modalOpen = ref(false)
const inspecting = ref(false)
const recordedDiffs = ref(new Map())
function inspectRecords(items) {
  recordedDiffs.value = new Map(items.filter(r => r.diff).map(r => [r.path, r.diff]))
  if (items[0]?.storage) {
    const files = items.filter(r => !r.folder)
    if (files.length) return previewCloud(files.map(r => r.path), files)
    return
  }
  const paths = items.map(r => r.path)
  inspecting.value = true
  beginPreview(() => client.value.post('preview_selected', { paths, exact: true }),
    '只读 · 按当前文件重新检测，共 ' + paths.length + ' 项')
  if (paths.length === 1) dirView.expanded = paths[0]
}
let requestVersion = 0
const dialog = ref(null)
let opener = null
function trapFocus(event) {
  const nodes = [...dialog.value.querySelectorAll('button, input, select, summary, a[href], textarea')]
    .filter(el => !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length)
  const first = nodes[0]
  const last = nodes.at(-1)
  if (!first) return
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}
function showHistory() {
  closeModal()
  if (!modalOpen.value) emit('history')
}
const preview = ref(null)
const previewLoading = ref(false)
const previewError = ref('')
const previewLabel = ref('')
const renamedAny = ref(false)
const renamingPath = ref('')
const batchRenaming = ref(false)
const namingDialog = ref()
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
  episode: 1,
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
  const version = ++requestVersion
  opener = document.activeElement
  modalOpen.value = true
  nextTick(() => dialog.value?.querySelector('.vn-modal-close')?.focus())
  lockBodyScroll()
  previewLoading.value = true
  previewError.value = ''
  preview.value = null
  previewLabel.value = label || ''
  if (fresh) {
    Object.assign(seriesSearch, { query: '', matches: [], busy: false, message: '' })
    excluded.clear()
    batchOpen.value = false
    result.value = ''
    renamedAny.value = false
    clearCandidateStates()
  }
  resetDirView()
  try {
    const data = await requestFactory()
    if (version !== requestVersion) return
    clearEditStates()
    preview.value = data || {}
    syncBatchDefaults()
    if (data && data.job_id && data.state === 'running') {
      currentJobId = data.job_id
      scheduleJobPoll(data.job_id)
    }
  } catch (e) {
    if (version !== requestVersion) return
    previewError.value = errText(e)
    notify('error', '预览失败：' + previewError.value)
  } finally {
    if (version === requestVersion) previewLoading.value = false
  }
}

async function reviseItem(item, options = {}) {
  const body = { path: item.path }
  if (folderItems.value.length && !renamedAny.value) body.parent_job_id = preview.value.job_id
  if (options.candidate) body.candidate = { ...options.candidate }
  if (Object.prototype.hasOwnProperty.call(options, 'overrides')) {
    body.overrides = { ...options.overrides }
  }
  if (options.reset_correction) body.reset_correction = true
  // Preserve sibling edits and selections during a single correction.
  correcting.value = true
  try {
    const data = await client.value.post('preview', body)
    const revised = data?.items?.find(x => x.path === item.path)
    if (!revised) throw new Error(data?.error || '未返回该文件的识别结果')
    const index = mediaItems.value.indexOf(item)
    if (index < 0) return
    if (!hasMultipleActions.value) {
      preview.value = data
      syncBatchDefaults()
    } else {
      mediaItems.value.splice(index, 1, revised)
    }
    if (mediaItems.value.length === 1 && folderItems.value.length) {
      batchJobId = ''
      syncBatchDefaults()
    }
    result.value = '已更新识别结果。'
    delete editState[item.path]
    delete candState[item.path]
    for (const folder of folderItems.value) {
      if (folder._renamed || !item.path.startsWith(folder.path + '/')) continue
      const updated = data.folders?.find(x => x.path === folder.path)
      if (!updated) {
        excluded.add(folder.path)
        result.value = '文件夹需重新预览，本次已取消勾选。'
        continue
      }
      Object.assign(folder, updated)
      delete folder._renameError
      result.value = folder._manual_name !== undefined
        ? '已保留手填的文件夹名。点「恢复自动」可使用新的识别结果。'
        : '已同步更新文件夹预览。'
    }
  } catch (error) {
    result.value = errText(error)
  } finally {
    correcting.value = false
  }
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
const primaryPreviewRecognition = computed(() => {
  const p = preview.value || {}
  const folder = (p.folders || [])[0]
  if (folder && folder.recognized) return folder.recognized
  if (p.directory_recognition) return p.directory_recognition
  const first = (p.items || [])[0]
  return (first && first.recognized) || null
})
// A wrong media type must never hide the user's way to correct it.
const showBatchPanel = computed(() => !inspecting.value && !renamedAny.value && preview.value?.state === 'done' &&
  !!preview.value.job_id && mediaItems.value.length > 0)
const seriesSearch = reactive({ query: '', matches: [], busy: false, message: '' })
function clearSeriesOptions() {
  batch.options = null
  batch.optionsError = ''
  batch.episodeGroupId = ''
  batch.groupSeason = null
  onBatchInput()
}
async function findSeries() {
  const query = seriesSearch.query.trim()
  if (!query || seriesSearch.busy) return
  const version = requestVersion
  seriesSearch.busy = true
  seriesSearch.message = ''
  seriesSearch.matches = []
  try {
    const data = await client.value.post('candidates', { query, tv_only: true })
    if (version !== requestVersion) return
    seriesSearch.matches = (data.candidates || []).filter(c => c.type === '电视剧' && c.tmdb_id)
    if (!seriesSearch.matches.length) seriesSearch.message = '没有找到电视剧，请换个片名或直接填写 TMDB ID。'
  } catch (error) {
    if (version === requestVersion) seriesSearch.message = errText(error)
  } finally {
    if (version === requestVersion) seriesSearch.busy = false
  }
}
function selectSeries(candidate) {
  clearSeriesOptions()
  seriesSearch.matches = []
  seriesSearch.query = candidate.title
  batch.tmdbId = String(candidate.tmdb_id)
  loadTvOptions({ selectDefaultSeason: true })
}
const batchConflictText = computed(() => {
  const analysis = batchAnalysis.value
  if (!analysis || !analysis.group_conflict) return ''
  const seasons = Array.isArray(analysis.seasons) ? analysis.seasons : []
  if (seasons.length > 1) {
    const parts = seasons.map((s) => {
      const groups = Array.isArray(s.release_groups) ? s.release_groups.filter(Boolean) : []
      return `第${s.season}季 ${groups.join('/') || '无制作组'}`
    })
    return '制作组不一致：' + parts.join('；')
  }
  const groups = Array.isArray(analysis.release_groups) ? analysis.release_groups : []
  return groups.length ? '制作组不一致：' + groups.join(' / ') : (analysis.message || '制作组不一致')
})

function fillBatchSharedFromItem(item) {
  const prov = (item && item.provenance) || {}
  batch.shared.edition = prov.edition || ''
  batch.shared.web_source = prov.web_source || ''
  batch.shared.resource_type = prov.resource_type || ''
  batch.shared.remux = !!prov.remux
  batch.shared.release_group = prov.release_group || ''
}

function syncBatchDefaults() {
  if (inspecting.value) return
  const p = preview.value
  if (
    !p ||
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
  batch.episode = rec.type === '电视剧' && rec.episode != null ? rec.episode : 1
  batch.tmdbId = rec.type === '电视剧' && rec.tmdb_id ? String(rec.tmdb_id) : ''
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
  const version = requestVersion
  batch.loadingOptions = true
  batch.optionsError = ''
  batch.error = ''
  try {
    const body = { tmdb_id: id }
    if (batch.episodeGroupId) body.episode_group_id = batch.episodeGroupId
    const data = await client.value.post('tv_options', body)
    if (version !== requestVersion) return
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
    if (version !== requestVersion) return
    batch.optionsError = errText(e)
    batch.error = batch.optionsError
  } finally {
    if (version === requestVersion) batch.loadingOptions = false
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
    !Number.isInteger(Number(batch.season)) ||
    Number(batch.season) < 0
  ) {
    batch.error = '请选择或填写非负整数目标季号'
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
    const requestedSeason = Number(batch.season)
    await loadTvOptions()
    if (preview.value !== p || batch.optionsError) return
    if (Number(batch.season) !== requestedSeason) {
      batch.error = '该作品没有指定的季，请重新选择目标季。'
      return
    }
  }
  const episode = mediaItems.value.length === 1 && !batch.episodeGroupId ? Number(batch.episode) : null
  if (episode !== null && (!Number.isInteger(episode) || episode < 1)) {
    batch.error = '目标集号必须为正整数'
    return
  }
  const seasonInfo = batch.options?.seasons?.find(s => Number(s.season_number) === Number(batch.season))
  if (episode && seasonInfo?.episode_count > 0 && episode > seasonInfo.episode_count) {
    batch.error = '目标集号超过该季集数，请核对。'
    return
  }
  batch.busy = true
  batch.error = ''
  try {
    const data = await client.value.post('batch_apply', {
      job_id: p.job_id,
      episode,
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
    clearCandidateStates()
    clearEditStates()
    for (const folder of data.folders || []) {
      const old = folderItems.value.find(f => f.path === folder.path)
      if (old?._manual_name !== undefined) folder._manual_name = old._manual_name
    }
    preview.value = data || {}
    onDirSearch()
    batchOpen.value = false
    result.value = '已更新预览，文件尚未改名。'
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
  notify('info', '已取消；请缩小选择范围后分批规范。')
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

function closeModal() {
  if (batchRenaming.value || batch.busy || renamingPath.value || correcting.value) return
  stopJobPolling()
  unlockBodyScroll()
  requestVersion++
  modalOpen.value = false
  inspecting.value = false
  cloudPreview.value = false
  recordedDiffs.value.clear()
  nextTick(() => opener?.focus?.({ preventScroll: true }))
  preview.value = null
  previewError.value = ''
  if (renamedAny.value) {
    clearSelection()
    renamedAny.value = false
    if (currentPath.value) loadDirectory(currentPath.value)
  }
}

const isJobRunning = computed(() => !!(preview.value && preview.value.state === 'running'))
const mediaItems = computed(() => {
  const p = preview.value || {}
  return Array.isArray(p.items) ? p.items : []
})
const folderItems = computed(() => {
  const p = preview.value || {}
  return Array.isArray(p.folders) ? p.folders : []
})
const actionItems = computed(() => [...mediaItems.value, ...folderItems.value])
// 列表搜索/筛选只在确实有多个媒体项时出现；单电影目录不显示分页和筛选。
const isMultiMode = computed(() => mediaItems.value.length > 1 || folderItems.value.length > 1)
const hasMultipleActions = computed(() => actionItems.value.length > 1)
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
    if (dirView.status === 'exceptions' && !difference(it) && !isDetailOpen(it)) return false
    if (dirView.status === 'issues' && !isIssue(it)) return false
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
const comparison = computed(() => compareEpisodes(mediaItems.value, effectiveNewName))
const difference = item => {
  if (inspecting.value && mediaItems.value.length === 1 && item.old_name === effectiveNewName(item)) {
    return recordedDiffs.value.get(item.path)
  }
  return comparison.value.exceptions.get(item)
}
const excluded = reactive(new Set())
const batchOpen = ref(false)
const correcting = ref(false)
const result = ref('')
const filtering = computed(() => !!dirView.query.trim() || dirView.status !== 'all')
const eligible = item => canRenameNow(item) && !item.needs_review
// Keep the editor mounted when a correction removes the last difference,
// but never submit that row as an exception.
const selectable = item => eligible(item) && (dirView.status !== 'exceptions' || !!difference(item))
const selectableFiles = computed(() => filteredItems.value.filter(selectable))
const chosen = item => eligible(item) && !excluded.has(item.path)
const chosenFiles = computed(() => selectableFiles.value.filter(chosen))
const chosenFolders = computed(() => filtering.value ? [] : folderItems.value.filter(chosen))
const readyItems = computed(() => [
  ...chosenFiles.value,
  ...chosenFolders.value.slice().sort((a,b) => b.path.length - a.path.length),
])
function choose(item, checked) {
  if (checked) excluded.delete(item.path)
  else excluded.add(item.path)
}
const issues = computed(() => mediaItems.value.filter(isIssue))
function isIssue(item) {
  return !item._renamed && (item.needs_review || item._renameError || ['error','unrecognized'].includes(item.status))
}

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
function submitted() {
  clearSelection()
  if (modalOpen.value) closeModal()
  emit('changed')
  emit('history')
}
const submitting = ref(false)
const cloudPreview = ref(false)
const probeCloud = ref(true)
const forceProbe = ref(false)
const cloudProgress = reactive({ done:0, total:0, stop:false })
const measured = item => !!item.probe?.ok && !item.probe._from_filename
const authNotice = computed(() => cloudPreview.value && cloudAuthNotice(mediaItems.value))
const cloudSummary = computed(() => {
  const items = mediaItems.value
  const cached = items.filter(item => item.cloud_status === '缓存').length
  const total = items.filter(measured).length
  const extras = items.filter(item => item.extra).length
  return '实测 ' + (total - cached) + ' · 缓存 ' + cached + ' · 名称推断 ' + (items.length - total - extras) + (extras ? ' · 附加内容 ' + extras : '') + ' · 只读'
})
function previewCloud(paths, records = null) {
  const store = records?.[0]?.storage || storage.value
  if (!store || !paths.length || modalOpen.value) return
  inspecting.value = true
  cloudPreview.value = true
  Object.assign(cloudProgress, { done:0, total:paths.length, stop:false })
  beginPreview(async () => {
    const version = requestVersion
    const items = []
    const lookup = new Map((records || entries.value).map(entry => [entry.path, entry]))
    const useProbe = probeCloud.value
    const force = useProbe && forceProbe.value
    forceProbe.value = false
    for (const path of paths) {
      if (version !== requestVersion || cloudProgress.stop) break
      previewLabel.value = '115 · 正在识别 ' + (items.length + 1) + ' / ' + paths.length
      const input = useProbe && probeInput(store, lookup.get(path), force)
      let item
      if (input) {
        try {
          item = await client.value.post('cloud_probe', input)
        } catch {
          if (version !== requestVersion) break
        }
      }
      if (!item) {
        try {
          item = await client.value.post('cloud_preview', cloudInput(path))
          if (useProbe && !item.extra) item.warnings.unshift('探测不可用，仅按名称推断。请检查 MP 存储权限和目录信息。')
        } catch (e) {
          if (!items.length) throw e
          if (version === requestVersion) previewError.value = '请求中断，仅显示已完成的预览。'
          break
        }
      }
      if (version !== requestVersion) break
      items.push({ ...item, path })
      cloudProgress.done = items.length
    }
    if (version === requestVersion) previewLabel.value = '115 · 只读 · ' + items.length + ' 项'
    return { items, state:'done', mode:paths.length === 1 ? 'file' : 'selection' }
  }, '115 · 只读')
  if (paths.length === 1) dirView.expanded = paths[0]
}
const cloudConfirm = ref()
const cloudRequest = ref(null)
const cloudHasFolder = computed(() => entries.value.some(e => e.type === 'dir' && selected.value.includes(e.path)))
async function submitDirect(paths) {
  if (cloud.value) {
    try {
      const list = [...entries.value]
      if (paths[0] === currentPath.value)
        list.push({ type:'dir', path:paths[0], fileid:cloudIds.get(paths[0]) })
      cloudRequest.value = cloudSelection(storage.value, list, [...paths])
      cloudConfirm.value.showModal()
    } catch (e) { notify('error', errText(e)) }
    return
  }
  return sendDirect('task', {mode:'direct', paths:[...paths]})
}
async function sendDirect(endpoint, body) {
  const paths = body.items || body.paths
  if (submitting.value || !paths.length) return
  const version = browseVersion
  submitting.value = true
  try {
    const result = await client.value.post(endpoint, body)
    clearSelection()
    const notice = submissionNotice(result, body.storage)
    notify(notice.kind, notice.text, true)
    if (result.total) emit('changed')
  } catch (e) {
    if (body.storage && e?.code === 'stale_selection' && version === browseVersion && storage.value === body.storage) {
      clearSelection()
      const target = paths.some(r => r.path === currentPath.value) ? parentPath.value : currentPath.value
      await loadDirectory(target || '/')
      if (!browseError.value) notify('info', '所选项目已变化，已刷新列表。本次未提交，原任务记录不受影响。')
      return
    }
    notify('error', errText(e))
  } finally {
    submitting.value = false
  }
}
function previewOptions(body) {
  beginPreview(() => client.value.post('preview_selected', body), '重新识别 · ' + body.paths.length + ' 项', true)
}
async function enqueue(items) {
  if (!items.length || batchRenaming.value || isJobRunning.value) return
  batchRenaming.value = true
  result.value = ''
  try {
    await client.value.post('task', { mode:'preview', items:items.map(item => ({
      path:item.path, preview_token:item.preview_token, new_name:effectiveNewName(item)
    })) })
  } catch (e) {
    result.value = errText(e)
    return
  } finally {
    batchRenaming.value = false
  }
  submitted()
}

/* ----------------------------- cleanup ----------------------------- */
defineExpose({
  inspectRecords,
  refresh: () => {
    if (currentPath.value) return loadDirectory(currentPath.value)
  },
  openRecord: (payload) => {
    if (payload.directory) return switchStorage(payload.storage || '', payload.directory)
    if (payload.items) return namingDialog.value.open(payload.items, payload.includeSeasons)

  },
})

onBeforeUnmount(() => {
  requestVersion++
  document.removeEventListener('keydown', onDocumentKeydown)

  stopJobPolling()
  unlockBodyScroll()
  if (flashTimer) clearTimeout(flashTimer)
})
</script>

<template>
  <div class="vn-rename">
    <dialog ref="cloudConfirm" class="vn-cloud-confirm" aria-label="115 后台命名">
      <template v-if="cloudRequest">
        <h3>在 115 网盘执行后台命名？</h3>
        <strong>{{ cloudRequest.items.length === 1 ? cloudRequest.items[0].path : '已选 ' + cloudRequest.items.length + ' 项' }}</strong>
        <p v-if="cloudRequest.items.some(r => r.folder)">将递归处理所选目录中的视频，并命名分季目录和所选目录。</p>
        <p>已在队列中的项目会自动跳过。电影附加视频按插件设置归类或保留原位，样片跳过。同名目标不会覆盖，任务记录可恢复原名和位置。</p>
        <div><button class="vn-btn" @click="cloudConfirm.close()">取消</button>
          <button class="vn-btn vn-btn-primary" :disabled="submitting" @click="cloudConfirm.close(); sendDirect('cloud_task', cloudRequest)">加入队列</button></div>
      </template>
    </dialog>
    <NamingDialog ref="namingDialog" :client="client" @preview="previewOptions" @submitted="submitted" @dismiss="emit('history')" />
    <div v-if="flash" class="vn-flash" :class="'vn-flash-' + flash.kind" role="status">
      <span>{{ flash.text }}</span>
      <button v-if="flash.showTask" type="button" class="vn-fm-text-btn" @click="showHistory">查看任务</button>
      <button type="button" class="vn-flash-close" aria-label="关闭提示" @click="flash = null">×</button>
    </div>

    <section class="vn-file-manager" :class="{ 'vn-is-cloud':cloud }">
      <div class="vn-fm-browser-toolbar">
        <nav class="vn-fm-crumbs" aria-label="当前目录">
          <label class="vn-fm-storage">
            <v-icon :icon="cloud ? 'mdi-cloud-outline' : 'mdi-folder-outline'" size="20" />
            <select aria-label="选择存储" :value="storage" :disabled="browsing" @change="switchStorage($event.target.value)">
              <option value="">本地</option>
              <option v-for="store in stores" :key="store.id" :value="store.id">{{ store.name }}</option>
              <option v-if="!stores.length" disabled>{{ storageError || '未发现 115 存储' }}</option>
            </select>
          </label>
          <button v-if="!cloud" type="button" class="vn-fm-icon-btn" title="输入本地路径" aria-label="输入本地路径" @click="togglePathEditing">
            <v-icon icon="mdi-pencil-outline" size="18" />
          </button>
          <button v-else class="vn-fm-text-btn" :disabled="browsing" @click="loadDirectory('/')">根目录</button>
          <template v-if="!pathEditing">
            <template v-for="(crumb, ci) in breadcrumbs.slice(1)" :key="crumb.path">
              <v-icon icon="mdi-chevron-right" size="18" class="vn-fm-chevron" />
              <button
                type="button"
                class="vn-fm-crumb"
                :class="{ 'is-current': ci === breadcrumbs.length - 2 }"
                :title="crumb.path"
                @click="loadDirectory(crumb.path)"
              >{{ crumb.label }}</button>
            </template>
          </template>
          <div v-else class="vn-fm-path-edit">
            <input
              v-model="jumpPath"
              class="vn-input vn-mono vn-fm-path-input"
              type="text"
              aria-label="前往路径"
              placeholder="输入绝对路径，例如 /mnt/user/media"
              spellcheck="false"
              @keyup.enter="submitJump"
            />
            <button type="button" class="vn-fm-text-btn is-primary" :disabled="browsing" @click="submitJump">前往</button>
            <button type="button" class="vn-fm-text-btn" @click="cancelPathEditing">取消</button>
          </div>
        </nav>
        <button
          v-if="parentPath"
          type="button"
          class="vn-fm-icon-btn vn-fm-up-btn"
          :disabled="browsing"
          title="上一级目录"
          aria-label="上一级目录"
          @click="goParent"
        ><v-icon icon="mdi-arrow-up-bold-outline" size="24" /></button>
      </div>

      <div class="vn-fm-toolbar">
        <template v-if="cloud">
          <label class="vn-small" title="只在预览时分段读取视频。关闭后仅按名称推算。">
            <input type="checkbox" v-model="probeCloud" @change="forceProbe = false" /> 预览时探测视频规格
          </label>
          <label v-if="probeCloud" class="vn-small" title="下一次预览会跳过缓存，重新分段读取视频。成功后更新缓存。">
            <input type="checkbox" v-model="forceProbe" /> 下次预览强制重新探测
          </label>
        </template>
        <button v-else type="button" class="vn-fm-outline-btn vn-fm-tree-btn" :aria-pressed="showTree" aria-label="目录树" @click="toggleTree">
          <v-icon icon="mdi-file-tree-outline" size="18" />
          <span>目录树</span>
        </button>
        <label class="vn-fm-search">
          <v-icon icon="mdi-magnify" size="18" class="vn-fm-search-icon" />
          <input
            v-model="search"
            class="vn-fm-search-input"
            type="search"
            placeholder="筛选当前目录（支持 * ? 通配符）"
            aria-label="筛选当前目录（支持 * ? 通配符）"
            @input="onSearchInput"
          />
        </label>
        <button
          type="button"
          class="vn-fm-outline-btn vn-fm-case-btn"
          :class="{ 'is-active': ignoreCase }"
          :aria-pressed="ignoreCase"
          :aria-label="ignoreCase ? '忽略大小写' : '区分大小写'"
          title="忽略大小写"
          @click="ignoreCase = !ignoreCase; lastSelectedIndex = -1"
        ><v-icon icon="mdi-format-letter-case" size="20" /></button>
        <button v-if="!selectionCount && (!cloud || cloudIds.has(currentPath))" type="button" class="vn-fm-outline-btn" :disabled="browsing || !currentPath || currentPath === '/' || submitting"
          title="在后台命名当前文件夹、分季目录及其中的媒体文件" @click="submitDirect([currentPath])">命名当前目录</button>
      </div>

      <div v-if="selectionCount" class="vn-fm-selection-bar">
        <button type="button" class="vn-fm-text-btn" @click="clearSelection">取消选择</button>

        <span class="vn-fm-selected-count num">已选 {{ selectionCount }} 项</span>
        <div class="vn-fm-selection-actions">
          <button v-if="cloud && !cloudHasFolder" type="button" class="vn-fm-outline-btn" @click="previewCloud([...selected])">预览所选</button>
          <button type="button" class="vn-fm-outline-btn vn-fm-batch-btn" :disabled="submitting" @click="submitDirect(selected)">
            <v-icon icon="mdi-rename-box" size="18" />
            <span>{{ submitting ? '提交中…' : '直接命名' }}</span>
          </button>
        </div>
      </div>

      <div v-if="browseError" class="vn-error vn-fm-error">{{ browseError }}</div>

      <div class="vn-fm-body">
        <aside v-if="showTree" class="vn-fm-tree" aria-label="目录树">
          <div class="vn-fm-tree-scroll">
            <div class="vn-fm-tree-item vn-fm-tree-root" :class="{ active: currentPath === '/' }" @click="navigateTreeRoot">
              <span class="vn-fm-tree-toggle"></span>
              <span class="vn-fm-tree-folder"><v-icon icon="mdi-home" color="primary" size="20" /><span>本地</span></span>
            </div>
            <template v-for="node in treeItems" :key="node.path">
              <div class="vn-fm-tree-item" :class="{ active: currentPath === node.path }" :style="{ paddingInlineStart: 12 * node.level + 'px' }">
                <button type="button" class="vn-fm-tree-toggle" :aria-label="treeExpanded.has(node.path) ? '收起' : '展开'" @click.stop="toggleTreeNode(node)">
                  <v-icon v-if="treeLoading[node.path]" icon="mdi-loading" size="18" class="vn-fm-spin" />
                  <v-icon v-else :icon="treeExpanded.has(node.path) ? 'mdi-chevron-down' : 'mdi-chevron-right'" size="18" />
                </button>
                <button type="button" class="vn-fm-tree-folder" :title="node.path" @click.stop="loadDirectory(node.path)">
                  <v-icon :icon="treeExpanded.has(node.path) ? 'mdi-folder-open' : 'mdi-folder'" :color="currentPath === node.path ? 'primary' : undefined" size="18" />
                  <span class="vn-fm-tree-name">{{ node.name }}</span>
                </button>
              </div>
            </template>
            <div v-if="treeChildren['/'] && !treeChildren['/'].length && !treeItems.length" class="vn-fm-tree-empty">没有子目录</div>
          </div>
        </aside>

        <div class="vn-fm-list">
          <div class="vn-fm-columns" role="row">
            <div class="vn-list-header">
              <input type="checkbox" class="vn-fm-check" aria-label="全选已显示项目" :checked="allVisibleSelected" :indeterminate="!allVisibleSelected && selectableEntries.some(e => selected.includes(e.path))" :disabled="!selectableEntries.length" @change="toggleSelectAll" />
            <button type="button" class="vn-fm-sort" :class="{ 'is-active': sortKey === 'name' }" :aria-sort="sortKey === 'name' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'" @click="toggleSort('name')">
              <span>文件名</span><v-icon :icon="sortIcon('name')" size="14" class="vn-fm-sort-icon" />
            </button>
            </div>
            <button type="button" class="vn-fm-sort" :class="{ 'is-active': sortKey === 'size' }" :aria-sort="sortKey === 'size' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'" @click="toggleSort('size')">
              <span>大小</span><v-icon :icon="sortIcon('size')" size="14" class="vn-fm-sort-icon" />
            </button>
            <button type="button" class="vn-fm-sort" :class="{ 'is-active': sortKey === 'time' }" :aria-sort="sortKey === 'time' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'" @click="toggleSort('time')">
              <span>修改时间</span><v-icon :icon="sortIcon('time')" size="14" class="vn-fm-sort-icon" />
            </button>
            <span></span>
          </div>

          <div class="vn-fm-list-container" role="list">
            <div v-if="browsing" class="vn-fm-empty">读取目录中…</div>
            <template v-else>
              <div v-if="!entries.length" class="vn-fm-empty">
                <v-icon icon="mdi-folder-open-outline" size="40" />
                <p v-if="browseError">未能读取此目录</p>
                <template v-else-if="cloud && currentPath === '/'">
                  <p>MP 未返回文件或目录</p>
                  <p>如果网盘里有文件，请在「设定 → 储存 & 整理 → 存储」检查该 115 网盘的授权。</p>
                </template>
                <p v-else>此目录为空</p>
              </div>
              <div v-else-if="!displayedEntries.length" class="vn-fm-empty">
                <v-icon icon="mdi-folder-open-outline" size="40" />
                <p>没有匹配“{{ search }}”的项目</p>
              </div>
              <template v-else>
                <div
                  v-for="(entry, idx) in displayedEntries"
                  :key="entry.path"
                  class="vn-fm-row"
                  :class="{ 'is-active': selected.includes(entry.path) }"
                  role="listitem"
                  tabindex="0"
                  @click="handleRowClick(entry, $event)"
                  @keydown.enter.self.prevent="handleRowClick(entry, $event)"
                >
                  <div class="vn-fm-name">
                    <span class="vn-fm-check-wrap" @click.stop>
                      <input
                        v-if="entry.type === 'dir' || entry.is_media"
                        type="checkbox"
                        class="vn-fm-check"
                        :checked="selected.includes(entry.path)"
                        :aria-label="'选择 ' + entry.name"
                        @click.stop="toggleSelect(entry, $event.shiftKey)"

                      />
                    </span>
                    <v-icon
                      class="vn-fm-row-icon"
                      :icon="fileIcon(entry)"
                      :color="entry.type === 'dir' ? 'primary' : undefined"
                      size="24"
                    />
                    <span class="vn-fm-filename" :title="entry.name">{{ entry.name }}</span>
                  </div>
                  <span class="vn-fm-size num">{{ fileSizeText(entry) }}</span>
                  <span class="vn-fm-time num">{{ formatTime(entry.mtime) }}</span>
                  <span class="vn-fm-row-actions" @click.stop>
                    <button v-if="cloud && entry.is_media" type="button" class="vn-fm-menu-btn" @click.stop="previewCloud([entry.path])">预览</button>
                    <button v-if="entry.type === 'dir' || entry.is_media" type="button" class="vn-fm-menu-btn"
                      :disabled="submitting" :aria-label="'直接命名 ' + entry.name" title="提交后台命名"
                      @click.stop="submitDirect([entry.path])">命名</button>

                  </span>
                </div>
              </template>
            </template>
          </div>

          <div v-if="hasMoreEntries && !browsing" class="vn-fm-footer">
            <span class="vn-fm-footer-note num">已显示 {{ displayedEntries.length }} / {{ filteredEntries.length }} 条 · 排序作用于当前目录</span>
            <button type="button" class="vn-fm-text-btn is-primary" @click="loadMoreEntries">加载更多</button>
          </div>
          <p v-else-if="truncated && !browsing" class="vn-fm-footer-note vn-fm-truncated">此目录共有 {{ totalEntries }} 项，只显示前 {{ entries.length }} 项；可进入子目录或筛选。</p>
        </div>
      </div>
    </section>

    <!-- 预览弹窗：移到 body 下，position:fixed 才是相对浏览器窗口而不是被页面滚动/transform 的祖先影响 -->
    <Teleport to=".v-application">
    <div v-if="modalOpen" class="vn-modal-mask" role="presentation" @click.self="closeModal">
      <section ref="dialog" @keydown.tab="trapFocus" class="vn-modal" role="dialog" aria-modal="true" aria-label="规范命名预览">
        <header class="vn-modal-head">
          <div class="vn-modal-title">
            <h3>改名预览</h3>
            <span v-if="previewLabel" class="vn-modal-source vn-mono" :title="previewLabel">{{ previewLabel }}</span>
          </div>
          <button type="button" class="vn-icon-btn vn-modal-close" aria-label="关闭预览" @click="closeModal">✕</button>
        </header>

        <div class="vn-modal-body" :inert="batch.busy || batchRenaming || correcting || !!renamingPath || isJobRunning">
          <div v-if="previewLoading" class="vn-empty">{{ cloudPreview ? probeCloud ? '正在读取视频规格并识别作品…' : '正在根据名称识别作品…' : '正在识别并调用 ffprobe…' }}</div>
          <div v-if="previewError" class="vn-error">{{ previewError }}</div>

          <template v-if="preview">
            <div v-if="isJobRunning" class="vn-jobbar">
              <div v-if="preview.scanning" class="vn-job-head" role="status">正在扫描目录…</div>
              <div v-else class="vn-job-head">
                <span><strong>正在探测</strong> <span class="vn-muted vn-small">{{ preview.processed || 0 }} / {{ preview.total || 0 }} 项</span></span>
                <span class="vn-job-pct">{{ jobPercent }}%</span>
              </div>
              <div v-if="!preview.scanning" class="vn-progress" role="progressbar" :aria-valuenow="jobPercent" aria-valuemin="0" aria-valuemax="100">
                <span :style="{ width: jobPercent + '%' }"></span>
              </div>
            </div>
            <div v-if="preview.state === 'error' && !previewError" class="vn-error">{{ preview.error || '预览任务失败' }}</div>
            <p v-if="authNotice" class="vn-banner vn-banner-warning" role="alert">{{ authNotice }}</p>

            <PreviewHeading v-if="!isJobRunning && mediaItems.length" :items="mediaItems" :fallback="primaryPreviewRecognition">
              <button v-if="showBatchPanel" type="button" class="vn-btn vn-btn-sm" :aria-expanded="batchOpen" @click="batchOpen = !batchOpen">{{ batchOpen ? '收起编辑' : mediaItems.length > 1 ? '整批指定剧集 / TMDB' : '指定剧集 / TMDB' }}</button>
            </PreviewHeading>
            <p v-if="!inspecting && batchConflictText && !batchOpen && !batch.applied" class="vn-batch-warning">{{ batchConflictText }}</p>
            <section v-if="showBatchPanel && batchOpen" class="vn-batch-panel vn-batch-compact" aria-label="批量编辑">

              <div class="vn-cand-search">
                <input v-model="seriesSearch.query" class="vn-input" type="search" aria-label="搜索电视剧" placeholder="输入剧名搜索，或在下方直接填写 TMDB 电视剧 ID" :disabled="seriesSearch.busy || batch.loadingOptions" @keydown.enter.prevent="!$event.isComposing && findSeries()" />
                <button type="button" class="vn-btn vn-btn-sm" :disabled="seriesSearch.busy || !seriesSearch.query.trim() || batch.loadingOptions" @click="findSeries">{{ seriesSearch.busy ? '搜索中…' : '搜索电视剧' }}</button>
              </div>
              <p v-if="seriesSearch.message" role="status">{{ seriesSearch.message }}</p>
              <div v-if="seriesSearch.matches.length" class="vn-series-results">
                <button v-for="match in seriesSearch.matches" :key="match.tmdb_id" type="button" class="vn-btn vn-btn-sm" @click="selectSeries(match)">{{ match.title }} {{ match.year }} · TMDB {{ match.tmdb_id }}</button>
              </div>
              <p v-if="mediaItems.length > 1" class="vn-small">更新整批预览会覆盖单项编辑，包含未勾选文件。默认保留各集原集号。</p>
              <p v-else-if="!folderItems.length" class="vn-small">只处理当前文件。需要同步目录名时，请选择作品文件夹。</p>
              <div class="vn-batch-grid">
                <label v-if="mediaItems.length > 1" class="vn-edit-field vn-batch-baseline">
                  <span>参考剧集</span>
                  <select v-model="batch.baselinePath" class="vn-input" :disabled="batch.busy || batch.loadingOptions" @change="onBaselineChange">
                    <option v-for="(bi, bii) in mediaItems" :key="bi.path || bii" :value="bi.path">#{{ bii + 1 }} {{ bi.old_name }}</option>
                  </select>
                </label>
                <label class="vn-edit-field vn-batch-tmdb-id">
                  <span>TMDB ID</span>
                  <input
                    v-model.trim="batch.tmdbId"
                    class="vn-input"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    :disabled="batch.busy || batch.loadingOptions"
                    @input="clearSeriesOptions"
                    @keydown.enter.prevent="loadTvOptions({ selectDefaultSeason: true })"
                  />
                </label>
                <button
                  type="button"
                  class="vn-btn vn-btn-sm vn-btn-primary vn-batch-load"
                  :disabled="batch.loadingOptions || batch.busy"
                  @click="loadTvOptions({ selectDefaultSeason: true })"
                >{{ batch.loadingOptions ? '加载中…' : '加载' }}</button>
                <label v-if="batch.options" class="vn-edit-field vn-batch-group">
                  <span>剧集组</span>
                  <select
                    v-model="batch.episodeGroupId"
                    class="vn-input"
                    :disabled="batch.loadingOptions || batch.busy"
                    @change="onBatchGroupChange"
                  >
                    <option value="">默认季顺序</option>
                    <option v-for="g in batch.options.episode_groups || []" :key="g.id" :value="g.id">{{ g.name }} · {{ g.episode_count }} 集</option>
                  </select>
                </label>
                <label v-if="batch.options && batch.episodeGroupId && (batch.options.group_seasons || []).length" class="vn-edit-field vn-batch-group-season">
                  <span>组内季</span>
                  <select
                    v-model.number="batch.groupSeason"
                    class="vn-input"
                    :disabled="batch.loadingOptions || batch.busy"
                    @change="onGroupSeasonChange"
                  >
                    <option v-for="gs in batch.options.group_seasons || []" :key="gs.order" :value="gs.order">{{ gs.name || '第' + gs.order + '季' }} · {{ gs.episode_count }} 集</option>
                  </select>
                </label>
                <label v-if="batch.options && !batch.episodeGroupId" class="vn-edit-field vn-batch-season">
                  <span>目标季</span>
                  <select v-model.number="batch.season" class="vn-input" :disabled="batch.loadingOptions || batch.busy" @change="onBatchInput">
                    <option v-for="s in batch.options.seasons || []" :key="s.season_number" :value="s.season_number">第{{ s.season_number }}季{{ s.name ? ' · ' + s.name : '' }} · {{ s.episode_count }} 集</option>
                  </select>
                </label>
                <label v-else class="vn-edit-field vn-batch-season-output">
                  <span>目标季</span>
                  <input v-model.number="batch.season" class="vn-input" type="number" min="0" step="1" :disabled="batch.loadingOptions || batch.busy" @input="onBatchInput" />
                </label>
                <label v-if="mediaItems.length === 1 && !batch.episodeGroupId" class="vn-edit-field vn-batch-season-output">
                  <span>目标集</span>
                  <input v-model.number="batch.episode" class="vn-input" type="number" min="1" step="1" @input="onBatchInput" />
                </label>
              </div>

              <p v-if="batch.options" class="vn-batch-series">
                <strong>{{ batch.options.title }}</strong>
                <span v-if="batch.options.first_air_date"> · {{ String(batch.options.first_air_date).slice(0, 4) }}</span>
                <span> · TMDB {{ batch.options.tmdb_id }}</span>
              </p>
              <p v-if="batch.optionsError" class="vn-banner vn-banner-error">{{ batch.optionsError }}</p>

              <details><summary>高级设置 · 来源与制作组</summary>
              <fieldset class="vn-batch-shared" :disabled="batch.busy || batch.loadingOptions">
                <div class="vn-batch-shared-grid">
                  <label class="vn-edit-field">
                    <span>剪辑版本</span>
                    <input v-model="batch.shared.edition" class="vn-input" type="text" autocomplete="off" @input="onBatchInput" />
                  </label>
                  <label class="vn-edit-field">
                    <span>平台</span>
                    <input v-model="batch.shared.web_source" class="vn-input" type="text" autocomplete="off" @input="onBatchInput" />
                  </label>
                  <label class="vn-edit-field">
                    <span>来源</span>
                    <input v-model="batch.shared.resource_type" class="vn-input" type="text" autocomplete="off" @input="onBatchInput" />
                  </label>
                  <label class="vn-edit-field">
                    <span>制作组</span>
                    <input v-model="batch.shared.release_group" class="vn-input" type="text" autocomplete="off" @input="onBatchInput" />
                  </label>
                  <label class="vn-edit-check">
                    <input v-model="batch.shared.remux" type="checkbox" @change="onBatchInput" />
                    <span>REMUX</span>
                  </label>
                </div>
              </fieldset>
              </details>

              <div class="vn-batch-actions">
                <button
                  type="button"
                  class="vn-btn vn-btn-sm vn-btn-primary"
                  :disabled="batch.busy || batch.loadingOptions || !mediaItems.length"
                  @click="applyBatch(false)"
                >{{ batch.busy ? '处理中…' : mediaItems.length > 1 ? '更新整批预览' : '更新预览' }}</button>
              </div>
              <p v-if="batch.error" class="vn-banner vn-banner-error">{{ batch.error }}</p>
              <p
                v-if="batchAnalysis && batchAnalysis.group_conflict && !batch.showConflict && !(batch.applied && batch.appliedInfo && batch.appliedInfo.confirmed_group_conflict)"
                class="vn-batch-warning"
              >⚠ {{ batchConflictText }}</p>
              <p v-if="batch.applied && previewSummary.review" class="vn-batch-warning">{{ previewSummary.review }} 集需逐集确认</p>
              <div v-if="batch.showConflict" class="vn-batch-conflict">
                <strong>{{ batchConflictText }}</strong>
                <div class="vn-batch-conflict-actions">
                  <button type="button" class="vn-btn vn-btn-sm vn-btn-primary" :disabled="batch.busy" @click="continueBatchUnified">{{ batch.busy ? '处理中…' : '继续统一应用' }}</button>
                  <button type="button" class="vn-btn vn-btn-sm" :disabled="batch.busy" @click="splitBatchInstead">改为分批规范</button>
                </div>
              </div>
            </section>

            <div role="search" v-if="isMultiMode" class="vn-preview-tools">
              <div class="vn-preview-tools-row">
                <input v-model="dirView.query" class="vn-input vn-preview-search" type="search" placeholder="搜索旧名或新名…" aria-label="搜索预览项" @input="onDirSearch" />
              </div>
              <div class="vn-filter-row">
                <button type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'all' }" @click="setDirFilter('all')">全部 {{ dirStatusCounts.all }}</button>
                <button v-if="comparison.samples.length || dirView.status === 'exceptions'" type="button"
                  class="vn-filter-btn vn-exceptions" :class="{ 'vn-has-diff': comparison.exceptions.size }"
                  :aria-pressed="dirView.status === 'exceptions'" @click="setDirFilter(dirView.status === 'exceptions' ? 'all' : 'exceptions')">
                  只看例外 <b>{{ comparison.exceptions.size }}</b>
                </button>
                <button v-if="issues.length || dirView.status === 'issues'" type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'issues' }" @click="setDirFilter('issues')">待处理 {{ issues.length }}</button>
                <button v-if="dirStatusCounts.ready" type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'ready' }" @click="setDirFilter('ready')">{{ cloudPreview ? '建议修改' : '可改名' }} {{ dirStatusCounts.ready }}</button>

                <button v-if="dirStatusCounts.same" type="button" class="vn-filter-btn" :class="{ 'vn-filter-on': dirView.status === 'same' }" @click="setDirFilter('same')">已规范 {{ dirStatusCounts.same }}</button>
                <button v-if="filtering" type="button" class="vn-filter-btn" @click="dirView.query = ''; setDirFilter('all')">清除筛选</button>
              </div>
            </div>
            <p v-if="!inspecting && filtering" class="vn-small">只处理筛选结果中勾选的文件，暂停文件夹改名。</p>

            <div v-if="!isJobRunning && !actionItems.length" class="vn-empty">没有可预览的项目。</div>
            <div v-else-if="!isJobRunning && isMultiMode && !filteredItems.length" class="vn-empty">没有符合当前搜索或筛选条件的项目。</div>

            <details v-if="comparison.samples.length" :open="comparison.samples.length === 1" class="vn-details">
              <summary>{{ comparison.samples.length > 1 ? '分季命名示例（' + comparison.samples.length + ' 组）' : '剧集命名示例' }}</summary>
              <div v-for="(example,i) in comparison.samples" :key="i" class="vn-example vn-names">
                <small v-if="comparison.samples.length > 1">{{ example.season }} · 例外 {{ example.count }}</small>
                <strong><template v-for="(part, index) in example.parts" :key="index">{{ part.prefix }}<span
                  :class="['vn-segment', 'vn-tone-' + (index % 5)]" :title="part.label">{{ part.text }}</span></template></strong>
              </div>
            </details>

            <div v-if="folderItems.length && !filtering" class="vn-folder-list">
              <div
                v-for="(folder, fi) in folderItems"
                :key="folder.path || fi"
                class="vn-folder-card"
                :class="['vn-folder-' + (folder.status || 'error'), { 'vn-item-renamed': folder._renamed }]"
              >
                <div class="vn-folder-main">
                  <input v-if="!inspecting" type="checkbox" class="vn-pick" :aria-label="'同步改名文件夹 ' + folder.old_name" :checked="chosen(folder)" :disabled="!eligible(folder)" @change="choose(folder, $event.target.checked)" />
                  <v-icon icon="mdi-folder-outline" size="20" class="vn-folder-icon" />
                  <span class="vn-names">
                    <small v-if="inspecting">当前　{{ folder.old_name }}</small>
                    <small v-else>文件夹</small>
                    <strong>{{ effectiveNewName(folder) || folder.old_name }}</strong>
                  </span>
                  <span v-if="folder._renamed">已改名</span>
                  <button v-else-if="!inspecting && folder.preview_token" type="button" class="vn-btn vn-btn-sm" :aria-expanded="!!folder._editing" @click="folder._editing = !folder._editing">{{ folder._editing ? '收起' : '编辑' }}</button>
                </div>
                <div v-if="folder._editing" class="vn-original">原文件夹名　{{ folder.old_name }}</div>
                <div v-if="folder._editing && !folder._renamed" class="vn-folder-edit">

                  <label :for="'vn-folder-name-' + fi">文件夹新名</label>
                  <input
                    :id="'vn-folder-name-' + fi"
                    class="vn-input vn-mono vn-folder-input"
                    type="text"
                    spellcheck="false"
                    autocomplete="off"
                    :value="effectiveNewName(folder)"
                    @input="setManualName(folder, $event)"
                  />
                  <button type="button" class="vn-btn vn-btn-sm vn-btn-ghost" @click="resetManualName(folder)">恢复自动</button>
                </div>
                <p v-if="folder.status === 'unrecognized'" class="vn-folder-note">{{ (folder.warnings && folder.warnings[0]) || '未识别到文件夹信息' }}</p>
                <p v-else-if="folder.status === 'collection' && !canRenameNow(folder)" class="vn-folder-note">多部作品合集，默认保留目录名；可手动填写新名。</p>
                <p v-if="folder.error || folder._renameError || manualNameError(folder) && folder._manual_name !== undefined" class="vn-banner vn-banner-error">{{ folder.error || folder._renameError || manualNameError(folder) }}</p>
              </div>
            </div>

            <label v-if="!inspecting && isMultiMode && selectableFiles.length" class="vn-select-results">
              <input type="checkbox" class="vn-pick" :checked="chosenFiles.length === selectableFiles.length" :indeterminate="!!chosenFiles.length && chosenFiles.length < selectableFiles.length" @change="selectableFiles.forEach(it => choose(it, $event.target.checked))" />
              全选{{ filtering ? '匹配的' : '' }}可改名文件（{{ selectableFiles.length }}，含所有页）
            </label>
            <div class="vn-item-list">
              <div v-for="(item, idx) in displayedItems" :key="item.path || idx" class="vn-review-row">
              <input v-if="!inspecting && hasMultipleActions" type="checkbox" class="vn-pick" :aria-label="'改名 ' + item.old_name" :checked="selectable(item) && chosen(item)" :disabled="!selectable(item)" @change="choose(item, $event.target.checked)" />
              <details

                class="vn-item"
                :class="['vn-item-' + (item.status || 'error'), { 'vn-item-renamed': item._renamed, 'vn-dir-item': isMultiMode }]"
                :open="isDetailOpen(item)"
                @toggle="onItemToggle(item, $event)"
              >
                <summary class="vn-item-summary">
                  <span class="vn-names">
                    <small v-if="inspecting && item.old_name !== effectiveNewName(item)">当前　{{ item.old_name }}<br>重新推算</small>
                    <strong v-if="difference(item)"><template v-for="(part, index) in difference(item).parts" :key="index">{{ part.prefix }}<span
                      :class="{ 'vn-changed': part.changed }"
                      :title="part.changed && part.expected ? '示例为 ' + part.expected : part.label">{{ part.text }}</span></template></strong>
                    <strong v-else>{{ effectiveNewName(item) || '未生成新文件名' }}</strong>
                    <span v-if="difference(item)?.missing.length" class="vn-missing">缺少 {{ difference(item).missing.join('、') }}</span>
                    <span v-if="item._renameError || item.error || item.needs_review" class="vn-issue">{{ item._renameError || item.error || item.batch_differences?.[0] || '请核对差异后单独确认' }}</span>
                  </span>
                  <span v-if="item._renamed || itemStatusKey(item) !== 'ready'" class="vn-status-badge" :class="'vn-st-' + itemStatusKey(item)">{{ itemStatusText(item) }}</span>
                  <span v-if="cloudPreview && !item.extra" class="vn-status-badge">{{ measured(item) ? item.cloud_status : '名称推断' }}</span>
                  <span class="vn-open-hint">{{ isDetailOpen(item) ? '收起' : inspecting ? '详情' : isIssue(item) ? '处理' : '编辑' }}</span>

                </summary>

                <div class="vn-original">{{ inspecting ? '当前名称' : '原文件名' }}　{{ item.old_name }}</div>
                <div v-if="!inspecting" class="vn-item-head">
                  <div class="vn-item-actions">
                    <button v-if="!item._renamed" type="button" class="vn-btn vn-btn-sm" @click="toggleCandidates(item)">
                      {{ candState[item.path] && candState[item.path].open ? '收起候选' : '搜索作品' }}
                    </button>
                    <button v-if="!item._renamed" type="button" class="vn-btn vn-btn-sm" @click="toggleCorrection(item)">
                      {{ editState[item.path] && editState[item.path].open ? '收起纠错' : '修改识别' }}
                    </button>
                    <button
                      v-if="item.preview_token && !item._renamed && item.needs_review"
                      type="button"
                      class="vn-btn vn-btn-sm vn-btn-primary"
                      :disabled="!canRenameNow(item) || renamingPath === item.path || isJobRunning || batchRenaming"
                      @click="enqueue([item])"
                    >{{ renamingPath === item.path ? '改名中…' : '已核对，仅改此项' }}</button>
                    <span v-if="item._renamed" class="vn-done-mark">✓ 已改名</span>
                  </div>
                </div>

                <div v-if="candState[item.path] && candState[item.path].open" class="vn-candidates">
                  <div class="vn-cand-head">
                    <strong>搜索 TMDB 候选</strong>
                    <span v-if="candState[item.path].query" class="vn-muted vn-small">查询词：{{ candState[item.path].query }}</span>
                  </div>
                  <div class="vn-cand-search">
                    <input v-model="candState[item.path].query" class="vn-input" type="search" aria-label="搜索作品名称" placeholder="输入片名" @keydown.enter.prevent="!$event.isComposing && searchCandidates(item)" />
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
                      <button type="button" class="vn-btn vn-btn-sm vn-btn-primary" :disabled="previewLoading || isJobRunning || batchRenaming" @click="useCandidate(item, c)">选择此作品</button>
                    </li>
                  </ul>
                </div>
                <div v-if="item.origin_name && item.origin_name !== item.old_name" class="vn-lineage-note">
                  <span class="vn-lineage-tag">最初</span>
                  <span class="vn-mono vn-lineage-name" :title="item.origin_path">{{ item.origin_name }}</span>
                </div>

                <div v-if="!inspecting && item.preview_token && !item._renamed" class="vn-manual-name">
                  <label class="vn-manual-label" :for="'vn-manual-name-' + idx">新文件名</label>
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
                  <a
                    v-if="tmdbUrl(item.recognized)"
                    class="vn-tmdb-link"
                    :href="tmdbUrl(item.recognized)"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="在新标签页打开 TMDB"
                  >TMDB ↗</a>
                  <span v-if="!cloudPreview && item.probe && item.probe.ok === false" class="vn-tag vn-tag-amber">ffprobe 未成功</span>
                  <span v-if="item.batch_applied && (item.batch_source_season !== item.batch_target_season || item.batch_source_episode !== item.batch_target_episode)" class="vn-tag vn-tag-accent">{{ batchMappingLabel(item) }}</span>
                  <span v-if="item.applied_candidate && !item.batch_applied" class="vn-tag vn-tag-accent">TMDB 已修正</span>
                  <span v-if="item.applied_overrides && Object.keys(item.applied_overrides).length && !item.batch_applied" class="vn-tag vn-tag-manual">已手动修正</span>
                </div>

                <div v-if="editState[item.path] && editState[item.path].open" class="vn-correct">
                  <div class="vn-correct-head">
                    <strong>修改识别</strong>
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
                    >{{ editState[item.path].busy ? '处理中…' : '重新识别' }}</button>
                  </div>

                  <div class="vn-correct-rule"><span>或手动编辑识别字段与原文件名信息</span></div>

                  <div class="vn-edit-grid">
                    <label class="vn-edit-field vn-edit-wide">
                      <span>标题</span>
                      <input v-model="editState[item.path].fields.title" class="vn-input" type="text" autocomplete="off" />
                    </label>
                    <label class="vn-edit-field vn-edit-wide">
                      <span>原始标题</span>
                      <input v-model="editState[item.path].fields.original_title" class="vn-input" type="text" autocomplete="off" />
                    </label>
                    <label class="vn-edit-field vn-edit-wide">
                      <span>英文标题</span>
                      <input v-model="editState[item.path].fields.en_title" class="vn-input" type="text" autocomplete="off" />
                    </label>
                    <label class="vn-edit-field">
                      <span>原语种</span>
                      <input v-model="editState[item.path].fields.original_language" class="vn-input" type="text" autocomplete="off" placeholder="zh / en / ja…" />
                    </label>
                    <label class="vn-edit-field">
                      <span>年份</span>
                      <input v-model="editState[item.path].fields.year" class="vn-input" type="text" inputmode="numeric" autocomplete="off" />
                    </label>
                    <label class="vn-edit-field">
                      <span>类型</span>
                      <select v-model="editState[item.path].fields.type" class="vn-input">
                        <option value="电影">电影</option>
                        <option value="电视剧">电视剧</option>
                      </select>
                    </label>
                    <label class="vn-edit-field">
                      <span>季</span>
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
                      <span>集</span>
                      <input
                        v-model="editState[item.path].fields.episode"
                        class="vn-input"
                        type="number"
                        min="0"
                        step="1"
                        :disabled="editState[item.path].fields.type === '电影'"
                      />
                    </label>
                    <div class="vn-edit-section-title">原文件名信息</div>
                    <label class="vn-edit-field">
                      <span>剪辑版本</span>
                      <input v-model="editState[item.path].fields.edition" class="vn-input" type="text" autocomplete="off" placeholder="Director's Cut / Extended / Uncut…" />
                    </label>
                    <label class="vn-edit-field">
                      <span>平台</span>
                      <input v-model="editState[item.path].fields.web_source" class="vn-input" type="text" autocomplete="off" placeholder="NF / DSNP / AMZN / TVB…" />
                    </label>
                    <label class="vn-edit-field">
                      <span>来源</span>
                      <input v-model="editState[item.path].fields.resource_type" class="vn-input" type="text" autocomplete="off" placeholder="WEB-DL / BluRay / BDRip / HDTV…" />
                    </label>
                    <label class="vn-edit-field">
                      <span>发布修订</span>
                      <input v-model="editState[item.path].fields.revision" class="vn-input" type="text" autocomplete="off" placeholder="PROPER / REPACK / RERIP…" />
                    </label>
                    <label class="vn-edit-field vn-edit-wide">
                      <span>制作组</span>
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
                    >{{ editState[item.path].busy ? '重算中…' : '应用并重算' }}</button>
                    <button type="button" class="vn-btn vn-btn-sm" :disabled="editState[item.path].busy" @click="resetEditForm(item)">重置表单</button>
                    <button
                      type="button"
                      class="vn-btn vn-btn-sm vn-btn-ghost"
                      :disabled="editState[item.path].busy || previewLoading || isJobRunning || batchRenaming"
                      title="忽略保存的人工修正，重新按最初文件名自动识别"
                      @click="resetAutoRecognition(item)"
                    >恢复自动</button>
                  </div>
                  <p v-if="editState[item.path].error" class="vn-banner vn-banner-error">{{ editState[item.path].error }}</p>
                  <p class="vn-correct-hint">技术参数由 ffprobe 读取；确认改名后保存修正。</p>
                </div>

                <details class="vn-details" open>
                  <summary>字段明细 <span class="vn-count">{{ item.fields ? item.fields.length : 0 }}</span></summary>
                  <div class="vn-table-scroll">
                    <table v-if="item.fields && item.fields.length" class="vn-field-table vn-field-table-five">
                      <thead>
                        <tr><th>字段</th><th>值</th><th>来源</th><th v-if="!cloudPreview || measured(item)">ffprobe 实测</th><th>原文件名推断</th></tr>
                      </thead>
                      <tbody>
                        <tr v-for="(field, fi) in item.fields" :key="field.key || fi">
                          <td class="vn-field-label">{{ field.label || field.key }}</td>
                          <td class="vn-field-value vn-mono">{{ showValue(field.value) }}<small v-if="field.key === 'audio_codec' && field.value === 'DDP'" class="vn-codec-note">Dolby Digital Plus（EAC3）</small></td>
                          <td><span class="vn-source">{{ field.source || '' }}</span></td>
                          <td v-if="!cloudPreview || measured(item)" class="vn-field-candidate vn-mono">{{ field.probe_value || '' }}</td>
                          <td class="vn-field-candidate vn-mono">{{ field.filename_value || '' }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <p v-if="!item.fields || !item.fields.length" class="vn-muted vn-pad">没有字段明细。</p>
                </details>

                <details v-if="!cloudPreview || measured(item)" class="vn-streams"><summary>音轨与字幕</summary>
                  <template v-if="item.probe && item.probe.ok">
                    <div class="vn-stream-title">音轨 <span class="vn-count">{{ item.probe.audio_count !== undefined && item.probe.audio_count !== null ? item.probe.audio_count : ((item.probe.audio_tracks || []).length) }}</span></div>
                    <ul v-if="item.probe.audio_tracks && item.probe.audio_tracks.length" class="vn-audio-list">
                      <li v-for="(t, ti) in item.probe.audio_tracks" :key="ti">
                        <span class="vn-muted">音轨 {{ ti + 1 }}</span>
                        {{ [t.codec, t.audio_channels, t.language, t.title].filter(Boolean).join(' · ') || '—' }}
                        <span v-if="t.default" class="vn-tag">默认音轨</span>
                        <span v-if="t.selected_for_naming" class="vn-tag vn-tag-accent">命名采用</span>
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
                    <p class="vn-hint">探测方式：{{ cloudPreview ? '115 分段读取 · ffprobe · ' + item.cloud_status : item.probe.source || '—' }}</p>
                  </template>
                  <p v-else class="vn-muted vn-pad">{{ (item.probe && item.probe.error) || 'ffprobe 未运行或没有返回结果。' }}</p>
                </details>
              </details>
              </div>
            </div>

            <nav v-if="isMultiMode && pageCount > 1" class="vn-pager" aria-label="预览分页">
              <button type="button" class="vn-btn vn-btn-sm" :disabled="currentPage <= 1" @click="goDirPage(-1)">上一页</button>
              <span class="vn-pager-info">{{ currentPage }} / {{ pageCount }}</span>
              <button type="button" class="vn-btn vn-btn-sm" :disabled="currentPage >= pageCount" @click="goDirPage(1)">下一页</button>
            </nav>
          </template>
        </div>

        <footer v-if="inspecting" class="vn-modal-foot">
          <template v-if="cloudPreview && previewLoading">
            <span class="vn-summary" role="status">已完成 {{ cloudProgress.done }} / {{ cloudProgress.total }}</span>
            <button v-if="cloudProgress.total > 1" type="button" class="vn-btn" :disabled="cloudProgress.stop"
              @click="cloudProgress.stop = true">{{ cloudProgress.stop ? '正在完成当前项…' : '停止并查看结果' }}</button>
          </template>
          <span v-else class="vn-summary">{{ cloudPreview ? cloudSummary : '预览为实时推算结果，不会修改文件。' }}</span>
          <button type="button" class="vn-btn" @click="closeModal">{{ cloudPreview ? '关闭预览' : '返回记录' }}</button>
        </footer>
        <footer v-else-if="preview && actionItems.length" class="vn-modal-foot">
          <div class="vn-summary" role="status">
            <span v-if="result">{{ result }}</span>
            <strong v-if="!batchRenaming">已选 {{ chosenFiles.length }} 个文件 · {{ chosenFolders.length }} 个文件夹</strong>
          </div>
          <button v-if="renamedAny && !batchRenaming" type="button" class="vn-btn" @click="showHistory">查看记录</button>
          <button type="button" class="vn-btn" :disabled="batchRenaming" @click="closeModal">{{ renamedAny ? '完成' : '取消' }}</button>
          <button
            type="button"
            v-if="!renamedAny || readyItems.length || batchRenaming"
            class="vn-btn vn-btn-primary"
            :disabled="!readyItems.length || batchOpen || correcting || batch.busy || !!renamingPath || isJobRunning || batchRenaming"
            @click="enqueue(readyItems)"
          >{{ batchOpen ? '请先更新预览或收起编辑' : batchRenaming ? '提交中…' : '确认改名（' + readyItems.length + '）' }}</button>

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
.vn-field-table-five { table-layout: fixed }
.vn-field-table-five th { overflow-wrap:anywhere }
.vn-field-table-five th:first-child { width:14% }
.vn-field-table-five th:nth-child(3) { width:13% }
.vn-field-table-five .vn-source { white-space:normal }
.vn-series-results { display:flex; flex-wrap:wrap; gap:6px; max-height:170px; overflow:auto }
.vn-batch-panel summary { font-size:13px; cursor:pointer }
.vn-batch-panel .vn-small { margin:8px 0 }
.vn-codec-note { display:block; font:12px system-ui; opacity:.75 }
@media(max-width: 680px) {
  .vn-field-table-five th,.vn-field-table-five td { padding:4px 2px; font-size:11px }
}
.vn-field-table-five th, .vn-field-table-five td { white-space: normal; }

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

/* --- v0.5：谱系基准 + 修改识别 + 手动新文件名 --- */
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

/* --- v0.7：复刻 MoviePilot FileManager --- */
.vn-file-manager {
  --vn-fm-fg: var(--mp-fg, rgb(var(--v-theme-on-surface, 33, 33, 33)));
  --vn-fm-muted: var(--mp-muted-fg, rgba(var(--v-theme-on-surface, 33, 33, 33), 0.62));
  --vn-fm-primary: rgb(var(--v-theme-primary, 124, 77, 255));
  --vn-fm-divider: var(--mp-list-row-divider, rgba(var(--v-theme-on-surface, 33, 33, 33), 0.1));
  --vn-fm-hover: var(--mp-list-row-hover, rgba(var(--v-theme-on-surface, 33, 33, 33), 0.06));
  --vn-fm-active: var(--app-grouped-list-active-background, rgba(var(--v-theme-primary, 124, 77, 255), 0.14));
  --vn-fm-separator: var(--app-grouped-list-separator-color, rgba(var(--v-theme-on-surface, 33, 33, 33), 0.16));
  --vn-fm-search-bg: var(--app-search-input-background, rgba(var(--v-theme-on-surface, 33, 33, 33), 0.06));
  --vn-fm-search-radius: var(--app-search-input-radius, 22px);
  --vn-fm-control-radius: var(--app-control-radius, 8px);
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  height: calc(100vh - 185px);
  min-height: 480px;
  color: var(--vn-fm-fg);
  font-size: var(--mp-text-body, 14px);
  line-height: 1.5;
  user-select: none;
  -webkit-user-select: none;
  box-sizing: border-box;
}
.vn-file-manager *,
.vn-file-manager *::before,
.vn-file-manager *::after { box-sizing: border-box; }
.vn-file-manager button,
.vn-file-manager input { font-family: inherit; }
.vn-file-manager .num { font-variant-numeric: tabular-nums; }
.vn-file-manager .v-icon { flex: 0 0 auto; }

.vn-fm-browser-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  min-width: 0;
  margin-bottom: 8px;
}
.vn-fm-crumbs {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}
.vn-fm-storage select { appearance:auto; color:inherit; max-width:min(38vw,220px); cursor:pointer }
.vn-fm-storage option { background:rgb(var(--v-theme-surface,255,255,255)); color:inherit }
.vn-fm-storage {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--vn-fm-control-radius);
  background: transparent;
  color: var(--vn-fm-fg);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.vn-fm-storage:hover,
.vn-fm-storage.is-active { background: var(--vn-fm-hover); }
.vn-fm-storage .v-icon:last-child { margin-inline-start: -2px; }
.vn-fm-chevron { flex: 0 0 auto; font-size: 18px; color: var(--vn-fm-muted); margin-inline: -2px; }
.vn-fm-crumb {
  appearance: none;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 220px;
  height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--vn-fm-control-radius);
  background: transparent;
  color: var(--vn-fm-fg);
  font: inherit;
  font-size: 14px;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.vn-fm-crumb:hover { background: var(--vn-fm-hover); }
.vn-fm-crumb.is-current { font-weight: 500; }
.vn-fm-path-edit {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
  padding-inline-start: 4px;
}
.vn-fm-path-input {
  flex: 1 1 auto;
  min-width: 0;
  width: auto;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--vn-fm-divider);
  border-radius: var(--vn-fm-search-radius);
  background: var(--vn-fm-search-bg);
  color: var(--vn-fm-fg);
  font-size: 13px;
  outline: none;
}
.vn-fm-path-input:focus { border-color: var(--vn-fm-primary); box-shadow: inset 0 0 0 1px var(--vn-fm-primary); }
.vn-fm-path-input { user-select: text; -webkit-user-select: text; }
.vn-fm-icon-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--vn-fm-fg);
  cursor: pointer;
  opacity: 0.86;
}
.vn-fm-icon-btn:hover:not(:disabled) { background: var(--vn-fm-hover); opacity: 1; }
.vn-fm-icon-btn:disabled { opacity: 0.32; cursor: not-allowed; }
.vn-fm-up-btn { margin-inline-start: auto; }
.vn-fm-text-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--vn-fm-control-radius);
  background: transparent;
  color: var(--vn-fm-fg);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.vn-fm-text-btn:hover:not(:disabled) { background: var(--vn-fm-hover); }
.vn-fm-text-btn.is-primary { color: var(--vn-fm-primary); }
.vn-fm-text-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.vn-fm-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  min-width: 0;
  margin-bottom: 8px;
}
.vn-fm-outline-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: 0 0 auto;
  height: 32px;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--vn-fm-separator);
  border-radius: var(--vn-fm-control-radius);
  background: transparent;
  color: var(--vn-fm-fg);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0;
  white-space: nowrap;
  cursor: pointer;
}
.vn-fm-outline-btn .v-icon { flex: 0 0 auto; }
.vn-fm-outline-btn:hover:not(:disabled) { background: var(--vn-fm-hover); }
.vn-fm-outline-btn:disabled { opacity: 0.42; cursor: not-allowed; }
.vn-fm-outline-btn.is-active {
  color: var(--vn-fm-primary);
  border-color: rgba(var(--v-theme-primary, 124, 77, 255), 0.5);
  background: rgba(var(--v-theme-primary, 124, 77, 255), 0.1);
}
.vn-fm-case-btn { width: 38px; min-width: 38px; padding: 0; }
.vn-fm-case-btn.is-active .v-icon { color: var(--vn-fm-primary); }
.vn-fm-search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 240px;
  min-width: 0;
  height: 32px;
  padding: 0 12px;
  border-radius: var(--vn-fm-search-radius);
  background: var(--vn-fm-search-bg);
  color: var(--vn-fm-muted);
}
.vn-fm-search:focus-within { box-shadow: inset 0 0 0 1px var(--vn-fm-primary); }
.vn-fm-search-icon { flex: 0 0 auto; font-size: 18px; opacity: 0.9; }
.vn-fm-search-input {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--vn-fm-fg);
  font-size: 13px;
  user-select: text;
  -webkit-user-select: text;
}
.vn-fm-search-input::placeholder { color: var(--vn-fm-muted); opacity: 0.92; }
.vn-fm-selection-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  min-height: 36px;
  padding: 2px 0 4px;
  border-bottom: 1px solid var(--vn-fm-divider);
  margin-bottom: 2px;
}
.vn-fm-selected-count { font-size: 12px; color: var(--vn-fm-muted); }
.vn-fm-selection-actions { margin-inline-start: auto; display: flex; align-items: center; gap: 6px; }
.vn-fm-batch-btn:not(:disabled) {
  border-color: rgba(var(--v-theme-primary, 124, 77, 255), 0.55);
  color: var(--vn-fm-primary);
}
.vn-fm-error { margin: 4px 0 6px; }

.vn-fm-body {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.vn-fm-tree {
  display: flex;
  flex: 0 0 240px;
  flex-direction: column;
  width: 240px;
  max-width: 45%;
  min-height: 0;
  margin-inline-end: 10px;
  overflow: hidden;
}
.vn-fm-tree-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding-inline-end: 2px;
  scrollbar-gutter: stable;
}
.vn-fm-tree-item {
  display: flex;
  align-items: center;
  min-height: 32px;
  min-width: 100%;
  max-width: 100%;
  border-radius: var(--vn-fm-control-radius);
  cursor: pointer;
  transition: background-color 0.2s ease;
}
.vn-fm-tree-item:hover { background: var(--app-grouped-list-hover-background, var(--vn-fm-hover)); }
.vn-fm-tree-item.active { background: var(--vn-fm-active); }
.vn-fm-tree-root { padding-inline-start: 12px; font-weight: 500; }
.vn-fm-tree-root > .vn-fm-tree-toggle { display: none; }
.vn-fm-tree-toggle {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 24px;
  height: 32px;
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--vn-fm-fg);
  cursor: pointer;
}
.vn-fm-tree-toggle .v-icon { opacity: 0.86; }
.vn-fm-tree-folder {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
  height: 32px;
  padding: 0 12px 0 4px;
  border: 0;
  background: transparent;
  color: var(--vn-fm-fg);
  font: inherit;
  font-size: 13px;
  text-align: left;
  overflow: hidden;
  white-space: nowrap;
  cursor: pointer;
}
.vn-fm-tree-folder .v-icon { flex: 0 0 auto; margin-inline-end: 4px; }
.vn-fm-tree-root .vn-fm-tree-folder { padding-inline-start: 2px; }
.vn-fm-tree-root .vn-fm-tree-folder .v-icon { margin-inline-end: 2px; }
.vn-fm-tree-name { display: inline-block; overflow: hidden; max-width: 150px; text-overflow: ellipsis; white-space: nowrap; }
.vn-fm-tree-empty { padding: 6px 16px; font-size: 12px; color: var(--vn-fm-muted); }

.vn-fm-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.vn-fm-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 6rem 10rem var(--vn-actions, 2.75rem);
  align-items: center;
  gap: 1rem;
  flex: 0 0 2rem;
  min-height: 2rem;
  padding-inline: 1rem 0.5rem;
  border-bottom: 1px solid var(--vn-fm-divider);
  color: var(--vn-fm-muted);
  font-size: var(--mp-text-caption, 12px);
}
.vn-fm-sort {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 500;
  letter-spacing: 0.02em;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.vn-fm-sort:hover,
.vn-fm-sort:focus-visible,
.vn-fm-sort.is-active { color: var(--vn-fm-fg); }
.vn-fm-sort-icon { font-size: 14px; opacity: 0; transition: opacity 0.12s ease; }
.vn-fm-sort.is-active .vn-fm-sort-icon,
.vn-fm-sort:hover .vn-fm-sort-icon,
.vn-fm-sort:focus-visible .vn-fm-sort-icon { opacity: 1; }
.vn-fm-sort:not(.is-active):hover .vn-fm-sort-icon { opacity: 0.45; }
.vn-fm-list-container {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  border-radius: 0;
}
.vn-fm-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 6rem 10rem var(--vn-actions, 2.75rem);
  align-items: center;
  gap: 1rem;
  min-height: 3.625rem;
  padding-inline: 1rem 0.5rem;
  border-bottom: 1px solid var(--vn-fm-divider);
  border-radius: 0;
  cursor: pointer;
}
.vn-fm-row:hover:not(.is-active) { border-radius: 0.75rem; background: var(--vn-fm-hover); }
.vn-fm-row.is-active { border-bottom-color: transparent; border-radius: 0.75rem; background: var(--vn-fm-active); }
.vn-fm-row:focus-visible { outline: 2px solid var(--vn-fm-primary); outline-offset: -2px; border-radius: 0.75rem; }
.vn-fm-name { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
.vn-fm-check-wrap { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 20px; height: 24px; }
.vn-fm-check { width: 16px; height: 16px; accent-color: var(--vn-fm-primary); cursor: pointer; }
.vn-fm-row-icon { flex: 0 0 auto; font-size: 24px; opacity: 0.94; }
.vn-fm-filename {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--mp-text-body, 14px);
}
.vn-fm-size,
.vn-fm-time {
  color: var(--vn-fm-muted);
  font-size: var(--mp-text-body, 14px);
  white-space: nowrap;
}
.vn-is-cloud { --vn-actions: 5.75rem; }
.vn-cloud-confirm { margin:auto; width:min(440px,92vw); padding:22px; border-radius:16px; border:1px solid var(--vn-border); background:rgb(var(--v-theme-surface)); color:inherit; overflow-wrap:anywhere; }
.vn-cloud-confirm::backdrop { background:rgba(0,0,0,.6); }
.vn-cloud-confirm strong { display:block; margin:16px 0; }
.vn-cloud-confirm p { margin:8px 0; font-size:14px; opacity:.82; }
.vn-cloud-confirm div { display:flex; justify-content:flex-end; gap:10px; margin-top:20px; }
.vn-fm-row-actions { display: flex; align-items: center; justify-content: center; }
.vn-fm-menu-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--vn-fm-fg);
  cursor: pointer;
  opacity: 0.86;
}
.vn-fm-menu-btn:hover { background: var(--vn-fm-hover); opacity: 1; }
.vn-fm-empty {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 220px;
  color: var(--vn-fm-muted);
}
.vn-fm-empty .v-icon { opacity: 0.72; }
.vn-fm-empty p { margin: 0; font-size: 14px; }
.vn-fm-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: 0 0 auto;
  padding: 0.5rem;
  color: var(--vn-fm-muted);
  font-size: 12px;
}
.vn-fm-footer-note { color: var(--vn-fm-muted); font-size: var(--mp-text-caption, 12px); }
.vn-fm-truncated { display: block; margin: 0; padding: 8px; }

.vn-fm-spin { animation: vn-fm-rotate 1s linear infinite; }
@keyframes vn-fm-rotate {
  to { transform: rotate(360deg); }
}

/* --- v0.8：精简预览与文件夹改名 --- */
.vn-modal { width: min(1280px, max(1040px, 74vw), calc(100vw - 32px)); }
.vn-modal-head { padding-bottom: 12px; }
.vn-modal-body { padding-top: 10px; }
.vn-modal-title h3 { margin: 0; }
.vn-folder-list { display: flex; flex-direction: column; gap: 6px; margin-bottom: 8px; }
.vn-folder-card {
  padding: 10px 12px;
  border: 1px solid var(--vn-line);
  border-left: 3px solid rgba(124, 77, 255, 0.78);
  border-radius: 10px;
  background: rgba(124, 77, 255, 0.065);
}
.vn-folder-card.vn-folder-same { border-left-color: rgba(127, 127, 127, 0.5); background: transparent; }
.vn-folder-card.vn-folder-collection { border-left-color: var(--vn-warn); background: rgba(178, 106, 0, 0.06); }
.vn-folder-card.vn-folder-unrecognized { border-left-color: var(--vn-warn); background: rgba(178, 106, 0, 0.07); }
.vn-folder-card.vn-folder-error { border-left-color: var(--vn-red); background: rgba(198, 40, 40, 0.06); }
.vn-folder-main { display: flex; align-items: center; gap: 8px; min-width: 0; }
.vn-folder-icon { flex: 0 0 auto; color: var(--vn-accent); }
.vn-folder-old, .vn-folder-new {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
}
.vn-folder-old { opacity: 0.62; }
.vn-folder-new { font-weight: 600; }
.vn-folder-main .vn-btn { flex: 0 0 auto; height: 30px; padding: 5px 11px; font-size: 12px; }
.vn-folder-edit { display: flex; align-items: center; gap: 8px; min-width: 0; margin-top: 8px; }
.vn-folder-edit label { flex: 0 0 auto; font-size: 12px; opacity: 0.62; white-space: nowrap; }
.vn-folder-input { flex: 1 1 auto; min-width: 0; height: 34px; padding: 0 10px; font-size: 12.5px; }
.vn-folder-edit .vn-btn { flex: 0 0 auto; height: 30px; padding: 5px 9px; font-size: 12px; }
.vn-folder-note { margin: 6px 0 0; color: var(--vn-warn); font-size: 12px; }
.vn-folder-card .vn-banner { margin: 6px 0 0; }

.vn-batch-compact {
  margin: 0 0 10px;
  padding: 12px 14px;
  border: 1px solid rgba(124, 77, 255, 0.32);
  border-radius: 12px;
  background: rgba(124, 77, 255, 0.07);
  background-image: none;
}
.vn-batch-compact .vn-batch-head { align-items: center; margin-bottom: 8px; }
.vn-batch-compact .vn-batch-head strong { color: var(--vn-accent); font-size: 13px; letter-spacing: 0.01em; }
.vn-batch-grid { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px 10px; }
.vn-batch-grid .vn-edit-field { flex: 1 1 140px; min-width: 110px; }
.vn-batch-grid .vn-edit-field > span { margin-bottom: 0; font-size: 11.5px; opacity: 0.62; }
.vn-batch-grid .vn-input { height: 34px; padding: 0 10px; font-size: 12.5px; }
.vn-batch-grid .vn-batch-baseline { flex: 2 1 240px; }
.vn-batch-grid .vn-batch-tmdb-id { flex: 0 1 150px; }
.vn-batch-grid .vn-batch-load { flex: 0 0 auto; height: 34px; padding: 0 14px; }
.vn-batch-grid .vn-batch-group { flex: 1.5 1 210px; }
.vn-batch-grid .vn-batch-group-season { flex: 1.2 1 190px; }
.vn-batch-grid .vn-batch-season { flex: 1 1 170px; }
.vn-batch-grid .vn-batch-season-output { flex: 0 1 110px; }
.vn-batch-compact .vn-batch-series { margin: 6px 0 0; font-size: 12px; opacity: 0.72; }
.vn-batch-compact .vn-batch-series strong { font-size: 12.5px; }
.vn-batch-shared-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
  align-items: end;
  gap: 8px 10px;
  margin-top: 10px;
}
.vn-batch-shared-grid .vn-edit-field > span { margin-bottom: 0; font-size: 11.5px; opacity: 0.62; }
.vn-batch-shared-grid .vn-input { height: 34px; padding: 0 10px; font-size: 12.5px; }
.vn-batch-shared-grid .vn-edit-check { height: 34px; white-space: nowrap; }
.vn-batch-compact .vn-batch-actions { margin-top: 10px; padding-top: 0; border-top: 0; }
.vn-batch-compact .vn-batch-actions .vn-btn { height: 32px; padding: 0 15px; }
.vn-batch-compact .vn-batch-warning { margin: 8px 0 0; padding: 6px 9px; font-size: 12px; }
.vn-batch-compact .vn-batch-conflict { margin-top: 8px; padding: 8px 10px; }
.vn-batch-compact .vn-batch-conflict strong { display: block; margin-bottom: 6px; font-size: 12px; }
.vn-batch-compact .vn-batch-conflict-actions { gap: 6px; }

.vn-preview-tools { margin: 0 0 8px; padding: 8px 10px; border-radius: 10px; }
.vn-preview-tools-row { gap: 8px; }
.vn-preview-search { flex: 1 1 auto; min-width: 0; height: 32px; padding: 0 11px; font-size: 12.5px; }
.vn-preview-tools .vn-filter-row { margin-top: 7px; gap: 5px; }
.vn-preview-tools .vn-filter-btn { padding: 3px 9px; font-size: 12px; }
.vn-item { padding: 11px 14px; }
.vn-item-head { justify-content: flex-end; margin-bottom: 6px; }
.vn-item-actions { gap: 6px; }
.vn-item-actions .vn-btn { height: 30px; padding: 5px 11px; font-size: 12px; }
.vn-manual-name { margin: 4px 0 8px; }
.vn-manual-label { flex: 0 0 auto; margin: 0; white-space: nowrap; font-size: 12px; opacity: 0.64; }
.vn-manual-row { flex: 1 1 auto; min-width: 0; gap: 6px; }
.vn-manual-input { flex: 1 1 auto; min-width: 0; height: 34px; padding: 0 10px; font-size: 12.5px; }
.vn-manual-row .vn-btn { height: 30px; padding: 5px 9px; font-size: 12px; }
.vn-item .vn-tags { gap: 6px; margin-top: 8px; }
.vn-item .vn-tag { font-size: 11.5px; }
.vn-item .vn-correct-head span { display: none; }
.vn-item .vn-correct-hint { margin-top: 6px; font-size: 11.5px; opacity: 0.6; }
.vn-modal-foot { padding-top: 10px; padding-bottom: 10px; }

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
  .vn-batch-shared-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .vn-file-manager { height: calc(100vh - 160px); }
  .vn-fm-columns,
  .vn-fm-row { grid-template-columns: minmax(0, 1fr) var(--vn-actions, 2.75rem); gap: 0.375rem; padding-inline: 0.5rem; }
  .vn-fm-columns > :nth-child(2),
  .vn-fm-columns > :nth-child(3),
  .vn-fm-size,
  .vn-fm-time { display: none; }
  .vn-fm-row { min-height: 4rem; }
  .vn-fm-filename {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 1.4;
  }
  .vn-fm-tree-btn span,
  .vn-fm-select-btn span { display: none; }
  .vn-fm-tree { flex-basis: 190px; width: 190px; }
}


.vn-list-header, .vn-select-results, .vn-review-row { display:flex; align-items:center; gap:12px }
.vn-list-header { padding-inline-start:2px }
.vn-fm-row .vn-fm-menu-btn { color:var(--vn-fm-primary); border-radius:8px; font-size:14px }
.vn-fm-selection-actions .vn-fm-batch-btn:not(:disabled) { color:white; background:var(--vn-fm-primary) }

.vn-modal .vn-preview-tools { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:0; background:none; border:none; margin-bottom:14px }
.vn-preview-tools .vn-filter-row { margin:0 }
.vn-preview-tools-row { min-width:0 }
.vn-modal .vn-pick { width:17px; height:17px; flex:none; accent-color:var(--vn-accent); cursor:pointer }
.vn-select-results { font-size:13px; padding:10px 0; cursor:pointer }
.vn-modal .vn-item-list { margin:0; gap:0 }
.vn-review-row { border-top:1px solid var(--vn-line); align-items:flex-start }
.vn-review-row > input { margin-top:18px }
.vn-modal .vn-review-row .vn-item { flex:1; min-width:0; padding:14px 0; border:none; background:none; border-radius:0 }
.vn-modal .vn-folder-card { border:0; border-radius:10px; padding:12px; background:var(--vn-soft) }
.vn-names { display:grid; flex:1; min-width:0; gap:4px; line-height:1.55; overflow-wrap:anywhere; white-space:normal; user-select:text }
.vn-names small { opacity:.68; font-size:13px }
.vn-names strong { font-size:14px; font-weight:600 }
.vn-modal .vn-open-hint { color:var(--vn-accent); opacity:1; font-size:13px }
.vn-issue { color:var(--vn-warn); font-size:13px }
.vn-summary { display:grid; gap:3px; flex:1; font-size:13px; overflow-wrap:anywhere }
.vn-summary span { opacity:.78 }
.vn-modal :focus-visible, .vn-file-manager :focus-visible { outline:2px solid rgb(var(--v-theme-primary,124,77,255)); outline-offset:2px }
@media(max-width:640px) {
  .vn-modal-foot { flex-wrap:wrap }
  .vn-summary { flex-basis:100% }
  .vn-modal .vn-item > .vn-item-summary { flex-wrap:wrap }
  .vn-fm-toolbar { flex-wrap:wrap }
  .vn-fm-search { flex-basis:125px }
  .vn-modal .vn-folder-edit { flex-wrap:wrap }
  .vn-modal .vn-folder-input { flex-basis:100% }
  .vn-modal .vn-btn { min-height:38px }
}
.vn-example { margin:12px 0; padding-inline:12px }
.vn-example strong { line-height:2.1 }
.vn-segment, .vn-changed, .vn-missing {
  padding:2px 4px; border-radius:4px; box-decoration-break:clone; -webkit-box-decoration-break:clone;
}
.vn-tone-0 { background:rgba(139,112,244,.21) }
.vn-tone-1 { background:rgba(32,179,190,.2) }
.vn-tone-2 { background:rgba(224,148,59,.19) }
.vn-tone-3 { background:rgba(218,94,161,.19) }
.vn-tone-4 { background:rgba(74,173,109,.21) }
.vn-changed, .vn-missing, .vn-filter-btn.vn-has-diff {
  background:rgba(242,163,24,.21); border:1px solid #d9951a; font-weight:700;
}
.vn-filter-btn.vn-exceptions[aria-pressed=true] { background:#ffc459; color:#382300 }
.vn-filter-btn.vn-exceptions:hover { border-color:currentColor }
.vn-missing { justify-self:start; border-style:dashed; font-size:12px }
.vn-original { font-size:13px; opacity:.76; overflow-wrap:anywhere; margin:6px 0; user-select:text }
.vn-streams summary { cursor:pointer }
.vn-review-row .vn-item-summary .vn-open-hint { margin-inline-start:auto }
@media(max-width:640px) {
  .vn-item-summary .vn-names { flex-basis:65% }
  .vn-example { padding:0 }
}
.vn-fm-selection-bar { flex-wrap:wrap; height:auto }
</style>
