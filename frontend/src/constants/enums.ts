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

/** 举报/争议类型 */
export enum ReportType {
  HANDOVER_ABNORMAL = 'HANDOVER_ABNORMAL',
  FAKE_PUBLISH = 'FAKE_PUBLISH',
  CLAIM_APPEAL = 'CLAIM_APPEAL',
}

export const REPORT_TYPE_LABEL: Record<ReportType, string> = {
  [ReportType.HANDOVER_ABNORMAL]: '交接异常',
  [ReportType.FAKE_PUBLISH]: '虚假发布',
  [ReportType.CLAIM_APPEAL]: '认领复核',
}
