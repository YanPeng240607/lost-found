<!-- 管理员登录（/admin/login，LF-021）：只接受管理员账号；登录成功建立管理员会话 -->
<template>
  <LoginForm :role="UserRole.ADMIN" />
</template>

<script setup lang="ts">
import LoginForm from '@/components/LoginForm.vue'
import { UserRole } from '@/constants/enums'
</script>
