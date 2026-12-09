/**
 * 认证接口（03-api.md §3.1）
 *
 * 登录失败由页面内联展示后端 message，故调用方传 `silent: true`，
 * 避免「请求层弹一次、表单里再显示一次」的双重提示。
 */
import { http } from '@/utils/request'
import type { RequestOptions } from '@/utils/request'
import type { LoginPayload, LoginResult, UserProfile } from './types'

export function login(payload: LoginPayload, options: RequestOptions = {}): Promise<LoginResult> {
  return http.post<LoginResult>('/auth/login', payload, options)
}

export function logout(): Promise<null> {
  return http.post<null>('/auth/logout')
}

/** 当前身份与角色，进入应用时可用它刷新本地会话 */
export function fetchCurrentUser(): Promise<UserProfile> {
  return http.get<UserProfile>('/auth/me')
}
