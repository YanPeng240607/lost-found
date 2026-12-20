<!--
  大厅物品卡片：只渲染公开字段（类别、图片、大致拾得地点、拾得日期），不含隐藏核验信息。
  卡片正文只留地点与日期，标题/描述/完整信息点进详情看；无图或图片未就绪时用类别图标占位。
-->
<template>
  <RouterLink class="item-card" :to="{ name: 'item-detail', params: { id: item.id } }" :aria-label="ariaLabel">
    <div class="item-card__cover" :style="coverStyle">
      <!-- 占位层常驻底层：无图/加载中/图片失败都可见，图片就绪后覆盖其上 -->
      <span class="item-card__placeholder" aria-hidden="true">
        <span class="item-card__glyph">
          <svg
            viewBox="0 0 24 24"
            width="40"
            height="40"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path v-for="(d, index) in glyphPaths" :key="index" :d="d" />
          </svg>
        </span>
      </span>

      <img
        v-if="hasImage"
        class="item-card__img"
        :class="{ 'is-loaded': loaded }"
        v-item-image="item.coverImageUrl ?? ''"
        :alt="item.title"
        loading="lazy"
        @load="loaded = true"
        @error="onImageError"
      />
    </div>

    <div class="item-card__body">
      <dl class="item-card__meta">
        <div class="item-card__meta-row">
          <dt aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z" />
              <circle cx="12" cy="10" r="2.4" />
            </svg>
            <span class="item-card__sr">{{ MESSAGES.FIELD_PLACE }}</span>
          </dt>
          <dd :title="item.pickupPlace">{{ item.pickupPlace }}</dd>
        </div>
        <div class="item-card__meta-row">
          <dt aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
              <path d="M3.5 9.5h17M8 3v4M16 3v4" />
            </svg>
            <span class="item-card__sr">{{ MESSAGES.FIELD_PICKUP_DATE }}</span>
          </dt>
          <dd>{{ dateText }}</dd>
        </div>
      </dl>

      <footer class="item-card__foot">
        <span class="item-card__category">{{ item.category }}</span>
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
import { getCategoryVisual } from '@/constants/category-visual'
import type { CategoryGlyph } from '@/constants/category-visual'
import { MESSAGES } from '@/constants/messages'
import { canSubmitClaim } from '@/constants/status'
import { formatDate } from '@/utils/time'

const props = defineProps<{
  item: ItemSummary
}>()

/** 类别配色与图标（未知类别回落「其他」） */
const visual = computed(() => getCategoryVisual(props.item.category))

/** 简洁线条图标，底色交给 cover 的棕色渐变 */
const GLYPH_PATHS: Record<CategoryGlyph, string[]> = {
  device: [
    'M4 15v-3a8 8 0 0 1 16 0v3',
    'M3 15a2 2 0 0 1 2-2h1v7H5a2 2 0 0 1-2-2z',
    'M21 15a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2z',
  ],
  card: [
    'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    'M8.5 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    'M5.5 16.5c.5-1.6 1.6-2.5 3-2.5s2.5.9 3 2.5',
    'M14 10h5M14 14h5',
  ],
  umbrella: ['M12 3v1', 'M4 12a8 8 0 0 1 16 0z', 'M12 12v6.5a2 2 0 0 0 4 0'],
  book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
  clothes: ['M8 4 4 6.5 5.5 10 8 9v10h8V9l2.5 1L20 6.5 16 4a4 4 0 0 1-8 0z'],
  other: ['M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z', 'M3.5 7.5 12 12l8.5-4.5', 'M12 12v9'],
}

const coverStyle = computed(() => ({
  '--cat-fg': visual.value.fg,
}))

const glyphPaths = computed(() => GLYPH_PATHS[visual.value.glyph])

const hasImage = computed(() => Boolean(props.item.coverImageUrl))

/** 图片是否已加载成功（控制淡入；失败时保持 0，露出底层类别占位） */
const loaded = ref(false)

function onImageError(): void {
  loaded.value = false
}

const dateText = computed(() => formatDate(props.item.pickupDate))

/** 卡片不再展示标题，用 aria-label 把物品名带给读屏 */
const ariaLabel = computed(() =>
  [props.item.title, props.item.category, props.item.pickupPlace, dateText.value].filter(Boolean).join('，'),
)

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
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}

.item-card:hover {
  border-color: var(--lf-color-primary);
  box-shadow: var(--lf-shadow-md);
  transform: translateY(-2px);
}

.item-card:focus-visible {
  outline: none;
  border-color: var(--lf-color-primary);
  box-shadow: 0 0 0 3px rgb(61 122 104 / 22%);
}

/* ---------------- 封面区 ---------------- */

.item-card__cover {
  position: relative;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  background: var(--lf-color-bg);
  border-bottom: 1px solid var(--lf-color-border);
}

.item-card__placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--cat-fg, var(--lf-color-text-muted));
}

.item-card__glyph {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 76px;
  height: 76px;
  border: 1px solid var(--lf-color-border);
  border-radius: 50%;
  background: var(--lf-color-surface);
}

.item-card__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.28s ease, transform 0.35s ease;
}

.item-card__img.is-loaded {
  opacity: 1;
}

.item-card:hover .item-card__img {
  transform: scale(1.03);
}

/* 类别角标：暖棕底，与状态标签并排，排在状态前面 */
.item-card__category {
  flex: none;
  padding: 1px 9px;
  border-radius: 999px;
  background: rgb(107 81 56 / 88%);
  color: #fffaf1;
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

/* ---------------- 信息区 ---------------- */

.item-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
}

.item-card__meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 20px;
}

.item-card__meta-row {
  display: flex;
  gap: 6px;
  align-items: center;
  height: 20px;
}

.item-card__meta-row dt {
  display: flex;
  flex: none;
  align-items: center;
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
  flex-wrap: wrap;
  gap: 6px var(--lf-spacing-sm);
  align-items: center;
  margin-top: auto;
  padding-top: 8px;
}

.item-card__paused {
  color: var(--lf-color-warning);
  font-size: var(--lf-font-size-sm);
}

/* 读屏文字：视觉隐藏，保留字段名 */
.item-card__sr {
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .item-card,
  .item-card__img {
    transition: none;
  }

  .item-card:hover {
    transform: none;
  }

  .item-card:hover .item-card__img {
    transform: none;
  }
}
</style>
