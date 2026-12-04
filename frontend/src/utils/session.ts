/**
 * 登录态本地存储
 *
 * 03-api.md §1：凭据二选一（Cookie 或 Bearer），前端不写死两套。
 * 本项目按 Bearer 实现：登录成功写入 token + user，request.ts 统一注入 Authorization。
 * 若后端最终改为 Cookie，只需删掉 request.ts 里的 Authorization 注入，本文件保留 user 兜底。
 */
import { UserRole } from '@/constants/enums'
import { SESSION_TTL_HOURS } from '@/constants/config'

export interface SessionUser {
  id: number
  name: string
  role: UserRole
  studentNo?: string
}

export interface AuthSession {
  token: string
  user: SessionUser
  /** 过期时间戳（ms），按 §3 暂定的 SESSION_TTL_HOURS 计算，服务端仍以自身校验为准 */
  expiresAt: number
}

const STORAGE_KEY = 'lf.session'

let cached: AuthSession | null | undefined

function isSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<AuthSession>
  return typeof candidate.token === 'string' && candidate.token.length > 0 && !!candidate.user
}

export function getSession(): AuthSession | null {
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

export function setSession(token: string, user: SessionUser): AuthSession {
  const session: AuthSession = {
    token,
    user,
    expiresAt: Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000,
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  cached = session
  return session
}

export function clearSession(): void {
  window.localStorage.removeItem(STORAGE_KEY)
  cached = null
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
