/**
 * 登录相关 mock：验证「登录 → 会话 → 路由守卫 / 401 拦截」链路。
 *
 * 测试账号（仅 mock 生效，真实后端以数据库为准）：
 * - 学生：student / 12345678
 * - 管理员：admin / 12345678
 *
 * `/auth/me` 按本地会话里的 token 反查用户，token 失配或无会话时返回 20001，
 * 与真实后端「未登录/会话失效」行为一致，避免刷新页面把已登录用户踢掉。
 */
import type { LoginPayload, LoginResult, UserProfile } from '@/api/types'
import { UserRole } from '@/constants/enums'
import { ErrorCode } from '@/constants/error-code'
import { getSession } from '@/utils/session'
import { fail, ok, type MockRoute } from './index'

const accounts: Record<string, { password: string; user: UserProfile }> = {
  student: {
    password: '12345678',
    user: { id: 1001, name: '李同学', role: UserRole.STUDENT, studentNo: '2023123456', college: '计算机学院' },
  },
  admin: {
    password: '12345678',
    user: { id: 9001, name: '管理员', role: UserRole.ADMIN },
  },
}

/** 与 login 下发的 token 同一规则，供 /auth/me 反查 */
function tokenOf(user: UserProfile): string {
  return `mock-token-${user.id}`
}

function readLoginPayload(body: unknown): LoginPayload | null {
  if (typeof body !== 'object' || body === null) return null
  const { account, password } = body as Partial<LoginPayload>
  if (typeof account !== 'string' || typeof password !== 'string') return null
  return { account, password }
}

export const authMockRoutes: MockRoute[] = [
  {
    module: 'auth',
    method: 'POST',
    path: '/auth/login',
    description: '登录：POST /api/v1/auth/login',
    handler: (ctx) => {
      const payload = readLoginPayload(ctx.body)
      if (!payload) {
        return fail(ErrorCode.INVALID_PARAM, '请输入账号和密码')
      }

      const record = accounts[payload.account]
      if (!record || record.password !== payload.password) {
        return fail(ErrorCode.INVALID_PARAM, '账号或密码错误，请重新输入')
      }

      const result: LoginResult = { token: tokenOf(record.user), user: record.user }
      return ok(result, '登录成功')
    },
  },
  {
    module: 'auth',
    method: 'POST',
    path: '/auth/logout',
    description: '退出：POST /api/v1/auth/logout',
    handler: () => ok(null, '已退出登录'),
  },
  {
    module: 'auth',
    method: 'GET',
    path: '/auth/me',
    description: '当前身份：GET /api/v1/auth/me',
    handler: () => {
      const session = getSession()
      if (!session) {
        return fail(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录')
      }

      const record = Object.values(accounts).find((item) => tokenOf(item.user) === session.token)
      if (!record) {
        return fail(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录')
      }

      return ok(record.user)
    },
  },
]
