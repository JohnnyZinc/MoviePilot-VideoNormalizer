import test from 'node:test'
import assert from 'node:assert/strict'
import { historyTree, selectBranch } from '../src/historyTree.js'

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
