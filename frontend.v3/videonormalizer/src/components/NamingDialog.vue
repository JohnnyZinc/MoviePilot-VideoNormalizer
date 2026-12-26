<script setup>
import { ref, computed } from 'vue'
import { cloudRecords } from '../cloud.js'
import { retryFoldersOnly } from '../historyTree.js'
import { errText } from '../api.js'
const props = defineProps({ client: Object })
const emit = defineEmits(['preview', 'submitted', 'dismiss'])
const dialog = ref()
const items = ref([])
const form = ref({})
const includeSeasons = ref(false)
const query = ref('')
const matches = ref([])
const error = ref('')
const busy = ref(false)
const files = computed(() => items.value.filter(x => !x.folder))
const cloud = computed(() => !!items.value[0]?.storage)
const foldersOnly = computed(() => retryFoldersOnly(items.value))
const exact = computed(() => files.value.length > 0 || foldersOnly.value)
const more = { en_title:'第二标题', release_group:'制作组', web_source:'平台', resource_type:'来源', edition:'剪辑版本', revision:'发布修订' }
function open(rows, seasons = false) {
  items.value = rows
  includeSeasons.value = seasons
  form.value = { type:'' }
  query.value = error.value = ''
  matches.value = []
  dialog.value.querySelector('details')?.removeAttribute('open')
  dialog.value.showModal()
}
defineExpose({open})
function dismiss() {
  if (busy.value) return
  dialog.value.close()
  emit('dismiss')
}
async function search() {
  if (!query.value.trim() || busy.value) return
  busy.value = true
  error.value = ''
  try {
    matches.value = (await props.client.post('candidates', {query:query.value.trim()})).candidates
    if (!matches.value.length) error.value = '未找到作品，请调整关键词或填写 TMDB ID'
  } catch (e) { error.value = errText(e) }
  finally { busy.value = false }
}
function choose(item) {
  form.value.tmdb = item.tmdb_id || item.media_id
  form.value.type = item.type
  query.value = item.title
  matches.value = []
}
async function submit(preview) {
  if (busy.value) return
  const {tmdb, ...rest} = form.value
  const overrides = Object.fromEntries(Object.entries(rest).filter(([,v]) => String(v ?? '').trim()))
  if (rest.type === '电影') {
    delete overrides.season
    delete overrides.episode
  }
  const candidate = tmdb ? { media_id:String(tmdb), type:rest.type } : null
  const body = {include_seasons:includeSeasons.value, exact:exact.value, paths:items.value.map(r=>r.path), reset_correction:true, overrides, candidate}
  if (preview && !cloud.value) {
    dialog.value.close()
    emit('preview', body)
    return
  }
  busy.value = true
  error.value = ''
  try {
    if (cloud.value) await props.client.post('cloud_task', { ...cloudRecords(items.value), overrides, candidate, mode:'direct' })
    else await props.client.post('task', {...body, mode:'direct'})
    dialog.value.close()
    emit('submitted')
  } catch (e) { error.value = errText(e) }
  finally { busy.value = false }
}
</script>

