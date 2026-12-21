<!--
  地图舞台：背景底图 + 楼栋点位叠加 + 图例 + 加载/错误/空态。
  数据与选中状态由大厅页统一管理，通过 props 传入、事件回传。
-->
<template>
  <div class="campus-map__stage">
    <img class="campus-map__bg" :src="bgUrl" alt="" aria-hidden="true" />

    <!-- 楼栋点位：按字典坐标叠加在背景图上 -->
    <div class="campus-map__layer">
      <div
        v-for="group in groups"
        :key="group.code"
        class="pin"
        :class="{ 'is-active': active?.code === group.code }"
        :style="pinStyle(group)"
        @click="emit('select', group)"
      >
        <span class="pin__dot" :class="group.count > 0 ? 'is-hot' : 'is-empty'">
          {{ group.count || '' }}
        </span>
        <span class="pin__name">{{ group.name }}</span>
        <span class="pin__tip">{{ group.name }}（{{ group.count }} 件）</span>
      </div>

      <!-- 未归入预置楼栋的物品：收进右下角兜底分组 -->
      <div
        v-if="otherGroup && otherGroup.count > 0"
        class="pin pin--other"
        :style="otherStyle"
        @click="emit('select', otherGroup)"
      >
        <span class="pin__dot is-hot">{{ otherGroup.count }}</span>
        <span class="pin__name">{{ MESSAGES.MAP_OTHER }}</span>
      </div>
    </div>

    <!-- 图例 -->
    <div class="campus-map__legend" aria-hidden="true">
      <div class="legend__zones">
        <span v-for="meta in ZONE_META" :key="meta.zone" class="legend__item">
          <span class="legend__swatch" :style="{ background: meta.color }" />{{ meta.label }}
        </span>
      </div>
      <div class="legend__status">
        <span class="legend__item">
          <span class="legend__swatch legend__swatch--hot" />{{ MESSAGES.MAP_LEGEND_HOT }}
        </span>
        <span class="legend__item">
          <span class="legend__swatch legend__swatch--empty" />{{ MESSAGES.MAP_LEGEND_EMPTY }}
        </span>
      </div>
    </div>

    <p v-if="loading" class="campus-map__state">{{ MESSAGES.MAP_LOADING }}</p>
    <div v-else-if="errorText" class="campus-map__state campus-map__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="campus-map__btn" type="button" @click="emit('reload')">{{ MESSAGES.HALL_RETRY }}</button>
    </div>
    <p v-else-if="totalCount === 0" class="campus-map__state">{{ MESSAGES.MAP_EMPTY }}</p>
  </div>
</template>

<script setup lang="ts">
import type { MapLocationGroup } from '@/api/types'
import { MESSAGES } from '@/constants/messages'
import bgUrl from '@/assets/campus-map-bg.png'

defineProps<{
  groups: MapLocationGroup[]
  otherGroup: MapLocationGroup | null
  active: MapLocationGroup | null
  loading: boolean
  errorText: string
  totalCount: number
}>()

const emit = defineEmits<{
  select: [group: MapLocationGroup]
  reload: []
}>()

/** 分区元数据：与背景图地块配色一致，仅用于图例展示 */
const ZONE_META = [
  { zone: 'LIVING', label: '生活区', color: '#E8C96A' },
  { zone: 'SPORTS', label: '运动区', color: '#7FB6D9' },
  { zone: 'CORE', label: '核心公共区', color: '#C9A886' },
  { zone: 'TEACHING', label: '教学区', color: '#A99CCB' },
  { zone: 'COLLEGE', label: '学院楼群', color: '#9CC49A' },
] as const

/** 字典坐标归一化范围：x 0~1000，y 0~750（与背景图 4:3 比例对应） */
const X_MAX = 1000
const Y_MAX = 750

function pinStyle(group: MapLocationGroup): Record<string, string> {
  const x = group.x ?? X_MAX / 2
  const y = group.y ?? Y_MAX / 2
  return {
    left: `${(x / X_MAX) * 100}%`,
    top: `${(y / Y_MAX) * 100}%`,
  }
}

const otherStyle: Record<string, string> = { left: '93%', top: '90%' }
</script>

<style scoped>
.campus-map__stage {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
}

.campus-map__bg {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
}

.campus-map__layer {
  position: absolute;
  inset: 0;
}

.pin {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.pin__dot {
  min-width: 28px;
  height: 20px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  transition: fill 0.18s ease, stroke 0.18s ease, background 0.18s ease;
}

.pin__dot.is-hot {
  background: var(--lf-color-primary);
  color: #fff;
}

.pin__dot.is-empty {
  background: #fffdfa;
  color: var(--lf-color-text-muted);
  border: 1px solid var(--lf-color-border);
}

.pin__name {
  font-size: 10.5px;
  line-height: 1.2;
  color: var(--lf-color-text-secondary);
  background: rgb(255 255 255 / 78%);
  border-radius: 4px;
  padding: 1px 4px;
  white-space: nowrap;
  pointer-events: none;
}

.pin__tip {
  position: absolute;
  left: 50%;
  bottom: 100%;
  transform: translateX(-50%);
  margin-bottom: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  background: rgb(40 40 40 / 88%);
  color: #fff;
  font-size: 11px;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.16s ease;
}

.pin:hover .pin__tip,
.pin.is-active .pin__tip {
  opacity: 1;
}

.pin:hover .pin__dot.is-hot,
.pin.is-active .pin__dot.is-hot {
  background: var(--lf-color-primary-hover);
}

.pin:hover .pin__dot.is-empty,
.pin.is-active .pin__dot.is-empty {
  stroke: var(--lf-color-primary);
}

.pin--other {
  cursor: pointer;
}

.campus-map__legend {
  position: absolute;
  left: 14px;
  bottom: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  align-items: center;
  padding: 8px 12px;
  border-radius: var(--lf-radius-md);
  background: rgb(255 255 255 / 82%);
  pointer-events: none;
}

.legend__zones,
.legend__status {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  align-items: center;
}

.legend__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--lf-color-text-secondary);
}

.legend__swatch {
  width: 16px;
  height: 12px;
  border-radius: 3px;
}

.legend__swatch--hot {
  background: var(--lf-color-primary);
}

.legend__swatch--empty {
  background: #fffdfa;
  border: 1px solid var(--lf-color-border);
}

.campus-map__state {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: center;
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  background: rgb(255 255 255 / 72%);
}

.campus-map__state--error {
  color: var(--lf-color-danger);
}

.campus-map__btn {
  height: 32px;
  padding: 0 14px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
}
</style>
