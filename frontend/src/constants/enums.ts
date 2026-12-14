/** 角色（users.role），与后端保持同一套取值 */
export enum UserRole {
  STUDENT = 'STUDENT',
  ADMIN = 'ADMIN',
}

export const USER_ROLE_LABEL: Record<UserRole, string> = {
  [UserRole.STUDENT]: '学生',
  [UserRole.ADMIN]: '管理员',
}

/** 交接码核销结果，前端据此分别提示，禁止统一成「操作失败」 */
export enum RedeemResult {
  SUCCESS = 'SUCCESS',
  CODE_INVALID = 'CODE_INVALID',
  CODE_EXPIRED = 'CODE_EXPIRED',
  ALREADY_REDEEMED = 'ALREADY_REDEEMED',
  ATTEMPTS_EXCEEDED = 'ATTEMPTS_EXCEEDED',
}

/** 举报/争议类型（03-api §3.6 /reports 的 reportType） */
export enum ReportType {
  HANDOVER_ABNORMAL = 'HANDOVER_ABNORMAL',
  FAKE_PUBLISH = 'FAKE_PUBLISH',
  /** 认领复核：仍走原申请内的 /claims/:id/appeal，不复用 /reports（见 03-api §3.6） */
  CLAIM_APPEAL = 'CLAIM_APPEAL',
  /**
   * 恶意拖延（《规格》§5.1.10 第 7 条把它与「虚假发布」并列）。
   * 「已交出但未确认」不新增类型，归入交接异常的原因选项（见 HandoverAbnormalReason）。
   */
  MALICIOUS_DELAY = 'MALICIOUS_DELAY',
}

export const REPORT_TYPE_LABEL: Record<ReportType, string> = {
  [ReportType.HANDOVER_ABNORMAL]: '交接异常',
  [ReportType.FAKE_PUBLISH]: '虚假发布',
  [ReportType.CLAIM_APPEAL]: '认领复核',
  [ReportType.MALICIOUS_DELAY]: '恶意拖延',
}

/**
 * 详情页举报入口提供的类型：交接异常在交接页提交（那里有交接单上下文），
 * 认领复核走原申请，故这里只剩两种。
 */
export const REPORT_ENTRY_TYPES: readonly ReportType[] = [
  ReportType.FAKE_PUBLISH,
  ReportType.MALICIOUS_DELAY,
]

/** 交接异常的具体原因（《规格》§5.1.10：不把沉默当收货，也不自行判成功） */
export enum HandoverAbnormalReason {
  /** 对方未到场 */
  NOT_MET = 'NOT_MET',
  /** 已交出但对方未确认 */
  HANDED_NOT_CONFIRMED = 'HANDED_NOT_CONFIRMED',
  /** 怀疑被冒领 */
  SUSPECT_IMPERSONATION = 'SUSPECT_IMPERSONATION',
  /** 其他，须填说明 */
  OTHER = 'OTHER',
}

export const HANDOVER_ABNORMAL_REASON_LABEL: Record<HandoverAbnormalReason, string> = {
  [HandoverAbnormalReason.NOT_MET]: '对方未到场',
  [HandoverAbnormalReason.HANDED_NOT_CONFIRMED]: '已交出但对方未确认',
  [HandoverAbnormalReason.SUSPECT_IMPERSONATION]: '怀疑被冒领',
  [HandoverAbnormalReason.OTHER]: '其他（须填写说明）',
}

export const HANDOVER_ABNORMAL_REASON_OPTIONS: readonly HandoverAbnormalReason[] = [
  HandoverAbnormalReason.NOT_MET,
  HandoverAbnormalReason.HANDED_NOT_CONFIRMED,
  HandoverAbnormalReason.SUSPECT_IMPERSONATION,
  HandoverAbnormalReason.OTHER,
]

/**
 * 关闭发布的原因分类（04-status §7 `publisher_declared_returned`）。
 *
 * 关闭把物品推进 `CLOSED`，**绝不写 `RETURNED`**：后者只由交接码核销产生。
 * 选第一项时额外把 `publisherDeclaredReturned` 置真，用于和「平台核销完成」区分。
 */
export enum ItemCloseReason {
  /** 已线下归还失主 */
  HANDED_TO_OWNER = 'HANDED_TO_OWNER',
  /** 不再保管（如已交保卫处） */
  NO_LONGER_CUSTODY = 'NO_LONGER_CUSTODY',
  /** 其他，须填说明 */
  OTHER = 'OTHER',
}

export const ITEM_CLOSE_REASON_LABEL: Record<ItemCloseReason, string> = {
  [ItemCloseReason.HANDED_TO_OWNER]: '已线下归还失主',
  [ItemCloseReason.NO_LONGER_CUSTODY]: '不再保管（如已交保卫处）',
  [ItemCloseReason.OTHER]: '其他（须填写说明）',
}

export const ITEM_CLOSE_REASON_OPTIONS: readonly ItemCloseReason[] = [
  ItemCloseReason.HANDED_TO_OWNER,
  ItemCloseReason.NO_LONGER_CUSTODY,
  ItemCloseReason.OTHER,
]
