/**
 * 登录落点计算（口径见 docs/conventions/02-naming.md §6）
 *
 * 三件事集中在此，避免页面、守卫、request 各写一套跳转规则：
 * 1. 判断后台区域 / 登录页；
 * 2. 按目标路径选登录入口：学生 `/login`，后台 `/admin/login`；
 * 3. 校验 `redirect`，只接受站内路径，防开放重定向。
 */
import {
  ADMIN_HOME_ROUTE,
  ADMIN_LOGIN_ROUTE,
  HALL_ROUTE,
  STUDENT_LOGIN_ROUTE,
  STUDENT_REGISTER_ROUTE,
} from '@/constants/config'
import { UserRole } from '@/constants/enums'

/** 是否属于后台管理区域（用路径前缀判断，避免漏加 meta 导致学生直入后台） */
export function isAdminArea(path: string): boolean {
  return path === '/admin' || path.startsWith('/admin/')
}

export function isLoginPath(path: string): boolean {
  return path === STUDENT_LOGIN_ROUTE || path === ADMIN_LOGIN_ROUTE
}

export function isRegisterPath(path: string): boolean {
  return path === STUDENT_REGISTER_ROUTE
}

/** 仅游客可访问的页面：登录页 + 注册页，已登录访问一律回各自首页 */
export function isGuestOnlyPath(path: string): boolean {
  return isLoginPath(path) || isRegisterPath(path)
}

/** 未登录时该去哪个入口：后台目标走管理员入口，其余走学生入口 */
export function resolveLoginRoute(targetPath: string): string {
  return isAdminArea(targetPath) ? ADMIN_LOGIN_ROUTE : STUDENT_LOGIN_ROUTE
}

/** 登录后的默认落点 */
export function resolveHomeRoute(role: UserRole | null): string {
  return role === UserRole.ADMIN ? ADMIN_HOME_ROUTE : HALL_ROUTE
}

/** 去掉 query / hash，只留路径部分 */
export function pathOnly(location: string): string {
  return location.split('#')[0].split('?')[0]
}

/**
 * 取 `redirect` query 的安全落点。
 *
 * 拒绝：非站内绝对路径（`//evil.com`、`http://…`、`javascript:…`）、含反斜杠的变体
 * （部分浏览器把 `/\evil.com` 当协议相对地址）、以及登录页/注册页自身（否则原地打转）。
 */
export function getSafeRedirect(raw: unknown, fallback: string): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string' || value === '') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback
  if (isGuestOnlyPath(pathOnly(value))) return fallback
  return value
}
