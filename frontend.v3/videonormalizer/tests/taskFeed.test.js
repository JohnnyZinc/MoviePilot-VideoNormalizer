import test from 'node:test'
import assert from 'node:assert/strict'
import { createTaskFeed } from '../src/taskFeed.js'

const card = (id, revision, state='completed') => ({id, revision, state})
const response = (order, items) => ({page:1, pages:1, total:order.length, order, items, polling:true})

test('slow searches, late details and requests finishing after unmount cannot override newer views', async () => {
  const requests = []
  const feed = createTaskFeed({get:() => new Promise(resolve => requests.push(resolve))})
  const slow = feed.load({page:2, q:'first'})
  const fast = feed.load({page:1, q:'second'})
  requests[1](response(['new'], [card('new','n')]))
  await fast
  requests[0](response(['old'], [card('old','o')]))
  await slow
  assert.equal(feed.page.value.items[0].id, 'new')
  const old = feed.open('new')
  feed.close()
  requests[2]({item:{...card('new','n'), items:[]}})
  await old
  assert.equal(feed.detail.value, null)
  const inflight = feed.load({page:2})
  feed.cancel()
  requests[3](response([], []))
  await inflight
  assert.deepEqual(feed.page.value.order, ['new'])
  assert.equal(feed.loading.value, false)
})

test('notification focus expands a historical task and a revoked grant clears its contents', async () => {
  const replies = [
    {...response(['old'],[card('old','v1')]), page:4},
    {item:{...card('old','v1'), items:[{path:'/a.mkv'}]}},
    response([],[])
  ]
  const feed = createTaskFeed({get: async () => replies.shift()})
  await feed.load({page:1, focus:'old'})
  assert.equal(feed.page.value.page,4)
  assert.equal(feed.detail.value.items.length,1)
  await feed.load({page:4})
  assert.equal(feed.detail.value,null)
})

test('pages merge only changed cards and fetch rows only for the expanded task', async () => {
  const calls = []
  const replies = [
    response(['a','b'], [card('a','a.1','running'),card('b','b.1')]),
    {item:{...card('a','a.1','running'),items:[{path:'/A.mkv'}, {path:'/B.mkv'}]}},
    {...response([],[]), unchanged:true, total:2},
    response(['a','c'], [card('a','a.2'),card('c','c.1')]),
    {item:card('a','a.2'), patch:[[1, {path:'/C.mkv'}]]},
    response(['c'], [])
  ]
  const feed = createTaskFeed({get:async (path, params) => {
    calls.push({path, ...params})
    return replies.shift()
  }})
  await feed.load({page:1})
  assert.equal(calls.length, 1)
  await feed.open('a')
  assert.equal(calls[1].detail, 'a')
  const first = feed.detail.value
  await feed.load({page:1})
  assert.equal(calls[2].known, 'a.1,b.1')
  assert.equal(calls[2].focus, 'a')
  assert.equal(feed.detail.value, first)
  await feed.load({page:1})
  assert.equal(calls[4].known, 'a.1')
  assert.deepEqual(feed.detail.value.items.map(r=>r.path), ['/A.mkv','/C.mkv'])
  assert.deepEqual(feed.page.value.items.map(j=>j.id), ['a','c'])
  await feed.load({page:1})
  assert.equal(feed.expanded.value, '')
  assert.equal(feed.detail.value, null)
})
