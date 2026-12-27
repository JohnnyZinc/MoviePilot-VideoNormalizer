<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { cloudRecords } from '../cloud.js'
import { compareRecords } from '../nameDiff.js'
import { historyTree, selectBranch, defaultSelection } from '../historyTree.js'
import { createClient, errText } from '../api.js'

const props = defineProps({ api:Object, pluginId:String, taskId:String })
const emit = defineEmits(['reopen','changed','inspect'])
const client = createClient(props.api, props.pluginId)
const tasks = ref([])
const error = ref('')
const message = ref('')
const busy = ref(false)
const confirmBox = ref()
const prompt = ref('')
let pendingAction
function ask(text, action) {
  prompt.value = text
  pendingAction = action
  confirmBox.value.showModal()
}
const loading = ref(true)
const expanded = ref(props.taskId || '')
const selected = ref([])
const search = ref('')
const filter = ref('all')
const page = ref(1)
const labels = { queued:'排队中', running:'执行中', paused:'已暂停', interrupted:'已中断', completed:'已完成', cancelled:'已取消', partial:'待处理', resolved:'已处理' }
const active = j => ['queued','running','paused','interrupted'].includes(j.state)
const filters = {
  all:['全部',()=>true], active:['进行中',active], pending:['待处理',j=>j.pending || j.state==='interrupted'],
  completed:['已完成',j=>['completed','resolved'].includes(j.state)]
}
const filtered = computed(() => {
  const q = search.value.toLowerCase().trim()
  return tasks.value.filter(j => filters[filter.value][1](j) && (!q || j.title.toLowerCase().includes(q) ||
    j.items.some(r => [r.path,r.original,r.error].some(s=>s?.toLowerCase().includes(q)))))
})
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 20)))
const visible = computed(() => filtered.value.slice((page.value-1)*20,page.value*20))
const basename = path => path.split('/').pop()
const directory = path => path.slice(0,path.lastIndexOf('/')) || '/'
const onlyExceptions = ref(false)
const collapsed = ref(new Set())
const scope = j => onlyExceptions.value ? j.items.filter(r => r.exception) : j.items
const chosen = j => scope(j).filter(r=>selected.value.includes(r.path))
function filterExceptions(job) {
  if (expanded.value !== job.id) toggle(job)
  onlyExceptions.value = !onlyExceptions.value
  collapsed.value.clear()
}
const opened = ref(new Set())
const roots = computed(() => historyTree(tasks.value.find(j => j.id === expanded.value)?.items || []))
const rows = computed(() => {
  const checked = new Set(selected.value)
  function flatten(nodes) {
    return nodes.flatMap(node => {
      if (onlyExceptions.value && !node.exceptions) return []
      const open = onlyExceptions.value ? !collapsed.value.has(node.item.path) : opened.value.has(node.item.path)
      const count = node.branch.filter(r => checked.has(r.path)).length
      return [{ node, r:node.item, open, count }, ...(open ? flatten(node.children) : [])]
    })
  }
  return flatten(roots.value)
})
function toggleFolder(path) {
  const set = onlyExceptions.value ? collapsed.value : opened.value
  if (set.has(path)) set.delete(path)
  else set.add(path)
}
function toggle(job) {
  onlyExceptions.value = false
  opened.value.clear()
  expanded.value = expanded.value === job.id ? '' : job.id
  selected.value = defaultSelection(job).map(r=>r.path)
}
let timer, version=0
async function refresh() {
  clearTimeout(timer)
  const id = ++version
  try {
    const data = await client.get('tasks')
    if (id !== version) return
    const jobs = data.items || []
    for (const job of jobs) if (!active(job)) compareRecords(job)
    tasks.value = jobs
    if (!jobs.find(j => j.id === expanded.value)?.exceptions) onlyExceptions.value = false
    if (loading.value && expanded.value) {
      const index = tasks.value.findIndex(j=>j.id===expanded.value)
      if (index>=0) {
        selected.value = defaultSelection(tasks.value[index]).map(r=>r.path)
        page.value = Math.floor(index/20)+1
      }
    }
    page.value = Math.min(page.value,pages.value)
    error.value = ''
  } catch (e) { if (id===version) error.value = errText(e) }
  finally {
    if (id===version) {
      loading.value = false
      if (tasks.value.some(j=>['running','queued'].includes(j.state))) timer=setTimeout(refresh,1800)
    }
  }
}
onMounted(refresh)
onBeforeUnmount(()=>{ clearTimeout(timer); version++ })
async function send(body) {
  if (busy.value) return
  busy.value = true
  error.value = message.value = ''
  try {
    const response = await client.post(body.storage ? 'cloud_task' : 'task',body)
    if (response?.message) message.value = response.message
    if (body.mode) { page.value=1; filter.value='all'; search.value=''; expanded.value='' }
    if (body.action==='forget') message.value='已删除记录，磁盘文件未变动。'
    await refresh()
    emit('changed')
  } catch(e) { error.value=errText(e) }
  finally { busy.value=false }
}
function control(j,action) {
  if (action==='dismiss') return ask('忽略这次过期选择的提醒？记录会标为已处理，网盘文件和原任务不受影响。', () => send({action,id:j.id,storage:j.storage}))
  if (action==='cancel') return ask('取消剩余任务？已完成的项目将保持当前名称。', () => send({action,id:j.id,storage:j.storage}))
  send({action,id:j.id,storage:j.storage})
}
function restore(items) {
  const records = items.filter(r=>r.id).map(({id,operation_id})=>({id,operation_id}))
  const cloud = items[0]?.storage
  const payload = cloud ? cloudRecords(items.filter(r=>r.id)) : {records}
  if (records.length) ask('将 ' + records.length + (cloud ? ' 个 115 网盘项目' : ' 项') + '恢复为最初名称？同名目标将跳过。', () => send({mode:'restore',...payload}))
}
function forget(r) {
  ask('仅删除该记录，文件保持原样。之后无法再按最初名称识别或恢复，确定继续？',
      () => send({action:'forget',id:r.id,operation_id:r.operation_id}))
}
function reopen(items, job) {
  const includeSeasons = items.length === job?.items.length && items.some(r=>r.folder)
  if (items.length) emit('reopen',{items, includeSeasons})
}
function elapsed(j) {
  if (!j.finished) return ''
  const seconds=Math.max(0,Math.round((Date.parse(j.finished)-Date.parse(j.created))/1000))
  return ' · '+(seconds>=60 ? Math.floor(seconds/60)+' 分 ' : '') + seconds%60+' 秒'
}
</script>

