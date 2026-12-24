<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { createClient, errText, formatSize } from '../api.js'

const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
})
const emit = defineEmits(['changed', 'reopen'])
const toast = inject('moviepilot:toast', null)
const client = computed(() => createClient(props.api, props.pluginId))

const records = ref([])
const loading = ref(false)
const error = ref('')
const search = ref('')
const groupBy = ref('operation')
const page = ref(1)
const pageSize = ref(20)
const collapsed = ref(new Set())
const rollingId = ref('')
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

function statusLabel(status) {
  if (status === 'completed') return '已完成'
  if (status === 'undone') return '已撤销'
  return status || '未知状态'
}
function displayTime(ts) {
  if (!ts) return '—'
  return String(ts).replace('T', ' ').slice(0, 19)
}
function avatarChar(record) {
  const title = String((record && record.title) || '').trim()
  if (!title) return '改'
  return Array.from(title)[0]
}

async function loadHistory() {
  loading.value = true
  error.value = ''
  try {
    // 不传 limit：后端返回全部记录（当前不做截断）。
    const data = await client.value.get('history')
    records.value = data && Array.isArray(data.items) ? data.items : []
    const pageCountNow = Math.max(1, Math.ceil(units.value.length / pageSize.value))
    if (page.value > pageCountNow) page.value = pageCountNow
  } catch (e) {
    error.value = errText(e)
    notify('error', '读取改名记录失败：' + error.value)
  } finally {
    loading.value = false
  }
}

const filteredRecords = computed(() => {
  const q = search.value.trim().toLowerCase()
  const list = (records.value || []).filter((r) => {
    if (!q) return true
    return [
      r.title,
      r.year,
      r.original_name,
      r.new_name,
      r.original_path,
      r.new_path,
      r.tmdb_id,
    ].some((v) => String(v || '').toLowerCase().includes(q))
  })
  return list.slice().sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')))
})

// Paginate whole operations so a bulk undo never spans invisible pages.
const units = computed(() => {
  if (groupBy.value !== 'operation') return filteredRecords.value
  const map = new Map()
  for (const record of filteredRecords.value) {
    const key = groupKey(record)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(record)
  }
  return [...map.values()]
})
const pageCount = computed(() => Math.max(1, Math.ceil(units.value.length / pageSize.value)))
const currentPage = computed(() => Math.min(Math.max(1, page.value), pageCount.value))
const pagedRecords = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return units.value.slice(start, start + pageSize.value).flat()
})
const pageStart = computed(() => {
  if (!filteredRecords.value.length) return 0
  return (currentPage.value - 1) * pageSize.value + 1
})
const pageEnd = computed(() => Math.min(currentPage.value * pageSize.value, units.value.length))
const pageButtons = computed(() => {
  const total = pageCount.value
  const cur = currentPage.value
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const set = new Set([1, total, cur - 1, cur, cur + 1])
  return Array.from(set).filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
})

function groupKey(record) {
  if (groupBy.value === 'operation') return record.operation_id || 'legacy:' + record.id
  if (groupBy.value === 'date') {
    const date = String(record.ts || '').slice(0, 10) || '未知日期'
    return `date:${date}`
  }
  if (groupBy.value === 'title') {
    return `title:${record.title || ''}|${record.year || ''}`
  }
  if (groupBy.value === 'status') {
    return `status:${record.status || 'completed'}`
  }
  return 'all'
}
function groupLabel(key, record) {
  if (groupBy.value === 'operation') return displayTime(record.ts)
  if (groupBy.value === 'date') return key.slice(5) || '未知日期'
  if (groupBy.value === 'title') {
    const title = record.title || '未知作品'
    return record.year ? `${title} (${record.year})` : title
  }
  if (groupBy.value === 'status') return statusLabel(record.status)
  return '全部记录'
}
const groupedRecords = computed(() => {
  const groups = []
  const map = new Map()
  for (const record of pagedRecords.value) {
    const key = groupKey(record)
    let group = map.get(key)
    if (!group) {
      group = {
        key: `${groupBy.value}|${key}`,
        label: groupLabel(key, record),
        items: [],
      }
      map.set(key, group)
      groups.push(group)
    }
    group.items.push(record)
  }
  for (const group of groups) {
    group.pending = group.items.filter(r => r.status === 'completed')
    if (groupBy.value !== 'operation') continue
    const titles = [...new Set(group.items.map(r => r.title).filter(Boolean))]
    group.label = (titles.length > 1 ? titles.length + ' 部作品' : titles[0] || group.items[0].new_name) + ' · ' + group.label
  }
  return groups
})

