<!--
  拾物信息表单字段（需求 §5.1.3、W01）。

  `/publish` 与 `/items/:id/edit` 共用，避免两页各写一套标签与校验提示。
  公开信息与隐藏核验信息之间留了默认插槽：发布页在这里插入「图片」区（W01 的版式顺序）。

  口径：
  · 只负责字段与字符计数，不发请求、不做校验（校验在 utils/item-form.ts）；
  · 字符上限统一取 ITEM_FIELD_LIMITS，页面不写死数字；
  · 拾得日期上限为今天：W01 要求填拾得时间地点，不是归还时间地点。
-->
<template>
  <div class="item-form">
    <section class="item-form__section">
      <h2 class="item-form__heading">{{ MESSAGES.PUBLISH_SECTION_PUBLIC }}</h2>

      <label class="item-form__row">
        <span class="item-form__label">{{ MESSAGES.FIELD_CATEGORY }}</span>
        <select
          class="item-form__input"
          :disabled="locked"
          data-field="category"
          :value="draft.category"
          @change="patch({ category: ($event.target as HTMLSelectElement).value })"
        >
          <option value="">{{ MESSAGES.PUBLISH_CATEGORY_REQUIRED }}</option>
          <option v-for="category in ITEM_CATEGORIES" :key="category" :value="category">
            {{ category }}
          </option>
        </select>
      </label>

      <label class="item-form__row">
        <span class="item-form__label">{{ MESSAGES.FIELD_TITLE }}</span>
        <input
          class="item-form__input"
          :disabled="locked"
          data-field="title"
          type="text"
          :value="draft.title"
          :maxlength="ITEM_FIELD_LIMITS.title"
          :placeholder="MESSAGES.PLACEHOLDER_TITLE"
          @input="patch({ title: ($event.target as HTMLInputElement).value })"
        />
        <span class="item-form__count">
          {{ formatCharCount(draft.title.length, ITEM_FIELD_LIMITS.title) }}
        </span>
      </label>

      <label class="item-form__row">
        <span class="item-form__label">{{ MESSAGES.FIELD_PLACE }}</span>
        <select
          class="item-form__input"
          :disabled="locked"
          data-field="locationCode"
          :value="draft.locationCode"
          @change="patch({ locationCode: ($event.target as HTMLSelectElement).value })"
        >
          <option value="">{{ MESSAGES.SELECT_PLACEHOLDER }}</option>
          <optgroup v-for="group in LOCATION_GROUPS" :key="group.zone" :label="group.label">
            <option v-for="option in group.children" :key="option.code" :value="option.code">
              {{ option.name }}
            </option>
          </optgroup>
          <option :value="OTHER_LOCATION_CODE">{{ OTHER_LOCATION.name }}</option>
        </select>
      </label>

      <label class="item-form__row">
        <span class="item-form__label">{{ MESSAGES.FIELD_PLACE_DETAIL }}</span>
        <input
          class="item-form__input"
          :disabled="locked"
          data-field="pickupPlace"
          type="text"
          :value="draft.pickupPlace"
          :maxlength="ITEM_FIELD_LIMITS.pickupPlace"
          :placeholder="MESSAGES.PLACEHOLDER_PLACE"
          @input="patch({ pickupPlace: ($event.target as HTMLInputElement).value })"
        />
        <span class="item-form__count">
          {{ formatCharCount(draft.pickupPlace.length, ITEM_FIELD_LIMITS.pickupPlace) }}
        </span>
      </label>

      <label class="item-form__row">
        <span class="item-form__label">{{ MESSAGES.FIELD_PICKUP_DATE }}</span>
        <input
          class="item-form__input"
          :disabled="locked"
          data-field="pickupDate"
          type="date"
          :value="draft.pickupDate"
          :max="today"
          @input="patch({ pickupDate: ($event.target as HTMLInputElement).value })"
        />
      </label>

      <p class="item-form__hint">{{ MESSAGES.PUBLISH_PICKUP_TIP }}</p>

      <label class="item-form__row item-form__row--block">
        <span class="item-form__label">{{ MESSAGES.FIELD_DESCRIPTION }}</span>
        <textarea
          class="item-form__textarea"
          :disabled="locked"
          data-field="description"
          rows="3"
          :value="draft.description"
          :maxlength="ITEM_FIELD_LIMITS.description"
          :placeholder="MESSAGES.PLACEHOLDER_DESCRIPTION"
          @input="patch({ description: ($event.target as HTMLTextAreaElement).value })"
        />
        <span class="item-form__count">
          {{ formatCharCount(draft.description.length, ITEM_FIELD_LIMITS.description) }}
        </span>
      </label>
    </section>

    <slot />

    <section class="item-form__section item-form__section--hidden">
      <h2 class="item-form__heading">{{ MESSAGES.PUBLISH_SECTION_HIDDEN }}</h2>
      <p class="item-form__hint">{{ MESSAGES.DETAIL_HIDDEN_HINT }}</p>

      <label class="item-form__row item-form__row--block">
        <span class="item-form__label">{{ MESSAGES.FIELD_HIDDEN_FEATURE }}</span>
        <textarea
          class="item-form__textarea"
          :disabled="locked"
          data-field="hiddenFeature"
          rows="3"
          :value="draft.hiddenFeature"
          :maxlength="ITEM_FIELD_LIMITS.hiddenFeature"
          :placeholder="MESSAGES.PLACEHOLDER_HIDDEN_FEATURE"
          @input="patch({ hiddenFeature: ($event.target as HTMLTextAreaElement).value })"
        />
        <span class="item-form__count">
          {{ formatCharCount(draft.hiddenFeature.length, ITEM_FIELD_LIMITS.hiddenFeature) }}
        </span>
      </label>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import type { ItemFormFields } from '@/api/types'
