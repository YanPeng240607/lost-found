/**
 * 项目固定文案
 *
 * 前两条是《规格》逐字裁定原文（docs/conventions/06-copy-and-config.md §1），
 * 标点、空格、句号都是硬指标，禁止改写、禁止在页面里复制粘贴字符串，只能引用 key。
 * 其余为自拟的通用提示，同样集中在此，避免各页面各写一套。
 */
export const MESSAGES = {
  /** 提交拾物信息前的涂抹确认勾选项：结尾无句号 */
  PHOTO_MASK_CONFIRM: '已检查并涂抹照片中的姓名、学号和电话',
  /** 寻找者确认已领取前展示：结尾有句号 */
  CLAIM_RECEIVE_CONFIRM: '确认表示你已实际收到物品，请勿提前操作。',

  /* ---------- 请求层通用提示 ---------- */
  /** 网络不可用 */
  NETWORK_ERROR: '网络连接异常，请检查网络后重试',
  /** 请求超时 */
  TIMEOUT_ERROR: '请求超时，请稍后重试',
  /** 服务端 5xx 且无 message */
  SERVER_ERROR: '服务器开小差了，请稍后重试',
  /** 后端返回了非 0 的未知业务码 */
  UNKNOWN_ERROR: '请求处理失败，请稍后重试',
  /** 未登录 / 会话过期 */
  SESSION_EXPIRED: '登录状态已失效，请重新登录',
  /** 角色无权访问 */
  ROLE_FORBIDDEN: '当前账号无权访问该页面',
  /** 资源不存在 */
  NOT_FOUND: '请求的内容不存在或已被删除',
  /** 接口返回体结构不符合约定 */
  BAD_RESPONSE: '服务返回数据异常，请联系管理员',
  /** 路由守卫拦截学生进后台 */
  ADMIN_ONLY: '后台管理页面仅管理员可访问',
  /** mock 没命中路由时的开发期提示 */
  MOCK_NOT_MATCHED: 'mock 未匹配到该接口，已转发真实请求',

  /* ---------- 页面级占位提示（脚手架阶段不实现业务） ---------- */
  PAGE_PLACEHOLDER: '页面骨架已就绪，业务逻辑待后续任务实现',
} as const

export type MessageKey = keyof typeof MESSAGES
