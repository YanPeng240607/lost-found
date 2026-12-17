<!-- 大厅物品卡片：只渲染公开字段（类别、图片、地点、日期、简要描述），不含隐藏核验信息 -->
<template>
  <RouterLink class="item-card" :to="{ name: 'item-detail', params: { id: item.id } }">
    <div class="item-card__cover">
      <img
        v-if="item.coverImageUrl && !imageFailed"
        class="item-card__img"
        v-item-image="item.coverImageUrl"
        :alt="item.title"
        loading="lazy"
        @error="imageFailed = true"
      />
      <span v-else class="item-card__placeholder">{{ item.category }}</span>
    </div>

    <div class="item-card__body">
      <h3 class="item-card__title">{{ item.title }}</h3>
      <p class="item-card__desc">{{ item.description }}</p>

      <dl class="item-card__meta">
        <div class="item-card__meta-row">
          <dt>{{ MESSAGES.FIELD_PLACE }}</dt>
          <dd>{{ item.pickupPlace }}</dd>
        </div>
        <div class="item-card__meta-row">
          <dt>{{ MESSAGES.FIELD_PICKUP_DATE }}</dt>
          <dd>{{ formatDate(item.pickupDate) }}</dd>
        </div>
      </dl>

      <footer class="item-card__foot">
        <StatusTag :status="item.itemStatus" />
        <span v-if="isClaimPaused" class="item-card__paused">{{ MESSAGES.HALL_CLAIM_PAUSED }}</span>
      </footer>
    </div>
  </RouterLink>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import StatusTag from '@/components/StatusTag.vue'
import type { ItemSummary } from '@/api/types'
import { MESSAGES } from '@/constants/messages'
import { canSubmitClaim } from '@/constants/status'
import { formatDate } from '@/utils/time'

const props = defineProps<{
  item: ItemSummary
}>()

/** 图片加载失败时退回类别占位，避免出现破图 */
const imageFailed = ref(false)

/** 处理中/待交接可展示但暂停申请，卡片上直接说明，别让用户点进详情才发现 */
const isClaimPaused = computed(() => !canSubmitClaim(props.item.itemStatus))
</script>

<style scoped>
.item-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  height: 100%;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  color: inherit;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}

.item-card:hover {
  border-color: var(--lf-color-primary);
  box-shadow: var(--lf-shadow-md);
  transform: translateY(-2px);
}

.item-card__cover {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 4 / 3;
  background: var(--lf-color-bg);
  border-bottom: 1px solid var(--lf-color-border);
}

.item-card__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.item-card__placeholder {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.item-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-md);
}

.item-card__title {
  margin: 0;
  font-size: var(--lf-font-size-lg);
  line-height: 1.4;
}

.item-card__desc {
  display: -webkit-box;
  overflow: hidden;
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.item-card__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.item-card__meta-row {
  display: flex;
  gap: var(--lf-spacing-xs);
}

.item-card__meta-row dt {
  flex: none;
  color: var(--lf-color-text-muted);
}

.item-card__meta-row dd {
  overflow: hidden;
  margin: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-card__foot {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  margin-top: auto;
  padding-top: var(--lf-spacing-sm);
}

.item-card__paused {
  color: var(--lf-color-warning);
  font-size: var(--lf-font-size-sm);
}
</style>