function isCollapsed(group) {
  const folded = groupBy.value === 'operation' && group.items.length > 1 && !search.value
  return folded !== collapsed.value.has(group.key)
}
function toggleGroup(group) {
  const next = new Set(collapsed.value)
  if (next.has(group.key)) next.delete(group.key)
  else next.add(group.key)
  collapsed.value = next
}
function onSearchInput() {
  page.value = 1
}
function onGroupChange() {
  page.value = 1
  collapsed.value = new Set()
}
function onPageSizeChange() {
  page.value = 1
}
function goPage(target) {
  page.value = Math.min(Math.max(1, target), pageCount.value)
}

async function undoOperation(group) {
  if (rollingId.value || search.value || !group.pending.length) return
  const items = [...group.pending].sort((a,b) =>
    Number(b.kind === 'folder') - Number(a.kind === 'folder') || a.new_path.length - b.new_path.length)
  if (!window.confirm('将恢复这批记录中 ' + items.length + ' 项的最初名称（包括此前的改名）。如遇冲突将停止，已恢复的项目会保留。继续吗？')) return
  let done = 0
  try {
    for (const item of items) {
      rollingId.value = item.id
      await client.value.post('rollback', { id: item.id, operation_id: item.operation_id })
      done++
    }
    notify('success', '已恢复 ' + done + ' 项')
  } catch (e) {
    notify('error', '已恢复 ' + done + ' 项，撤销停止：' + errText(e))
  } finally {
    await loadHistory()
    rollingId.value = ''
    if (done) emit('changed')
  }
}

async function rollback(record) {
  if (!record || record.status !== 'completed' || rollingId.value) return
  rollingId.value = record.id
  try {
    await client.value.post('rollback', { id: record.id, operation_id: record.operation_id })
    notify('success', '已撤销：' + (record.new_name || record.new_path || record.id))
    await loadHistory()
    emit('changed')
  } catch (e) {
    notify('error', '撤销失败：' + errText(e))
  } finally {
    rollingId.value = ''
  }
}

function reopenTarget(record) {
  if (!record) return null
  if (record.lineage_id) {
    const latest = records.value.find(
      (item) => item.lineage_id === record.lineage_id && item.status === 'completed',
    )
    if (latest) return latest
  }
  return record.status === 'completed' ? record : null
}
function canReopen(record) {
  const target = reopenTarget(record)
  return !!(target && target.new_path)
}
function reopenRecord(record) {
  const target = reopenTarget(record)
  if (!target || !target.new_path) {
    notify('warning', '这条记录的当前文件路径不可用')
    return
  }
  emit('reopen', { path: target.new_path, record: target })
}

onMounted(async () => {
  await loadHistory()
})
onBeforeUnmount(() => {
  if (flashTimer) clearTimeout(flashTimer)
})
</script>

