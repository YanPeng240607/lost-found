/**
 * 接口数据类型（唯一口径：docs/conventions/03-api.md）
 *
 * 约定：
 * 1. JSON 字段小驼峰；时间 ISO 8601 带偏移；日期型字段 `YYYY-MM-DD`。
 * 2. 页面不允许自己声明接口返回结构，全部从这里引。
 * 3. 字段变更当天同步 03-api.md，前后端同改。
 */
import type { AppointmentStatus, ClaimStatus, ItemStatus } from '@/constants/status'
import type {
  HandoverAbnormalReason,
  ItemCloseReason,
  LostReportStatus,
  ReportHandleAction,
  ReportType,
  UserRole,
} from '@/constants/enums'

/**
 * 后端统一响应体（03-api.md §2）
 * 成功 code=0，data 为业务数据；失败 code≠0，data 为 null，message 必须是可读原因。
 */
export interface ApiResponse<T> {
  code: number
  message: string
  data: T
  traceId: string
}

/** 分页入参：page 从 1 开始，size 默认 12，上限 50 */
export interface PageQuery {
  page?: number
  size?: number
}

/** 分页响应体（03-api.md §5） */
export interface PageResult<T> {
  list: T[]
  total: number
  page: number
  size: number
}

/** 地图楼栋分组（GET /map/items 聚合项）：坐标来自 shared/locations.json，count 为该楼栋可公开物品数 */
export interface MapLocationGroup {
  code: string
  name: string
  zone: string | null
  x: number | null
  y: number | null
  count: number
  items: ItemSummary[]
}

/** 地图聚合响应：locations 为有坐标的预置楼栋；other 为未归入楼栋的兜底分组（可能为空） */
export interface CampusMapResult {
  locations: MapLocationGroup[]
  other: MapLocationGroup | null
}

export interface Notice {
  id: number
  itemId: number | null
  itemTitle: string | null
  userId: number
  notifyType: string
  /** 关联预约 id（MEETING_SOON 等交接提醒携带）；无关联预约为空 */
  appointmentId?: number | null
  content: string
  isRead: boolean
  createdAt: string
}

export interface NotificationPage extends PageResult<Notice> {
  unreadCount: number
}

/** 寻物提醒（我的寻物提醒，03-api §3.7）：订阅命中达标物品后推送 MATCH_FOUND */
export interface LostReport {
  id: number
  category: string | null
  locationCode: string | null
  /** 关键词，后端以空格拼接存储；前端展示时再拆分回输入框 */
  keywords: string | null
  lostDate: string | null
  status: LostReportStatus
  createdAt: string
  updatedAt: string
}

/** 订阅新建/编辑入参；分类与关键词至少填一项（后端兜底校验） */
export interface LostReportPayload {
  category?: string | null
  locationCode?: string | null
  keywords?: string | null
  lostDate?: string | null
}

export interface LostReportQuery extends PageQuery {
  status?: LostReportStatus
}

/** 当前登录用户（只展示昵称，不收集真实姓名） */
export interface UserProfile {
  id: number
  nickname: string
  role: UserRole
  studentNo?: string
  college?: string
}

/** 登录入参/出参 */
export interface LoginPayload {
  expectedRole?: UserRole
  account: string
  password: string
}

export interface LoginResult {
  expiresAt?: string
  token: string
  user: UserProfile
}

/**
 * 注册入参（03-api.md §3.1）
 * 字段取最简可运行方案：学号是唯一的登录凭据（登录页只填学号）；昵称只用于站内展示，平台不收集真实姓名。
 * 角色固定为 STUDENT，注册接口不接受 role，管理员账号不走自助注册。
 */
export interface RegisterPayload {
  account: string
  nickname: string
  password: string
}

/** 注册出参：与登录同构，成功后直接下发会话，前端不必再登一次 */
export type RegisterResult = LoginResult

