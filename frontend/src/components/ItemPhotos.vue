<template>
  <div class="photos" :class="{ 'photos--review': review }">
    <button
      v-for="(url, index) in urls"
      :key="url"
      class="photo"
      type="button"
      :aria-label="`放大查看${item.title}第 ${index + 1} 张图片`"
      @click="preview(index)"
    >
      <img v-if="!missing.has(url)" v-item-image="url" :alt="item.title" @error="missing.add(url)" />
      <span v-else>{{ MESSAGES.DETAIL_NO_IMAGE }}</span>
    </button>
    <span v-if="!urls.length" class="photo">{{ MESSAGES.DETAIL_NO_IMAGE }}</span>
    <dialog ref="dialog" :aria-label="item.title" @close="active = ''">
      <img v-if="active" v-item-image="active" :alt="item.title" />
      <form method="dialog"><button>{{ MESSAGES.NOTICE_CLOSE }}</button></form>
    </dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ItemDetail } from '@/api/types'
import { MESSAGES } from '@/constants/messages'

const props = defineProps<{ item: ItemDetail; review?: boolean }>()
const urls = computed(() => props.item.images?.length
  ? props.item.images
  : props.item.coverImageUrl ? [props.item.coverImageUrl] : [])
const missing = ref(new Set<string>())
const dialog = ref<HTMLDialogElement>()
const active = ref('')
function preview(index: number) {
  const url = urls.value[index]
  if (!url || missing.value.has(url)) return
  active.value = url
  dialog.value?.showModal()
}
</script>

<style scoped>
.photos { display: grid; align-content: start; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.photos--review { grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); }
.photo {
  display: grid;
  place-items: center;
  width: 100%;
  min-width: 0;
  aspect-ratio: 4 / 3;
  padding: 0;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  color: var(--lf-color-text-muted);
  background: var(--lf-color-bg);
  overflow: hidden;
  cursor: zoom-in;
}
.photos:not(.photos--review) .photo:first-child { grid-column: 1 / -1; }
.photos--review .photo { max-width: 320px; }
.photo img { width: 100%; height: 100%; min-height: 0; object-fit: contain; }
dialog { border: 0; border-radius: var(--lf-radius-lg); padding: 10px; }
dialog::backdrop { background: rgb(20 34 59 / 65%); }
dialog img { display: block; max-width: 82vw; max-height: 74dvh; margin: auto; }
form { text-align: right; margin-top: 10px; }
form button { padding: 8px 16px; color: white; background: var(--lf-color-primary); border: 0; border-radius: 5px; cursor: pointer; }
</style>
