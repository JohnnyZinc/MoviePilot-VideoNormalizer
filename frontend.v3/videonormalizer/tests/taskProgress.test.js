import test from 'node:test'
import assert from 'node:assert/strict'
import { progressView, receiveProgress } from '../src/taskProgress.js'

const job = { state:'running', mode:'direct', total:8, done:4, prepared:8, current:'Demo.mkv' }

test('spacing and ETA count down using the NAS clock without mutating a cached task', () => {
  const input = { ...job, progress:{ stage:'check', server_time:100, eta_at:195, write_total:6,
    write_done:2, wait:{reason:'spacing', until:105} } }
  const task = receiveProgress(input, 10000)
  const p = progressView(task, 10002)
  assert.equal(p.total, 6)
  assert.equal(p.done, 2)
  assert.equal(p.eta, '预计剩余 1 分 33 秒')
  assert.match(p.wait, /写入间隔.*3 秒/)
  const next = progressView(task, 10006)
  assert.equal(next.wait, '')
  assert.equal(next.eta, '预计剩余 1 分 29 秒')
  assert.doesNotMatch(progressView(task, 10100).eta, /0 秒|完成|-/)
  assert.equal(input.progress.eta_at, 195)
})

test('rate limits and temporary failures explain bounded retries and clear stale timers', () => {
  for (const reason of ['rate_limit','network']) {
    const task = receiveProgress({ ...job, prepared:2, progress:{stage:'probe', server_time:0, files:7,
      probed:3, recognized:2, cached:1, wait:{reason, until:300, attempt:1, limit:2}} }, 100)
    const view = progressView(task, 101)
    assert.match(view.wait, reason === 'network' ? /网络/ : /限流/)
    assert.match(view.wait, /4 分 59 秒.*1\/2/)
    assert.equal(view.eta, '')
    assert.equal(view.done, 2)
    assert.equal(view.total, 8)
    assert.match(progressView(task, 401).wait, /重试中/)
    for (const state of ['paused','interrupted','queued']) {
      const inactive = progressView({...task, state}, 101)
      assert.equal(inactive.eta, '')
      assert.equal(inactive.wait, '')
    }
  }
})

test('discovery has no invented total, restoration skips probing, legacy jobs retain counts', () => {
  const scan = progressView({ ...job, progress:{stage:'scan', scanned:2, found:12} })
  assert.equal(scan.total, 0)
  assert.match(scan.stage, /扫描目录/)
  assert.match(scan.count, /2 个目录.*12 个视频/)
  const restore = progressView({ ...job, mode:'restore', progress:{stage:'write', write_total:6, write_done:4} })
  assert.match(restore.stage, /恢复原名/)
  assert.equal(restore.done, 4)
  assert.equal(restore.total, 6)
  const legacy = progressView({ ...job, prepared:3 })
  assert.equal(legacy.done, 3)
  assert.equal(legacy.total, 8)
  assert.equal(legacy.eta, '')
})
