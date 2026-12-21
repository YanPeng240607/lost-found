import limits from '../../../shared/limits.json'

/**
 * 配置常量（docs/conventions/06-copy-and-config.md §3）
 *
 * 暂定值，非需求裁定
 *
 * 业务代码里出现散落的魔法数字即视为违规，一律从这里取。
 * 交接码时长/尝试次数与后端共用 shared/limits.json。
 */

/** 路由与鉴权相关（两入口分离，02-naming.md §6） */
export const STUDENT_LOGIN_ROUTE = '/login'
export const STUDENT_REGISTER_ROUTE = '/register'
export const ADMIN_LOGIN_ROUTE = '/admin/login'
export const ADMIN_HOME_ROUTE = '/admin/items'
export const HALL_ROUTE = '/'
export const PUBLISH_ROUTE = '/publish'
export const MY_ITEMS_ROUTE = '/my/items'
export const MY_CLAIMS_ROUTE = '/my/claims'
export const LOST_REPORTS_ROUTE = '/my/lost-reports'
export const MESSAGES_ROUTE = '/messages'

/** 分页（03-api.md §5） */
export const PAGE_SIZE_DEFAULT = limits.PAGE_SIZE_DEFAULT
export const PAGE_SIZE_MAX = limits.PAGE_SIZE_MAX
/** 大厅列表每页条数：一行四列、四行共 16 件，剩余物品翻到下一页 */
export const HALL_PAGE_SIZE = 16

/** 上传（暂定值） */
export const UPLOAD_MAX_COUNT = limits.UPLOAD_MAX_COUNT
export const UPLOAD_MAX_MB = limits.UPLOAD_MAX_MB

/** 发布表单字符上限（暂定值，06 §3）：需求只要求必填，未规定长度 */
export const ITEM_TITLE_MAX = limits.ITEM_TITLE_MAX
export const ITEM_PLACE_MAX = limits.ITEM_PLACE_MAX
export const ITEM_DESCRIPTION_MAX = limits.ITEM_DESCRIPTION_MAX
export const ITEM_HIDDEN_FEATURE_MAX = limits.ITEM_HIDDEN_FEATURE_MAX

/** 涂抹画笔粗细范围（暂定值，按 CSS 显示像素解释，落笔时换算成画布线宽） */
export const MASK_BRUSH_MIN = 10
export const MASK_BRUSH_MAX = 60
/** 涂抹撤销栈上限（笔数，暂定值） */
export const MASK_HISTORY_LIMIT = 50
/** 处理后图片的最长边（px，暂定值）：超出等比缩小，顺带压住手机大图内存 */
export const MASK_EXPORT_MAX_EDGE = limits.MASK_EXPORT_MAX_EDGE
/** 处理后图片的 JPEG 质量（0~1，暂定值）；导出即丢弃 EXIF */
export const MASK_EXPORT_QUALITY = 0.9
/** 涂抹色：不透明深色，固定不提供调色（需求只要求遮挡，不要求配色） */
export const MASK_BRUSH_COLOR = '#1f2933'
/** 画布底色：铺白底，避免带透明的 PNG 导出 JPEG 后变黑 */
export const MASK_CANVAS_BG_COLOR = '#ffffff'

/** 交接码与预约（暂定值） */
export const HANDOVER_CODE_TTL_MINUTES = limits.HANDOVER_CODE_TTL_MINUTES
export const HANDOVER_CODE_MAX_ATTEMPTS = limits.HANDOVER_CODE_MAX_ATTEMPTS
/** 交接码位数：现场口述与输入用，纯数字（06 §3） */
export const HANDOVER_CODE_LENGTH = limits.HANDOVER_CODE_LENGTH
export const APPOINTMENT_REPLY_HOURS = limits.APPOINTMENT_REPLY_HOURS

/** 会话（暂定值） */
export const SESSION_TTL_HOURS = limits.SESSION_TTL_HOURS

