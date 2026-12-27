import { unwrap } from './api.js'

const video = /\.(?:strm|mkv|mp4|m4v|avi|mov|wmv|flv|webm|ts|m2ts|mts|mpg|mpeg|rmvb|rm|iso|vob|asf|3gp|ogm|mpv)$/i
export async function cloudOptions(api) {
  const list = unwrap(await api.get('storage/options'))
  if (!Array.isArray(list)) throw new Error('无法读取存储列表')
  return list.filter(o => o.type === 'u115' && o.id)
    .map(o => ({ id:o.id, name:o.name || o.type }))
}

export async function cloudDirectory(api, storage, path, fileid) {
  if (!storage || storage === 'local') throw new Error('未选择网盘实例')
  const dir = { storage, type:'dir', path:path === '/' ? '/' : path + '/' }
  if (fileid) dir.fileid = fileid
  const list = unwrap(await api.post('storage/list?sort=name', dir))
  if (!Array.isArray(list)) throw new Error('无法读取网盘目录')
  const entries = list.filter(r => r.name && ['dir','file'].includes(r.type)).map(r => ({
    path:(path === '/' ? '' : path) + '/' + r.name,
    name:r.name, fileid:r.fileid, modified:r.modify_time, type:r.type, size:r.size,
    mtime:r.modify_time ? new Date(r.modify_time * 1000).toLocaleString('sv-SE') : '',
    is_media:r.type === 'file' && video.test(r.name),
  }))
  return { path, parent:path === '/' ? null : path.slice(0,path.lastIndexOf('/')) || '/', entries }
}

export function cloudInput(path) {
  const parts = path.split('/').filter(Boolean)
  const name = parts.pop()
  return { name, parents:parts.slice(-2) }
}

export function cloudAuthNotice(items) {
  const affected = items.filter(item => item.cloud_error === 'auth_required')
  if (!affected.length) return ''
  return `${affected[0].cloud_status}。本批有 ${affected.length} 个视频仅按文件名推断。首次授权失败后，该网盘的预览实测暂停 60 秒。`
}

export function probeInput(storage, entry, force = false) {
  if (!storage || !entry?.is_media || !entry.fileid || !entry.modified || !entry.size) return null
  const input = { storage, path:entry.path, fileid:entry.fileid, size:entry.size, mtime:entry.modified }
  if (force) input.force = true
  return input
}

// Keep native IDs as strings even when they exceed Number.MAX_SAFE_INTEGER.
export function cloudSelection(storage, entries, paths) {
  const lookup = new Map(entries.map(e => [e.path, e]))
  const items = paths.map(path => {
    const entry = lookup.get(path)
    if (!entry || typeof entry.fileid !== 'string' || !entry.fileid)
      throw new Error('网盘项目已变化，请刷新后再试')
    if (entry.type === 'dir') return { path, fileid:entry.fileid, folder:true }
    if (!probeInput(storage, entry)) throw new Error('网盘文件信息不完整，请刷新后再试')
    return { path, fileid:entry.fileid, size:entry.size, mtime:entry.modified }
  })
  return { storage, mode:'direct', items }
}

export function cloudRecords(items) {
  const storage = items[0]?.storage
  if (!storage || items.some(r => r.storage !== storage || !r.fileid || !r.operation_id))
    throw new Error('请选择同一网盘中的有效记录')
  return { storage, records:items.map(({fileid,operation_id}) => ({fileid,operation_id})) }
}