/** 物品（大厅/列表可见字段，03-api.md §3.2：不含隐藏核验信息） */
export interface ItemSummary {
  id: number
  title: string
  category: string
  pickupPlace: string
  /** 楼栋编码（shared/locations.json）；旧数据可能为空，展示回退 pickupPlace 文本 */
  locationCode?: string | null
  /** 楼栋中文名，随 locationCode 带出 */
  locationName?: string | null
  /** YYYY-MM-DD，不参与时区换算 */
  pickupDate: string
  itemStatus: ItemStatus
  coverImageUrl: string | null
  /**
   * 简要描述（《规格》§5.1.2 公开字段之一）。
   * 列表与详情同名字段：大厅卡片要展示摘要，不能只给标题。
   */
  description: string
  createdAt: string
}

/**
 * 我的发布列表项（03-api §3.2 `GET /items/mine`）。
 * 比公开摘要多两处本人可见的东西：退回原因（改稿要看）与交接单 id（待交接时直达交接页）。
 * 两者都只对发布者返回，不进大厅。
 */
export interface MyItemSummary extends ItemSummary {
  handoverDisputed?: boolean
  /** 被退回的原因，仅 SENT_BACK 有值 */
  sendBackReason?: string | null
  /** 待交接时的交接单 id，用于列表直达交接页；其余状态为空 */
  handoverId?: number | null
}

/** 物品详情：发布者/管理员额外带隐藏核验信息，普通学生拿不到 */
export interface ItemDetail extends ItemSummary {
  publisherId: number
  /** 隐藏核验信息，仅发布者/管理员可见 */
  hiddenFeature?: string
  /**
   * 已上传的图片相对路径（图片挂在物品 id 上，03-api §3.2）。
   * 编辑页需要它来展示已上传的图并支持删除；大厅只用 coverImageUrl。
   */
  images?: string[]
  sendBackReason?: string | null
  closeReason?: string | null
  custodyConfirmed?: boolean
  publisherDeclaredReturned?: boolean
  /**
   * 当前登录人在这件物品上的有效申请（详情按角色裁剪，03-api §3.2）：
   * 只有非发布者才可能带；用于详情页直接显示「已申请」而不是再给一次申请入口。
   */
  myClaim?: { id: number; claimStatus: ClaimStatus } | null
  /**
   * 待交接时的交接单 id：仅双方可见，详情页据此给「去现场交接」入口。
   * 其他状态为 null，旁观者也拿不到（03-api §3.5）。
   */
  handoverId?: number | null
  /**
   * 交接单是否已进入争议处理（03-api §3.5 `disputedAt`）。
   * 为真时双方都不能改约/取消，交接页也不能核销或重新生成码；
   * 只对双方返回，避免旁观者据此推断交接状态。
   */
  handoverDisputed?: boolean
  /**
   * 发布者昵称：只由后台列表接口补齐（03-api §3.2 `GET /items/mine` 与后台列表）。
   * 前台不返回——大厅与公开详情不该出现发布者身份。
   */
  publisherName?: string
}

/** 大厅列表查询：category / keyword / location / pickupDateFrom / pickupDateTo 组合，条件为「与」 */
export interface ItemListQuery extends PageQuery {
  category?: string
  keyword?: string
  /** 楼栋编码（shared/locations.json 的 code）；不传表示不按地点筛选 */
  location?: string
  itemStatus?: string
  pickupDateFrom?: string
  pickupDateTo?: string
}

/**
 * 我的发布查询（03-api §3.2 `GET /items/mine`）。
 * `itemStatus` 支持逗号分隔多状态：页面把「已结束」合成一项，
 * 一次请求取回已归还 / 已关闭 / 争议关闭，避免逐状态各发一次。
 */
export interface MyItemListQuery extends PageQuery {
  itemStatus?: string
}

