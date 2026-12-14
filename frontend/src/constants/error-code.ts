/**
 * 错误码字典（docs/conventions/03-api.md §4）
 *
 * 用途：后端返回 code 但 message 为空/不可读时的兜底文案。
 * 正常路径必须优先展示后端 message —— 业务错误禁止笼统提示「操作失败」。
 */
export enum ErrorCode {
  OK = 0,
  /** 参数缺失或格式错误 */
  INVALID_PARAM = 10001,
  /** 当前状态不允许该操作 */
  STATUS_NOT_ALLOWED = 10002,
  /** 未登录或会话失效 */
  UNAUTHORIZED = 20001,
  /** 角色无权访问（学生访问后台等） */
  FORBIDDEN = 20002,
  /** 非资源归属人 */
  NOT_OWNER = 20003,
  /** 资源不存在 */
  NOT_FOUND = 30001,
  /** 不能认领自己发布的物品 */
  CLAIM_SELF = 30002,
  /** 已有有效申请，不重复创建 */
  CLAIM_DUPLICATED = 30003,
  /** 交接码错误或已过期 */
  HANDOVER_CODE_INVALID = 30004,
  /** 交接码已核销，不重复核销 */
  HANDOVER_ALREADY_REDEEMED = 30005,
  /** 存在未决争议或可能已交出，禁止恢复待认领 */
  DISPUTE_BLOCKS_RESTORE = 30006,
  /** 已有待回复方案，不能新增第二份 */
  APPOINTMENT_PENDING_EXISTS = 30007,
  /** 注册时学号已被占用 */
  ACCOUNT_EXISTS = 30008,
  /** 交接码尝试次数用尽，需发布者重新生成 */
  HANDOVER_CODE_LOCKED = 30009,
  /** 服务端异常 */
  SERVER_ERROR = 50000,
}

/** 兜底文案：仅在 message 为空时使用，且必须能说明拒绝理由 */
export const ERROR_CODE_FALLBACK_MESSAGE: Readonly<Record<number, string>> = {
  [ErrorCode.INVALID_PARAM]: '提交的信息不完整或格式不正确',
  [ErrorCode.STATUS_NOT_ALLOWED]: '当前状态下不允许该操作',
  [ErrorCode.UNAUTHORIZED]: '请先登录后再操作',
  [ErrorCode.FORBIDDEN]: '当前账号无权执行该操作',
  [ErrorCode.NOT_OWNER]: '只有资源归属人才能执行该操作',
  [ErrorCode.NOT_FOUND]: '请求的内容不存在或已被删除',
  [ErrorCode.CLAIM_SELF]: '不能认领自己发布的物品',
  [ErrorCode.CLAIM_DUPLICATED]: '你已有该物品的有效申请，请在原申请内补充材料',
  [ErrorCode.HANDOVER_CODE_INVALID]: '交接码不正确或已过期',
  [ErrorCode.HANDOVER_ALREADY_REDEEMED]: '该交接码已完成核销，无需重复操作',
  [ErrorCode.DISPUTE_BLOCKS_RESTORE]: '存在未决争议或物品可能已交出，暂不能恢复为待认领',
  [ErrorCode.APPOINTMENT_PENDING_EXISTS]: '已有待回复的预约方案，请先处理',
  [ErrorCode.ACCOUNT_EXISTS]: '该学号已注册，请直接登录',
  [ErrorCode.HANDOVER_CODE_LOCKED]: '尝试次数已用完，请联系发布者重新生成交接码',
  [ErrorCode.SERVER_ERROR]: '服务器开小差了，请稍后重试',
}

/** 需要跳登录页的错误码 */
export const AUTH_ERROR_CODES: readonly number[] = [ErrorCode.UNAUTHORIZED]
