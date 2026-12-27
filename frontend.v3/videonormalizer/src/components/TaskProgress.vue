<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { progressView } from '../taskProgress.js'

const props = defineProps({ job:{type:Object, required:true} })
const now = ref(Date.now()/1000)
const view = computed(() => progressView(props.job, now.value))
let timer
function tick() { now.value = Date.now()/1000 }
function syncClock() {
  clearInterval(timer)
  const p = props.job.progress
  tick()
  if (!document.hidden && props.job.state === 'running' && (p?.eta_at || p?.wait?.until))
    timer = setInterval(tick, 1000)
}
watch(() => props.job, syncClock)
onMounted(() => {
  document.addEventListener('visibilitychange', syncClock)
  syncClock()
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', syncClock)
})
</script>

<template>
  <div class="progress-box">
    <div class="phase">
      <strong v-if="view.stage">{{ view.stage }}</strong>
      <span>{{ view.count }}</span>
      <span v-if="view.eta" class="eta" role="timer">{{ view.eta }}</span>
    </div>
    <progress :aria-label="view.count" :value="view.total ? view.done : undefined" :max="view.total || 1" />
    <div class="context" v-if="view.wait || job.current">
      <span v-if="view.wait" class="wait" :class="{delay:['network','rate_limit'].includes(job.progress.wait.reason)}">{{ view.wait }}</span>
      <span v-if="job.current && job.state !== 'queued'" class="current">{{ job.current }}</span>
    </div>
  </div>
</template>

<style scoped>
.progress-box { margin:13px 0 0 20px; display:grid; gap:7px; min-width:0; font-size:13px; font-variant-numeric:tabular-nums }
.phase,.context { display:flex; align-items:baseline; flex-wrap:wrap; gap:4px 14px }
.phase strong { font-size:14px }
.eta { margin-left:auto; font-weight:500 }
progress { width:100%; height:7px; accent-color:var(--vn-accent) }
.current { min-width:0; overflow-wrap:anywhere; opacity:.74 }
.wait { font-weight:500 }
.delay { color:rgb(var(--v-theme-warning,164,88,0)); font-weight:600 }
@media (max-width:680px) {
  .progress-box { margin-left:0 }
  .eta { margin-left:0 }
  .context { flex-direction:column }
}
</style>
