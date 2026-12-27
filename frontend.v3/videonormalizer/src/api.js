/**
 * Small helpers shared by the VideoNormalizer Vue pages.
 *
 * The host injects an axios instance (props.api) whose baseURL already ends
 * with /api/v1/.  All paths in this frontend therefore start at
 * `plugin/${pluginId}` — never prepend api/v1 again.
 */

export function unwrap(res) {
  if (res && typeof res === 'object' && Object.prototype.hasOwnProperty.call(res, 'success')) {
    if (res.success === false) {
      const error = new Error(res.message || '操作失败')
      error.code = res.code
      throw error
    }
    return res.data
  }
  if (res && typeof res === 'object' && Object.prototype.hasOwnProperty.call(res, 'data')) {
    return res.data
  }
  return res
}

export function errText(err) {
  const data = err && err.response ? err.response.data : null
  if (typeof data === 'string' && data.trim()) return data
  if (data && typeof data === 'object') {
    const msg = data.message !== undefined ? data.message : (data.detail !== undefined ? data.detail : data.error)
    if (typeof msg === 'string' && msg) return msg
    if (Array.isArray(msg) && msg.length) {
      return msg
        .map((x) => (typeof x === 'string' ? x : (x && (x.msg || x.message)) ? (x.msg || x.message) : JSON.stringify(x)))
        .join('；')
    }
    if (msg !== undefined && msg !== null) return String(msg)
  }
  if (err && err.message) return err.message
  return '请求失败'
}

export function submissionNotice({ total, skipped = 0 }, cloud) {
  if (!total && skipped) {
    return { kind:'info', text:`所选 ${skipped} 项已在队列中，本次未新增任务。` }
  }
  const label = cloud ? '已加入 115 命名队列' : '已提交后台命名'
  const extra = skipped ? `，已跳过 ${skipped} 个重复项` : ''
  return { kind:'success', text:`${label} · ${total} 项${extra}，完成后将发送通知。` }
}

function appendQuery(url, params) {
  if (!params) return url
  const q = new URLSearchParams()
  for (const key of Object.keys(params)) {
    const value = params[key]
    if (value !== undefined && value !== null && value !== '') q.set(key, String(value))
  }
  const s = q.toString()
  return s ? `${url}?${s}` : url
}

export function createClient(api, pluginId) {
  const base = `plugin/${pluginId}`
  const need = () => {
    if (!api || typeof api.get !== 'function' || typeof api.post !== 'function') {
      throw new Error('宿主 API 不可用，请在 MoviePilot 的插件页面里打开本组件')
    }
  }

  return {
    async get(path, params) {
      need()
      return unwrap(await api.get(appendQuery(`${base}/${path}`, params)))
    },
    async post(path, body) {
      need()
      return unwrap(await api.post(`${base}/${path}`, body == null ? {} : body))
    },
    async putConfig(payload) {
      need()
      if (typeof api.put !== 'function') {
        throw new Error('当前宿主不支持保存配置，请到插件配置弹窗中修改')
      }
      return unwrap(await api.put(base, payload))
    },
  }
}

export function rootsToText(value) {
  if (Array.isArray(value)) {
    return value.map((x) => String(x == null ? '' : x).trim()).filter(Boolean).join('\n')
  }
  if (typeof value === 'string') return value
  return ''
}

export function textToRoots(text) {
  const seen = new Set()
  for (const part of String(text == null ? '' : text).split(/\r?\n/)) {
    const p = part.trim()
    if (p) seen.add(p)
  }
  return Array.from(seen)
}

export function formatSize(size) {
  if (size === null || size === undefined || size === '') return ''
  const n = Number(size)
  if (!Number.isFinite(n)) return ''
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = n
  let i = -1
  do {
    value /= 1024
    i += 1
  } while (value >= 1024 && i < units.length - 1)
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[i]}`
}
