<script setup>
import VideoNormalizerPanel from './VideoNormalizerPanel.vue'

const props = defineProps({
  api: { type: Object, default: () => ({}) },
  pluginId: { type: String, default: 'VideoNormalizer' },
  sourcePluginId: { type: String, default: '' },
})

const emit = defineEmits(['action', 'switch', 'close'])
</script>

<template>
  <div class="vn-page-shell">
    <VideoNormalizerPanel
      :api="props.api"
      :plugin-id="props.pluginId"
      :source-plugin-id="props.sourcePluginId"
      view="page"
      @action="emit('action')"
    />
  </div>
</template>

<style scoped>
.vn-page-shell {
  width: 100%;
  min-width: 0;
  padding: 2px;
}
</style>
