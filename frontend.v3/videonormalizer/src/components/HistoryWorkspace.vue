<script setup>
import { computed, ref, nextTick, watch, onMounted, onBeforeUnmount } from 'vue'
import { cloudRecords } from '../cloud.js'
import { active, createTaskFeed } from '../taskFeed.js'
import { historyTree, selectBranch, defaultSelection } from '../historyTree.js'
import { createClient, errText } from '../api.js'
import TaskProgress from './TaskProgress.vue'

const props = defineProps({ api:Object, pluginId:String, taskId:String })
const emit = defineEmits(['reopen','changed','inspect'])
const client = createClient(props.api, props.pluginId)
const feed = createTaskFeed(client)
const { page:result, expanded, detail, detailError, loading, error } = feed
const header = ref()
const actionError = ref('')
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
const selected = ref([])
const search = ref('')
const filter = ref('all')
const page = ref(1)
const pageSize = ref(20)
const changingPage = ref(false)
const labels = { queued:'排队中', running:'执行中', paused:'已暂停', interrupted:'已中断', completed:'已完成', cancelled:'已取消', partial:'待处理', resolved:'已处理' }
const filters = { all:'全部', active:'进行中', pending:'待处理', completed:'已完成' }
const visible = computed(() => changingPage.value ? [] :
  result.value.items.map(j => j.id === detail.value?.id ? detail.value : j))
