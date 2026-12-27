import { ref, shallowRef } from 'vue'
import { compareRecords } from './nameDiff.js'
import { errText } from './api.js'
import { receiveProgress } from './taskProgress.js'

export const active = j => ['queued','running','paused','interrupted'].includes(j.state)

function mergeCards(previous, data) {
  if (data.unchanged) return previous
  const cards = new Map(previous.map(job => [job.id, job]))
  for (const job of data.items) cards.set(job.id, receiveProgress(job))
  const next = data.order.map(id => cards.get(id))
  if (next.some(job => !job)) throw new Error('记录列表已变化，请刷新')
  return next
}

// Keep one page and at most one expanded task. A new baseline replaces an
// earlier generation after a restart, rescan, or membership change.
export function createTaskFeed(client) {
  const page = shallowRef({ items:[], page:1, pages:1, total:0, counts:{} })
  const expanded = ref('')
  const detail = shallowRef(null)
  const loading = ref(false)
  const error = ref('')
  const detailError = ref('')
  let listSeq = 0, detailSeq = 0

  function close() {
    ++detailSeq
    expanded.value = ''
    detail.value = null
    detailError.value = ''
  }

  async function read(id, previous) {
    const data = await client.get('tasks', { detail:id, known:previous?.revision })
    if (data.unchanged) return previous
    const job = receiveProgress(data.item)
    if (!job || job.id !== id) throw new Error('记录已变化，请刷新')
    if (data.patch) {
      job.items = previous.items.slice()
      for (const [index, row] of data.patch) job.items[index] = row
    }
    if (!active(job)) compareRecords(job)
    return job
  }

  async function open(id) {
    if (expanded.value !== id) close()
    expanded.value = id
    detailError.value = ''
    const seq = ++detailSeq
    try {
      const job = await read(id, detail.value)
      if (seq === detailSeq) detail.value = job
    } catch (e) {
      if (seq === detailSeq) {
        detail.value = null
        detailError.value = errText(e)
      }
    }
  }

  async function load(params) {
    const seq = ++listSeq
    loading.value = true
    const previous = page.value.items
    try {
      const known = previous.map(j => j.revision).join(',')
      const data = await client.get('tasks', { ...params, focus:params.focus || expanded.value, known })
      if (seq !== listSeq) return
      const items = mergeCards(previous, data)
      page.value = { ...data, items }
      error.value = ''
      const current = items.find(j => j.id === (params.focus || expanded.value))
      if (!current) close()
      else if (current.revision !== detail.value?.revision) await open(current.id)
    } catch (e) {
      if (seq === listSeq) error.value = errText(e)
    } finally {
      if (seq === listSeq) loading.value = false
    }
  }

  function cancel() {
    ++listSeq
    loading.value = false
    close()
  }

  return { page, expanded, detail, loading, error, detailError, load, open, close, read, cancel }
}
