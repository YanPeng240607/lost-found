<!-- 学生登录（/login，LF-021）：只接受学生学号登录；登录成功建立学生会话 -->
<template>
  <LoginForm :role="UserRole.STUDENT" />
</template>

<script setup lang="ts">
import LoginForm from '@/components/LoginForm.vue'
import { UserRole } from '@/constants/enums'
</script>
