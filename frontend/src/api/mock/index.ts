/**
 * mock 调度器
 *
 * 设计目标：mock 返回 **和后端完全一致** 的响应体 `{code,message,data,traceId}`，
 * 并且走 request.ts 同一套拆包/报错/登录失效处理，因此切真实接口时页面代码零改动。
 *
 * 切换方式（三档，任选其一）：
 * 1. 全局关：`.env.local` 里 `VITE_USE_MOCK=false`（开发环境默认开启，未配置也算开启）。
 * 2. 按模块关：`VITE_MOCK_MODULES=items,auth`，只给列出的模块开 mock，其余走真实后端。
 * 3. 代码内关：把下面 `MODULE_SWITCH` 里对应模块改成 false（联调期最常用，改完即时生效）。
 *
 * 未命中 mock 的请求会原样转发给真实后端，不会静默返回假数据。
 */
import type { ApiResponse } from '@/api/types'
import { MOCK_DELAY_MS, USE_MOCK } from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { itemMockRoutes } from './items.mock'
import { authMockRoutes } from './auth.mock'
import { claimMockRoutes } from './claims.mock'
import { appointmentMockRoutes } from './appointments.mock'
import { handoverMockRoutes } from './handovers.mock'
import { reportMockRoutes } from './reports.mock'
import { adminMockRoutes } from './admin.mock'
import { notificationMockRoutes } from './notifications.mock'
import { lostReportMockRoutes } from './lost-reports.mock'

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

/** mock 模块名，与 api 目录下资源文件一一对应 */
export type MockModuleKey = 'items' | 'auth' | 'claims' | 'appointments' | 'handovers' | 'reports' | 'admin' | 'notifications'

/** 模块级开关：联调某模块时把它置 false，其余保持 mock */
const MODULE_SWITCH: Record<MockModuleKey, boolean> = {
  items: true,
  auth: true,
  claims: true,
  appointments: true,
  handovers: true,
  reports: true,
  admin: true,
  notifications: true,
}

export interface MockRequestContext {
  method: HttpMethod
  /** 去掉 baseURL 与 query 后的路径，如 /items/12 */
  path: string
  query: Record<string, string>
  body: unknown
  /** 请求头（小写）：核销要靠 Idempotency-Key 做幂等，mock 必须能读到 */
  headers: Record<string, string>
  /** 路径参数，如 { id: '12' } */
  params: Record<string, string>
}

export interface MockRoute {
  module: MockModuleKey
  method: HttpMethod
  /** 相对路径，支持 :param，如 /items/:id */
  path: string
  /** 说明该接口用途，便于和 03-api.md §3 对齐 */
  description: string
  handler: (ctx: MockRequestContext) => ApiResponse<unknown> | Promise<ApiResponse<unknown>>
}

/** 新增 mock 只需把路由数组加进这里 */
const mockRoutes: MockRoute[] = [
  ...itemMockRoutes,
  ...authMockRoutes,
  ...claimMockRoutes,
  ...appointmentMockRoutes,
  ...handoverMockRoutes,
  ...reportMockRoutes,
  ...adminMockRoutes,
  ...notificationMockRoutes,
  ...lostReportMockRoutes,
]

interface CompiledPath {
  regex: RegExp
  keys: string[]
}

const compiledCache = new Map<string, CompiledPath>()

function compilePath(pattern: string): CompiledPath {
  const cached = compiledCache.get(pattern)
  if (cached) return cached

  const keys: string[] = []
  const source = pattern.replace(/\/:([A-Za-z0-9_]+)/g, (_match, key: string) => {
    keys.push(key)
    return '/([^/]+)'
  })
  const compiled: CompiledPath = { regex: new RegExp(`^${source}/?$`), keys }
  compiledCache.set(pattern, compiled)
  return compiled
}

function matchPath(pattern: string, path: string): Record<string, string> | null {
  const { regex, keys } = compilePath(pattern)
  const result = regex.exec(path)
  if (!result) return null

  return keys.reduce<Record<string, string>>((params, key, index) => {
    params[key] = decodeURIComponent(result[index + 1] ?? '')
    return params
  }, {})
}

function normalizePath(url: string): string {
  let path = url
  if (/^https?:\/\//.test(path)) {
    path = new URL(path).pathname
  }
  path = path.split('?')[0] ?? path
  if (!path.startsWith('/')) path = `/${path}`
  return path.replace(/\/+$/, '') || '/'
}

function readModuleWhitelist(): Set<string> | null {
  const raw = import.meta.env.VITE_MOCK_MODULES
  if (!raw) return null
  const keys = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  return keys.length > 0 ? new Set(keys) : null
}

/** mock 总开关：显式 false 优先；未配置时开发环境自动开启，生产构建默认关闭 */
export function isMockEnabled(): boolean {
  return USE_MOCK
}

function isModuleEnabled(module: MockModuleKey): boolean {
  if (!MODULE_SWITCH[module]) return false
  const whitelist = readModuleWhitelist()
  return whitelist === null || whitelist.has(module)
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

/** 生成与后端同格式的 traceId：20261204-084219-a1b2 */
export function createTraceId(): string {
  const now = new Date()
  const pad = (value: number, length = 2) => String(value).padStart(length, '0')
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const rand = Math.random().toString(16).slice(2, 6).padEnd(4, '0')
  return `${date}-${time}-${rand}`
}

/**
 * 成功响应：结构必须与 03-api.md §2 一致
 *
 * data 一律深拷贝一份再返回，模拟真实 HTTP 的 JSON 序列化：
 * mock 直接返回内存里的对象会让页面拿到同一个引用，`item.value = detail` 变成
 * 「赋同一个对象」而不触发更新，页面上的计算属性就会停在旧值上。
 */
export function ok<T>(data: T, message = 'ok'): ApiResponse<T> {
  return { code: 0, message, data: clone(data), traceId: createTraceId() }
}

/** 失败响应：code 取自 constants/error-code.ts，message 必须是可读原因 */
export function fail(code: number, message: string): ApiResponse<null> {
  return { code, message, data: null, traceId: createTraceId() }
}

/**
 * 深拷贝响应数据。
 * 优先用 structuredClone（浏览器与 Node 17+ 都支持），
 * 退回到 JSON 往返，保证任何环境都能拿到独立副本。
 */
function clone<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (typeof structuredClone === 'function') return structuredClone(value)
  return JSON.parse(JSON.stringify(value)) as T
}

/**
 * 匹配并执行 mock。
 * @returns 命中的响应体；未开启 mock 或未命中路由时返回 null，由调用方走真实请求。
 */
export async function runMock(input: {
  method: string
  url: string
  query: Record<string, string>
  body: unknown
  headers?: Record<string, string>
}): Promise<ApiResponse<unknown> | null> {
  if (!isMockEnabled()) return null

  const method = input.method.toUpperCase() as HttpMethod
  const path = normalizePath(input.url)

  for (const route of mockRoutes) {
    if (route.method !== method) continue
    if (!isModuleEnabled(route.module)) continue

    const params = matchPath(route.path, path)
    if (!params) continue

    if (MOCK_DELAY_MS > 0) await delay(MOCK_DELAY_MS)
    return route.handler({
      method,
      path,
      query: input.query,
      body: input.body,
      headers: input.headers ?? {},
      params,
    })
  }

  console.info(`[mock] ${MESSAGES.MOCK_NOT_MATCHED}：${method} ${path}`)
  return null
}
