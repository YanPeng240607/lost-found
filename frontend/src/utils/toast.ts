/**
 * 轻量全局提示
 *
 * 为什么不用 UI 组件库：脚手架阶段不引入额外依赖，避免技术栈被组件库绑死。
 * 后续接入组件库时，只改本文件内部实现，request.ts 与页面无需改动。
 */
type ToastType = 'error' | 'success' | 'info'

const CONTAINER_ID = 'lf-toast-container'
const DEFAULT_DURATION_MS = 3000
/** 相同内容在短时间内只提示一次，避免并发请求各弹一条 */
const DEDUPE_WINDOW_MS = 1200

let container: HTMLDivElement | null = null
const lastShownAt = new Map<string, number>()

function ensureContainer(): HTMLDivElement {
  if (container && document.body.contains(container)) return container

  container = document.createElement('div')
  container.id = CONTAINER_ID
  container.className = 'lf-toast-container'
  document.body.appendChild(container)
  return container
}

function show(message: string, type: ToastType, duration = DEFAULT_DURATION_MS): void {
  const text = message.trim()
  if (!text) return

  const key = `${type}:${text}`
  const now = Date.now()
  const last = lastShownAt.get(key) ?? 0
  if (now - last < DEDUPE_WINDOW_MS) return
  lastShownAt.set(key, now)

  const root = ensureContainer()
  const item = document.createElement('div')
  item.className = `lf-toast lf-toast--${type}`
  item.setAttribute('role', type === 'error' ? 'alert' : 'status')
  item.textContent = text
  root.appendChild(item)

  window.setTimeout(() => {
    item.classList.add('lf-toast--leaving')
    window.setTimeout(() => item.remove(), 200)
  }, duration)
}

export const toast = {
  error: (message: string, duration?: number) => show(message, 'error', duration),
  success: (message: string, duration?: number) => show(message, 'success', duration),
  info: (message: string, duration?: number) => show(message, 'info', duration),
}