<template>
  <div class="vn-history">
    <div v-if="flash" class="vn-flash" :class="'vn-flash-' + flash.kind" role="status">
      <span>{{ flash.text }}</span>
      <button type="button" class="vn-flash-close" aria-label="关闭提示" @click="flash = null">×</button>
    </div>

    <div class="vn-history-top">
      <div class="vn-history-counts">
        <span class="vn-history-pill">共 <strong>{{ records.length }}</strong> 条记录<span v-if="records.length"> · {{ pageCount }} 页</span></span>
        <span v-if="search && records.length" class="vn-muted vn-small">筛选后 {{ filteredRecords.length }} 条</span>
      </div>
      <div class="vn-history-tools">
        <label class="vn-history-search">
          <span class="vn-search-icon" aria-hidden="true">⌕</span>
          <input v-model="search" class="vn-input vn-history-search-input" type="search" placeholder="搜索片名、旧文件名或路径…" aria-label="搜索改名记录" @input="onSearchInput" />
        </label>
        <label class="vn-group-select">
          <span>分组</span>
          <select v-model="groupBy" class="vn-input vn-group-select-input" aria-label="记录分组方式" @change="onGroupChange">
            <option value="operation">按操作</option>
            <option value="date">按日期</option>
            <option value="title">按作品</option>
            <option value="status">按状态</option>
            <option value="none">不分组</option>
          </select>
        </label>
        <button type="button" class="vn-icon-btn" :disabled="loading" title="刷新改名记录" aria-label="刷新改名记录" @click="loadHistory">↻</button>
      </div>
    </div>

    <div v-if="error" class="vn-error">
      {{ error }} <button type="button" class="vn-link-btn" @click="loadHistory">重试</button>
    </div>

    <div v-if="loading && !records.length" class="vn-history-empty">读取改名记录中…</div>
    <div v-else-if="!records.length" class="vn-history-empty">
      <strong>还没有改名记录</strong>
      <span>在「文件浏览」里完成一次规范重命名后，修改前后的路径会显示在这里。</span>
    </div>
    <div v-else-if="!filteredRecords.length" class="vn-history-empty">没有匹配“{{ search }}”的改名记录。</div>

    <template v-else>
      <section v-for="group in groupedRecords" :key="group.key" class="vn-group">
        <div class="vn-operation">
        <button type="button" class="vn-group-head" :aria-expanded="!isCollapsed(group)" @click="toggleGroup(group)">
          <span class="vn-group-chev" aria-hidden="true">{{ isCollapsed(group) ? '▸' : '▾' }}</span>
          <span class="vn-group-label">{{ group.label }}</span>
          <span class="vn-group-count">{{ group.items.length }} 条</span>
        </button>
        <button v-if="groupBy === 'operation' && group.items.length > 1 && !search && group.pending.length" type="button" class="vn-btn vn-btn-sm" :disabled="!!rollingId || loading" @click="undoOperation(group)">撤销 {{ group.pending.length }} 项</button>
        <small v-else-if="!group.pending.length">已撤销</small>
        </div>
        <div v-if="!isCollapsed(group)" class="vn-record-list">
          <article v-for="r in group.items" :key="r.id" class="vn-record" :class="{ 'is-undone': r.status === 'undone' }">
            <div class="vn-record-avatar" aria-hidden="true">{{ avatarChar(r) }}</div>
            <div class="vn-record-main">
              <div class="vn-record-title-row">
                <strong class="vn-record-title">{{ r.title || '未知作品' }}</strong>
                <span v-if="r.media_type || r.year" class="vn-record-sub">{{ [r.media_type, r.year].filter(Boolean).join(' / ') }}</span>
                <span class="vn-record-status" :class="r.status === 'completed' ? 'is-done' : 'is-undone'">{{ statusLabel(r.status) }}</span>
              </div>
              <div class="vn-record-timeline">
                <div class="vn-record-path">
                  <span class="vn-rail-dot" aria-hidden="true"></span>
                  <span class="vn-path-label">修改前</span>
                  <span class="vn-path-text vn-mono" :title="r.original_path">{{ r.original_path || r.original_name }}</span>
                </div>
                <div class="vn-record-path">
                  <span class="vn-rail-dot is-new" aria-hidden="true"></span>
                  <span class="vn-path-label">修改后</span>
                  <span class="vn-path-text vn-mono is-new" :title="r.new_path">{{ r.new_path || r.new_name }}</span>
                </div>
              </div>
              <div v-if="r.undone_at" class="vn-record-undone">撤销时间：{{ displayTime(r.undone_at) }}</div>
              <div v-if="r.origin_name && r.origin_name !== r.original_name" class="vn-record-origin">
                最初文件名：<span class="vn-mono" :title="r.origin_path">{{ r.origin_name }}</span>
              </div>
            </div>
            <div class="vn-record-side">
              <span v-if="r.size !== null && r.size !== undefined" class="vn-record-size">{{ formatSize(r.size) }}</span>
              <span class="vn-record-time" :title="r.ts">{{ displayTime(r.ts) }}</span>
              <button v-if="canReopen(r)" type="button" class="vn-btn vn-btn-sm" @click="reopenRecord(r)">重新规范</button>
              <button v-if="r.status === 'completed'" type="button" class="vn-btn vn-btn-sm" :disabled="!!rollingId || loading" @click="rollback(r)">
                {{ rollingId === r.id ? '撤销中…' : '撤销' }}
              </button>
            </div>
          </article>
        </div>
      </section>

      <div class="vn-history-foot">
        <label class="vn-page-size-label">
          每页
          <select v-model.number="pageSize" class="vn-input vn-page-size-input" aria-label="每页记录数" @change="onPageSizeChange">
            <option :value="20">20</option>
            <option :value="50">50</option>
            <option :value="100">100</option>
          </select>
        </label>
        <span class="vn-history-range">{{ pageStart }} - {{ pageEnd }} / {{ units.length }} {{ groupBy === 'operation' ? '批' : '条' }}</span>
        <div class="vn-page-buttons" aria-label="改名记录分页">
          <button type="button" class="vn-page-btn" :disabled="currentPage <= 1" aria-label="上一页" @click="goPage(currentPage - 1)">‹</button>
          <button
            v-for="p in pageButtons"
            :key="p"
            type="button"
            class="vn-page-btn"
            :class="{ 'is-active': p === currentPage }"
            @click="goPage(p)"
          >{{ p }}</button>
          <button type="button" class="vn-page-btn" :disabled="currentPage >= pageCount" aria-label="下一页" @click="goPage(currentPage + 1)">›</button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.vn-history, .vn-history *, .vn-history *::before, .vn-history *::after { box-sizing: border-box; }
