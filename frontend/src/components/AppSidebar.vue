<template>
  <aside class="sidebar">
    <form class="sidebar__panel" @submit.prevent="binding.apply">
      <section class="sidebar__group">
        <input
          id="sidebar-keyword"
          v-model="binding.filters.keyword"
          class="sidebar__input"
          type="search"
          :placeholder="MESSAGES.HALL_SEARCH_PLACEHOLDER"
        />
      </section>

      <section class="sidebar__group">
        <label class="sidebar__label" for="sidebar-category">{{ MESSAGES.FIELD_CATEGORY }}</label>
        <select id="sidebar-category" v-model="binding.filters.category" class="sidebar__input">
          <option value="">{{ MESSAGES.HALL_CATEGORY_ALL }}</option>
          <option v-for="category in ITEM_CATEGORIES" :key="category" :value="category">
            {{ category }}
          </option>
        </select>
      </section>

      <section class="sidebar__group">
        <label class="sidebar__label" for="sidebar-location">{{ MESSAGES.FIELD_PLACE }}</label>
        <select id="sidebar-location" v-model="binding.filters.location" class="sidebar__input">
          <option value="">{{ MESSAGES.HALL_LOCATION_ALL }}</option>
          <optgroup v-for="group in LOCATION_GROUPS" :key="group.zone" :label="group.label">
            <option v-for="option in group.children" :key="option.code" :value="option.code">
              {{ option.name }}
            </option>
          </optgroup>
          <option :value="OTHER_LOCATION_CODE">{{ OTHER_LOCATION.name }}</option>
        </select>
      </section>

      <section class="sidebar__group">
        <span class="sidebar__label">{{ MESSAGES.FIELD_PICKUP_DATE }}</span>
        <label class="sidebar__date">
          <span>{{ MESSAGES.HALL_DATE_FROM }}</span>
          <input
            v-model="binding.filters.pickupDateFrom"
            class="sidebar__input"
            type="date"
          />
        </label>
        <label class="sidebar__date">
          <span>{{ MESSAGES.HALL_DATE_TO }}</span>
          <input
            v-model="binding.filters.pickupDateTo"
            class="sidebar__input"
            type="date"
          />
        </label>
      </section>

      <section class="sidebar__group">
        <label class="sidebar__label" for="sidebar-status">{{ MESSAGES.FIELD_STATUS }}</label>
        <select id="sidebar-status" v-model="binding.filters.itemStatus" class="sidebar__input">
          <option value="">{{ MESSAGES.HALL_STATUS_ALL }}</option>
          <option v-for="status in ITEM_STATUS_VISIBLE_IN_HALL" :key="status" :value="status">
            {{ ITEM_STATUS_LABEL[status] }}
          </option>
        </select>
      </section>

      <div class="sidebar__actions">
        <button class="sidebar__btn sidebar__btn--primary" type="submit">
          {{ MESSAGES.HALL_SEARCH }}
        </button>
        <button class="sidebar__btn" type="button" @click="binding.reset">
          {{ MESSAGES.HALL_RESET }}
        </button>
      </div>
    </form>

    <img class="sidebar__gate" :src="sidebarGate" alt="" aria-hidden="true" />
  </aside>
</template>

<script setup lang="ts">
import type { HallSidebarBinding } from './layout-keys'
import { ITEM_CATEGORIES } from '@/constants/categories'
import {
  LOCATION_GROUPS,
  OTHER_LOCATION,
  OTHER_LOCATION_CODE,
} from '@/constants/locations'
import { ITEM_STATUS_LABEL, ITEM_STATUS_VISIBLE_IN_HALL } from '@/constants/status'
import { MESSAGES } from '@/constants/messages'
import sidebarGate from '@/assets/decor/sidebar-gate.webp'

defineProps<{ binding: HallSidebarBinding }>()
</script>

<style scoped>
.sidebar {
  position: sticky;
  top: 76px;
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  width: 240px;
  flex: 0 0 240px;
  align-self: flex-start;
}

.sidebar__panel {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  box-shadow: var(--lf-shadow-soft);
}

.sidebar__group {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.sidebar__label {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.sidebar__date {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.sidebar__date + .sidebar__date {
  margin-top: var(--lf-spacing-xs);
}

.sidebar__input {
  min-width: 0;
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
  font-size: var(--lf-font-size-base);
}

.sidebar__input:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid var(--lf-color-primary-soft);
}

.sidebar__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.sidebar__btn {
  height: 34px;
  flex: 1 1 auto;
  padding: 0 12px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.sidebar__btn:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.sidebar__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.sidebar__btn--primary:hover:not(:disabled) {
  background: var(--lf-color-primary-hover);
  color: #fff;
}

.sidebar__gate {
  width: 100%;
  height: 170px;
  margin-top: 40px;
  object-fit: cover;
  object-position: center bottom;
  opacity: 0.9;
  mask-image: linear-gradient(180deg, transparent 0%, rgb(0 0 0 / 85%) 30%);
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, rgb(0 0 0 / 85%) 30%);
  pointer-events: none;
}

@media (max-width: 900px) {
  .sidebar {
    position: static;
    flex: none;
    width: 100%;
  }

  .sidebar__panel {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .sidebar__group:first-child,
  .sidebar__actions {
    grid-column: 1 / -1;
  }

  .sidebar__gate {
    display: none;
  }
}
</style>
