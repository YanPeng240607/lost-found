import { itemImage } from '@/api/item-image'
import { createApp } from 'vue'
import App from '@/App.vue'
import router from '@/router'
import { isLoginPath, resolveLoginRoute } from '@/utils/auth-route'
import { setUnauthorizedHandler } from '@/utils/request'
import '@/styles/index.css'

// 401/会话失效时由路由跳转，避免 request.ts 直接依赖 router 造成循环引用
setUnauthorizedHandler(() => {
  const current = router.currentRoute.value
  if (isLoginPath(current.path)) return
  void router.replace({
    path: resolveLoginRoute(current.path),
    query: { redirect: current.fullPath },
  })
})

createApp(App).directive('item-image', itemImage).use(router).mount('#app')
