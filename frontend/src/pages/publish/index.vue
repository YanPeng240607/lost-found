<!--
  发布拾物（`/publish`）。

  LF-024 先接入照片涂抹步骤；公开字段与隐藏字段、建单与提交、多图表单调度由 LF-023 补齐。
  涂抹步骤不新增 URL（02-naming §2），直接引用 pages/mask-editor 的步骤视图。
-->
<template>
  <div class="page publish" data-page="publish">
    <header class="publish__head">
      <h1 class="publish__title">{{ MESSAGES.MASK_PICK_TITLE }}</h1>
      <p class="publish__note">{{ MESSAGES.MASK_PUBLISH_PLACEHOLDER }}</p>
    </header>

    <MaskEditorStep />
  </div>
</template>

<script setup lang="ts">
import MaskEditorStep from '@/pages/mask-editor/index.vue'
import { MESSAGES } from '@/constants/messages'
</script>

<style scoped>
.publish {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  max-width: 720px;
  margin: 0 auto;
}

.publish__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
  line-height: 1.4;
}

.publish__note {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}
</style>
