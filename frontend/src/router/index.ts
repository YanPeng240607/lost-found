/**
 * 路由配置（vue-router 4）
 *
 * 路径口径：docs/conventions/02-naming.md §6，与接口路径是两套，不要互相照抄。
 *
 * 守卫三条规则：
 * ① 需要登录的页面未登录 → 按目标区域跳对应登录入口，并带 redirect 便于登录后回跳；
 * ② 已登录访问登录页 / 注册页 → 按角色回各自首页，不在入口页打转；
 * ③ 普通学生访问 /admin 开头的地址 → 直接拦截，禁止进入后台管理页面。
 */
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteLocationNormalized, RouteLocationRaw, RouteRecordRaw } from 'vue-router'
import { HALL_ROUTE, MESSAGES_ROUTE } from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import {
  isAdminArea,
  isGuestOnlyPath,
  resolveHomeRoute,
  resolveLoginRoute,
} from '@/utils/auth-route'
import { getRole, isAdmin, isLoggedIn } from '@/utils/session'
import { toast } from '@/utils/toast'

declare module 'vue-router' {
  interface RouteMeta {
    /** 浏览器标题 */
    title?: string
    /** 需要登录 */
    requiresAuth?: boolean
    /** 需要管理员角色 */
    requiresAdmin?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'hall',
    component: () => import('@/pages/hall/index.vue'),
    meta: { title: '失物大厅' },
  },
  {
    path: '/items/:id/edit',
    name: 'item-edit',
    component: () => import('@/pages/item-edit/index.vue'),
    meta: { title: '修改发布', requiresAuth: true },
  },
  {
    path: '/items/:id',
    name: 'item-detail',
    component: () => import('@/pages/item-detail/index.vue'),
    meta: { title: '物品详情' },
  },
  {
    path: '/publish',
    name: 'publish',
    component: () => import('@/pages/publish/index.vue'),
    meta: { title: '发布拾物', requiresAuth: true },
  },
  {
    path: '/my/items',
    name: 'my-items',
    component: () => import('@/pages/my-items/index.vue'),
    meta: { title: '我的发布', requiresAuth: true },
  },
  {
    // 发布者核验某件物品收到的申请（LF-026）；路径挂在物品下，与 /my/items 列表区分
    path: '/my/items/:id/claims',
    name: 'my-item-claims',
    component: () => import('@/pages/my-item-claims/index.vue'),
    meta: { title: '收到的申请', requiresAuth: true },
  },
  {
    path: '/my/claims',
    name: 'my-claims',
    component: () => import('@/pages/my-claims/index.vue'),
    meta: { title: '我的认领申请', requiresAuth: true },
  },
  {
    // 我的寻物提醒（订阅）：LF-080
    path: '/my/lost-reports',
    name: 'lost-reports',
    component: () => import('@/pages/lost-reports/index.vue'),
    meta: { title: '寻物提醒', requiresAuth: true },
  },
  {
    path: '/appointments/:id',
    name: 'appointment',
    component: () => import('@/pages/appointment/index.vue'),
    meta: { title: '预约交接', requiresAuth: true },
  },
  {
    path: '/handovers/:id',
    name: 'handover',
    component: () => import('@/pages/handover/index.vue'),
    meta: { title: '交接码确认', requiresAuth: true },
  },
  {
    path: MESSAGES_ROUTE,
    name: 'messages',
    component: () => import('@/pages/messages/index.vue'),
    meta: { title: '站内消息', requiresAuth: true },
  },
  {
    path: '/login',
    name: 'student-login',
    component: () => import('@/pages/login/index.vue'),
    meta: { title: '学生登录' },
  },
  {
    path: '/register',
    name: 'student-register',
    component: () => import('@/pages/register/index.vue'),
    meta: { title: '学生注册' },
  },
  {
    path: '/admin/login',
    name: 'admin-login',
    component: () => import('@/pages/admin/login.vue'),
    meta: { title: '管理员登录' },
  },
  {
    path: '/admin/items',
    name: 'admin-items',
    component: () => import('@/pages/admin/items.vue'),
    meta: { title: '物品审核', requiresAuth: true, requiresAdmin: true },
  },
  {
    path: '/admin/reports',
    name: 'admin-reports',
    component: () => import('@/pages/admin/reports.vue'),
    meta: { title: '争议举报处理', requiresAuth: true, requiresAdmin: true },
  },
  {
    // 兜底：未匹配路径不白屏，也不吞掉登录态
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/pages/not-found/index.vue'),
    meta: { title: '页面不存在' },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

/** 是否需要登录（meta 双保险：requiresAdmin 必然也要登录） */
function needLogin(to: RouteLocationNormalized): boolean {
  return Boolean(to.meta.requiresAuth || to.meta.requiresAdmin)
}

/** 未登录跳对应入口：学生页 → /login，后台 → /admin/login */
function toLogin(to: RouteLocationNormalized): RouteLocationRaw {
  return {
    path: resolveLoginRoute(to.path),
    query: { redirect: to.fullPath },
  }
}

router.beforeEach((to) => {
  const loggedIn = isLoggedIn()

  // ① 需要登录的页面：未登录按区域跳登录入口，并记住来路
  if (needLogin(to) && !loggedIn) {
    return toLogin(to)
  }

  // ② 登录页 / 注册页：已登录不再停留，按角色回各自首页；未登录放行（入口必须可达）
  if (isGuestOnlyPath(to.path)) {
    return loggedIn ? { path: resolveHomeRoute(getRole()) } : true
  }

  // ③ 后台区域：仅管理员可进；普通学生（含误拼的 /admin/xxx）一律拦回大厅
  if (isAdminArea(to.path) && !isAdmin()) {
    toast.error(MESSAGES.ADMIN_ONLY)
    return { path: HALL_ROUTE }
  }

  return true
})

router.afterEach((to) => {
  const title = to.meta.title
  document.title = title ? `${title} - 校园失物招领平台` : '校园失物招领平台'
})

export default router