.vn-history {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  width: 100%;
}
.vn-history button, .vn-history input, .vn-history select { font-family: inherit; }
.vn-muted { opacity: 0.68; }
.vn-small { font-size: 12px; }
.vn-grow { flex: 1 1 auto; }
.vn-mono { font-family: var(--vn-mono); }

.vn-flash { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 10px 14px; border: 1px solid var(--vn-line); border-radius: 10px; background: var(--vn-soft); font-size: 13px; overflow-wrap: anywhere; }
.vn-flash-success { border-color: rgba(46, 125, 50, 0.4); background: rgba(46, 125, 50, 0.11); }
.vn-flash-error { border-color: rgba(198, 40, 40, 0.4); background: rgba(198, 40, 40, 0.11); }
.vn-flash-warning { border-color: rgba(178, 106, 0, 0.4); background: rgba(178, 106, 0, 0.11); }
.vn-flash-close { flex: 0 0 auto; border: 0; background: none; color: inherit; font-size: 18px; line-height: 1; padding: 0 2px; cursor: pointer; opacity: 0.6; }
.vn-flash-close:hover { opacity: 1; }

.vn-btn { display: inline-flex; align-items: center; justify-content: center; padding: 8px 14px; border: 1px solid rgba(127, 127, 127, 0.42); border-radius: 8px; background: transparent; color: inherit; font: inherit; font-size: 13px; line-height: 1.2; cursor: pointer; white-space: nowrap; }
.vn-btn:hover:not(:disabled) { background: var(--vn-soft); border-color: rgba(127, 127, 127, 0.65); }
.vn-btn:disabled { opacity: 0.48; cursor: not-allowed; }
.vn-btn-sm { padding: 5px 10px; font-size: 12px; }
.vn-icon-btn { appearance: none; border: 0; background: transparent; color: inherit; width: 34px; height: 34px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 19px; line-height: 1; opacity: 0.72; cursor: pointer; }
.vn-icon-btn:hover:not(:disabled) { background: var(--vn-soft); opacity: 1; }
.vn-icon-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.vn-input { min-width: 0; padding: 7px 11px; border: 1px solid rgba(127, 127, 127, 0.4); border-radius: 8px; background: var(--vn-soft); color: inherit; font: inherit; font-size: 12.5px; outline: none; }
.vn-input:focus { border-color: var(--vn-accent); box-shadow: 0 0 0 2px var(--vn-accent-soft); }
.vn-link-btn { appearance: none; border: 0; background: none; color: var(--vn-accent); font: inherit; cursor: pointer; padding: 0 2px; }
.vn-link-btn:hover { text-decoration: underline; }
.vn-error { padding: 8px 11px; border: 1px solid rgba(198, 40, 40, 0.4); border-radius: 8px; background: rgba(198, 40, 40, 0.1); font-size: 12.5px; overflow-wrap: anywhere; }

