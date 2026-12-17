<!--
  学生注册（/register）
  需求 §5.1.1 第 2 条：注册字段细则原文未裁定，沿用最简可运行方案——学号、昵称、密码。
  学号是唯一的登录凭据（登录页只填学号）；昵称只用于站内展示，平台不收集真实姓名。
  注册成功直接下发会话，不等同于「换个页面再登一次」。
  管理员账号不走自助注册：接口不接受 role，学号已占用时由服务端拒绝。
-->
<template>
  <main class="register" data-page="register">
    <section class="register__card">
      <header class="register__head">
        <h1 class="register__title">{{ MESSAGES.REGISTER_TITLE }}</h1>
        <p class="register__desc">{{ MESSAGES.REGISTER_DESC }}</p>
      </header>

      <form class="register__form" novalidate @submit.prevent="onSubmit">
        <div class="register__field">
          <label class="register__label" for="register-account">{{ MESSAGES.REGISTER_ACCOUNT_LABEL }}</label>
          <input
            id="register-account"
            v-model="account"
            class="register__input"
            type="text"
            name="account"
            autocomplete="username"
            inputmode="numeric"
            :maxlength="ACCOUNT_LENGTH"
            :placeholder="MESSAGES.REGISTER_ACCOUNT_PLACEHOLDER"
            :disabled="submitting"
          />
        </div>

        <div class="register__field">
          <label class="register__label" for="register-nickname">{{ MESSAGES.REGISTER_NICKNAME_LABEL }}</label>
          <input
            id="register-nickname"
            v-model="nickname"
            class="register__input"
            type="text"
            name="nickname"
            autocomplete="nickname"
            :maxlength="NICKNAME_MAX_LENGTH"
            :placeholder="MESSAGES.REGISTER_NICKNAME_PLACEHOLDER"
            :disabled="submitting"
          />
          <span class="register__hint">{{ nicknameHint }}</span>
        </div>

        <div class="register__field">
          <label class="register__label" for="register-password">{{ MESSAGES.REGISTER_PASSWORD_LABEL }}</label>
          <input
            id="register-password"
            v-model="password"
            class="register__input"
            type="password"
            name="password"
            autocomplete="new-password"
            :maxlength="PASSWORD_MAX_LENGTH"
            :placeholder="MESSAGES.REGISTER_PASSWORD_PLACEHOLDER"
            :disabled="submitting"
          />
          <!-- 长度与复杂度口径取自配置，与后端同名同值 -->
          <span class="register__hint">{{ passwordHint }}</span>
        </div>

        <div class="register__field">
          <label class="register__label" for="register-confirm">{{ MESSAGES.REGISTER_CONFIRM_LABEL }}</label>
          <input
            id="register-confirm"
            v-model="confirmPassword"
            class="register__input"
            type="password"
            name="confirmPassword"
            autocomplete="new-password"
            :placeholder="MESSAGES.REGISTER_CONFIRM_PLACEHOLDER"
            :disabled="submitting"
          />
        </div>

        <p v-if="errorText" class="register__error" role="alert">{{ errorText }}</p>

        <button class="register__submit" type="submit" :disabled="submitting">
          {{ submitting ? MESSAGES.REGISTER_SUBMITTING : MESSAGES.REGISTER_SUBMIT }}
        </button>
      </form>

      <footer class="register__foot">
        <span>{{ MESSAGES.REGISTER_HAS_ACCOUNT }}</span>
        <RouterLink class="register__switch" :to="STUDENT_LOGIN_ROUTE">
          {{ MESSAGES.REGISTER_GO_LOGIN }}
        </RouterLink>
      </footer>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { register } from '@/api/auth'
import {
  ACCOUNT_LENGTH,
  HALL_ROUTE,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  STUDENT_LOGIN_ROUTE,
} from '@/constants/config'
import {
  formatNicknameLength,
  formatPasswordRule,
  MESSAGES,
} from '@/constants/messages'
import {
  normalizeAccount,
  normalizeNickname,
  validateAccount,
  validateNickname,
  validatePassword,
} from '@/utils/account-rules'
import { ApiError } from '@/utils/request'
import { setSession } from '@/utils/session'
import { toast } from '@/utils/toast'

const router = useRouter()

const account = ref('')
const nickname = ref('')
const password = ref('')
const confirmPassword = ref('')
const errorText = ref('')
const submitting = ref(false)

const nicknameHint = computed(() =>
  formatNicknameLength(NICKNAME_MIN_LENGTH, NICKNAME_MAX_LENGTH),
)
const passwordHint = computed(() =>
  formatPasswordRule(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH),
)

/** 前端先校验一轮，减少无意义请求；口径与 mock/后端同一套（utils/account-rules） */
function validate(): string {
  const accountError = validateAccount(account.value)
  if (accountError) return accountError

  const nicknameError = validateNickname(nickname.value)
  if (nicknameError) return nicknameError

  const passwordError = validatePassword(password.value, normalizeAccount(account.value))
  if (passwordError) return passwordError

  if (password.value !== confirmPassword.value) return MESSAGES.REGISTER_PASSWORD_MISMATCH

  return ''
}

async function onSubmit(): Promise<void> {
  if (submitting.value) return

  const message = validate()
  if (message) {
    errorText.value = message
    return
  }

  errorText.value = ''
  submitting.value = true

  try {
    // silent：失败原因由表单内联展示，不再重复弹全局提示
    const result = await register(
      {
        // 学号先转半角再提交：用户输入 ０１２… 时后端收到的仍是正常数字
        account: normalizeAccount(account.value),
        nickname: normalizeNickname(nickname.value),
        password: password.value,
      },
      { silent: true },
    )

    setSession(result.token, result.user, result.expiresAt)
    toast.success(MESSAGES.REGISTER_SUCCESS)
    await router.replace(HALL_ROUTE)
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.register {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: var(--lf-spacing-lg);
  background: var(--lf-color-bg);
}

.register__card {
  width: 100%;
  max-width: 380px;
  padding: var(--lf-spacing-xl);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  box-shadow: var(--lf-shadow-md);
}

.register__head {
  margin-bottom: var(--lf-spacing-lg);
}

.register__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
  line-height: 1.4;
}

.register__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.register__form {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
}

.register__field {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.register__label {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.register__input {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
}

.register__input:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid rgb(37 99 235 / 18%);
}

.register__input:disabled {
  background: var(--lf-color-bg);
  color: var(--lf-color-text-muted);
}

.register__hint {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.register__error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.register__submit {
  height: 38px;
  border: 1px solid var(--lf-color-primary);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-primary);
  color: #fff;
  font-size: var(--lf-font-size-base);
}

.register__submit:hover:not(:disabled) {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
}

.register__submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.register__foot {
  display: flex;
  gap: var(--lf-spacing-xs);
  justify-content: center;
  margin-top: var(--lf-spacing-md);
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.register__switch {
  color: var(--lf-color-primary);
  text-decoration: none;
}

.register__switch:hover {
  text-decoration: underline;
}
</style>
