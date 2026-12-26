import { unwrap } from './api.js'

const video = /\.(?:strm|mkv|mp4|m4v|avi|mov|wmv|flv|webm|ts|m2ts|mts|mpg|mpeg|rmvb|rm|iso|vob|asf|3gp|ogm|mpv)$/i
export async function cloudOptions(api) {
  const list = unwrap(await api.get('storage/options'))
  if (!Array.isArray(list)) throw new Error('无法读取存储列表')
  return list.filter(o => /^(?:u115|115|115网盘(?:Plus)?|p115disk)$/i.test(o.type))
    .map(o => ({ id:o.id || o.type, name:o.name || o.type }))
}

export async function cloudDirectory(api, storage, path, fileid) {
  if (!storage || storage === 'local') throw new Error('未选择网盘实例')
  const dir = { storage, type:'dir', path:path === '/' ? '/' : path + '/' }
  if (fileid) dir.fileid = fileid
  const list = unwrap(await api.post('storage/list?sort=name', dir))
  if (!Array.isArray(list)) throw new Error('无法读取网盘目录')
  const entries = list.filter(r => r.name && ['dir','file'].includes(r.type)).map(r => ({
    path:(path === '/' ? '' : path) + '/' + r.name,
    name:r.name, fileid:r.fileid, type:r.type, size:r.size,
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