/** 认领申请 */
export interface Claim {
  itemStatus?: ItemStatus
  id: number
  itemId: number
  applicantId: number
  applicantName?: string
  claimStatus: ClaimStatus
  createdAt: string
  /**
   * 完成时间（claims.completed_at，04-status.md §7）：
   * 仅 COMPLETED 有值，与物品 RETURNED 同时成立。
   */
  completedAt?: string | null
  rejectReason?: string | null
  endReason?: string | null
  /** 发布者要求补充时的原因，只给申请人看 */
  supplementReason?: string | null
  /**
   * 申请复核的时间（04-status.md §4：REJECTED → UNDER_REVIEW）。
   * 非空表示这份申请已经用过唯一一次复核机会，不允许重复提交，
   * 否则等于让申请人靠反复提交试出隐藏特征。
   */
  appealedAt?: string | null
  /** 复核理由：管理员裁定前留下依据 */
  appealReason?: string | null
  /** 遗失日期（申请时填写，补充时可修改） */
  lostDate?: string
  /** 遗失地点 */
  lostPlace?: string
  /** 未公开特征说明：只有失主知道的细节，不对外公开 */
  description?: string
  /**
   * 物品标题与封面：列表接口 join 后返回，避免前端逐条拉详情（03-api §3.3）。
   * 单条申请（提交/补充的返回值）可不带。
   */
  itemTitle?: string
  itemCoverImageUrl?: string | null
}

/**
 * 预约方案（03-api.md §3.4）
 *
 * 时间用 ISO 8601 带偏移（如 `2026-12-15T14:00:00+08:00`），日期与时间段由前端格式化展示。
 * 时间地点只在双方与管理员之间可见，任何大厅/公开详情接口都不返回。
 */
export interface Appointment {
  id: number
  itemId: number
  claimId: number
  /** 物品标题：预约页直接展示，不必再拉一次详情 */
  itemTitle?: string
  /**
   * 发布者与认领人 id：页面据此判断当前登录人是哪一方，
   * 决定显示「提出/改约」还是「接受」。
   */
  publisherId: number
  applicantId: number
  /**
   * 提出人 id：改约是对方提的，所以「谁提的」不等于「发布者」。
   * 接受动作要排除提出人自己（《规格》§5.1.8 第 2 条）。
   */
  proposerId: number
  place: string
  /** 开始时间，含日期与时间 */
  startAt: string
  /** 结束时间 */
  endAt: string
  /** 简短备注，选填（《规格》§5.1.8 第 1 条） */
  note?: string | null
  appointmentStatus: AppointmentStatus
  createdAt: string
  /** 取消（含放弃本次认领）的原因 */
  cancelReason?: string | null
  /**
   * 交接单 id：预约被接受时由服务端生成（03-api §3.5）。
   * 入口据此跳到 `/handovers/:id`；未生效的预约没有这个字段。
   */
  handoverId?: number
}

/**
 * 交接单（03-api §3.5）
 *
 * 状态不由枚举字段表达，按三个事实推导：
 * - 未开始：`startedAt` 为空（发布者还没点「开始交接」）
 * - 待核销：`startedAt` 有值且 `redeemedAt` 为空
 * - 已核销：`redeemedAt` 有值（终态，物品 `RETURNED`、申请 `COMPLETED`）
 */
export interface Handover {
  id: number
  itemId: number
  /** 物品标题：交接页直接展示，不再拉一次详情 */
  itemTitle?: string
  claimId: number
  appointmentId: number
  publisherId: number
  applicantId: number
  /** 交接码明文只对发布者返回，寻找者与管理员都拿不到（《规格》§5.1.9） */
  code?: string
  /** 交接码失效时间（ISO） */
  codeExpiresAt?: string
  /** 剩余尝试次数：双方都展示，避免无意义重试 */
  codeAttemptsLeft?: number
  /** 开始交接的时间；未开始为空 */
  startedAt?: string | null
  /** 核销完成时间；未核销为空 */
  redeemedAt?: string | null
  createdAt: string
  /**
   * 进入争议处理的时间（03-api §3.5）：一方提交交接异常后写入。
   * 有值即「已冻结」——不能核销、不能重新生成码、不能改约取消；
   * 物品状态不动（可能已交出，不得自动恢复待认领，04-status §5 红线）。
   */
  disputedAt?: string | null
  /** 仅待补充说明的异常另一方可见 */
  statementReportId?: number
  /** 关联预约的时间地点：现场要照着这个见面（仅双方与管理员可见） */
  place?: string
  startAt?: string
  endAt?: string
}

