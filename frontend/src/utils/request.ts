/**
 * axios 统一封装（唯一出口）
 *
 * 页面与组件禁止直接 import axios，也禁止在页面里拼接口地址，全部经 api/ 层调用本文件。
 *
 * 职责：
 * 1. 统一注入鉴权头、超时、JSON 头。
 * 2. 统一拆包：成功返回 data 本身；失败一律抛 ApiError，并已弹出可读提示。
 * 3. 统一拦截 HTTP 异常（401/403/404/5xx/超时/断网），不出现「白屏 + 无提示」。
 * 4. 业务错误（HTTP 200 + code≠0）优先展示后端 message，禁止笼统提示「操作失败」。
 * 5. 未登录/401 统一清会话并跳登录页；403 提示后留在原地（无权访问由路由守卫前置拦截）。
 * 6. 支持 mock：mock 的响应体与真实后端同构，且走同一套拆包与报错逻辑。
 */
import axios from 'axios'
import type { AxiosError, AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import type { ApiResponse } from '@/api/types'
import { REQUEST_TIMEOUT_MS, USE_MOCK } from '@/constants/config'
import { AUTH_ERROR_CODES, ERROR_CODE_FALLBACK_MESSAGE, ErrorCode } from '@/constants/error-code'
import { MESSAGES } from '@/constants/messages'
import { clearSession, getToken } from '@/utils/session'
import { toast } from '@/utils/toast'
import { isLoginPath, resolveLoginRoute } from '@/utils/auth-route'

/** 业务/网络异常统一类型：页面需要区分时可以 catch 后看 code */
export class ApiError extends Error {
  /** 后端业务码；纯网络异常时为 -1 */
  readonly code: number
  /** 便于前后端对同一请求排查 */
  readonly traceId: string
  readonly httpStatus?: number

  constructor(code: number, message: string, traceId = '', httpStatus?: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.traceId = traceId
    this.httpStatus = httpStatus
  }
}

export interface RequestOptions extends AxiosRequestConfig {
  /** 写操作幂等键（核销交接码等），由 request 统一写入请求头 */
  idempotencyKey?: string
  /** true 时不弹默认提示，由调用方自行展示（如表单内联错误） */
  silent?: boolean
}

/** 网络层异常（无后端业务码） */
const NETWORK_ERROR_CODE = -1

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

const instance: AxiosInstance = axios.create({
  baseURL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
})

/** 鉴权：03-api.md §1 二选一。若后端最终改用 Cookie，删除本拦截器即可 */
instance.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

/* ------------------------------------------------------------------ */
/* 登录失效统一处理                                                     */
/* ------------------------------------------------------------------ */

let unauthorizedHandler: (() => void) | null = null
let isRedirectingToLogin = false

/**
 * 由 main.ts 注入路由跳转逻辑，避免 request.ts 反向依赖 router 形成循环引用。
 * 未注入时退化为 location 跳转。
 */
export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler
}

function handleSessionExpired(message: string, silent: boolean): void {
  clearSession()
  if (!silent) toast.error(message || MESSAGES.SESSION_EXPIRED)
  if (isRedirectingToLogin) return

  isRedirectingToLogin = true
  if (unauthorizedHandler) {
    unauthorizedHandler()
  } else {
    // 未注入路由时退化为整页跳转：后台目标走管理员入口，其余走学生入口
    const current = `${window.location.pathname}${window.location.search}`
    if (!isLoginPath(window.location.pathname)) {
      const loginPath = resolveLoginRoute(window.location.pathname)
      window.location.assign(`${loginPath}?redirect=${encodeURIComponent(current)}`)
    }
  }
  window.setTimeout(() => {
    isRedirectingToLogin = false
  }, 500)
}

/* ------------------------------------------------------------------ */
/* 响应体处理                                                           */
/* ------------------------------------------------------------------ */

function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  return typeof value === 'object' && value !== null && typeof (value as ApiResponse<unknown>).code === 'number'
}

/** 后端 message 优先；为空才用错误码兜底文案 */
function resolveMessage(body: ApiResponse<unknown>): string {
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  return message || ERROR_CODE_FALLBACK_MESSAGE[body.code] || MESSAGES.UNKNOWN_ERROR
}

function logFailure(traceId: string, code: number, message: string, httpStatus?: number): void {
  // traceId 保留在控制台，方便和后端日志对齐；提示文案里只在 5xx 时附带
  console.error(`[request] code=${code} http=${httpStatus ?? '-'} traceId=${traceId || '-'} message=${message}`)
}

/**
 * 拆包：code=0 返回 data；否则按码分流并抛 ApiError。
 * mock 与真实请求共用此函数，保证两者行为一致。
 */
function unwrap<T>(body: ApiResponse<T>, silent: boolean, httpStatus = 200): T {
  if (!isApiResponse(body)) {
    const message = MESSAGES.BAD_RESPONSE
    if (!silent) toast.error(message)
    throw new ApiError(ErrorCode.SERVER_ERROR, message, '', httpStatus)
  }

  if (body.code === ErrorCode.OK) {
    return body.data
  }

  const message = resolveMessage(body)
  logFailure(body.traceId, body.code, message, httpStatus)

  if (AUTH_ERROR_CODES.includes(body.code) || httpStatus === 401) {
    handleSessionExpired(message, silent)
    throw new ApiError(body.code, message, body.traceId, httpStatus)
  }

  if (!silent) {
    // 业务错误直接展示后端 message（已包含具体拒绝理由），400+ 才补 traceId
    toast.error(httpStatus >= 500 && body.traceId ? `${message}（追踪号 ${body.traceId}）` : message)
  }
  throw new ApiError(body.code, message, body.traceId, httpStatus)
}

