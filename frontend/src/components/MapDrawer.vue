<!--
  地图模式左侧物品栏：与列表模式的筛选栏同位（贴顶栏下方、sticky 置顶）。
  未选中楼栋时展示全部待认领物品，选中后替换为该楼栋物品；底部保留教学楼装饰图。
-->
<template>
  <aside id="map-results" class="map-drawer" aria-label="物品列表">
    <header class="map-drawer__head">
      <div class="map-drawer__title" aria-live="polite">
        <strong>{{ active ? active.name : MESSAGES.MAP_ALL_ITEMS }}</strong>
        <span class="map-drawer__count">{{ count }} {{ MESSAGES.MAP_COUNT_UNIT }}</span>
      </div>
      <button
        v-if="active"
        class="map-drawer__close"
        type="button"
        :aria-label="MESSAGES.MAP_CLOSE_DRAWER"
        @click="emit('close')"
      >
        ×
      </button>
    </header>

    <p v-if="items.length === 0" class="map-drawer__empty">
      {{ active ? MESSAGES.MAP_GROUP_EMPTY : MESSAGES.MAP_EMPTY }}
    </p>
    <ul v-else class="map-drawer__list">
      <li v-for="item in items" :key="item.id">
        <ItemCard :item="item" />
      </li>
    </ul>

    <img class="map-drawer__gate" :src="sidebarGate" alt="" aria-hidden="true" />
  </aside>
</template>

<script setup lang="ts">
import ItemCard from '@/components/ItemCard.vue'
import type { ItemSummary, MapLocationGroup } from '@/api/types'
import { MESSAGES } from '@/constants/messages'
import sidebarGate from '@/assets/decor/sidebar-gate.webp'

defineProps<{
  items: ItemSummary[]
  count: number
  active: MapLocationGroup | null
}>()

const emit = defineEmits<{ close: [] }>()
</script>

<style scoped>
.map-drawer {
  display: flex;
  flex: 0 0 360px;
  width: 360px;
  flex-direction: column;
  align-self: flex-start;
  position: sticky;
  top: 76px;
  max-height: calc(100vh - 160px);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.map-drawer__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-sm) var(--lf-spacing-md);
  border-bottom: 1px solid var(--lf-color-border);
}

.map-drawer__title {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-xs) var(--lf-spacing-sm);
  align-items: baseline;
}

.map-drawer__count {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.map-drawer__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--lf-radius-sm);
  background: transparent;
  color: var(--lf-color-text-secondary);
  font-size: 20px;
  cursor: pointer;
}

.map-drawer__close:hover {
  background: var(--lf-color-bg);
  color: var(--lf-color-text);
}

.map-drawer__empty {
  margin: 0;
  padding: var(--lf-spacing-lg);
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  text-align: center;
}

.map-drawer__list {
  display: grid;
  flex: 1 1 auto;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--lf-spacing-sm);
  margin: 0;
  padding: var(--lf-spacing-md);
  list-style: none;
  min-height: 0;
  overflow-y: auto;
}

.map-drawer__gate {
  width: calc(100% - var(--lf-spacing-md) * 2);
  height: 150px;
  margin: 0 var(--lf-spacing-md) var(--lf-spacing-md);
  object-fit: cover;
  object-position: center bottom;
  opacity: 0.9;
  mask-image: linear-gradient(180deg, transparent 0%, rgb(0 0 0 / 85%) 30%);
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, rgb(0 0 0 / 85%) 30%);
  border-radius: var(--lf-radius-lg);
  pointer-events: none;
}

@media (max-width: 900px) {
  .map-drawer {
    position: static;
    order: 1;
    flex: none;
    width: 100%;
    max-height: none;
  }

  .map-drawer__gate {
    display: none;
  }
}
</style>