/** 账号规则（暂定值；06 §3 表要求与后端同名同值） */
/** 学号：固定 10 位纯数字 */
export const ACCOUNT_LENGTH = limits.ACCOUNT_LENGTH
/** 昵称长度范围：按 Unicode 字符计，不是字节 */
export const NICKNAME_MIN_LENGTH = limits.NICKNAME_MIN_LENGTH
export const NICKNAME_MAX_LENGTH = limits.NICKNAME_MAX_LENGTH
/** 密码：8~64 位 ASCII 可见字符（bcrypt 只认前 72 字节，中文密码会超，故限 ASCII） */
export const PASSWORD_MIN_LENGTH = limits.PASSWORD_MIN_LENGTH
export const PASSWORD_MAX_LENGTH = limits.PASSWORD_MAX_LENGTH

/** 时区展示偏移，与《规格》一致 */
export const COLLEGE_TIMEZONE = limits.COLLEGE_TIMEZONE

/** 认领申请（暂定值；06 §3 表要求与后端同名同值） */
/** 遗失地点上限：只防超长输入，不限制格式 */
export const CLAIM_LOST_PLACE_MAX = limits.CLAIM_LOST_PLACE_MAX
/** 未公开特征说明上限：够写清标记与内容物即可 */
export const CLAIM_DESCRIPTION_MAX = limits.CLAIM_DESCRIPTION_MAX
/** 核验原因上限（要求补充 / 拒绝 / 申请复核共用）：一句话说清即可 */
export const CLAIM_REASON_MAX = limits.CLAIM_REASON_MAX

/** 交接预约（暂定值；06 §3 表要求与后端同名同值） */
/** 校内公共地点上限：一句话说清在哪见面，不要求与拾得地点一致 */
export const APPOINTMENT_PLACE_MAX = limits.APPOINTMENT_PLACE_MAX
/** 简短备注上限（可选字段，《规格》§5.1.8 第 1 条） */
export const APPOINTMENT_NOTE_MAX = limits.APPOINTMENT_NOTE_MAX
/**
 * 可选的整点时间段：08:00 至 21:00（含首尾）。
 * 需求只要求「时间段」，未规定粒度；取整点是为了两边说法一致、也便于排序。
 */
export const APPOINTMENT_HOUR_START = limits.APPOINTMENT_HOUR_START
export const APPOINTMENT_HOUR_END = limits.APPOINTMENT_HOUR_END
/** 取消预约 / 放弃认领的原因上限，与核验原因同口径 */
export const APPOINTMENT_REASON_MAX = limits.APPOINTMENT_REASON_MAX

/** 交接异常、举报与关闭发布（暂定值；06 §3 表要求与后端同名同值） */
/** 举报/交接异常的情况说明上限：要写清现场情况，比一句原因长 */
export const REPORT_DESCRIPTION_MAX = limits.REPORT_DESCRIPTION_MAX
/** 关闭发布的补充说明上限（选「其他」时必填） */
export const CLOSE_NOTE_MAX = limits.CLOSE_NOTE_MAX

/** 后台管理（暂定值；06 §3 表要求与后端同名同值） */
/**
 * 后台列表每页条数：比大厅少，因为一屏要看隐藏核验信息与操作按钮，
 * 10 条刚好一屏不滚动；与大厅的 PAGE_SIZE_DEFAULT 分开，改一边不影响另一边。
 */
export const ADMIN_PAGE_SIZE = limits.ADMIN_PAGE_SIZE
/** 后台动作说明上限（退回、下架、异常关闭、处理举报共用）：一句话写清依据 */
export const ADMIN_REASON_MAX = limits.ADMIN_REASON_MAX

/** 寻物提醒（订阅） */
/** 同一用户生效中订阅上限 */
export const LOST_REPORT_ACTIVE_LIMIT = limits.LOST_REPORT_ACTIVE_LIMIT_PER_USER
/** 单条订阅关键词个数上限 */
export const LOST_REPORT_KEYWORD_MAX_COUNT = limits.LOST_REPORT_KEYWORD_MAX_COUNT
/** 单个关键词字数上限 */
export const LOST_REPORT_KEYWORD_MAX_LENGTH = limits.LOST_REPORT_KEYWORD_MAX_LENGTH

/** 请求层默认值 */
export const REQUEST_TIMEOUT_MS = 15_000
/** mock 模拟网络延迟，避免开发期请求快到看不出加载态 */
export const MOCK_DELAY_MS = 300
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true' ||
  (import.meta.env.VITE_USE_MOCK !== 'false' && import.meta.env.DEV)
