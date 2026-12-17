/**
 * 登录态本地存储
 *
 * 03-api.md §1：凭据二选一（Cookie 或 Bearer），前端不写死两套。
 * 本项目按 Bearer 实现：登录成功写入 token + user，request.ts 统一注入 Authorization。
 * 若后端最终改为 Cookie，只需删掉 request.ts 里的 Authorization 注入，本文件保留 user 兜底。
 */
import { resetIdempotencyKeys } from '@/utils/idempotency'
import { shallowRef } from 'vue'
import { UserRole } from '@/constants/enums'
import { SESSION_TTL_HOURS, USE_MOCK } from '@/constants/config'

export interface SessionUser {
  id: number
  /** 昵称，站内展示用；不存真实姓名 */
  nickname: string
  role: UserRole
  studentNo?: string
}

export interface AuthSession {
  token: string
  user: SessionUser
  /** 过期时间戳（ms），按 §3 暂定的 SESSION_TTL_HOURS 计算，服务端仍以自身校验为准 */
  expiresAt: number
}

const STORAGE_KEY = USE_MOCK ? 'lf.session' : 'lf.api.session'

let cached: AuthSession | null | undefined

/**
 * 响应式会话镜像：页面（如大厅右上角）直接读它渲染登录态。
 *
 * 真值仍是 localStorage + getSession()，这里只是让 Vue 能感知变化：
 * setSession / clearSession 会同步更新它，页面不要自己再存一份「是否登录」布尔值，
 * 否则登录或退出后要手动刷新才能看到按钮切换。
 */
export const sessionState = shallowRef<AuthSession | null>(getSession())

function isSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<AuthSession>
  const user = candidate.user as Partial<SessionUser> | undefined
  return (
    typeof candidate.token === 'string' &&
    candidate.token.length > 0 &&
    !!user &&
    // 结构变更（如 name → nickname）时把旧会话判为无效，要求重新登录，
    // 否则页面会读到 undefined 的昵称
    typeof user.nickname === 'string' &&
    typeof candidate.expiresAt === 'number' && Number.isFinite(candidate.expiresAt)
  )
}

export function getSession(): AuthSession | null {
  if (cached && cached.expiresAt <= Date.now()) clearSession()
  if (cached !== undefined) return cached

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!isSession(parsed) || parsed.expiresAt <= Date.now()) {
      window.localStorage.removeItem(STORAGE_KEY)
      cached = null
      return cached
    }
    cached = parsed
  } catch {
    // 存储被禁用或内容损坏，按未登录处理，不阻塞页面
    cached = null
  }

  return cached
}

export function setSession(token: string, user: SessionUser, expiresAt?: string): AuthSession {
  resetIdempotencyKeys()
  const session: AuthSession = {
    token,
    user,
    expiresAt: expiresAt ? Date.parse(expiresAt) : Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000,
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  cached = session
  sessionState.value = session
  return session
}

export function clearSession(): void {
  resetIdempotencyKeys()
  window.localStorage.removeItem(STORAGE_KEY)
  cached = null
  sessionState.value = null
}
export function getToken(): string | null {
  return getSession()?.token ?? null
}

export function getRole(): UserRole | null {
  return getSession()?.user.role ?? null
}

export function isLoggedIn(): boolean {
  return getSession() !== null
}

export function isAdmin(): boolean {
  return getRole() === UserRole.ADMIN
}
