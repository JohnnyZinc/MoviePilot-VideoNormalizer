const labels = {
  prepare:'准备任务', scan:'扫描目录', probe:'探测规格', busy:'其他文件正在探测',
  recognize:'识别作品', folder:'计算目录名', check:'核对源和目标', write:'执行改名', verify:'核对改名结果'
}

// Anchor a received revision once. Reusing the same card after an unchanged
// response or reopening the tab must not restart its countdown.
export function receiveProgress(job, now = Date.now()/1000) {
  const p = job?.progress
  if (!Number.isFinite(p?.server_time)) return job
  return { ...job, progress:{ ...p, clockOffset:p.server_time - now } }
}

function duration(seconds) {
  const n = Math.ceil(seconds)
  const hours = Math.floor(n / 3600)
  const minutes = Math.floor(n % 3600 / 60)
  const parts = []
  if (hours) parts.push(hours + ' 小时')
  if (minutes) parts.push(minutes + ' 分')
  if (n % 60 && !hours) parts.push(n % 60 + ' 秒')
  return parts.join(' ')
}

function waiting(wait, now) {
  if (!wait) return ''
  const left = wait.until - now
  if (wait.reason === 'spacing') return left > 0 ? '115 写入间隔 · ' + duration(left) + '后继续' : ''
  if (wait.reason === 'probe_spacing') return left > 0 ? '探测间隔 · ' + duration(left) + '后继续' : ''
  const reason = wait.reason === 'rate_limit' ? '115 限流' : '网络暂时不可用'
  if (!wait.attempt) return left > 0 ? reason + ' · ' + duration(left) + '后继续' : ''
  const action = left > 0 ? duration(left) + '后自动重试' : '重试中'
  return reason + ' · ' + action + '（' + wait.attempt + '/' + wait.limit + '）'
}

export function progressView(job, now = Date.now()/1000) {
  const p = job.progress || {}
  const running = job.state === 'running'
  const restore = job.mode === 'restore'
  const preparing = job.mode === 'direct' && job.prepared < job.total
  const writing = !preparing && p.write_total > 0
  const total = writing ? p.write_total : job.total
  const done = writing ? p.write_done : preparing ? job.prepared : job.done
  const label = preparing ? '已检查' : writing ? (restore ? '恢复进度' : '改名进度') : '已处理'
  const view = { stage:'', count:label + ' ' + done + ' / ' + total, done, total, eta:'', wait:'' }
  if (!running) return view
  view.stage = restore && p.stage === 'write' ? '恢复原名' : labels[p.stage] || ''
  if (p.stage === 'scan') {
    view.total = 0
    view.count = '已扫描 ' + p.scanned + ' 个目录 · 发现 ' + p.found + ' 个视频'
  }
  const serverNow = now + (p.clockOffset || 0)
  view.wait = waiting(p.wait, serverNow)
  const left = p.eta_at - serverNow
  if (left > 0) view.eta = '预计剩余 ' + duration(left)
  else if (p.stage && !view.wait && !['scan','busy','verify'].includes(p.stage)) view.eta = '正在估算剩余时间'
  return view
}
