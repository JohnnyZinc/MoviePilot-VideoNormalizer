import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareEpisodes } from '../src/nameDiff.js'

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
