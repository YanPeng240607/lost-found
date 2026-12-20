<template>
  <RouterView v-if="plain" />
  <div v-else class="shell">
    <AppHeader />
    <main class="shell__main">
      <RouterView />
    </main>

    <img class="shell__decor shell__decor--book" :src="bookScene" alt="" aria-hidden="true" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import { isAdminArea, isGuestOnlyPath } from '@/utils/auth-route'
import bookScene from '@/assets/decor/book-scene.webp'

const route = useRoute()

/** 后台与登录/注册页不走学生前台壳，保持各自页面布局 */
const plain = computed(() => isAdminArea(route.path) || isGuestOnlyPath(route.path))
</script>

<style scoped>
.shell {
  position: relative;
  min-height: 100vh;
}

.shell__main {
  position: relative;
  z-index: 1;
  max-width: 1280px;
  margin: 0 auto;
  padding: var(--lf-spacing-lg);
}

.shell__decor {
  position: absolute;
  pointer-events: none;
  z-index: 0;
}

/* 右下角：书本线稿 */
.shell__decor--book {
  bottom: 0;
  right: 0;
  width: min(320px, 26vw);
  opacity: 0.18;
}
</style>