/** 举报/复核/异常（03-api §3.6） */
export interface Report {
  id: number
  reportType: ReportType
  itemId?: number
  claimId?: number
  /** 交接异常指向的交接单：冻结与复盘都靠它，别的类型没有 */
  handoverId?: number
  /** 交接异常的具体原因；仅 HANDOVER_ABNORMAL 有值 */
  abnormalReason?: HandoverAbnormalReason | null
  description: string
  /** 提交人 id：后台判断是否同一人重复提交，前台不展示 */
  reporterId?: number
  /** 提交人昵称：只由后台列表接口补齐，前台不展示 */
  reporterName?: string
  peerId?: number
  peerName?: string
  statement?: string | null
  statementAt?: string | null
  createdAt: string
  /**
   * 是否已处理。
   * 注：`02-naming.md §1` 要求布尔用 is/has 前缀，但字段名须与后端 JSON 一致；
   * 03-api §3.6 未定义 reports 字段，故暂时保留 `handled`。后端若改为 `isHandled`，
   * 此处与 `api/admin.ts` 的查询参数同日同步。
   */
  handled: boolean
  /** 处理时间；未处理为空 */
  handledAt?: string | null
  /**
   * 处理动作（03-api §3.6 `action`）：只记录管理员怎么结的案，
   * 不代表物品状态跟着变——物品结局以 items 上的状态为准。
   */
  handleAction?: ReportHandleAction | null
  /** 处理说明/更正依据，处理时必填 */
  handleReason?: string | null
  /** 被限制的账号 id：仅 RESTRICT_ACCOUNT 有值 */
  restrictedUserId?: number | null
}

/**
 * 操作记录（04-status.md §7：状态每变更一次追加一条，记录只增不改）。
 *
 * 后台只读展示；前端不提供任何编辑或删除入口（05-security-privacy「操作记录不可删」）。
 * `fromStatus` 为 null 表示这条是创建记录（物品从未经过状态流转）。
 */
export interface OperationLog {
  id: number
  itemId: number
  fromStatus: ItemStatus | null
  toStatus: ItemStatus
  operatorId: number
  /** 操作人昵称：后台列表要能看出是谁动的，不留 id 让人猜 */
  operatorName?: string
  /** 变更原因：审核退回、下架、异常关闭等必填 */
  reason: string
  createdAt: string
}

/* ------------------------------------------------------------------ */
/* 请求体（写接口入参），字段口径与 03-api.md §3 一致                     */
/* ------------------------------------------------------------------ */

/** 提交拾物信息；须带涂抹确认标志，否则服务端拒绝 */
export interface CreateItemPayload {
  title: string
  category: string
  pickupPlace: string
  /** 楼栋编码；未传时服务端按 pickupPlace 文本推断回填 */
  locationCode?: string
  pickupDate: string
  description: string
  /** 隐藏核验信息，仅发布者与管理员可见 */
  hiddenFeature: string
  /**
   * 图片相对路径。
   * 图片挂在物品 id 上（`POST /items/:id/images` 需要 id），所以建单时没有图可传：
   * 先 `POST /items` 拿 id，再逐张上传，用 `PATCH /items/:id` 回填路径。
   */
  images?: string[]
  /** 对应 PHOTO_MASK_CONFIRM 勾选项，必须为 true */
  photoMaskConfirmed: boolean
}

/** 修改被退回的发布（仅 SENT_BACK 可改） */
export type UpdateItemPayload = Partial<Omit<CreateItemPayload, 'photoMaskConfirmed'>>

/**
 * 涂抹后待上传的图片产物（前端本地生成）。
 * 原图不进网络：画布导出的是处理后的 JPEG，文件名带 `-masked` 后缀便于排查。
 */
export interface MaskedPhoto {
  blob: Blob
  fileName: string
  mimeType: string
}

/**
 * 发布/编辑表单的字段集合（公开信息 + 隐藏核验信息）。
 * 与 CreateItemPayload 的字段一致，去掉图片与涂抹标志，便于两个页面共用一块表单。
 */
