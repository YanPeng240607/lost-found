<!--
  状态标签：中文名一律来自 04-status.md 映射，禁止页面自己拼状态字符串。
  kind 决定查物品状态表还是申请状态表——两套枚举互不重叠，但中文名各有出处。
-->
<template>
  <span class="status-tag" :class="`status-tag--${tone}`">{{ label }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  AppointmentStatus,
  ClaimStatus,
  ItemStatus,
  getAppointmentStatusLabel,
  getClaimStatusLabel,
  getItemStatusLabel,
} from '@/constants/status'

const props = withDefaults(
  defineProps<{
    status: ItemStatus | ClaimStatus | AppointmentStatus | string
    /** item：物品状态（默认）；claim：认领申请状态；appointment：预约方案状态 */
    kind?: 'item' | 'claim' | 'appointment'
  }>(),
  { kind: 'item' },
)

/** 只决定配色，不改文案 */
const TONE: Record<string, string> = {
  [ItemStatus.PENDING_AUDIT]: 'pending',
  [ItemStatus.SENT_BACK]: 'warning',
  [ItemStatus.AVAILABLE]: 'success',
  [ItemStatus.CLAIMING]: 'info',
  [ItemStatus.PENDING_HANDOVER]: 'info',
  [ItemStatus.RETURNED]: 'done',
  [ItemStatus.CLOSED]: 'muted',
  [ItemStatus.CLOSED_ABNORMAL]: 'danger',
  [ClaimStatus.PENDING_VERIFY]: 'pending',
  [ClaimStatus.PENDING_SUPPLEMENT]: 'warning',
  [ClaimStatus.SELECTED]: 'info',
  [ClaimStatus.SUSPENDED]: 'muted',
  [ClaimStatus.REJECTED]: 'danger',
  [ClaimStatus.UNDER_REVIEW]: 'info',
  [ClaimStatus.COMPLETED]: 'done',
  [ClaimStatus.ENDED]: 'muted',
  [AppointmentStatus.PENDING_REPLY]: 'pending',
  [AppointmentStatus.CONFIRMED]: 'info',
  [AppointmentStatus.SUPERSEDED]: 'muted',
  [AppointmentStatus.EXPIRED]: 'warning',
  [AppointmentStatus.CANCELLED]: 'danger',
}

/** 三种状态表互不重叠，按 kind 取对应文案 */
const LABEL_OF: Record<'item' | 'claim' | 'appointment', (status: string) => string> = {
  item: getItemStatusLabel,
  claim: getClaimStatusLabel,
  appointment: getAppointmentStatusLabel,
}

const label = computed(() => LABEL_OF[props.kind](props.status))
const tone = computed(() => TONE[props.status] ?? 'muted')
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
  background: var(--lf-color-primary-soft);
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
