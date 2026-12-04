/**
 * 状态字典（唯一口径：docs/conventions/04-status.md）
 *
 * 硬性规则：
 * 1. 枚举值 = 后端 JSON 里的字符串，全大写英文；中文名只用于展示。
 * 2. 页面禁止自己拼状态字符串，禁止写 `status === '待认领'` 这类判断。
 * 3. 物品状态与申请状态分开存储、分开流转，不得合并成一条状态链。
 */

/** 物品状态（items.item_status） */
export enum ItemStatus {
  /** 待审核：已提交，管理员未通过或退回 */
  PENDING_AUDIT = 'PENDING_AUDIT',
  /** 已退回：管理员退回，等发布者修改后重新提交 */
  SENT_BACK = 'SENT_BACK',
  /** 待认领：审核通过，可接受新的认领申请 */
  AVAILABLE = 'AVAILABLE',
  /** 认领处理中：已选定一名认领者，暂停新申请 */
  CLAIMING = 'CLAIMING',
  /** 待交接：预约已被接受，等待现场核销 */
  PENDING_HANDOVER = 'PENDING_HANDOVER',
  /** 已归还：交接码核销成功（终态） */
  RETURNED = 'RETURNED',
  /** 已关闭：发布者关闭或管理员下架（终态） */
  CLOSED = 'CLOSED',
  /** 异常关闭：可能已交出且证据不足（终态） */
  CLOSED_ABNORMAL = 'CLOSED_ABNORMAL',
}

/** 物品状态 → 中文显示名（不得改写，见 04-status.md §1） */
export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = {
  [ItemStatus.PENDING_AUDIT]: '待审核',
  [ItemStatus.SENT_BACK]: '已退回',
  [ItemStatus.AVAILABLE]: '待认领',
  [ItemStatus.CLAIMING]: '认领处理中',
  [ItemStatus.PENDING_HANDOVER]: '待交接',
  [ItemStatus.RETURNED]: '已归还',
  [ItemStatus.CLOSED]: '已关闭',
  [ItemStatus.CLOSED_ABNORMAL]: '异常关闭',
}

/** 物品终态：不再流转，只允许追加申诉与管理员更正记录 */
export const ITEM_STATUS_TERMINAL: readonly ItemStatus[] = [
  ItemStatus.RETURNED,
  ItemStatus.CLOSED,
  ItemStatus.CLOSED_ABNORMAL,
]

/**
 * 大厅可见状态（04-status.md §1「大厅可见」列）
 * CLAIMING / PENDING_HANDOVER 可展示但不接受新申请，由 canSubmitClaim 单独判断。
 */
export const ITEM_STATUS_VISIBLE_IN_HALL: readonly ItemStatus[] = [
  ItemStatus.AVAILABLE,
  ItemStatus.CLAIMING,
  ItemStatus.PENDING_HANDOVER,
]

/** 物品状态流转白名单（04-status.md §2，共 12 条边） */
export const ITEM_STATUS_TRANSITIONS: Readonly<Record<ItemStatus, readonly ItemStatus[]>> = {
  [ItemStatus.PENDING_AUDIT]: [ItemStatus.AVAILABLE, ItemStatus.SENT_BACK],
  [ItemStatus.SENT_BACK]: [ItemStatus.PENDING_AUDIT],
  [ItemStatus.AVAILABLE]: [ItemStatus.CLAIMING, ItemStatus.CLOSED],
  [ItemStatus.CLAIMING]: [
    ItemStatus.PENDING_HANDOVER,
    ItemStatus.AVAILABLE,
    ItemStatus.CLOSED,
    ItemStatus.CLOSED_ABNORMAL,
  ],
  [ItemStatus.PENDING_HANDOVER]: [
    ItemStatus.RETURNED,
    ItemStatus.CLOSED,
    ItemStatus.CLOSED_ABNORMAL,
  ],
  [ItemStatus.RETURNED]: [],
  [ItemStatus.CLOSED]: [],
  [ItemStatus.CLOSED_ABNORMAL]: [],
}

/** 认领申请状态（claims.claim_status） */
export enum ClaimStatus {
  /** 待核验：已提交，等发布者处理 */
  PENDING_VERIFY = 'PENDING_VERIFY',
  /** 待补充：发布者要求补充材料 */
  PENDING_SUPPLEMENT = 'PENDING_SUPPLEMENT',
  /** 已选定：发布者已通过，进入预约环节 */
  SELECTED = 'SELECTED',
  /** 暂挂：同物品另一份被通过，暂不处理 */
  SUSPENDED = 'SUSPENDED',
  /** 已拒绝：发布者拒绝，须给不泄露隐藏特征的原因 */
  REJECTED = 'REJECTED',
  /** 复核中：已拒绝后申请管理员复核 */
  UNDER_REVIEW = 'UNDER_REVIEW',
  /** 已完成：与物品 RETURNED 同时成立（终态） */
  COMPLETED = 'COMPLETED',
  /** 已结束：放弃、取消或物品已关闭（终态） */
  ENDED = 'ENDED',
}

