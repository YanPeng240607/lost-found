import type { ObjectDirective } from 'vue'
import { getToken } from '@/utils/session'
import { getImageBlob } from '@/utils/request'

/**
 * img 本身不能设置 Authorization。私有缩略图经同一请求实例取回，
 * 组件销毁时撤销 Object URL，不把令牌拼在图片地址上。
 */
const disposers = new WeakMap<HTMLImageElement, () => void>()

function attach(el: HTMLImageElement, path: string) {
  disposers.get(el)?.()
  if (!/^\/uploads\/items\/\d+_[\da-z-]+\.jpg$/i.test(path)) {
    el.src = path // mock 使用站内静态 PNG
    return
  }
  if (!getToken()) {
    el.src = new URL(path, new URL(import.meta.env.VITE_API_BASE_URL || '/api/v1', location.href)).href
    return
  }
  let objectUrl: string | undefined
  const controller = new AbortController()
  const load = async () => {
    try {
      const data = await getImageBlob(path, controller.signal)
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(data)
      el.src = objectUrl
    } catch {
      if (!controller.signal.aborted) el.dispatchEvent(new Event('error'))
    }
  }
  let observer: IntersectionObserver | undefined
  if (el.loading === 'lazy' && typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer?.disconnect()
      void load()
    }, { rootMargin: '150px' })
    observer.observe(el)
  } else void load()

  disposers.set(el, () => {
    observer?.disconnect()
    controller.abort()
    if (objectUrl) URL.revokeObjectURL(objectUrl)
    el.removeAttribute('src')
    disposers.delete(el)
  })
}

export const itemImage: ObjectDirective<HTMLImageElement, string> = {
  mounted(el, { value }) { attach(el, value) },
  updated(el, { value, oldValue }) { if (value !== oldValue) attach(el, value) },
  beforeUnmount(el) { disposers.get(el)?.() },
}