export interface ItemFormFields {
  title: string
  category: string
  pickupPlace: string
  /** 楼栋编码；详细位置补充文本仍落在 pickupPlace */
  locationCode: string
  pickupDate: string
  description: string
  hiddenFeature: string
}

/**
 * 涂抹步骤的本地草稿（前端内存态，不入库、不上传原图）。
 *
 * 保留 `original` 是为了「重新涂抹」能拿到原图重开画布；`masked` 为空表示还没涂完。
 * 原图以 File 引用存在内存里，不转 base64、不写 localStorage。
 */
export interface PhotoDraft {
  /** 本地唯一 id，仅用于列表 key 与定位编辑对象，与后端无关 */
  id: string
  original: File
  masked: MaskedPhoto | null
}

/**
 * 提交认领申请 / 在原申请内补充材料（同一结构，03-api §3.3）
 * 三项都必填：发布者据此核验，缺项无法判断是不是失主。
 * 材料图片（proofImages）本轮不做，接口另议。
 */
export interface CreateClaimPayload {
  /** 遗失日期，YYYY-MM-DD */
  lostDate: string
  /** 遗失地点，简述即可，不要求与拾得地点一致 */
  lostPlace: string
  /** 未公开特征说明：只有失主才知道的细节 */
  description: string
}

/** 要求补充材料 / 拒绝 / 结束，原因必填 */
export interface ClaimReasonPayload {
  reason: string
}

/** 提出预约 / 改约（同一结构：改约就是用新方案替换旧的待回复方案） */
export interface CreateAppointmentPayload {
  /** 校内公共地点 */
  place: string
  /** 开始时间，ISO 8601 带 +08:00 偏移 */
  startAt: string
  /** 结束时间，必须晚于 startAt */
  endAt: string
  /** 简短备注，选填 */
  note?: string
}

/** 举报/异常/复核（03-api §3.6） */
export interface CreateReportPayload {
  reportType: ReportType
  itemId?: number
  claimId?: number
  /** 交接异常必填：争议冻结与核查都以交接单为单位 */
  handoverId?: number
  /** 交接异常的原因选项；其余类型不传 */
  abnormalReason?: HandoverAbnormalReason
  description: string
}

/**
 * 关闭发布（03-api §3.2 `POST /items/:id/close`）。
 *
 * `declaration` 是原因分类，`reason` 是补充说明（选「其他」时必填）。
 * 服务端据此写 `close_reason`，选「已线下归还失主」时同时置 `publisherDeclaredReturned`；
 * 物品状态**只进 `CLOSED`**，不得写成 `RETURNED`（04-status §5 红线）。
 */
export interface CloseItemPayload {
  declaration: ItemCloseReason
  reason?: string
}

/** 交接码核销 */
export interface RedeemPayload {
  /**
   * 哪张交接单：尝试次数与码有效期都挂在单上，
   * 只凭 6 位码全局反查会导致次数限制无处记账（03-api §3.5）。
   */
  handoverId: number
  code: string
  /** 仅在寻找者确认实际收到后传入 */
  confirmedReceived: true
}

/**
 * 管理员处理举报：冻结、解除冻结、标记争议、更正结果、限制账号（03-api §3.6）。
 * `reason` 必填：处理结论要能复盘，不允许空着点「已处理」。
 */
export interface HandleReportPayload {
  custodyConfirmed?: boolean
  action: ReportHandleAction
  reason: string
}

/** 管理员核实争议时查阅，包含关联对象的只读时间线。 */
export interface AdminEvidence {
  item: ItemDetail
  claims: Claim[]
  appointments: Appointment[]
  handover: Handover | null
  reports: Report[]
  logs: Array<{
    id: number
    entityType: string
    entityId: number
    operatorName: string
    reason: string
    createdAt: string
  }>
}

/** 后台物品列表查询：按状态筛，不传即全部 */
export interface AdminItemQuery extends PageQuery {
  itemStatus?: ItemStatus
}

/** 后台举报列表查询：按是否已处理筛，不传即全部 */
export interface AdminReportQuery extends PageQuery {
  handled?: boolean
}

