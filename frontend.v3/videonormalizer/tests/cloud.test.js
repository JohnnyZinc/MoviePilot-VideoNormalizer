import test from 'node:test'
import assert from 'node:assert/strict'
import { cloudAuthNotice, cloudDirectory, cloudInput, cloudOptions, probeInput, cloudSelection, cloudRecords } from '../src/cloud.js'
import { createClient, submissionNotice } from '../src/api.js'

test('only an explicit native authorization failure shows the batch notice', () => {
  const other = [{cloud_status:'实测'}, {cloud_status:'缓存'}, {cloud_status:'文件名含扫码授权'}, {}]
  assert.equal(cloudAuthNotice(other), '')
  const blocked = {cloud_error:'auth_required', cloud_status:'请检查原网盘授权'}
  const notice = cloudAuthNotice([...other, blocked, blocked])
  assert.match(notice, /请检查原网盘授权.*2 个视频.*仅按文件名推断.*60 秒/)
  assert.doesNotMatch(notice, /文件名含|已改名|自动重试/)
})

test('duplicate submissions report only newly queued items and never promise a second notification', () => {
  const duplicate = submissionNotice({id:null, total:0, skipped:2}, true)
  assert.equal(duplicate.kind, 'info')
  assert.match(duplicate.text, /2 项已在队列中/)
  assert.doesNotMatch(duplicate.text, /通知|已加入/)
  const mixed = submissionNotice({id:'new', total:3, skipped:1}, true)
  assert.equal(mixed.kind, 'success')
  assert.match(mixed.text, /115.*3 项.*跳过 1 个重复项/)
  assert.doesNotMatch(submissionNotice({total:2}, false).text, /115|跳过/)
})

test('expired selection replies signal a refresh without creating another task', async () => {
  const client = createClient({ get: async()=>{}, post:async()=>({
    success:false, code:'stale_selection', message:'请刷新目录'
  }) }, 'VideoNormalizer')
  await assert.rejects(client.post('cloud_task',{}), {code:'stale_selection',message:'请刷新目录'})
})

test('115 instances use MP IDs, preserving separate accounts and ignoring unrelated stores', async () => {
  const options = await cloudOptions({ get:async () => [
    {type:'local',name:'115'}, {id:'a',type:'u115',name:'account A'},
    {id:'b',type:'u115',name:'account B'}, {id:'plus',type:'115网盘Plus'}, {id:'other',type:'p115disk'}
  ] })
  assert.deepEqual(options.map(o => o.id), ['a','b'])
})

test('browse a single folder with a string ID and pass names only to the preview', async () => {
  const api = {post:async (url,body) => {
    assert.equal(url,'storage/list?sort=name')
    assert.deepEqual(body,{storage:'a',type:'dir',path:'/one/two/three/',fileid:'9007199254740999'})
    return {data:[{name:'Film.MKV',type:'file',pickcode:'private',fileid:'123',size:999,modify_time:111}, {name:'art.jpg',type:'file'}]}
  }}
  const result = await cloudDirectory(api,'a','/one/two/three','9007199254740999')
  assert.equal(result.parent,'/one/two')
  assert.deepEqual(result.entries.map(r => r.is_media),[true,false])
  assert.ok(!('pickcode' in result.entries[0]))
  assert.deepEqual(cloudInput(result.entries[0].path),{name:'Film.MKV',parents:['two','three']})
  assert.deepEqual(probeInput('a',result.entries[0]),{
    storage:'a',path:'/one/two/three/Film.MKV',fileid:'123',size:999,mtime:111,
  })
  assert.equal(probeInput('a',result.entries[1]),null)
  assert.equal(probeInput('a',result.entries[0],true).force,true)
  assert.equal(probeInput('a',result.entries[0]).force,undefined)
  assert.equal(probeInput('a',result.entries[1],true),null)
  await assert.rejects(cloudDirectory(api,'local','/'))
})

test('cloud writes only submit selected identities or versioned records', () => {
  const file = {path:'/A.mp4', type:'file', fileid:'9007199254740999', size:77, modified:222, is_media:true, url:'secret'}
  const dir = {path:'/S01', type:'dir', fileid:'234'}
  assert.deepEqual(cloudSelection('a', [dir,file], [file.path,dir.path]), {
    storage:'a', mode:'direct', items:[{path:'/A.mp4', fileid:file.fileid, size:77, mtime:222},
      {path:'/S01', folder:true, fileid:'234'}]
  })
  assert.throws(() => cloudSelection('a', [dir], [file.path]))
  const record = {...file, storage:'a', operation_id:'job'}
  assert.deepEqual(cloudRecords([record]), {storage:'a', records:[{fileid:file.fileid,operation_id:'job'}]})
  assert.throws(() => cloudRecords([record,{...record, storage:'b'}]))
})