.vn-history-top { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; }
.vn-history-counts { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.vn-history-pill { display: inline-flex; align-items: center; gap: 3px; padding: 5px 13px; border: 1px solid var(--vn-line); border-radius: 999px; background: var(--vn-soft2); font-size: 12px; opacity: 0.85; }
.vn-history-pill strong { font-weight: 700; }
.vn-history-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.vn-history-search { display: flex; align-items: center; gap: 4px; flex: 1 1 280px; min-width: 210px; }
.vn-history-search .vn-search-icon { opacity: 0.55; font-size: 17px; }
.vn-history-search-input { flex: 1 1 auto; border-radius: 22px; padding: 7px 14px 7px 2px; }
.vn-group-select { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; opacity: 0.9; }
.vn-group-select-input { border-radius: 20px; padding: 5px 9px; font-size: 12px; width: auto; }
.vn-group { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.vn-group-head { appearance: none; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; padding: 2px 4px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; opacity: 0.8; }
.vn-group-head:hover { opacity: 1; }
.vn-group-chev { width: 12px; font-size: 12px; opacity: 0.65; }
.vn-group-label { font-size: 12.5px; font-weight: 700; letter-spacing: 0.01em; }
.vn-group-count { margin-left: 1px; font-size: 11.5px; opacity: 0.55; }
.vn-record-list { display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--vn-line); border-radius: 14px; background: var(--vn-soft2); }
.vn-record { display: flex; align-items: flex-start; gap: 14px; padding: 15px 16px; border-bottom: 1px solid rgba(127, 127, 127, 0.17); min-width: 0; }
.vn-record:last-child { border-bottom: 0; }
.vn-record.is-undone { opacity: 0.68; }
.vn-record-avatar { flex: 0 0 48px; width: 48px; height: 48px; margin-top: 2px; display: flex; align-items: center; justify-content: center; border-radius: 10px; background: linear-gradient(135deg, var(--vn-accent), #4a90d9); color: #fff; font-weight: 800; font-size: 19px; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14); }
.vn-record-main { flex: 1 1 auto; min-width: 0; }
.vn-record-title-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 9px; }
.vn-record-title { font-size: 14px; font-weight: 700; }
.vn-record-sub { font-size: 11.5px; opacity: 0.6; }
.vn-record-status { display: inline-flex; align-items: center; padding: 1px 7px; border: 1px solid transparent; border-radius: 999px; font-size: 11px; font-weight: 600; line-height: 1.6; }
.vn-record-status.is-done { border-color: rgba(46, 125, 50, 0.35); background: rgba(46, 125, 50, 0.13); color: #2e7d32; }
.vn-record-status.is-undone { border-color: var(--vn-line); background: var(--vn-soft); opacity: 0.75; }
.vn-record-timeline { margin-top: 8px; display: flex; flex-direction: column; gap: 6px; }
.vn-record-path { display: flex; align-items: flex-start; gap: 7px; min-width: 0; }
.vn-rail-dot { flex: 0 0 7px; width: 7px; height: 7px; margin-top: 6px; border: 1.5px solid var(--vn-accent); border-radius: 50%; background: transparent; }
.vn-rail-dot.is-new { background: var(--vn-accent); }
.vn-path-label { flex: 0 0 42px; padding-top: 1px; font-size: 11px; opacity: 0.54; }
.vn-path-text { flex: 1 1 auto; min-width: 0; font-size: 11.5px; line-height: 1.55; opacity: 0.72; overflow-wrap: anywhere; }
.vn-path-text.is-new { opacity: 0.95; font-weight: 500; }
.vn-record-undone { margin-top: 6px; font-size: 11.5px; opacity: 0.68; }
.vn-record-origin { margin-top: 6px; font-size: 11.5px; opacity: 0.72; overflow-wrap: anywhere; }
.vn-record-origin .vn-mono { font-weight: 600; }
.vn-record-side { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 5px; min-width: 68px; padding-top: 3px; }
.vn-record-size { font-size: 11.5px; opacity: 0.7; white-space: nowrap; }
.vn-record-time { font-size: 11px; opacity: 0.58; white-space: nowrap; }
.vn-history-empty { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 46px 16px; border: 1px dashed var(--vn-line); border-radius: 14px; text-align: center; opacity: 0.68; font-size: 13px; }
.vn-history-empty strong { font-size: 14px; opacity: 1; }
.vn-history-foot { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 10px 16px; padding: 4px 2px 0; font-size: 12px; }
.vn-page-size-label { display: inline-flex; align-items: center; gap: 5px; opacity: 0.74; }
.vn-page-size-input { width: auto; padding: 3px 6px; border-radius: 6px; font-size: 12px; }
.vn-history-range { opacity: 0.7; font-variant-numeric: tabular-nums; }
.vn-page-buttons { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
.vn-page-btn { appearance: none; min-width: 28px; height: 28px; padding: 0 6px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: inherit; font-size: 12px; cursor: pointer; opacity: 0.78; }
.vn-page-btn:hover:not(:disabled) { background: var(--vn-soft); opacity: 1; }
.vn-page-btn.is-active { background: var(--vn-accent-soft); color: var(--vn-accent); font-weight: 700; opacity: 1; }
.vn-page-btn:disabled { opacity: 0.28; cursor: not-allowed; }

@media (max-width: 720px) {
  .vn-record { padding: 12px; gap: 9px; }
  .vn-record-avatar { flex-basis: 38px; width: 38px; height: 38px; font-size: 16px; }
  .vn-record-side { min-width: 52px; }
  .vn-path-label { flex-basis: 38px; }
  .vn-history-search { flex-basis: 100%; }
}
.vn-operation { display:flex; gap:12px; align-items:center; justify-content:space-between; padding:10px 0; border-bottom:1px solid var(--vn-line); flex-wrap:wrap }
.vn-operation .vn-group-head { flex:1; text-align:left; min-width:0; overflow-wrap:anywhere; align-self:center }
.vn-operation .vn-group-label { white-space:normal }
.vn-operation .vn-group-count { flex:none }
</style>
