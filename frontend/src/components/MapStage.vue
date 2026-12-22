<!--
  地图舞台：背景底图 + 楼栋点位叠加 + 图例 + 加载/错误/空态。
  数据与选中状态由大厅页统一管理，通过 props 传入、事件回传。
-->
<template>
  <div class="campus-map__stage">
    <div class="campus-map__surface">
      <img class="campus-map__bg" :src="bgUrl" alt="浙江工商大学下沙校区校园地图" />
      <button
        v-for="group in groups"
        :key="group.code"
        type="button"
        class="pin"
        :class="{ 'is-active': active?.code === group.code }"
        :style="pinStyle(group)"
        :aria-label="groupLabel(group)"
        :aria-pressed="active?.code === group.code"
        aria-controls="map-results"
        @click="emit('select', group)"
      >
        <span class="pin__dot" :class="group.count > 0 ? 'is-hot' : 'is-empty'">
          {{ group.count || '' }}
        </span>
        <span class="pin__tip" aria-hidden="true">{{ groupLabel(group) }}</span>
      </button>
      <p v-if="loading" class="campus-map__state">{{ MESSAGES.MAP_LOADING }}</p>
      <div v-else-if="errorText" class="campus-map__state campus-map__state--error" role="alert">
        <p>{{ errorText }}</p>
        <button class="campus-map__btn" type="button" @click="emit('reload')">{{ MESSAGES.HALL_RETRY }}</button>
      </div>
    </div>

    <div v-if="groups.length" class="campus-map__controls">
      <label for="map-building">{{ MESSAGES.MAP_BUILDING }}</label>
      <select
        id="map-building"
        :value="active?.code === otherGroup?.code ? '' : active?.code ?? ''"
        aria-controls="map-results"
        @change="selectGroup(($event.target as HTMLSelectElement).value)"
      >
        <option value="">{{ MESSAGES.MAP_ALL_ITEMS }}</option>
        <optgroup v-for="zone in ZONE_META" :key="zone.zone" :label="zone.label">
          <option v-for="group in groups.filter((entry) => entry.zone === zone.zone)" :key="group.code" :value="group.code">
            {{ groupLabel(group) }}
          </option>
        </optgroup>
      </select>
      <button
        v-if="otherGroup && otherGroup.count > 0"
        class="campus-map__btn"
        type="button"
        :aria-pressed="active?.code === otherGroup.code"
        aria-controls="map-results"
        @click="emit('select', otherGroup)"
      >
        {{ groupLabel(otherGroup) }}
      </button>
    </div>

    <div class="campus-map__legend">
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

    <p v-if="!loading && !errorText && totalCount === 0">{{ MESSAGES.MAP_EMPTY }}</p>
  </div>
</template>

<script setup lang="ts">
import type { MapLocationGroup } from '@/api/types'
import { MESSAGES } from '@/constants/messages'
import bgUrl from '@/assets/campus-map-bg.png'

const props = defineProps<{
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
  clear: []
}>()

/** 分区元数据：与背景图地块配色一致，仅用于图例展示 */
const ZONE_META = [
  { zone: 'LIVING', label: '生活区', color: '#E8C96A' },
  { zone: 'SPORTS', label: '运动区', color: '#7FB6D9' },
  { zone: 'CORE', label: '核心公共区', color: '#C9A886' },
  { zone: 'TEACHING', label: '教学区', color: '#A99CCB' },
  { zone: 'COLLEGE', label: '学院楼群', color: '#9CC49A' },
] as const

/** 与 3D 底图 1000×750 坐标系一致，楼栋坐标来自 API 返回的共享字典。 */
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

function groupLabel(group: MapLocationGroup): string {
  const name = group.code === props.otherGroup?.code ? MESSAGES.MAP_OTHER : group.name
  return `${name}（${group.count} 件）`
}

function selectGroup(code: string): void {
  const group = props.groups.find((entry) => entry.code === code)
  if (group) emit('select', group)
  else emit('clear')
}
</script>

<style scoped>
.campus-map__stage {
  flex: 1 1 auto;
  min-width: 0;
}

.campus-map__surface {
  position: relative;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
}

.campus-map__bg {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--lf-radius-lg);
}

.pin {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  cursor: pointer;
}

.pin__dot {
  min-width: 16px;
  height: 16px;
  padding: 0 2px;
  border-radius: 5px;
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
  width: max-content;
  max-width: 120px;
  text-align: center;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.16s ease;
}

.pin:hover,
.pin:focus-visible,
.pin.is-active {
  z-index: 1;
  outline: 2px solid var(--lf-color-primary);
  outline-offset: 1px;
}

.pin:hover .pin__tip,
.pin:focus-visible .pin__tip,
.pin.is-active .pin__tip {
  opacity: 1;
}

.pin:hover .pin__dot.is-hot,
.pin.is-active .pin__dot.is-hot {
  background: var(--lf-color-primary-hover);
}

.campus-map__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: var(--lf-font-size-sm);
}

.campus-map__controls select {
  min-width: 0;
  max-width: 100%;
  min-height: 38px;
  padding: 4px 8px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
}

.campus-map__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  align-items: center;
  margin-top: 8px;
  padding: 8px 12px;
  border-radius: var(--lf-radius-md);
  background: rgb(255 255 255 / 82%);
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

@media (max-width: 600px) {
  .pin__dot {
    min-width: 9px;
    height: 12px;
    padding: 0 1px;
    font-size: 9px;
  }

  .pin__tip {
    max-width: 76px;
    padding: 2px 4px;
    font-size: 10px;
  }
}
</style>
