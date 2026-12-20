<!-- 应用根组件：只承载全局布局壳，业务页面由路由出口渲染 -->
<template>
  <AppLayout />
</template>

<script setup lang="ts">
import AppLayout from '@/components/AppLayout.vue'
</script>
