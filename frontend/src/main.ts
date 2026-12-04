import { createApp } from 'vue'
import App from '@/App.vue'
import router from '@/router'
import { LOGIN_ROUTE } from '@/constants/config'
import { setUnauthorizedHandler } from '@/utils/request'
import '@/styles/index.css'

// 401/会话失效时由路由跳转，避免 request.ts 直接依赖 router 造成循环引用
setUnauthorizedHandler(() => {
  const current = router.currentRoute.value
  if (current.path === LOGIN_ROUTE) return
  void router.replace({ path: LOGIN_ROUTE, query: { redirect: current.fullPath } })
})

createApp(App).use(router).mount('#app')
