<!-- 物品状态标签：中文名来自 04-status.md 映射，禁止页面自己拼状态字符串 -->
<template>
  <span class="status-tag" :class="`status-tag--${tone}`">{{ label }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ItemStatus, getItemStatusLabel } from '@/constants/status'

const props = defineProps<{
  status: ItemStatus | string
}>()

/** 只决定配色，不改文案；状态名一律取 04-status.md 的中文名 */
const TONE: Record<ItemStatus, string> = {
  [ItemStatus.PENDING_AUDIT]: 'pending',
  [ItemStatus.SENT_BACK]: 'warning',
  [ItemStatus.AVAILABLE]: 'success',
  [ItemStatus.CLAIMING]: 'info',
  [ItemStatus.PENDING_HANDOVER]: 'info',
  [ItemStatus.RETURNED]: 'done',
  [ItemStatus.CLOSED]: 'muted',
  [ItemStatus.CLOSED_ABNORMAL]: 'danger',
}

const label = computed(() => getItemStatusLabel(props.status))
const tone = computed(() => TONE[props.status as ItemStatus] ?? 'muted')
</script>

<style scoped>
.status-tag {
  display: inline-block;
  padding: 1px 8px;
  border: 1px solid currentcolor;
  border-radius: 999px;
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
  white-space: nowrap;
}

.status-tag--pending {
  color: var(--lf-color-text-secondary);
  background: var(--lf-color-bg);
}

.status-tag--warning {
  color: var(--lf-color-warning);
  background: rgb(183 121 31 / 8%);
}

.status-tag--success {
  color: var(--lf-color-success);
  background: rgb(31 122 77 / 8%);
}

.status-tag--info {
  color: var(--lf-color-primary);
  background: rgb(37 99 235 / 8%);
}

.status-tag--done {
  color: var(--lf-color-text-secondary);
  background: rgb(31 41 51 / 6%);
}

.status-tag--muted {
  color: var(--lf-color-text-muted);
  background: var(--lf-color-bg);
}

.status-tag--danger {
  color: var(--lf-color-danger);
  background: rgb(192 57 43 / 8%);
}
</style>