/** HTTP 层异常兜底：任何分支都必须给出可读原因 */
function normalizeHttpError(error: AxiosError<unknown>, silent: boolean): never {
  const response = error.response
  const httpStatus = response?.status

  // 后端在 4xx/5xx 上也可能返回统一响应体，优先按业务码处理
  if (response && isApiResponse(response.data)) {
    return unwrap<never>(response.data as ApiResponse<never>, silent, httpStatus)
  }

  let code = NETWORK_ERROR_CODE
  let message: string = MESSAGES.UNKNOWN_ERROR

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    message = MESSAGES.TIMEOUT_ERROR
  } else if (!response) {
    message = MESSAGES.NETWORK_ERROR
  } else {
    switch (httpStatus) {
      case 401:
        code = ErrorCode.UNAUTHORIZED
        message = MESSAGES.SESSION_EXPIRED
        break
      case 403:
        code = ErrorCode.FORBIDDEN
        message = MESSAGES.ROLE_FORBIDDEN
        break
      case 404:
        code = ErrorCode.NOT_FOUND
        message = MESSAGES.NOT_FOUND
        break
      case 500:
        code = ErrorCode.SERVER_ERROR
        message = MESSAGES.SERVER_ERROR
        break
      default:
        message = `${MESSAGES.SERVER_ERROR}（HTTP ${httpStatus ?? '未知'}）`
        break
    }
  }

  logFailure('', code, `${message} | ${error.message}`, httpStatus)

  if (code === ErrorCode.UNAUTHORIZED) {
    handleSessionExpired(message, silent)
  } else if (!silent) {
    toast.error(message)
  }

  throw new ApiError(code, message, '', httpStatus)
}

/* ------------------------------------------------------------------ */
/* 对外 API                                                            */
/* ------------------------------------------------------------------ */

function normalizeQuery(params: unknown): Record<string, string> {
  if (typeof params !== 'object' || params === null) return {}

  return Object.entries(params as Record<string, unknown>).reduce<Record<string, string>>(
    (query, [key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query[key] = String(value)
      }
      return query
    },
    {},
  )
}

function attachIdempotencyKey(config: AxiosRequestConfig, idempotencyKey?: string): AxiosRequestConfig {
  if (!idempotencyKey) return config
  return {
    ...config,
    headers: { ...config.headers, 'Idempotency-Key': idempotencyKey },
  }
}

/**
 * 统一请求入口。
 * @example const page = await request<PageResult<ItemSummary>>({ url: '/items', method: 'GET', params: { page: 1 } })
 */
export async function request<T>(options: RequestOptions = {}): Promise<T> {
  const { idempotencyKey, silent = false, ...axiosConfig } = options
  const method = (axiosConfig.method ?? 'GET').toUpperCase()
  const url = axiosConfig.url ?? ''

  // 仅模拟模式加载假数据。真实构建会移除整个分支和演示账号模块。
  if (USE_MOCK) {
    const { runMock } = await import('@/api/mock')
    const mocked = await runMock({
      method,
      url,
      query: normalizeQuery(axiosConfig.params),
      body: axiosConfig.data,
      headers: idempotencyKey ? { 'idempotency-key': idempotencyKey } : {},
    })
    if (mocked) return unwrap<T>(mocked as ApiResponse<T>, silent)
  }

  // 2) 真实请求
  try {
    const response: AxiosResponse<ApiResponse<T>> = await instance.request<ApiResponse<T>>(
      attachIdempotencyKey({ ...axiosConfig, method, url }, idempotencyKey),
    )
    return unwrap<T>(response.data, silent, response.status)
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (axios.isAxiosError<unknown>(error)) {
      return normalizeHttpError(error as AxiosError<unknown>, silent)
    }
    // 非 axios 异常（序列化失败等）也不能静默
    const message = error instanceof Error ? error.message : MESSAGES.UNKNOWN_ERROR
    logFailure('', NETWORK_ERROR_CODE, message)
    if (!silent) toast.error(message)
    throw new ApiError(NETWORK_ERROR_CODE, message)
  }
}

/** 便捷方法：参数顺序与 axios 一致，减少 api 层样板代码 */
export const http = {
  get: <T>(url: string, params?: unknown, options: RequestOptions = {}): Promise<T> =>
    request<T>({ ...options, url, method: 'GET', params }),

  post: <T>(url: string, data?: unknown, options: RequestOptions = {}): Promise<T> =>
    request<T>({ ...options, url, method: 'POST', data }),

  patch: <T>(url: string, data?: unknown, options: RequestOptions = {}): Promise<T> =>
    request<T>({ ...options, url, method: 'PATCH', data }),

  put: <T>(url: string, data?: unknown, options: RequestOptions = {}): Promise<T> =>
    request<T>({ ...options, url, method: 'PUT', data }),

  delete: <T>(url: string, options: RequestOptions = {}): Promise<T> =>
    request<T>({ ...options, url, method: 'DELETE' }),
}

export default request

/** 只允许取本应用的处理图。二进制不经过 JSON 拆包，也不把令牌发给图片指定的其他主机。 */
export async function getImageBlob(path: string, signal: AbortSignal): Promise<Blob> {
  if (!/^\/uploads\/items\/[^/]+$/.test(path)) throw new Error('图片路径无效')
  const origin = new URL(baseURL, location.href).origin
  const response = await instance.get<Blob>(path, { baseURL: origin, responseType: 'blob', signal })
  return response.data
}
