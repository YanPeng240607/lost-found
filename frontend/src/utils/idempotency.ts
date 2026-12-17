/**
 * 幂等键工具（02-naming §2 工具清单 / 03-api §6 / 05-security §4.4）
 *
 * 为什么需要：核销交接码这类写操作，页面重试（含网络抖动、用户连点、卡住后重发）
 * 必须带**同一个** Idempotency-Key，服务端才能返回首次结果而不是产生第二条交接记录。
 * 若每次调用都新建 key，幂等就形同虚设。
 *
 * 用法：
 *   const key = getOrCreateIdempotencyKey(`handover:redeem:${handoverId}:${code}`)
 *   await redeemHandover({ code }, key)   // 重试时再取一次，拿到的还是同一个 key
 *   // 成功后调用方或 api 层 clear，下次新操作重新生成
 */
/** 键复用窗口：超过则视为新操作，避免长期占用与服务端键过期后撞车 */
const KEY_TTL_MS = 10 * 60 * 1000

interface CachedKey {
  key: string
  createdAt: number
}

const keyCache = new Map<string, CachedKey>()

function randomToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  // 非安全上下文（如局域网 http）没有 randomUUID，退化为时间戳 + 随机串
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** 生成一个一次性幂等键（不复用），仅用于「每次点击都是独立操作」的场景 */
export function createIdempotencyKey(): string {
  // scope 仅用于内存查找，可能包含交接码，绝不写入请求头。
  return randomToken()
}

/**
 * 取或创建幂等键：同一 scope 在 KEY_TTL_MS 内返回同一个 key。
 * scope 必须包含「操作 + 业务对象 + 会改变结果的输入」，例如 handover:redeem:12:483920。
 */
export function getOrCreateIdempotencyKey(scope: string): string {
  const now = Date.now()
  for (const [key, item] of keyCache) {
    if (now - item.createdAt >= KEY_TTL_MS) keyCache.delete(key)
  }
  const cached = keyCache.get(scope)
  if (cached && now - cached.createdAt < KEY_TTL_MS) {
    return cached.key
  }

  const key = createIdempotencyKey()
  keyCache.set(scope, { key, createdAt: now })
  return key
}

/** 操作成功后清除，避免下次操作复用旧键（服务端已消费该键） */
export function clearIdempotencyKey(scope: string): void {
  keyCache.delete(scope)
}

/** 退出或切换会话时清空先前的操作范围和随机键 */
export function resetIdempotencyKeys(): void {
  keyCache.clear()
}
