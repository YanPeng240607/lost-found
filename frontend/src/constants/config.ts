/**
 * 配置常量（docs/conventions/06-copy-and-config.md §3）
 *
 * 暂定值，非需求裁定
 *
 * 业务代码里出现散落的魔法数字即视为违规，一律从这里取。
 * 交接码时长/尝试次数需与后端同源（后端下发或构建期注入），联调后改为接口下发。
 */

/** 路由与鉴权相关（两入口分离，02-naming.md §6） */
export const STUDENT_LOGIN_ROUTE = '/login'
export const ADMIN_LOGIN_ROUTE = '/admin/login'
export const ADMIN_HOME_ROUTE = '/admin/items'
export const HALL_ROUTE = '/'
export const MY_ITEMS_ROUTE = '/my/items'

/** 分页（03-api.md §5） */
export const PAGE_SIZE_DEFAULT = 12
export const PAGE_SIZE_MAX = 50

/** 上传（暂定值） */
export const UPLOAD_MAX_COUNT = 3
export const UPLOAD_MAX_MB = 5

/** 发布表单字符上限（暂定值，06 §3）：需求只要求必填，未规定长度 */
export const ITEM_TITLE_MAX = 40
export const ITEM_PLACE_MAX = 30
export const ITEM_DESCRIPTION_MAX = 200
export const ITEM_HIDDEN_FEATURE_MAX = 300

/** 涂抹画笔粗细范围（暂定值，按 CSS 显示像素解释，落笔时换算成画布线宽） */
export const MASK_BRUSH_MIN = 10
export const MASK_BRUSH_MAX = 60
/** 涂抹撤销栈上限（笔数，暂定值） */
export const MASK_HISTORY_LIMIT = 50
/** 处理后图片的最长边（px，暂定值）：超出等比缩小，顺带压住手机大图内存 */
export const MASK_EXPORT_MAX_EDGE = 2048
/** 处理后图片的 JPEG 质量（0~1，暂定值）；导出即丢弃 EXIF */
export const MASK_EXPORT_QUALITY = 0.9
/** 涂抹色：不透明深色，固定不提供调色（需求只要求遮挡，不要求配色） */
export const MASK_BRUSH_COLOR = '#1f2933'
/** 画布底色：铺白底，避免带透明的 PNG 导出 JPEG 后变黑 */
export const MASK_CANVAS_BG_COLOR = '#ffffff'

/** 交接码与预约（暂定值） */
export const HANDOVER_CODE_TTL_MINUTES = 15
export const HANDOVER_CODE_MAX_ATTEMPTS = 5
export const APPOINTMENT_REPLY_HOURS = 24

/** 会话（暂定值） */
export const SESSION_TTL_HOURS = 24
/** 注册密码最短长度（暂定值；06 §3 表要求与后端同名同值） */
export const PASSWORD_MIN_LENGTH = 8

/** 时区展示偏移，与《规格》一致 */
export const COLLEGE_TIMEZONE = '+08:00'

/** 请求层默认值 */
export const REQUEST_TIMEOUT_MS = 15_000
/** mock 模拟网络延迟，避免开发期请求快到看不出加载态 */
export const MOCK_DELAY_MS = 300