<template>
  <section class="jobs">
    <dialog ref="confirmBox" aria-label="确认操作">
      <p>{{ prompt }}</p>
      <footer><button autofocus @click="confirmBox.close()">返回</button><button class="primary" @click="confirmBox.close(); pendingAction()">确认</button></footer>
    </dialog>
    <header>
      <nav>
        <button v-for="([label,test],key) in filters" :key="key" :aria-pressed="filter===key" @click="filter=key;page=1">{{ label }} {{ tasks.filter(test).length }}</button>
      </nav>
      <input type="search" v-model="search" placeholder="搜索作品、原名或当前名称" aria-label="搜索记录" @input="page=1" />
      <button @click="refresh">刷新</button>
    </header>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="!visible.length && !error" class="empty">{{ loading?'读取任务中…':tasks.length?'没有匹配的任务':'还没有改名任务' }}</p>
    <article v-for="j in visible" :key="j.id">
      <div class="top">
        <button class="heading" :aria-expanded="expanded===j.id" @click="toggle(j)">
          <span class="arrow">{{ expanded===j.id?'▾':'▸' }}</span>
          <span class="name">
            <strong>{{ j.mode==='restore'?'恢复原名 · ':'' }}{{ j.title }}</strong>
            <small>{{ j.created.slice(0,16).replace('T',' ') }} · {{ j.storage ? '115 网盘' : '本地' }} · {{ j.total }} 项{{ elapsed(j) }}</small>
          </span>
        </button>
        <span class="status" :class="{warning:j.pending || j.state==='interrupted', live:active(j)}">{{ j.stale_selection && j.pending ? '目录已变化' : labels[j.state] }}</span>
        <div v-if="active(j)" class="actions">
          <button :disabled="busy" v-if="['paused','interrupted'].includes(j.state)" @click="control(j,'resume')">继续</button>
          <button :disabled="busy" v-else @click="control(j,'pause')">暂停</button>
          <button :disabled="busy" @click="control(j,'cancel')">取消</button>
        </div>
        <div v-else-if="j.stale_selection && j.pending" class="actions">
          <button v-if="j.items.length===1 && j.items[0].folder" class="primary" :disabled="busy" @click="control(j,'reconcile')">核对目录</button>
          <button :disabled="busy" @click="control(j,'dismiss')">忽略提醒</button>
        </div>
        <button class="primary" v-else-if="j.storage && j.mode==='restore' && j.pending" @click="restore(j.items.filter(r=>r.state==='failed'))">重试恢复</button>
        <button class="primary" v-else-if="defaultSelection(j).length" @click="reopen(defaultSelection(j),j)">重新命名</button>
        <button @click="toggle(j)">{{ expanded===j.id?'收起':'详情' }}</button>
      </div>
      <div v-if="j.stale_selection" class="stats">
        <span v-if="!j.pending">已忽略过期选择，网盘未改动。</span>
        <span v-else-if="j.items.length===1 && j.items[0].folder">旧目录已失效，本次未改名。核对 115 目录 ID 后可找回原任务记录。</span>
        <span v-else>目录已变化，本批未改名。请刷新文件浏览后重新选择。</span>
      </div>
      <div v-else class="stats">
        <span v-if="active(j)">{{ j.mode==='direct' && j.prepared < j.total ? '已检查 '+j.prepared : '已处理 '+j.done }} / {{ j.total }}</span>
        <span>成功 {{ j.success }}</span>
        <span v-if="j.same">无需修改 {{ j.same }}</span>
        <span v-if="j.failed" :class="{warning:j.pending}">失败 {{ j.failed }} · 待处理 {{ j.pending }}</span>
        <button v-if="j.exceptions && !active(j)" class="exceptions" :aria-pressed="expanded===j.id && onlyExceptions"
          @click="filterExceptions(j)">{{ expanded===j.id && onlyExceptions ? '显示全部' : '只看例外' }} · {{ j.exceptions }}</button>
      </div>
      <progress v-if="active(j)" :value="j.mode==='direct' ? j.done+j.prepared : j.done" :max="j.mode==='direct' ? 2*j.total : j.total" />
      <small v-if="active(j) && j.current">{{ j.current }}</small>
      <p v-if="j.message" role="alert">{{ j.message }}</p>
      <div v-if="expanded===j.id && j.stale_selection" class="details">
        <div class="tools" v-for="r in j.items" :key="r.fileid">
          <span>{{ r.path }}</span>
          <button @click="emit('reopen',{storage:j.storage,directory:directory(r.path)})">打开所在目录</button>
        </div>
      </div>
      <div v-else-if="expanded===j.id" class="details">
        <p v-if="!j.items.length">正在准备任务…</p>
        <div v-else-if="!active(j)" class="tools">
          <label><input type="checkbox" :indeterminate="chosen(j).length>0 && chosen(j).length<scope(j).length"
            :checked="chosen(j).length===scope(j).length" @change="selected=$event.target.checked?scope(j).map(r=>r.path):[]" />
            {{ onlyExceptions ? '全选例外' : '全选' }} {{ scope(j).length }} 项</label>
          <button :disabled="!chosen(j).length" @click="reopen(chosen(j),j)">重新命名（{{ chosen(j).length }}）</button>
          <button :disabled="busy || !chosen(j).some(r=>r.id)" @click="restore(chosen(j))">恢复原名</button>
        </div>
        <div class="row" v-for="{node,r,open,count} in rows" :key="r.path"
          :style="{ '--level': Math.min(node.depth, 5) }" :class="{ branch:r.folder }">
          <input v-if="!active(j) && !(onlyExceptions && r.folder)" type="checkbox" :checked="count===node.branch.length"
            :indeterminate="count>0 && count<node.branch.length" :aria-label="'选择 '+basename(r.path)"
            @change="selected=selectBranch(selected,node,$event.target.checked)" />
          <button class="entry" :title="r.path" :aria-expanded="node.children.length ? open : undefined"
            :disabled="!node.children.length && (active(j) || (r.storage && r.folder))"
            @click="node.children.length ? toggleFolder(r.path) : emit('inspect',node.branch)">
            <span class="arrow">{{ node.children.length ? (open?'▾':'▸') : '' }}</span>
            <v-icon :icon="r.folder ? (open?'mdi-folder-open':'mdi-folder') : 'mdi-file-video-outline'"
              :color="r.folder?'primary':undefined" size="20" />
            <span class="name">
              <strong v-if="r.diff"><template v-for="(part,i) in r.diff.parts" :key="i">{{ part.prefix }}<mark
                v-if="part.changed" :title="part.expected ? '本季常见规格为 ' + part.expected : '本集新增'">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></strong>
              <strong v-else>{{ basename(r.path) }}</strong>
              <small v-if="r.diff?.missing.length"><mark class="missing">缺少 {{ r.diff.missing.join('、') }}</mark></small>
              <small v-if="r.original && r.original!==basename(r.path)">最初　{{ r.original }}</small>
              <span class="warning" v-if="r.error">{{ r.error }}</span>
            </span>
          </button>
          <span class="meta">
            <span v-if="r.folder && node.files">{{ node.files }} 个视频</span>
            <span v-if="r.state==='same'">无需修改</span>
            <span v-if="node.failed" class="warning">失败 {{ node.failed }}</span>
            <span v-if="r.folder && node.exceptions" class="warning">规格例外 {{ node.exceptions }}</span>
          </span>
          <template v-if="!active(j) && !(onlyExceptions && r.folder)">
            <button v-if="!r.storage || node.branch.some(x=>!x.folder)" class="link" @click="emit('inspect',node.branch)">预览</button>
            <button class="link retry" @click="reopen(node.branch,j)">重新命名</button>
            <details>
              <summary aria-label="更多操作">•••</summary>
              <div class="menu">
                <button class="mobile" @click="reopen(node.branch,j)">重新命名</button>
                <button @click="emit('reopen',{storage:r.storage,directory:directory(r.path)})">打开所在目录</button>
                <button v-if="r.id" @click="restore([r])">恢复原名</button>
                <button v-if="r.id && !r.storage" @click="forget(r)">删除记录</button>
              </div>
            </details>
          </template>
        </div>
      </div>
    </article>
    <footer v-if="pages>1"><button :disabled="page<=1" @click="page--">上一页</button>{{ page }} / {{ pages }}<button :disabled="page>=pages" @click="page++">下一页</button></footer>
  </section>