<template>
  <dialog ref="dialog" aria-labelledby="vn-setup-title" @cancel.prevent="dismiss">
    <form @submit.prevent="!cloud && submit(true)">
      <header><h3 id="vn-setup-title">{{ cloud ? '115 网盘 · 重新命名' : '重新命名' }}</h3><button type="button" aria-label="关闭" :disabled="busy" @click="dismiss">×</button></header>
      <main>
        <section>
          <template v-if="items.length === 1">
            <div v-if="items[0].original"><small>最初名称</small>{{ items[0].original }}</div>
            <div><small>当前名称</small>{{ items[0].path.split('/').pop() }}</div>
          </template>
          <b v-else>已选 {{ items.length }} 项</b>
          <p v-if="foldersOnly">仅重试文件夹。将核对目录内的视频，沿用已确认的识别结果，保留视频当前名称。</p>
          <p v-else-if="files.length < items.length && !exact">包含文件夹，会处理其全部媒体文件及文件夹本身。</p>
          <p v-else-if="files.length < items.length && items.some(r => r.state === 'failed')">只重试选中项。其他视频仅用于判断文件夹名。</p>
          <p v-else-if="includeSeasons">整批处理时会同步命名分季文件夹。</p>
          <p v-if="!foldersOnly">留空将按最初名称重新识别。填写的参数应用于全部选中项。</p>
        </section>
        <template v-if="!foldersOnly">
          <div class="search">
            <input v-model="query" type="search" aria-label="搜索作品" placeholder="搜索作品以填入 TMDB ID" @keydown.enter.prevent="search" />
            <button type="button" :disabled="busy || !query.trim()" @click="search">搜索</button>
          </div>
          <div v-if="matches.length" class="matches">
            <button type="button" v-for="(m,i) in matches" :key="i" @click="choose(m)">{{ m.title }} · {{ m.year }} · {{ m.type }} · {{ m.tmdb_id || m.media_id }}</button>
          </div>
          <div class="fields">
            <label>TMDB ID<input v-model="form.tmdb" type="number" min="1" /></label>
            <label>类型<select v-model="form.type"><option value="">自动识别</option><option>电影</option><option>电视剧</option></select></label>
            <label>主标题<input v-model.trim="form.title" placeholder="手动指定" /></label>
            <label>年份<input v-model="form.year" type="number" min="1000" max="9999" /></label>
            <template v-if="form.type !== '电影'">
              <label>季号<input v-model="form.season" type="number" min="0" /></label>
              <label>{{ items.length === 1 && files.length ? '集号' : '起始集号' }}<input v-model="form.episode" type="number" min="0" /></label>
            </template>
          </div>
          <p v-if="form.episode != null && form.episode !== '' && form.type !== '电影'">按选择顺序连续编号，目录内按文件名排序。</p>
          <details><summary>更多命名参数</summary>
            <div class="fields"><label v-for="(label,key) in more" :key="key">{{ label }}<input v-model.trim="form[key]" /></label></div>
          </details>
        </template>
        <p v-if="error" role="alert">{{ error }}</p>
      </main>
      <footer>
        <span>后台执行，完成后通知</span>
        <button v-if="!cloud" :disabled="busy" type="submit">预览</button>
        <button :disabled="busy" type="button" class="primary" @click="dialog.querySelector('form').reportValidity() && submit(false)">开始命名</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
dialog { margin:auto; padding:0; width:min(560px,94vw); max-width:94vw; max-height:94dvh; border:1px solid var(--vn-line); border-radius:16px; background:rgb(var(--v-theme-surface,255,255,255)); color:inherit; box-shadow:0 14px 60px #0003 }
dialog::backdrop { background:#06071399 }
form { display:flex; flex-direction:column; max-height:92dvh }
header,footer,.search { display:flex; align-items:center; gap:10px }
header,footer { padding:14px 20px; flex-wrap:wrap }
header { border-bottom:1px solid var(--vn-line); justify-content:space-between }
header button { border:none; font-size:22px }
footer { border-top:1px solid var(--vn-line) }
footer span { font-size:12px; opacity:.72; margin-right:auto }
main { overflow:auto; padding:18px 20px }
section { padding:12px; background:var(--vn-soft); border-radius:9px; overflow-wrap:anywhere; font-size:13px }
small { margin-right:12px; opacity:.72 }
p { margin:6px 0 0; font-size:13px; opacity:.8 }
.fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px }
label { display:grid; gap:5px; min-width:0; font-size:13px }
input,select,button { color:inherit; font:inherit; border-radius:8px; border:1px solid var(--vn-line); padding:7px 11px; background:transparent; min-width:0 }
input,select { width:100%; background:var(--vn-soft2) }
option { color:CanvasText; background:Canvas }
button,summary { cursor:pointer; flex-shrink:0 }
button:hover { background:var(--vn-accent-soft) }
button:disabled { opacity:.5 }
button.primary { background:var(--vn-accent-strong); color:white }
.search,summary { margin:16px 0 12px }
.matches { max-height:145px; overflow:auto; display:grid; gap:4px; margin-bottom:12px }
.matches button { text-align:left }
[role=alert] { color:rgb(var(--v-theme-error,190,55,55)) }
</style>
