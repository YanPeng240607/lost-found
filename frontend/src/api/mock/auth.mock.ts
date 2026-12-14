/**
 * 登录 / 注册相关 mock：验证「登录 → 会话 → 路由守卫 / 401 拦截」链路。
 *
 * 测试账号（仅 mock 生效，真实后端以数据库为准）：
 * - 学生：学号 `2023123456` / `2023123457`，密码 `Lf12345678`（学生只认学号，没有字母账号）
 * - 管理员：admin / `Lf12345678`（管理员入口保留账号名登录）
 *
 * 种子密码同样遵守账号规则（`utils/account-rules.ts`：8~64 位、含字母与数字），
 * 不用纯数字——否则演示账号自己就违反注册时的密码校验，改规则时也看不出偏差。
 *
 * `/auth/register` 与真实后端同构：校验学号唯一与密码下限，成功后直接下发会话。
 * 注册产生的账号只写在 mock 自己的 localStorage 桶里（模拟数据库），刷新后仍可登录，
 * 不污染真实会话存储（`lf.session`）；真实后端以数据库为准。
 *
 * `/auth/me` 按本地会话里的 token 反查用户，token 失配或无会话时返回 20001，
 * 与真实后端「未登录/会话失效」行为一致，避免刷新页面把已登录用户踢掉。
 */
import type { LoginPayload, LoginResult, RegisterPayload, RegisterResult, UserProfile } from '@/api/types'
import { UserRole } from '@/constants/enums'
import { ErrorCode } from '@/constants/error-code'
import {
  normalizeAccount,
  normalizeNickname,
  validateAccount,
  validateNickname,
  validatePassword,
} from '@/utils/account-rules'
import { getSession } from '@/utils/session'
import { fail, ok, type MockRoute } from './index'

interface AccountRecord {
  password: string
  user: UserProfile
}

/**
 * 内置演示账号：永远可用，且不受注册数据影响。
 * 学生键直接用学号——学生只能凭学号登录，不再保留 `student` 这类字母账号；
 * 管理员仍用 `admin`，走独立入口。
 */
const BUILTIN_ACCOUNTS: Record<string, AccountRecord> = {
  '2023123456': {
    password: 'Lf12345678',
    user: { id: 1001, nickname: '小李', role: UserRole.STUDENT, studentNo: '2023123456', college: '计算机学院' },
  },
  /**
   * 第二个种子学生：物品 3 的发布者（id 1003）。
   * 交接必须由双方各自登录才能走通——发布者生成码、寻找者输码核销，
   * 只有一个小李账号时这条链路在本地无法验证。
   */
  '2023123457': {
    password: 'Lf12345678',
    user: { id: 1003, nickname: '小王', role: UserRole.STUDENT, studentNo: '2023123457', college: '机械学院' },
  },
  admin: {
    password: 'Lf12345678',
    user: { id: 9001, nickname: '管理员', role: UserRole.ADMIN },
  },
}

/**
 * 开发期自检：种子密码必须遵守与注册相同的规则。
 * 内置账号是演示数据，不是后门——密码规则收紧（如禁用纯数字）时这里会立刻报警，
 * 免得文档写着「8~64 位、含字母与数字」而演示账号自己登进去就是纯数字。
 */
if (import.meta.env.DEV) {
  for (const [account, record] of Object.entries(BUILTIN_ACCOUNTS)) {
    const invalid = validatePassword(record.password, account)
    if (invalid) console.warn(`[mock] 内置账号 ${account} 的密码不合规：${invalid}`)
  }
}

/**
 * 注册账号的模拟存储桶（带版本号：mock 结构变更时直接换 key，旧数据自然失效）。
 * v1 存的是 `name`（姓名），v2 起改为 `nickname`（昵称）。
 */
const ACCOUNTS_STORAGE_KEY = 'lf.mock.accounts.v2'

function isAccountRecord(value: unknown): value is AccountRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<AccountRecord>
  const user = record.user as Partial<UserProfile> | undefined
  return (
    typeof record.password === 'string' &&
    !!user &&
    typeof user.id === 'number' &&
    typeof user.nickname === 'string'
  )
}

/**
 * 注册账号的键必须是合法学号。
 * 学生已改为只认学号，早期版本里用 `student` 这类字母账号注册过的记录要一并失效，
 * 否则刷新后又能用字母账号登进来。
 */
function isRegisterableAccount(account: string): boolean {
  return validateAccount(account) === ''
}

function loadAccounts(): Record<string, AccountRecord> {
  const merged: Record<string, AccountRecord> = { ...BUILTIN_ACCOUNTS }
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (typeof parsed !== 'object' || parsed === null) return merged
    for (const [account, record] of Object.entries(parsed)) {
      if (!isRegisterableAccount(account)) continue
      if (isAccountRecord(record)) merged[account] = record
    }
  } catch {
    // 存储被禁用或内容损坏：按「没有注册账号」处理，不阻塞登录
  }
  return merged
}

