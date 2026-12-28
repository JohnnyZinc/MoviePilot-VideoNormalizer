const episode = /\b(S\d+)E\d+(?:-E\d+)?\b/i
const pattern = name => name.replace(episode, '{瀛ｉ泦}')
const filenamePattern = name => pattern(name).replace(/\.[^.]+$/, ext => ext.toLowerCase())
const fieldPattern = part => part.key === 'file_ext' ? part.text.toLowerCase() : pattern(part.text)

// Keep dotted titles, channel layouts and release groups intact. Never render
// reconstructed text if the user has edited the generated name.
function fieldsFor(item, name) {
  const parts = []
  for (const field of item.fields || []) {
    if (!field.value) continue
    const prefix = !parts.length || field.key === 'file_ext' ? '' : field.key === 'release_group' ? '-' : '.'
    parts.push({ prefix, key: field.key, label: field.label, text: String(field.value) })
  }
  return parts.map(p => p.prefix + p.text).join('') === name ? parts : null
}

// Manual names may have no field metadata. Align unchanged tokens on either
// side of insertions/deletions instead of marking the whole suffix.
const tokenMatcher = new RegExp(episode.source + String.raw`|WEB-DL|\d+\.\d+(?:fps)?(?=[.-]|$)|[^.-]+|[.-]`, 'gi')
function tokens(name) {
  return name.match(tokenMatcher).map(text => ({ text, prefix: '' }))
}

function tokenPatterns(parts) {
  const keys = parts.map(p => pattern(p.text))
  if (keys.at(-2) === '.') keys[keys.length - 1] = keys.at(-1).toLowerCase()
  return keys
}

function tokenDiff(sample, name) {
  const original = tokens(sample)
  const a = tokenPatterns(original)
  const parts = tokens(name)
  const b = tokenPatterns(parts)
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lengths[i][j] = a[i] === b[j] ? 1 + lengths[i+1][j+1] : Math.max(lengths[i+1][j], lengths[i][j+1])
  const missing = []
  let i = 0, j = 0
  let removed = [], added = []
  function flushGap() {
    for (const part of added) part.expected = removed.shift()
    missing.push(...removed)
    removed = []
    added = []
  }
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      flushGap()
      i++
      j++
    }
    else if (j === b.length || (i < a.length && lengths[i+1][j] >= lengths[i][j+1])) {
      if (!['.', '-'].includes(a[i])) removed.push(original[i].text)
      i++
    } else {
      if (!['.', '-'].includes(b[j])) {
        parts[j].changed = true
        added.push(parts[j])
      }
      j++
    }
  }
  flushGap()
  return { parts, missing }
}

function compareSeason(items, nameOf) {
  const groups = new Map()
  const exceptions = new Map()
  for (const item of items) {
    const name = nameOf(item)
    if (!name || (!episode.test(name) && !episode.test(item.new_name))) continue
    const key = filenamePattern(name)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({ item, name })
  }
  // Stable ties use the first encountered format, independent of page/filter.
  const common = [...groups.values()].sort((a, b) => b.length - a.length)[0]
  if (!common || (groups.size === 1 && common.length < 2)) return { sample: null, exceptions }
  const { item, name } = common[0]
  const fields = fieldsFor(item, name)
  const values = new Map(fields?.map(p => [p.key, fieldPattern(p)]))
  for (const group of groups.values()) {
    if (group === common) continue
    for (const row of group) {
      const parts = fields && fieldsFor(row.item, row.name)
      if (!parts) {
        exceptions.set(row.item, tokenDiff(name, row.name))
        continue
      }
      for (const p of parts) {
        p.changed = values.get(p.key) !== fieldPattern(p)
        p.expected = fields.find(f => f.key === p.key)?.text
      }
      const missing = fields.filter(f => !parts.some(p => p.key === f.key)).map(f => f.text)
      exceptions.set(row.item, { parts, missing })
    }
  }
  return { sample: fields || tokens(name), exceptions, name }
}

// Compare within the same directory and season before pagination or filtering.
export function compareEpisodes(items, nameOf) {
  const seasons = new Map()
  const exceptions = new Map()
  const samples = []
  for (const item of items) {
    const name = nameOf(item)
    if (!name || item.folder) continue
    const season = (name.match(episode) || item.new_name?.match(episode))?.[1]?.toUpperCase()
    if (!season) continue
    const path = item.path || ''
    const key = path.slice(0, path.lastIndexOf('/') + 1) + season
    if (!seasons.has(key)) seasons.set(key, { season, rows: [] })
    seasons.get(key).rows.push(item)
  }
  for (const { season, rows } of seasons.values()) {
    const result = compareSeason(rows, nameOf)
    if (!result.sample) continue
    samples.push({ season, parts:result.sample, count:result.exceptions.size })
    for (const [item, diff] of result.exceptions) {
      exceptions.set(item, { ...diff, reference:result.name })
    }
  }
  return { samples, sample:samples.length === 1 ? samples[0].parts : null, exceptions }
}

export function compareRecords(job) {
  const result = compareEpisodes(job.items.filter(r => r.state !== 'failed'), r => r.path.split('/').pop())
  job.exceptions = result.exceptions.size
  for (const r of job.items) {
    r.diff = result.exceptions.get(r)
    r.exception = !!r.diff
  }
}
