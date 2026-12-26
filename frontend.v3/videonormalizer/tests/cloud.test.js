import test from 'node:test'
import assert from 'node:assert/strict'
import { cloudDirectory, cloudInput, cloudOptions } from '../src/cloud.js'

test('115 instances use MP IDs, preserving separate accounts and ignoring unrelated stores', async () => {
  const options = await cloudOptions({ get:async () => [
    {type:'local',name:'115'}, {id:'a',type:'u115',name:'account A'},
    {id:'b',type:'u115',name:'account B'}, {type:'115网盘Plus'}
  ] })
  assert.deepEqual(options.map(o => o.id), ['a','b','115网盘Plus'])
})

test('browse a single folder with a string ID and pass names only to the preview', async () => {
  const api = {post:async (url,body) => {
    assert.equal(url,'storage/list?sort=name')
    assert.deepEqual(body,{storage:'a',type:'dir',path:'/one/two/three/',fileid:'9007199254740999'})
    return {data:[{name:'Film.MKV',type:'file',pickcode:'private'}, {name:'art.jpg',type:'file'}]}
  }}
  const result = await cloudDirectory(api,'a','/one/two/three','9007199254740999')
  assert.equal(result.parent,'/one/two')
  assert.deepEqual(result.entries.map(r => r.is_media),[true,false])
  assert.ok(!('pickcode' in result.entries[0]))
  assert.deepEqual(cloudInput(result.entries[0].path),{name:'Film.MKV',parents:['two','three']})
  await assert.rejects(cloudDirectory(api,'local','/'))
})