/** 当前账号表：内置账号 + 注册账号，模块加载时合并一次 */
const accounts: Record<string, AccountRecord> = loadAccounts()

/** 只把注册出来的账号落盘，内置账号始终以代码为准 */
function persistRegisteredAccounts(): void {
  const registered: Record<string, AccountRecord> = {}
  for (const [account, record] of Object.entries(accounts)) {
    if (Object.prototype.hasOwnProperty.call(BUILTIN_ACCOUNTS, account)) continue
    if (!isRegisterableAccount(account)) continue
    registered[account] = record
  }
  try {
    window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(registered))
  } catch {
    // 存储写不进去只影响刷新后能否再登录，当次会话不受影响
  }
}

/**
 * 新注册用户 id：只在该学生号段内取「现有最大值 +1」，起点 2001。
 * 不把管理员 id（9001 段）算进来，否则新用户会落在管理员号段里，看着像管理账号。
 */
function nextStudentId(): number {
  const studentIds = Object.values(accounts)
    .filter((record) => record.user.role === UserRole.STUDENT)
    .map((record) => record.user.id)
  return Math.max(2001, ...studentIds) + 1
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

function readRegisterPayload(body: unknown): RegisterPayload | null {
  if (typeof body !== 'object' || body === null) return null
  const { account, nickname, password } = body as Partial<RegisterPayload>
  if (typeof account !== 'string' || typeof nickname !== 'string' || typeof password !== 'string') {
    return null
  }
  return { account, nickname, password }
}

/** 学号已被占用：键即学号，另比对账号上登记的学号兜底 */
function isAccountTaken(account: string): boolean {
  if (Object.prototype.hasOwnProperty.call(accounts, account)) return true
  return Object.values(accounts).some((record) => record.user.studentNo === account)
}

/** 按学号找记录：键就是学号；`studentNo` 兜底，兼容后端将来按学号入库的形态 */
function findAccount(account: string): AccountRecord | undefined {
  if (Object.prototype.hasOwnProperty.call(accounts, account)) return accounts[account]
  return Object.values(accounts).find((record) => record.user.studentNo === account)
}

/**
 * 种子里有发布与申请记录、但没有登录账号的学生（1002 / 1004 / 1005）。
 * 后台要显示「谁发布的」「谁举报的」，只能靠这张表兜底；
 * 取值必须与 claims.data 的 applicantName 一致，否则同一个人会出现两个名字。
 */
const SEED_USER_NICKNAMES: Record<number, string> = {
  1002: '小张',
  1004: '小陈',
  1005: '小周',
}

/**
 * 供其它 mock（认领、核验、后台）按 id 反查昵称。
 * 账号昵称优先——那是用户自己能改的，比种子里的展示名权威；查不到再落种子表。
 */
export function findMockUserNickname(id: number): string | undefined {
  const fromAccount = Object.values(accounts).find((record) => record.user.id === id)?.user.nickname
  return fromAccount ?? SEED_USER_NICKNAMES[id]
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
        return fail(ErrorCode.INVALID_PARAM, '请填写学号和密码')
      }

      // 学号可能被全角输入，归一化后再查；密码原样比对，不做 trim
      const record = findAccount(normalizeAccount(payload.account))
      if (!record || record.password !== payload.password) {
        // 不区分「学号不存在」与「密码错」，两个入口共用同一句话
        return fail(ErrorCode.INVALID_PARAM, '登录信息有误，请重新输入')
      }

      const result: LoginResult = { token: tokenOf(record.user), user: record.user }
      return ok(result, '登录成功')
    },
  },
  {
    module: 'auth',
    method: 'POST',
    path: '/auth/register',
    description: '注册：POST /api/v1/auth/register',
    handler: (ctx) => {
      const payload = readRegisterPayload(ctx.body)
      if (!payload) {
        return fail(ErrorCode.INVALID_PARAM, '请填写学号、昵称和密码')
      }

      // 与注册页共用 utils/account-rules：服务端不信任前端校验，按同一口径再判一次
      const account = normalizeAccount(payload.account)
      const nickname = normalizeNickname(payload.nickname)

      const accountError = validateAccount(payload.account)
      if (accountError) return fail(ErrorCode.INVALID_PARAM, accountError)

      const nicknameError = validateNickname(payload.nickname)
      if (nicknameError) return fail(ErrorCode.INVALID_PARAM, nicknameError)

      const passwordError = validatePassword(payload.password, account)
      if (passwordError) return fail(ErrorCode.INVALID_PARAM, passwordError)

      if (isAccountTaken(account)) {
        return fail(ErrorCode.ACCOUNT_EXISTS, '该学号已注册，请直接登录')
      }

      // 注册只产生学生角色：不接受 role 入参，管理员账号不走自助注册
      const user: UserProfile = {
        id: nextStudentId(),
        nickname,
        role: UserRole.STUDENT,
        studentNo: account,
      }
      accounts[account] = { password: payload.password, user }
      persistRegisteredAccounts()

      const result: RegisterResult = { token: tokenOf(user), user }
      return ok(result, '注册成功')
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
