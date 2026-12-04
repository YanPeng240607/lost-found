/**
 * 认证接口（03-api.md §3.1）
 * 脚手架阶段只提供封装，不写登录页逻辑（LF-020 硬性约束）。
 */
import { http } from '@/utils/request'
import type { LoginPayload, LoginResult, UserProfile } from './types'

export function login(payload: LoginPayload): Promise<LoginResult> {
  return http.post<LoginResult>('/auth/login', payload)
}

export function logout(): Promise<null> {
  return http.post<null>('/auth/logout')
}

/** 当前身份与角色，进入应用时可用它刷新本地会话 */
export function fetchCurrentUser(): Promise<UserProfile> {
  return http.get<UserProfile>('/auth/me')
}
