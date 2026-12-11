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

  /* ---------- 照片涂抹（需求 §5.1.4；仅上面的勾选项为逐字原文，其余自拟） ---------- */
  MASK_TITLE: '涂抹照片中的隐私信息',
  MASK_DESC: '涂掉照片里的姓名、学号、电话。涂抹在本机浏览器完成，原图不会上传。',
  MASK_PICK_TITLE: '发布拾物：先处理照片',
  MASK_PICK: '选择照片',
  MASK_PICK_HINT: '支持 jpg、png 等常见图片；在本机处理，不上传原图',
  MASK_REPLACE: '换一张',
  MASK_LOADING: '正在读取照片…',
  MASK_BRUSH_LABEL: '画笔粗细',
  MASK_UNDO: '撤销',
  MASK_RESET: '重置',
  MASK_PREVIEW: '预览公开效果',
  MASK_BACK_TO_EDIT: '继续涂抹',
  MASK_PREVIEW_TIP: '下面是他人看到的效果，确认无误再提交',
  MASK_DONE: '完成涂抹',
  MASK_EXPORTING: '处理中…',
  MASK_CONFIRM_HINT: '未勾选不得提交',
  MASK_RESULT_TITLE: '处理后的照片（仅本机预览，未上传）',
  MASK_IMAGE_ALT: '待涂抹的照片',
  MASK_LOAD_FAILED: '照片加载失败，请换一张试试',
  MASK_UNSUPPORTED_TYPE: '请选择图片文件',
  MASK_TOO_LARGE_AFTER_MASK: '处理后的图片仍超过大小限制，请换一张分辨率更低的照片',
  MASK_EXPORT_FAILED: '照片处理失败，请重试',
  MASK_PUBLISH_PLACEHOLDER: '类别、拾得地点与日期、简述、隐藏核验信息等字段由 LF-023 补齐；当前接入涂抹步骤。',


  HALL_TITLE: '失物大厅',
  HALL_LOGIN_TIP: '登录后可发布拾物、申请认领并查看自己的记录',
  LOGIN_GO: '去登录',
  HALL_SEARCH_PLACEHOLDER: '搜索标题或简要描述',
  HALL_SEARCH: '筛选',
  HALL_RESET: '重置',
  HALL_CATEGORY_ALL: '全部类别',
  HALL_DATE_FROM: '拾得日期从',
  HALL_DATE_TO: '至',
  HALL_EMPTY_TITLE: '暂无拾物信息',
  HALL_EMPTY_DESC: '当前筛选条件下没有审核通过的拾物，换个条件再看',
  HALL_LOAD_FAILED: '大厅加载失败，请重试',
  HALL_RETRY: '重新加载',
  HALL_PREV: '上一页',
  HALL_NEXT: '下一页',
  HALL_CLAIM_PAUSED: '暂不接受申请',
  DETAIL_BACK: '返回失物大厅',
  DETAIL_LOAD_FAILED: '详情加载失败，请重试',
  DETAIL_LOADING: '正在加载物品详情…',
  DETAIL_NOT_FOUND: '该物品不存在或已被发布者关闭',
  DETAIL_NO_IMAGE: '暂无图片',
  DETAIL_HIDDEN_TITLE: '隐藏核验信息（仅发布者可见）',
  DETAIL_HIDDEN_HINT: '核验时用于确认归属，请勿在公开场合透露',
  DETAIL_PUBLISHER_TIP: '这是你发布的物品',
  DETAIL_MY_ITEMS: '前往我的发布',
  DETAIL_CAN_CLAIM: '该物品可申请认领',
  DETAIL_CLAIM_PAUSED: '该物品正在认领处理中，暂停接受新的申请',
  DETAIL_HANDOVER_PAUSED: '该物品已进入交接环节，暂停接受新的申请',
  DETAIL_LOGIN_TO_CLAIM: '登录后可申请认领',
  DETAIL_SENT_BACK_REASON: '退回原因',
  DETAIL_CLOSE_REASON: '关闭原因',
  DETAIL_CUSTODY_CONFIRMED: '发布者已确认目前保管着该物品',
  DETAIL_PENDING_AUDIT_TIP: '已提交，等待管理员审核，当前仅发布者可见',
  DETAIL_SENT_BACK_TIP: '发布已被退回，请按退回原因修改后重新提交',
  DETAIL_RETURNED_TIP: '该物品已归还，流程已结束',
  DETAIL_CLOSED_TIP: '该物品已关闭，不再接受申请',
  DETAIL_ABNORMAL_TIP: '该物品因争议异常关闭，仍可提交申诉',
  DETAIL_NO_CLAIM_TIP: '该物品当前不接受新的认领申请',

  /* 字段标签：页面只引用 key，不写裸字符串 */
  FIELD_CATEGORY: '类别',
  FIELD_PLACE: '拾得地点',
  FIELD_PICKUP_DATE: '拾得日期',
  FIELD_STATUS: '状态',
  FIELD_DESCRIPTION: '简要描述',
  FIELD_CREATED_AT: '发布时间',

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

/** 带数量的文案：集中在此，避免各页面自己拼「共 N 件」 */
export function formatHallTotal(total: number): string {
  return `共 ${total} 件`
}

/** 分页信息：第 x / y 页 */
export function formatPageInfo(page: number, pageCount: number): string {
  return `第 ${page} / ${pageCount} 页`
}

/** 未勾选涂抹确认时的提示：引用原文 key，不复制字符串 */
export function formatMaskConfirmRequired(): string {
  return `请先勾选「${MESSAGES.PHOTO_MASK_CONFIRM}」`
}
