import test from 'node:test'
import assert from 'node:assert/strict'
import { historyTree, selectBranch, defaultSelection, retryFoldersOnly } from '../src/historyTree.js'

test('multiple seasons attach to actual directories even if files arrive first', () => {
  const items = [
    {path:'/show/S2/10.mkv',exception:true}, {path:'/show/S2/2.mkv',state:'failed'},
    {path:'/show/S10',folder:true}, {path:'/show',folder:true}, {path:'/show/S2',folder:true},
    {path:'/show-extra/file.mkv'}, {path:'/show/missing/1.mkv'}
  ]
  const roots = historyTree(items)
  assert.equal(roots.length,2)
  const [root] = roots
  assert.equal(root.files,3)
  assert.equal(root.exceptions,1)
  assert.equal(root.failed,1)
  const [season,other] = root.children
  assert.equal(other.item.path,'/show/S10')
  assert.deepEqual(season.branch.map(r=>r.path), ['/show/S2','/show/S2/2.mkv','/show/S2/10.mkv'])
  assert.deepEqual(selectBranch([],season,true),season.branch.map(r=>r.path))
  const all = selectBranch([],root,true)
  assert.deepEqual(selectBranch(all,season.children[0],false), ['/show/S2/10.mkv','/show/S10','/show/missing/1.mkv'])
})

test('retry includes failed ancestors alongside videos without selecting successful siblings', () => {
  const file = {path:'/show/S01/A.mkv', state:'failed'}
  const season = {path:'/show/S01', folder:true, state:'failed'}
  const root = {path:'/show', folder:true, state:'failed'}
  const done = {path:'/show/S01/B.mkv', state:'ok'}
  const same = {path:'/show/S01/C.mkv', state:'same'}
  assert.deepEqual(defaultSelection({pending:3, items:[file,done,season,same,root]}), [file,season,root])
  assert.deepEqual(defaultSelection({pending:1, items:[done,root]}), [root])
  assert.deepEqual(defaultSelection({pending:0, items:[done,same]}), [done,same])
})

test('a deferred folder retry differs from a failed initial directory scan', () => {
  const root = {folder:true, state:'failed'}
  const deferred = {...root, folder_only:true}
  assert.equal(retryFoldersOnly([root]), false)
  assert.equal(retryFoldersOnly([deferred]), true)
  assert.equal(retryFoldersOnly([deferred, {folder:false, state:'failed'}]), false)
  assert.equal(retryFoldersOnly([]), false)
})

test('expired cloud selections never offer rename, even after dismissal', () => {
  const items = [{folder:true, state:'failed', path:'/Original'}]
  assert.deepEqual(defaultSelection({stale_selection:true, pending:1, items}), [])
  assert.deepEqual(defaultSelection({stale_selection:true, pending:0, items}), [])
  assert.deepEqual(defaultSelection({pending:1, items}), items)
})