/** 申请状态 → 中文显示名（不得改写，见 04-status.md §3） */
export const CLAIM_STATUS_LABEL: Record<ClaimStatus, string> = {
  [ClaimStatus.PENDING_VERIFY]: '待核验',
  [ClaimStatus.PENDING_SUPPLEMENT]: '待补充',
  [ClaimStatus.SELECTED]: '已选定',
  [ClaimStatus.SUSPENDED]: '暂挂',
  [ClaimStatus.REJECTED]: '已拒绝',
  [ClaimStatus.UNDER_REVIEW]: '复核中',
  [ClaimStatus.COMPLETED]: '已完成',
  [ClaimStatus.ENDED]: '已结束',
}

/** 申请终态（04-status.md §3「是否终态」列） */
export const CLAIM_STATUS_TERMINAL: readonly ClaimStatus[] = [
  ClaimStatus.COMPLETED,
  ClaimStatus.ENDED,
]

/** 计入「有效申请」的状态：同一物品同一人只允许 1 条 */
export const CLAIM_STATUS_EFFECTIVE: readonly ClaimStatus[] = [
  ClaimStatus.PENDING_VERIFY,
  ClaimStatus.PENDING_SUPPLEMENT,
  ClaimStatus.SELECTED,
  ClaimStatus.SUSPENDED,
  ClaimStatus.UNDER_REVIEW,
]

/** 申请状态流转白名单（04-status.md §4，共 13 条边） */
export const CLAIM_STATUS_TRANSITIONS: Readonly<Record<ClaimStatus, readonly ClaimStatus[]>> = {
  [ClaimStatus.PENDING_VERIFY]: [
    ClaimStatus.PENDING_SUPPLEMENT,
    ClaimStatus.SELECTED,
    ClaimStatus.REJECTED,
    ClaimStatus.SUSPENDED,
  ],
  [ClaimStatus.PENDING_SUPPLEMENT]: [
    ClaimStatus.PENDING_VERIFY,
    ClaimStatus.REJECTED,
    ClaimStatus.SUSPENDED,
  ],
  [ClaimStatus.SELECTED]: [ClaimStatus.COMPLETED, ClaimStatus.ENDED],
  [ClaimStatus.SUSPENDED]: [ClaimStatus.PENDING_VERIFY, ClaimStatus.ENDED],
  [ClaimStatus.REJECTED]: [ClaimStatus.UNDER_REVIEW, ClaimStatus.ENDED],
  /**
   * 复核只允许一种落地（04-status.md §4 正文）：维持拒绝后走 ENDED。
   * 「经管理员明确裁定后回到 PENDING_VERIFY」属规格外裁定，须记 operation_logs，
   * 不作为前端默认放行的边。
   */
  [ClaimStatus.UNDER_REVIEW]: [ClaimStatus.REJECTED],
  [ClaimStatus.COMPLETED]: [],
  [ClaimStatus.ENDED]: [],
}

/** 未识别的状态值（后端加了新枚举而前端没跟上）时统一兜底文案，避免页面出现 undefined */
export const UNKNOWN_STATUS_LABEL = '未知状态'

/** 物品状态转中文 */
export function getItemStatusLabel(status: ItemStatus | string): string {
  return ITEM_STATUS_LABEL[status as ItemStatus] ?? UNKNOWN_STATUS_LABEL
}

/** 申请状态转中文 */
export function getClaimStatusLabel(status: ClaimStatus | string): string {
  return CLAIM_STATUS_LABEL[status as ClaimStatus] ?? UNKNOWN_STATUS_LABEL
}

/** 物品状态是否允许流转到目标状态（按钮可点性判断用，服务端仍须校验） */
export function canTransitItemStatus(from: ItemStatus, to: ItemStatus): boolean {
  return ITEM_STATUS_TRANSITIONS[from]?.includes(to) ?? false
}

/** 申请状态是否允许流转到目标状态 */
export function canTransitClaimStatus(from: ClaimStatus, to: ClaimStatus): boolean {
  return CLAIM_STATUS_TRANSITIONS[from]?.includes(to) ?? false
}

/** 物品是否还接受新的认领申请（只有 AVAILABLE 接受，见 04-status.md §1） */
export function canSubmitClaim(status: ItemStatus): boolean {
  return status === ItemStatus.AVAILABLE
}
