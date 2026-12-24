<script setup>
import { computed, ref } from 'vue'

const props = defineProps({ items: Array, fallback: Object })
const broken = ref('')
const works = computed(() => new Set(props.items.map(({ recognized: r }) =>
  r?.tmdb_id || [r?.title, r?.year, r?.type].join('|'))))
const work = computed(() => works.value.size === 1 ? props.items[0]?.recognized || props.fallback : null)
const poster = computed(() => {
  const path = work.value?.poster_path || ''
  if (/^https:\/\/image\.tmdb\.org\//.test(path)) return path
  return /^\/[\w.-]+$/.test(path) ? 'https://image.tmdb.org/t/p/w154' + path : ''
})
const subtitle = computed(() => {
  const r = work.value
  const seasons = new Set(props.items.map(i => i.recognized?.season).filter(s => s != null))
  const season = r?.type === '电视剧' && seasons.size === 1 ? '第 ' + [...seasons][0] + ' 季' : ''
  return [r?.en_title !== r?.title && r?.en_title, r?.year, r?.type, season,
    props.items.length > 1 && props.items.length + ' 个文件'].filter(Boolean).join(' · ')
})
</script>

<template>
  <header class="work">
    <img v-if="poster && poster !== broken" :src="poster" alt="" referrerpolicy="no-referrer" @error="broken = poster" />
    <div>
      <strong>{{ work?.title || (works.size > 1 ? '多部作品或识别结果不一致' : '待识别') }}</strong>
      <p v-if="subtitle">{{ subtitle }}</p>
    </div>
    <slot />
  </header>
</template>

<style scoped>
.work { display:flex; align-items:center; gap:14px; padding:6px 0 18px }
img { width:48px; height:70px; border-radius:6px; object-fit:cover }
div { flex:1; min-width:0; overflow-wrap:anywhere }
strong { font-size:1.25rem; line-height:1.4 }
p { margin:4px 0 0; opacity:.72; font-size:.875rem }
</style>