</template>

<style scoped>
dialog { margin:auto; border-radius:12px; border:1px solid var(--vn-line); padding:22px; width:min(410px,92vw); color:inherit; background:rgb(var(--v-theme-surface,255,255,255)) }
dialog::backdrop { background:#09091888 }
dialog footer { padding:20px 0 0; justify-content:flex-end }
.jobs { min-width:0; overflow-wrap:anywhere; padding-bottom:130px }
header,nav,.top,.actions,.tools,.row,footer,.stats,label { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
header { margin:4px 0 16px }
nav { margin-right:auto; gap:4px }
button,input[type=search] { font:inherit; color:inherit; border:1px solid var(--vn-line); padding:6px 12px; border-radius:8px; background:transparent; min-width:0 }
button,summary { cursor:pointer; font-size:13px }
button:hover,summary:hover { background:var(--vn-soft) }
button:disabled { opacity:.42; cursor:default }
button[aria-pressed=true],button.primary { color:rgb(var(--v-theme-primary,105,65,210)); background:var(--vn-accent-soft); font-weight:600 }
nav button,.heading,.link,.menu button { border:none }
input[type=search] { width:min(255px,74%); font-size:13px }
input[type=checkbox],progress { accent-color:var(--vn-accent) }
article { padding:16px 18px; border:1px solid var(--vn-line); border-radius:12px; margin-bottom:10px; background:rgb(var(--v-theme-surface,255,255,255)) }
.heading { flex:1; display:flex; align-items:center; gap:12px; text-align:left; padding:0; font-size:16px }
.heading:hover { background:transparent; color:rgb(var(--v-theme-primary,105,65,210)) }
.name { flex:1; min-width:0; display:grid; gap:4px }
small,.stats,.arrow { font-size:12px; opacity:.72; font-weight:400 }
mark,.exceptions { color:inherit; background:rgba(242,163,24,.21); border:1px solid #d9951a; border-radius:4px; padding:1px 4px; font-weight:700 }
mark { box-decoration-break:clone; -webkit-box-decoration-break:clone }
mark.missing { border-style:dashed }
button.exceptions { padding:3px 9px; border-radius:14px }
button.exceptions[aria-pressed=true],button.exceptions:hover { background:#ffc459; color:#382300 }
.stats { margin:9px 0 0 20px; gap:16px; font-size:13px }
.status { background:rgba(30,170,119,.14); border-radius:20px; padding:4px 10px; font-size:12px; font-weight:600 }
.status.live { background:var(--vn-accent-soft) }
.warning,[role=alert] { color:rgb(var(--v-theme-warning,164,88,0)); opacity:1 }
.status.warning { background:rgba(216,144,33,.12) }
progress { width:100%; height:7px; margin:12px 0 4px }
.tools,.row { margin-top:12px; border-top:1px solid var(--vn-line); padding-top:12px }
.tools { font-size:13px }
.row { flex-wrap:nowrap; gap:8px; margin:0; padding:7px 0 7px calc(var(--level) * 22px) }
.tools { padding-bottom:12px }
.entry { flex:1; display:flex; align-items:center; gap:8px; background:none; border:none; text-align:left; padding:4px; font-size:14px; overflow-wrap:anywhere }
.entry .arrow { width:10px }
.branch .entry strong { font-weight:700 }
.meta { display:flex; gap:8px; font-size:12px; opacity:.85 }
.meta:empty,.mobile { display:none }
.row:hover { background:var(--vn-soft) }
.row strong { font-weight:550 }
.link { color:rgb(var(--v-theme-primary,105,65,210)); padding:5px; white-space:nowrap }
details { position:relative }
summary { list-style:none; padding:6px; border-radius:6px }
.menu { display:grid; z-index:3; position:absolute; right:0; width:148px; padding:5px; border:1px solid var(--vn-line); background:rgb(var(--v-theme-surface,255,255,255)); border-radius:10px; box-shadow:0 6px 26px #0002 }
footer,.empty { justify-content:center; text-align:center; padding:25px }
@media(max-width:680px) {
  article { padding:12px }
  .heading { flex-basis:100% }
  .row { gap:3px; flex-wrap:wrap; padding-left:calc(var(--level) * 9px) }
  .entry { gap:4px; font-size:13px }
  .meta { order:1; width:100%; padding-left:48px }
  .retry { display:none }
  .mobile { display:block }
  .stats { margin-left:0; gap:10px }
}
</style>
