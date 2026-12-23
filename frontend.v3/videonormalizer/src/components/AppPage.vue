<script setup>
import VideoNormalizerPanel from './VideoNormalizerPanel.vue'

const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
  navKey: { type: String, default: 'main' },
})

const emit = defineEmits(['action'])
</script>

<template>
  <div class="vn-apppage">
    <VideoNormalizerPanel
      :api="props.api"
      :plugin-id="props.pluginId"
      view="app"
      :show-settings="true"
      @action="emit('action')"
    />
  </div>
</template>

<style scoped>
.vn-apppage {
  width: 100%;
  min-width: 0;
  padding: 18px 20px 24px;
}

@media (max-width: 640px) {
  .vn-apppage { padding: 10px 10px 18px; }
}
</style>
