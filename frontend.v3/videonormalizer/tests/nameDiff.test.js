import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareEpisodes, compareRecords } from '../src/nameDiff.js'

const nameOf = item => item.manual ?? item.new_name
const render = parts => parts.map(p => p.prefix + p.text).join('')
function episode(n, bit = '10bit', hdr = 'HDR') {
  const fields = Object.entries({
    main_title: 'Joy.of.Life', episode: 'S05E' + n, source: 'WEB-DL',
    video_bit: bit, effect: hdr, audio_channels: '5.1', release_group: 'Group', file_ext: '.mp4',
  }).map(([key, value]) => ({ key, value }))
  const new_name = fields.slice(0, -2).map(p => p.value).filter(Boolean).join('.') + '-Group.mp4'
  return { fields, new_name }
}

test('multi-episode ranges stay intact and only actual spec changes are highlighted', () => {
  const rows = [episode('03'), episode('04'), episode('01-E02')]
  assert.equal(compareEpisodes(rows, nameOf).exceptions.size, 0)
  rows[2] = episode('01-E02', '8bit')
  const job = { items: rows.map(row => ({ path: '/show/' + row.new_name })) }
  compareRecords(job)
  assert.equal(job.exceptions, 1)
  for (const diff of [compareEpisodes(rows, nameOf).exceptions.get(rows[2]), job.items[2].diff]) {
    assert.equal(render(diff.parts), rows[2].new_name)
    assert.deepEqual(diff.parts.filter(p => p.changed).map(p => p.text), ['8bit'])
    assert.deepEqual(diff.missing, [])
  }
})

test('extension case is ignored in preview and history without hiding real differences', () => {
  const rows = [episode(1), episode(2), episode(3, '8bit')]
  for (const row of rows.slice(1)) {
    row.fields.at(-1).value = '.MP4'
    row.new_name = row.new_name.replace('.mp4', '.MP4')
  }
  const job = { items: rows.map(row => ({ path: '/show/' + row.new_name })) }
  compareRecords(job)
  const { exceptions } = compareEpisodes(rows, nameOf)
  for (const diffs of [rows.map(row => exceptions.get(row)), job.items.map(r => r.diff)]) {
    assert.ok(!diffs[0] && !diffs[1])
    assert.deepEqual(diffs[2].parts.filter(p => p.changed).map(p => p.text), ['8bit'])
    assert.equal(render(diffs[2].parts), rows[2].new_name)
  }
})

test('batch comparison counts rows, not differences, across pages', () => {
  const rows = Array.from({ length: 120 }, (_, i) => episode(i + 1))
  rows[107] = episode(108, '8bit', '')
  const { sample, exceptions } = compareEpisodes(rows, nameOf)
  assert.equal(render(sample), rows[0].new_name)
  assert.equal(exceptions.size, 1)
  const { parts, missing } = exceptions.get(rows[107])
  assert.equal(render(parts), rows[107].new_name)
  assert.deepEqual(parts.filter(p => p.changed).map(p => p.text), ['8bit'])
  assert.deepEqual(missing, ['HDR'])
})

test('manual edits use actual text, even when first row is the outlier', () => {
  const row = episode(1)
  row.manual = row.new_name.replace('10bit.HDR', '8bit')
  const result = compareEpisodes([row, episode(2), episode(3)], nameOf)
  const diff = result.exceptions.get(row)
  assert.equal(render(diff.parts), row.manual)
  assert.deepEqual(diff.missing, ['HDR'])
  assert.equal(result.exceptions.size, 1)
})

test('ties use first pattern, movies and empty names stay outside the comparison', () => {
  const first = episode(1)
  const rows = [first, episode(2, '8bit'), { new_name: 'movie.mp4' }, { new_name: '' }]
  const result = compareEpisodes(rows, nameOf)
  assert.equal(render(result.sample), first.new_name)
  assert.equal(result.exceptions.size, 1)
  assert.equal(compareEpisodes(rows.slice(2), nameOf).sample, null)
})

test('The Office: each season uses its own channels in history, full preview and season preview', () => {
  const items = []
  const counts = [6,22,25,19,28,26,27,24,27]
  counts.forEach((count,i) => {
    const season = i+1
    for (let e=1; e<=count; e++) {
      const odd = season===3 && e<=9 || season===4 && e<=8
      const stereo = [1,2,3,5].includes(season) !== odd
      const name = 'The.Office.S0'+season+'E'+e+'.1080p.DDP.'+(stereo?'2.0':'5.1')+'-Group.mkv'
      items.push({path:'/show/S0'+season+'/'+name, new_name:name})
    }
  })
  const job = {items}
  compareRecords(job)
  assert.equal(job.exceptions,17)
  const all = compareEpisodes(items,nameOf)
  assert.deepEqual(all.samples.map(s=>s.count),[0,0,9,8,0,0,0,0,0])
  for (const row of items) {
    assert.deepEqual(all.exceptions.get(row),row.diff)
    if (!row.diff) continue
    const changed = row.diff.parts.filter(p=>p.changed)
    assert.deepEqual(changed.map(p=>p.text),[row.path.includes('/S03/')?'5.1':'2.0'])
    assert.equal(changed[0].expected,changed[0].text==='5.1'?'2.0':'5.1')
    assert.equal(render(row.diff.parts),row.new_name)
  }
  const third = items.filter(r=>r.path.includes('/S03/'))
  assert.equal(compareEpisodes(third,nameOf).exceptions.size,9)
  const mixed = items.map(r=>({...r,path:'/show/'+r.new_name}))
  assert.equal(compareEpisodes(mixed,nameOf).exceptions.size,17)
})

test('same season in different directories stays independent', () => {
  const items = ['a','b'].flatMap(dir => [1,2,3].map(n=>({
    path:'/'+dir+'/'+n,new_name:'Test.S01E'+n+'.'+(dir==='a'?'720p':'1080p')+'.mkv'
  })))
  assert.equal(compareEpisodes(items,nameOf).exceptions.size,0)
})