import { ITEM_CATEGORIES } from '@/constants/categories'
import {
  LOCATION_GROUPS,
  OTHER_LOCATION,
  OTHER_LOCATION_CODE,
} from '@/constants/locations'
import { MESSAGES, formatCharCount } from '@/constants/messages'
import { ITEM_FIELD_LIMITS } from '@/utils/item-form'
import { getTodayDate } from '@/utils/time'

const props = defineProps<{
  modelValue: ItemFormFields
  locked?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: ItemFormFields]
}>()

/**
 * 以 emit 的值合成新对象。用 props.modelValue 做底会有坑：
 * 同一 tick 内连续改两个字段时 props 还没更新，后一次会把前一次覆盖掉。
 * 故这里维护一份本地快照，改哪项合哪项，再整体 emit。
 */
const draft = ref<ItemFormFields>({ ...props.modelValue })

watch(
  () => props.modelValue,
  (value) => {
    draft.value = { ...value }
  },
  { deep: true },
)

const today = getTodayDate()

function patch(changes: Partial<ItemFormFields>): void {
  draft.value = { ...draft.value, ...changes }
  emit('update:modelValue', draft.value)
}
</script>

<style scoped>
.item-form {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-lg);
}

.item-form__section {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.item-form__section--hidden {
  border-style: dashed;
}

.item-form__heading {
  margin: 0;
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-lg);
  line-height: 1.4;
}

.item-form__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: center;
}

.item-form__row--block {
  align-items: flex-start;
}

.item-form__label {
  flex: none;
  min-width: 96px;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-base);
}

.item-form__input,
.item-form__textarea {
  flex: 1;
  min-width: 200px;
  padding: 8px 12px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-family: inherit;
  font-size: var(--lf-font-size-base);
}

.item-form__textarea {
  resize: vertical;
  line-height: 1.6;
}

.item-form__input:focus,
.item-form__textarea:focus {
  border-color: var(--lf-color-primary);
  outline: none;
}

.item-form__count {
  flex: none;
  min-width: 64px;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.item-form__hint {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}
</style>
