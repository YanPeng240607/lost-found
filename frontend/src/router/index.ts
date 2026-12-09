/**
 * 路由配置（vue-router 4）
 *
 * 路径口径：docs/conventions/02-naming.md §6，与接口路径是两套，不要互相照抄。
 * 本阶段只注册路由 + 空页面组件，不实现任何页面业务逻辑。
 *
 * 守卫两条硬性规则：
 * ① 需要登录的页面未登录 → 跳登录页，并带 redirect 便于登录后回跳；
 * ② 普通学生访问 /admin 开头的地址 → 直接拦截，禁止进入后台管理页面。
 */
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteLocationNormalized, RouteLocationRaw, RouteRecordRaw } from 'vue-router'
import { ADMIN_HOME_ROUTE, HALL_ROUTE, LOGIN_ROUTE } from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { isAdmin, isLoggedIn } from '@/utils/session'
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
    path: '/my/claims',
    name: 'my-claims',
    component: () => import('@/pages/my-claims/index.vue'),
    meta: { title: '我的认领申请', requiresAuth: true },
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

/** 是否属于后台管理区域（用路径前缀判断，避免漏加 meta 导致学生直入后台） */
function isAdminArea(path: string): boolean {
  return path === '/admin' || path.startsWith('/admin/')
}

function toLogin(to: RouteLocationNormalized): RouteLocationRaw {
  return {
    path: LOGIN_ROUTE,
    query: { redirect: to.fullPath },
  }
}

router.beforeEach((to) => {
  const loggedIn = isLoggedIn()

  // ① 需要登录的页面：未登录跳登录页并记住来路
  if ((to.meta.requiresAuth || to.meta.requiresAdmin) && !loggedIn) {
    return toLogin(to)
  }

  // ② 后台区域：仅管理员可进；普通学生（含误拼的 /admin/xxx）一律拦回大厅
  if (isAdminArea(to.path) && to.path !== LOGIN_ROUTE && !isAdmin()) {
    toast.error(MESSAGES.ADMIN_ONLY)
    return { path: HALL_ROUTE }
  }

  // 已登录管理员不必再看管理员登录页
  if (to.path === LOGIN_ROUTE && isAdmin()) {
    return { path: ADMIN_HOME_ROUTE }
  }

  return true
})

router.afterEach((to) => {
  const title = to.meta.title
  document.title = title ? `${title} - 校园失物招领平台` : '校园失物招领平台'
})

export default router
