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

  /* ---------- 登录页文案（非固定原文，可自拟；页面只引用 key） ---------- */
  LOGIN_STUDENT_TITLE: '学生登录',
  LOGIN_STUDENT_DESC: '登录后可发布拾物、提交认领申请、查看自己的发布与申请',
  LOGIN_ADMIN_TITLE: '管理员登录',
  LOGIN_ADMIN_DESC: '仅管理员可进入后台，用于审核发布内容与处理争议',
  LOGIN_ACCOUNT_LABEL: '学号或账号',
  LOGIN_ACCOUNT_LABEL_ADMIN: '管理员账号',
  LOGIN_ACCOUNT_PLACEHOLDER: '请输入账号',
  LOGIN_PASSWORD_LABEL: '密码',
  LOGIN_PASSWORD_PLACEHOLDER: '请输入密码',
  LOGIN_SUBMIT: '登录',
  LOGIN_SUBMITTING: '登录中…',
  LOGIN_ACCOUNT_REQUIRED: '请输入账号',
  LOGIN_PASSWORD_REQUIRED: '请输入密码',
  LOGIN_SUCCESS: '登录成功',
  /** 角色与入口不符：mock/后端都不会按入口区分角色，由前端把学生挡在后台外 */
  LOGIN_ADMIN_ACCOUNT_HERE: '该账号为管理员账号，请从管理员入口登录',
  LOGIN_STUDENT_ACCOUNT_HERE: '该账号为学生账号，请从学生入口登录',
  LOGIN_SWITCH_TO_ADMIN: '管理员入口',
  LOGIN_SWITCH_TO_STUDENT: '学生入口',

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
