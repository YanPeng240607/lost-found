<!--
  登录表单（学生 / 管理员共用）
  职责：校验必填、调 api/auth、按入口角色把关、建立会话、安全回跳。
  不放在 pages/ 下，因为两个入口共用；页面只决定 role，不重复写逻辑。
-->
<template>
  <main class="login" :data-page="isAdminEntry ? 'admin-login' : 'login'">
    <section class="login__card">
      <header class="login__head">
        <h1 class="login__title">{{ copy.title }}</h1>
        <p class="login__desc">{{ copy.desc }}</p>
      </header>

      <form class="login__form" novalidate @submit.prevent="onSubmit">
        <div class="login__field">
          <label class="login__label" :for="accountId">{{ copy.accountLabel }}</label>
          <input
            :id="accountId"
            v-model="account"
            class="login__input"
            type="text"
            name="account"
            autocomplete="username"
            :inputmode="isAdminEntry ? 'text' : 'numeric'"
            :placeholder="copy.accountPlaceholder"
            :disabled="submitting"
          />
        </div>

        <div class="login__field">
          <label class="login__label" :for="passwordId">{{ MESSAGES.LOGIN_PASSWORD_LABEL }}</label>
          <input
            :id="passwordId"
            v-model="password"
            class="login__input"
            type="password"
            name="password"
            autocomplete="current-password"
            :placeholder="MESSAGES.LOGIN_PASSWORD_PLACEHOLDER"
            :disabled="submitting"
          />
        </div>

        <p v-if="errorText" class="login__error" role="alert">{{ errorText }}</p>

        <button class="login__submit" type="submit" :disabled="submitting">
          {{ submitting ? MESSAGES.LOGIN_SUBMITTING : MESSAGES.LOGIN_SUBMIT }}
        </button>
      </form>

      <footer class="login__foot">
        <!-- 注册入口只在学生入口露出；管理员账号不走自助注册 -->
        <RouterLink
          v-if="!isAdminEntry"
          class="login__register"
          :to="STUDENT_REGISTER_ROUTE"
        >
          {{ MESSAGES.LOGIN_GO_REGISTER }}
        </RouterLink>
        <RouterLink class="login__switch" :to="copy.switchTo">{{ copy.switchText }}</RouterLink>
      </footer>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { login } from '@/api/auth'
import { MESSAGES } from '@/constants/messages'
import { UserRole } from '@/constants/enums'
import { ApiError } from '@/utils/request'
import { clearSession, setSession } from '@/utils/session'
import { toast } from '@/utils/toast'
import { ADMIN_LOGIN_ROUTE, HALL_ROUTE, STUDENT_LOGIN_ROUTE, STUDENT_REGISTER_ROUTE } from '@/constants/config'
import { getSafeRedirect, isAdminArea, pathOnly, resolveHomeRoute } from '@/utils/auth-route'
import { normalizeAccount } from '@/utils/account-rules'

const props = defineProps<{
  /** 本入口允许的角色；角色不符直接拦下，不建立会话 */
  role: UserRole
}>()

const route = useRoute()
const router = useRouter()

const isAdminEntry = computed(() => props.role === UserRole.ADMIN)
const accountId = computed(() => (isAdminEntry.value ? 'admin-account' : 'student-account'))
const passwordId = computed(() => (isAdminEntry.value ? 'admin-password' : 'student-password'))

const copy = computed(() =>
  isAdminEntry.value
    ? {
        title: MESSAGES.LOGIN_ADMIN_TITLE,
        desc: MESSAGES.LOGIN_ADMIN_DESC,
        accountLabel: MESSAGES.LOGIN_ACCOUNT_LABEL_ADMIN,
        accountPlaceholder: MESSAGES.LOGIN_ACCOUNT_PLACEHOLDER_ADMIN,
        accountRequired: MESSAGES.LOGIN_ACCOUNT_REQUIRED_ADMIN,
        switchTo: STUDENT_LOGIN_ROUTE,
        switchText: MESSAGES.LOGIN_SWITCH_TO_STUDENT,
        roleMismatch: MESSAGES.LOGIN_STUDENT_ACCOUNT_HERE,
      }
    : {
        title: MESSAGES.LOGIN_STUDENT_TITLE,
        desc: MESSAGES.LOGIN_STUDENT_DESC,
        accountLabel: MESSAGES.LOGIN_ACCOUNT_LABEL,
        accountPlaceholder: MESSAGES.LOGIN_ACCOUNT_PLACEHOLDER,
        accountRequired: MESSAGES.LOGIN_ACCOUNT_REQUIRED,
        switchTo: ADMIN_LOGIN_ROUTE,
        switchText: MESSAGES.LOGIN_SWITCH_TO_ADMIN,
        roleMismatch: MESSAGES.LOGIN_ADMIN_ACCOUNT_HERE,
      },
)

const account = ref('')
const password = ref('')
const errorText = ref('')
const submitting = ref(false)

/** 登录成功后的落点：redirect 合法优先；学生不允许被带回后台 */
function resolveTarget(): string {
  const home = resolveHomeRoute(props.role)
  const target = getSafeRedirect(route.query.redirect, home)
  if (!isAdminEntry.value && isAdminArea(pathOnly(target))) {
    return HALL_ROUTE
  }
  return target
}

async function onSubmit(): Promise<void> {
  if (submitting.value) return

  // 与注册同一口径：全角数字转半角，避免同一个学号两种写法登不上
  const trimmedAccount = normalizeAccount(account.value)
  if (!trimmedAccount) {
    errorText.value = copy.value.accountRequired
    return
  }
  if (!password.value) {
    errorText.value = MESSAGES.LOGIN_PASSWORD_REQUIRED
    return
  }

  errorText.value = ''
  submitting.value = true

  try {
    const result = await login({ account: trimmedAccount, password: password.value, expectedRole: props.role }, { silent: true })

    // 服务端以实际角色签发会话，前端同样检查入口。
    if (result.user.role !== props.role) {
      clearSession()
      errorText.value = copy.value.roleMismatch
      return
    }

    setSession(result.token, result.user, result.expiresAt)
    toast.success(MESSAGES.LOGIN_SUCCESS)
    await router.replace(resolveTarget())
  } catch (error) {
    // 业务错误直接展示后端 message（request 已按 silent 抑制默认提示）
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.login {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: var(--lf-spacing-lg);
  background: var(--lf-color-bg);
}

.login__card {
  width: 100%;
  max-width: 360px;
  padding: var(--lf-spacing-xl);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  box-shadow: var(--lf-shadow-md);
}

.login__head {
  margin-bottom: var(--lf-spacing-lg);
}

.login__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
  line-height: 1.4;
}

.login__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.login__form {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
}

.login__field {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.login__label {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.login__input {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
}

.login__input:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid rgb(37 99 235 / 18%);
}

.login__input:disabled {
  background: var(--lf-color-bg);
  color: var(--lf-color-text-muted);
}

.login__error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.login__submit {
  height: 38px;
  border: 1px solid var(--lf-color-primary);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-primary);
  color: #fff;
  font-size: var(--lf-font-size-base);
}

.login__submit:hover:not(:disabled) {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
}

.login__submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.login__foot {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  margin-top: var(--lf-spacing-md);
  text-align: center;
  font-size: var(--lf-font-size-sm);
}

.login__register {
  color: var(--lf-color-primary);
  text-decoration: none;
}

.login__register:hover {
  text-decoration: underline;
}
</style>
