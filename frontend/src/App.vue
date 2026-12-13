<!-- 应用根组件：只做路由出口，不承载任何业务布局 -->
<template>
  <RouterView />
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>
