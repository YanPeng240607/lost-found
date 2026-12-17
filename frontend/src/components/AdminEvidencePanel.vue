<template>
  <details class="evidence" @toggle="onToggle">
    <summary>{{ MESSAGES.ADMIN_EVIDENCE }}</summary>
    <p v-if="busy">{{ MESSAGES.ADMIN_LOADING }}</p>
    <p v-else-if="errorText" role="alert">{{ errorText }}</p>
    <div v-else-if="data">
      <h3>{{ data.item.title }} · {{ ITEM_STATUS_LABEL[data.item.itemStatus] }}</h3>
      <p>{{ MESSAGES.ADMIN_ITEM_PUBLISHER }}　{{ data.item.publisherName }}</p>
      <p>{{ MESSAGES.ADMIN_ITEM_HIDDEN }}　{{ data.item.hiddenFeature }}</p>
      <p v-if="data.item.closeReason">{{ MESSAGES.DETAIL_CLOSE_REASON }}　{{ data.item.closeReason }}</p>
      <ItemPhotos :item="data.item" review />
      <h4 v-if="data.claims.length">原申请与核验</h4>
      <div v-for="row in data.claims" :key="row.id" class="row">
        <strong>#{{ row.id }}　{{ row.applicantName }} · {{ CLAIM_STATUS_LABEL[row.claimStatus] }}</strong>
        <p>{{ row.lostDate }}　{{ row.lostPlace }}　{{ row.description }}</p>
        <p v-if="row.rejectReason">拒绝理由　{{ row.rejectReason }}</p>
        <p v-if="row.appealReason">复核理由　{{ row.appealReason }}</p>
        <p v-if="row.endReason">结束原因　{{ row.endReason }}</p>
      </div>
      <h4 v-if="data.appointments.length">交接预约</h4>
      <div v-for="row in data.appointments" :key="row.id" class="row">
        <strong>#{{ row.id }}　{{ APPOINTMENT_STATUS_LABEL[row.appointmentStatus] }} · {{ row.place }}</strong>
        <p>{{ formatDateTimeRange(row.startAt, row.endAt) }}　{{ row.note }}</p>
        <p v-if="row.cancelReason">{{ row.cancelReason }}</p>
      </div>
      <h4>双方说明和处理依据</h4>
      <div v-for="row in data.reports" :key="row.id" class="row">
        <strong>{{ row.reporterName }} · {{ REPORT_TYPE_LABEL[row.reportType] }}</strong>
        <p>{{ row.description }}</p>
        <p v-if="row.statement"><strong>{{ row.peerName }} · 当事人说明</strong>　{{ row.statement }}</p>
        <p v-if="row.handleAction">{{ REPORT_HANDLE_ACTION_LABEL[row.handleAction] }}　{{ row.handleReason }}</p>
      </div>
      <button v-if="mayUnfreeze" type="button" @click="dialog = true">{{ MESSAGES.ADMIN_UNFREEZE }}</button>
      <h4>操作记录（只读）</h4>
      <ol>
        <li v-for="entry in data.logs" :key="entry.id">
          <time>{{ formatDateTime(entry.createdAt) }}</time>
          {{ kinds[entry.entityType] }} #{{ entry.entityId }} · {{ entry.operatorName }}　{{ entry.reason }}
        </li>
      </ol>
      <AdminActionDialog
        v-if="dialog"
        :title="MESSAGES.ADMIN_UNFREEZE"
        :desc="MESSAGES.ADMIN_CUSTODY_MISSING"
        :max-length="ADMIN_REASON_MAX"
        :confirm-text="MESSAGES.ADMIN_CONFIRM"
        :submitting="saving"
        :error-text="dialogError"
        check-custody
        unfreeze-only
        @cancel="dialog = false"
        @confirm="unfreeze"
      />
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { fetchEvidence, unfreezeItem } from '@/api/admin'
import type { AdminEvidence } from '@/api/types'
import { ADMIN_REASON_MAX } from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { ReportType, REPORT_HANDLE_ACTION_LABEL, REPORT_TYPE_LABEL } from '@/constants/enums'
import { APPOINTMENT_STATUS_LABEL, ITEM_STATUS_LABEL, CLAIM_STATUS_LABEL } from '@/constants/status'
import { ApiError } from '@/utils/request'
import { formatDateTime, formatDateTimeRange } from '@/utils/time'
import { toast } from '@/utils/toast'
import AdminActionDialog from './AdminActionDialog.vue'
import ItemPhotos from './ItemPhotos.vue'

const props = defineProps<{ itemId: number }>()
const kinds: Record<string,string> = {
  ITEM: '物品', CLAIM: '申请', APPOINTMENT: '预约', HANDOVER: '交接', REPORT: '举报',
}
const data = ref<AdminEvidence>()
const busy = ref(false)
const errorText = ref('')
const dialog = ref(false)
const saving = ref(false)
const dialogError = ref('')
const mayUnfreeze = computed(() => data.value?.handover?.disputedAt &&
  !data.value.reports.some((r) => !r.handled && r.reportType === ReportType.HANDOVER_ABNORMAL))

async function onToggle(event: Event) {
  const el = event.currentTarget as HTMLDetailsElement
  if (!el.open || busy.value) return
  busy.value = true
  errorText.value = ''
  dialogError.value = ''
  try {
    data.value = await fetchEvidence(props.itemId)
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    busy.value = false
  }
}

async function unfreeze(payload: { reason: string; custodyConfirmed?: boolean }) {
  saving.value = true
  try {
    data.value = await unfreezeItem(props.itemId, payload.reason, payload.custodyConfirmed === true)
    dialog.value = false
    toast.success(MESSAGES.ADMIN_REPORT_DONE)
  } catch (error) {
    dialogError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.evidence { padding: 12px; border-radius: var(--lf-radius-md); background: var(--lf-color-bg); overflow-wrap: anywhere; }
summary { color: var(--lf-color-primary); cursor: pointer; }
h3, h4 { margin: 16px 0 8px; }
.row { padding: 10px; margin-bottom: 6px; background: var(--lf-color-surface); border-radius: var(--lf-radius-sm); }
p, li { margin: 6px 0; line-height: 1.6; }
ol { max-height: 320px; overflow: auto; padding-left: 24px; }
time { color: var(--lf-color-text-secondary); margin-right: 6px; }
button { color: var(--lf-color-primary); background: white; border: 1px solid; border-radius: var(--lf-radius-sm); padding: 8px; cursor: pointer; }
</style>