const basename = path => path.split('/').pop()
const directory = path => path.slice(0,path.lastIndexOf('/')) || '/'
const onlyExceptions = ref(false)
const collapsed = ref(new Set())
const scope = j => onlyExceptions.value ? j.items.filter(r => r.exception) : j.items
const checked = computed(() => new Set(selected.value))
const chosen = computed(() => detail.value ? scope(detail.value).filter(r=>checked.value.has(r.path)) : [])
function filterExceptions(job) {
  if (expanded.value !== job.id) toggle(job)
  onlyExceptions.value = !onlyExceptions.value
  collapsed.value.clear()
}
const opened = ref(new Set())
const roots = computed(() => historyTree(detail.value?.items || []))
const rows = computed(() => {
  function flatten(nodes) {
    return nodes.flatMap(node => {
      if (onlyExceptions.value && !node.exceptions) return []
      const open = onlyExceptions.value ? !collapsed.value.has(node.item.path) : opened.value.has(node.item.path)
      const count = node.branch.filter(r => checked.value.has(r.path)).length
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
  if (expanded.value === job.id) feed.close()
  else feed.open(job.id)
}
watch(detail, (job, previous) => {
  if (!job) {
    selected.value = []
    opened.value.clear()
    collapsed.value.clear()
    return
  }
  if (!job.exceptions) onlyExceptions.value = false
  if (!previous || previous.id !== job.id || (active(previous) && !active(job))) {
    selected.value = defaultSelection(job).map(r => r.path)
  } else {
    const paths = new Set(job.items.map(r => r.path))
    selected.value = selected.value.filter(p => paths.has(p))
  }
})

let timer, version = 0, navigation = 0, focus = props.taskId || '', disposed = false
async function refresh() {
  clearTimeout(timer)
  const id = ++version
  await feed.load({ page:page.value, page_size:pageSize.value, status:filter.value, q:search.value.trim(), focus })
  if (id !== version) return
  if (!error.value) {
    changingPage.value = false
    page.value = result.value.page
    if (focus) {
      focus = ''
      await nextTick()
      header.value?.parentElement.querySelector('[aria-expanded=true].heading')?.scrollIntoView({ block:'center' })
    }
  }
  if (id === version && !document.hidden && (result.value.polling || error.value)) {
    timer = setTimeout(refresh, error.value ? 8000 : 1800)
  }
}
function goPage(number, status = filter.value, delay = 0) {
  clearTimeout(timer)
  ++version
  ++navigation
  changingPage.value = true
  feed.cancel()
  focus = actionError.value = message.value = ''
  page.value = number
  filter.value = status
  if (delay) timer = setTimeout(refresh, delay)
  else {
    refresh()
    if (header.value?.getBoundingClientRect().top < 0) header.value.scrollIntoView({ block:'start' })
  }
}
watch(search, () => goPage(1, filter.value, 260))
function visibilityChanged() {
  clearTimeout(timer)
  if (!document.hidden) refresh()
}
onMounted(() => {
  document.addEventListener('visibilitychange', visibilityChanged)
  refresh()
})
onBeforeUnmount(() => {
  disposed = true
  document.removeEventListener('visibilitychange', visibilityChanged)
  clearTimeout(timer)
  ++version
  feed.cancel()
})
async function quickAction(card, retryRestore = false) {
  if (busy.value) return
  const id = navigation
  busy.value = true
  actionError.value = ''
  try {
    const job = await feed.read(card.id, detail.value?.id === card.id ? detail.value : null)
    if (disposed || id !== navigation) return
    if (job.revision !== card.revision || active(job) || job.stale_selection ||
        !visible.value.some(j => j.id === card.id && j.revision === card.revision)) {
      actionError.value = '任务记录已更新，请核对后再操作。'
      await refresh()
      return
    }
    if (retryRestore) restore(job.items.filter(r=>r.state==='failed'))
    else reopen(defaultSelection(job), job)
  } catch (e) { actionError.value = errText(e) }
  finally { busy.value = false }
}
async function send(body) {
  if (busy.value) return
  busy.value = true
  actionError.value = message.value = ''
  try {
    const response = await client.post(body.storage ? 'cloud_task' : 'task',body)
    if (disposed) return
    if (response?.message) message.value = response.message
    if (body.mode) { page.value=1; filter.value='all'; search.value=''; feed.close(); await nextTick() }
    if (body.action==='forget') message.value='已删除记录，磁盘文件未变动。'
    await refresh()
    emit('changed')
  } catch(e) { actionError.value=errText(e) }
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
  if (records.length) ask('将 ' + records.length + (cloud ? ' 个 115 网盘项目' : ' 项') + '恢复最初名称和附加视频原位置？同名目标将跳过。', () => send({mode:'restore',...payload}))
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
    <header ref="header">
      <nav>
        <button v-for="(label,key) in filters" :key="key" :aria-pressed="filter===key" @click="goPage(1,key)">{{ label }} {{ result.counts[key] ?? 0 }}</button>
      </nav>
      <input type="search" v-model="search" placeholder="搜索作品、原名或当前名称" aria-label="搜索记录" />
      <button @click="refresh">刷新</button>
    </header>
    <div v-if="result.counts.all > 20 || search" class="pager">
      <small>共 {{ result.total }} 条</small>
      <select v-model.number="pageSize" aria-label="每页任务数" @change="goPage(1)">
        <option v-for="n in [20,50,100]" :key="n" :value="n">每页 {{ n }} 条</option>
      </select>
      <template v-if="result.pages > 1">
        <button :disabled="page <= 1" @click="goPage(page-1)" aria-label="上一页">‹</button>
        <select aria-label="跳转到任务页" :value="page" @change="goPage(Number($event.target.value))">
          <option v-for="n in result.pages" :key="n" :value="n">{{ n }} / {{ result.pages }}</option>
        </select>
        <button :disabled="page >= result.pages" @click="goPage(page+1)" aria-label="下一页">›</button>
      </template>
    </div>
    <p v-if="error || actionError" role="alert">{{ error || actionError }}</p>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="!visible.length && !error" class="empty">{{ loading || changingPage ? '读取任务中…':result.counts.all?'没有匹配的任务':'还没有改名任务' }}</p>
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
          <button v-if="j.can_reconcile" class="primary" :disabled="busy" @click="control(j,'reconcile')">核对目录</button>
          <button :disabled="busy" @click="control(j,'dismiss')">忽略提醒</button>
        </div>
        <button class="primary" :disabled="busy" v-else-if="j.storage && j.mode==='restore' && j.pending" @click="quickAction(j,true)">重试恢复</button>
        <button class="primary" :disabled="busy" v-else-if="!j.stale_selection && j.total" @click="quickAction(j)">重新命名</button>
        <button @click="toggle(j)">{{ expanded===j.id?'收起':'详情' }}</button>
      </div>
      <div v-if="j.stale_selection" class="stats">
        <span v-if="!j.pending">已忽略过期选择，网盘未改动。</span>
        <span v-else-if="j.can_reconcile">旧目录已失效，本次未改名。核对 115 目录 ID 后可找回原任务记录。</span>
        <span v-else>目录已变化，本批未改名。请刷新文件浏览后重新选择。</span>
      </div>
      <div v-else-if="!active(j) || j.done || j.progress?.probed" class="stats">
        <template v-if="j.mode==='direct' && j.progress?.files && j.progress.stage!=='scan'">
          <span>规格确认 {{ j.progress.probed }} / {{ j.progress.files }}<template v-if="j.progress.cached">（缓存 {{ j.progress.cached }}）</template></span>
          <span>识别通过 {{ j.progress.recognized }} / {{ j.progress.files }}</span>
        </template>
        <span v-if="!active(j) || j.done">成功 {{ j.success }}</span>
        <span v-if="j.extras">含附加内容 {{ j.extras }} 项</span>
        <span v-if="j.same">无需修改 {{ j.same }}</span>
        <span v-if="j.failed" :class="{warning:j.pending}">失败 {{ j.failed }} · 待处理 {{ j.pending }}</span>
        <button v-if="j.exceptions && !active(j)" class="exceptions" :aria-pressed="expanded===j.id && onlyExceptions"
          @click="filterExceptions(j)">{{ expanded===j.id && onlyExceptions ? '显示全部' : '只看例外' }} · {{ j.exceptions }}</button>
      </div>
      <TaskProgress v-if="active(j) && (j.state!=='queued' || j.done || j.prepared)" :job="j" />
      <p v-if="j.message" role="alert">{{ j.message }}</p>
      <div v-if="expanded===j.id && !j.items" class="details tools">
        <template v-if="detailError"><span role="alert">{{ detailError }}</span><button @click="feed.open(j.id)">重试</button></template>
        <small v-else role="status">正在读取明细…</small>
      </div>
      <div v-else-if="expanded===j.id && j.stale_selection" class="details">
        <div class="tools" v-for="r in j.items" :key="r.fileid">
          <span>{{ r.path }}</span>
          <button @click="emit('reopen',{storage:j.storage,directory:directory(r.path)})">打开所在目录</button>
        </div>
      </div>
      <div v-else-if="expanded===j.id" class="details">
        <p v-if="!j.items.length">正在准备任务…</p>
        <div v-else-if="!active(j)" class="tools">
          <label><input type="checkbox" :indeterminate="chosen.length>0 && chosen.length<scope(j).length"
            :checked="chosen.length===scope(j).length" @change="selected=$event.target.checked?scope(j).map(r=>r.path):[]" />
            {{ onlyExceptions ? '全选例外' : '全选' }} {{ scope(j).length }} 项</label>
          <button :disabled="!chosen.length" @click="reopen(chosen,j)">重新命名（{{ chosen.length }}）</button>
          <button :disabled="busy || !chosen.some(r=>r.id)" @click="restore(chosen)">恢复原名或位置</button>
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
              <small v-if="r.extra">附加内容 · {{ r.extra }} · {{ r.state==='ok' ? (j.mode==='restore' ? '已恢复原位' : '已归类') : r.state==='same' ? '保留原位' : '未归类' }}</small>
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
                <button v-if="r.id" @click="restore([r])">{{ r.extra ? '恢复原位' : '恢复原名' }}</button>
                <button v-if="r.id && !r.storage" @click="forget(r)">删除记录</button>
              </div>
            </details>
          </template>
        </div>
      </div>
    </article>
    <footer v-if="result.pages>1"><button :disabled="page<=1" @click="goPage(page-1)">上一页</button>{{ page }} / {{ result.pages }}<button :disabled="page>=result.pages" @click="goPage(page+1)">下一页</button></footer>
  </section>
</template>

<style scoped>
dialog { margin:auto; border-radius:12px; border:1px solid var(--vn-line); padding:22px; width:min(410px,92vw); color:inherit; background:rgb(var(--v-theme-surface,255,255,255)) }
dialog::backdrop { background:#09091888 }
dialog footer { padding:20px 0 0; justify-content:flex-end }
.jobs { min-width:0; overflow-wrap:anywhere; padding-bottom:130px }
header,nav,.top,.actions,.tools,.row,footer,.stats,label { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
header { margin:4px 0 16px; scroll-margin-top:84px }
.pager { display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin:-4px 0 12px; font-size:13px }
.pager small { margin-right:auto }
.pager button { padding:1px 10px; font-size:18px; line-height:24px }
.pager select { appearance:auto; cursor:pointer; color:inherit; background:rgb(var(--v-theme-surface,255,255,255)); padding:3px 6px; border:1px solid var(--vn-line); border-radius:7px }
nav { margin-right:auto; gap:4px }
button,input[type=search] { font:inherit; color:inherit; border:1px solid var(--vn-line); padding:6px 12px; border-radius:8px; background:transparent; min-width:0 }
button,summary { cursor:pointer; font-size:13px }
button:hover,summary:hover { background:var(--vn-soft) }
button:disabled { opacity:.42; cursor:default }
button[aria-pressed=true],button.primary { color:rgb(var(--v-theme-primary,105,65,210)); background:var(--vn-accent-soft); font-weight:600 }
nav button,.heading,.link,.menu button { border:none }
input[type=search] { width:min(255px,74%); font-size:13px }
input[type=checkbox] { accent-color:var(--vn-accent) }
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
