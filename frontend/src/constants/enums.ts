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
  POST_HANDOVER_APPEAL = 'POST_HANDOVER_APPEAL',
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
  [ReportType.POST_HANDOVER_APPEAL]: '核销后申诉',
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

/**
 * 管理员处理举报的动作（03-api §3.6 `POST /admin/reports/:id/handle` 的 `action`）。
 *
 * 边界：这里的动作**只处理举报单本身**（结案 + 留结论），
 * 不直接改物品状态——物品结局统一走 `/admin/items/:id/takedown` 与
 * `/admin/items/:id/close-abnormal`，避免两个入口写出两条不同的结论（04-status §5）。
 * 唯一例外是交接冻结：`FREEZE_HANDOVER` / `UNFREEZE_HANDOVER` 会写/清 `disputedAt`，
 * 因为冻结本来就只影响「能不能核销」，不改变物品归谁。
 */
export enum ReportHandleAction {
  /** 维持冻结：确认异常成立，交接单继续冻结，等人线下解决 */
  FREEZE_HANDOVER = 'FREEZE_HANDOVER',
  /** 解除冻结：核查后允许双方继续核销或重新生成码 */
  UNFREEZE_HANDOVER = 'UNFREEZE_HANDOVER',
  /** 标记争议：把这条举报记为「争议成立」，物品与交接状态不动 */
  MARK_DISPUTED = 'MARK_DISPUTED',
  /** 更正结论：管理员改判并写下依据（只记结论，不改状态） */
  CORRECT_RESULT = 'CORRECT_RESULT',
  /** 限制账号：记录被限制人，真实封禁由后端执行 */
  RESTRICT_ACCOUNT = 'RESTRICT_ACCOUNT',
}

export const REPORT_HANDLE_ACTION_LABEL: Record<ReportHandleAction, string> = {
  [ReportHandleAction.FREEZE_HANDOVER]: '维持冻结交接',
  [ReportHandleAction.UNFREEZE_HANDOVER]: '解除冻结交接',
  [ReportHandleAction.MARK_DISPUTED]: '标记争议成立',
  [ReportHandleAction.CORRECT_RESULT]: '更正处理结论',
  [ReportHandleAction.RESTRICT_ACCOUNT]: '限制相关账号',
}

/**
 * 按举报类型给可选动作：
 * 冻结/解冻只对交接异常有意义；物品类举报谈不上冻结，只能标争议、改判或限号。
 * 认领复核不在 /reports 里提，但后台列表可能收到历史数据，故仍给两个最保守的动作。
 */
export const REPORT_HANDLE_ACTIONS_BY_TYPE: Readonly<
  Record<ReportType, readonly ReportHandleAction[]>
> = {
  [ReportType.HANDOVER_ABNORMAL]: [
    ReportHandleAction.FREEZE_HANDOVER,
    ReportHandleAction.UNFREEZE_HANDOVER,
    ReportHandleAction.MARK_DISPUTED,
    ReportHandleAction.RESTRICT_ACCOUNT,
  ],
  [ReportType.FAKE_PUBLISH]: [
    ReportHandleAction.MARK_DISPUTED,
    ReportHandleAction.CORRECT_RESULT,
    ReportHandleAction.RESTRICT_ACCOUNT,
  ],
  [ReportType.MALICIOUS_DELAY]: [
    ReportHandleAction.MARK_DISPUTED,
    ReportHandleAction.CORRECT_RESULT,
    ReportHandleAction.RESTRICT_ACCOUNT,
  ],
  [ReportType.POST_HANDOVER_APPEAL]: [
    ReportHandleAction.MARK_DISPUTED,
    ReportHandleAction.CORRECT_RESULT,
    ReportHandleAction.RESTRICT_ACCOUNT,
  ],
  [ReportType.CLAIM_APPEAL]: [
    ReportHandleAction.CORRECT_RESULT,
    ReportHandleAction.RESTRICT_ACCOUNT,
  ],
}
