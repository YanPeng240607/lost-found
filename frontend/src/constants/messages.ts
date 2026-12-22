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
  /** 学生入口只认学号，不再写「账号」这一说法 */
  LOGIN_ACCOUNT_LABEL: '学号',
  LOGIN_ACCOUNT_PLACEHOLDER: '请输入学号',
  LOGIN_ACCOUNT_REQUIRED: '请输入学号',
  LOGIN_ACCOUNT_LABEL_ADMIN: '管理员账号',
  LOGIN_ACCOUNT_PLACEHOLDER_ADMIN: '请输入管理员账号',
  LOGIN_ACCOUNT_REQUIRED_ADMIN: '请输入管理员账号',
  LOGIN_PASSWORD_LABEL: '密码',
  LOGIN_PASSWORD_PLACEHOLDER: '请输入密码',
  LOGIN_SUBMIT: '登录',
  LOGIN_SUBMITTING: '登录中…',
  LOGIN_PASSWORD_REQUIRED: '请输入密码',
  LOGIN_SUCCESS: '登录成功',
  /** 角色与入口不符：mock/后端都不会按入口区分角色，由前端把学生挡在后台外 */
  LOGIN_ADMIN_ACCOUNT_HERE: '管理员请从管理员入口登录',
  LOGIN_STUDENT_ACCOUNT_HERE: '学生请从学生入口用学号登录',
  LOGIN_SWITCH_TO_ADMIN: '管理员入口',
  LOGIN_SWITCH_TO_STUDENT: '学生入口',
  /** 学生入口底部：注册页的反向入口（管理员入口不显示） */
  LOGIN_GO_REGISTER: '还没注册？去注册',

  /* ---------- 学生注册（需求 §5.1.1 第 2 条：字段沿用最简可运行方案；文案自拟） ---------- */
  REGISTER_TITLE: '学生注册',
  REGISTER_DESC: '用学号注册，填一个昵称就行；注册后自动登录，即可发布拾物与申请认领',
  REGISTER_ACCOUNT_LABEL: '学号',
  REGISTER_ACCOUNT_PLACEHOLDER: '请输入 10 位学号，登录时也用它',
  REGISTER_NICKNAME_LABEL: '昵称',
  REGISTER_NICKNAME_PLACEHOLDER: '2～8 位，可用中英文、数字、下划线、连字符',
  REGISTER_PASSWORD_LABEL: '密码',
  REGISTER_PASSWORD_PLACEHOLDER: '8～64 位，需含字母和数字',
  REGISTER_CONFIRM_LABEL: '确认密码',
  REGISTER_CONFIRM_PLACEHOLDER: '再次输入密码',
  REGISTER_SUBMIT: '注册并登录',
  REGISTER_SUBMITTING: '注册中…',
  REGISTER_SUCCESS: '注册成功，已自动登录',
  REGISTER_ACCOUNT_REQUIRED: '请输入学号',
  REGISTER_ACCOUNT_INVALID: '学号应为 10 位数字',
  REGISTER_NICKNAME_REQUIRED: '请输入昵称',
  REGISTER_NICKNAME_CHARSET: '昵称只能用中英文、数字、下划线、连字符和单个空格',
  REGISTER_NICKNAME_ALL_DIGITS: '昵称不能全是数字，避免与学号混淆',
  REGISTER_PASSWORD_REQUIRED: '请设置密码',
  REGISTER_PASSWORD_CHARSET: '密码只能用字母、数字和常见符号，不能含空格或中文',
  REGISTER_PASSWORD_SAME_AS_ACCOUNT: '密码不能与学号相同',
  REGISTER_PASSWORD_MISMATCH: '两次输入的密码不一致',
  REGISTER_HAS_ACCOUNT: '已注册过？',
  REGISTER_GO_LOGIN: '去登录',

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
  /** 多图流程：确认勾选收在表单底部统一做一次 */
  MASK_DONE_NO_CONFIRM_HINT: '涂完点「完成涂抹」返回表单，最后统一勾选确认',
  MASK_RESULT_TITLE: '处理后的照片（仅本机预览，未上传）',
  MASK_IMAGE_ALT: '待涂抹的照片',
  MASK_LOAD_FAILED: '照片加载失败，请换一张试试',
  MASK_UNSUPPORTED_TYPE: '请选择图片文件',
  MASK_TOO_LARGE_AFTER_MASK: '处理后的图片仍超过大小限制，请换一张分辨率更低的照片',
  MASK_EXPORT_FAILED: '照片处理失败，请重试',

  /* ---------- 发布拾物表单（需求 §5.1.3、W01；非固定原文，可自拟） ---------- */
  PUBLISH_TITLE: '发布拾物信息',
  PUBLISH_DESC: '请填写拾得时间、地点和公开描述。隐藏核验信息仅本人和管理员可见。',
  PUBLISH_SECTION_PUBLIC: '公开信息',
  PUBLISH_SECTION_IMAGE: '图片',
  PUBLISH_SECTION_HIDDEN: '隐藏核验信息',
  PUBLISH_PICKUP_TIP: '填写拾得的时间地点，不是之后归还的时间地点',
  PUBLISH_IMAGE_TIP: '选完照片后进入涂抹；只上传处理后的图，原图不出本机',
  PUBLISH_SUBMIT: '提交',
  PUBLISH_SUBMITTING: '提交中…',
  PUBLISH_SUBMIT_HINT: '提交后进入待审核，不直接进入大厅',
  PUBLISH_SUCCESS: '已提交，等待管理员审核',
  /** 建单成功但图片没传完：单据已存在，只补传图，不重复建单 */
  PUBLISH_UPLOAD_FAILED: '物品已创建，但图片未全部上传成功，请重试上传',
  PUBLISH_UPLOAD_RETRY: '重试上传',
  PUBLISH_RESUME: '继续上传照片',
  PUBLISH_RESUME_TIP: '文字已保存，照片尚未提交。请重新选择并处理照片，提交后进入审核。',
  PUBLISH_CATEGORY_REQUIRED: '请选择物品类别',
  PUBLISH_TITLE_REQUIRED: '请填写物品名称',
  PUBLISH_PLACE_REQUIRED: '请填写拾得地点',
  PUBLISH_PLACE_TOO_LONG: '楼栋名称与详细位置合计不能超过 30 字，请缩短详细位置',
  PUBLISH_DATE_REQUIRED: '请选择拾得日期',
  PUBLISH_DATE_INVALID: '拾得日期不能晚于今天',
  PUBLISH_DESC_REQUIRED: '请填写简要描述',
  PUBLISH_HIDDEN_REQUIRED: '请填写隐藏核验信息',
  PUBLISH_IMAGE_REQUIRED: '至少要有一张涂抹完成的照片',
  PUBLISH_IMAGE_INCOMPLETE: '还有照片没完成涂抹',
  PUBLISH_MASK_CONFIRM_REQUIRED: '请先勾选涂抹确认',
  PUBLISH_IMAGE_PENDING: '待涂抹',
  PUBLISH_IMAGE_MASKED: '已涂抹',
  PUBLISH_IMAGE_MASK: '涂抹',
  PUBLISH_IMAGE_REMASK: '重新涂抹',
  PUBLISH_IMAGE_DELETE: '删除',
  PUBLISH_IMAGE_ADD: '选择照片',
  PUBLISH_IMAGE_COUNT: '图片数量',

  /* ---------- 退回后修改（需求 §5.1.3、V01；非固定原文，可自拟） ---------- */
  EDIT_TITLE: '修改发布',
  EDIT_SAVE: '保存修改',
  EDIT_SAVING: '保存中…',
  EDIT_RESUBMIT: '保存并重新提交',
  EDIT_SAVED: '已保存修改',
  EDIT_RESUBMITTED: '已重新提交，等待管理员审核',
  EDIT_NOT_ALLOWED: '只有被退回的发布可以修改；其它状态请从详情页查看',
  EDIT_IMAGE_TIP: '新增或替换照片必须重新涂抹并勾选确认；只是改文字无需重新勾选',
  EDIT_EXISTING_IMAGE: '已上传的图片',
  EDIT_BACK_DETAIL: '返回物品详情',
  EDIT_RECHECK_REQUIRED: '本次有新增或替换的图片，请勾选涂抹确认',

  BRAND_NAME: '失物招领',
  BRAND_TAGLINE: '让遗失的，重新相遇',
  HALL_TITLE: '失物大厅',
  NAV_PUBLISH: '发布拾物',
  HALL_BANNER_TITLE: '捡到美好，也会遇见善意。',
  HALL_BANNER_TITLE_A: '捡到美好，',
  HALL_BANNER_TITLE_B: '也会遇见善意。',
  HALL_BANNER_SUBTITLE: '失物的尽头，是陌生人的温暖。',
  HALL_LOGIN_TIP: '登录后可发布拾物、申请认领并查看自己的记录',
  /** 大厅右上角：未登录时的两个入口 */
  HALL_LOGIN: '登录',
  HALL_REGISTER: '注册',
  /** 大厅右上角：已登录后的入口 */
  NOTICE_TITLE: '站内消息',
  NOTICE_DESC: '查看认领、预约交接和物品处理通知',
  NOTICE_READ: '标为已读',
  NOTICE_READ_ALL: '全部已读',
  NOTICE_EMPTY: '暂时没有消息',
  NOTICE_CLOSE: '关闭',
  NOTICE_RETRY: '重新加载',
  NOTICE_PREV: '上一页',
  NOTICE_NEXT: '下一页',

  /* ---------- 寻物提醒（订阅，LF-080） ---------- */
  LOST_REPORTS_NAV: '寻物提醒',
  LOST_REPORTS_TITLE: '我的寻物提醒',
  LOST_REPORTS_DESC: '登记遗失物品的类别、楼栋与关键词，有达标物品时会推送通知给你。',
  LOST_REPORTS_LOADING: '正在加载寻物提醒…',
  LOST_REPORTS_LOAD_FAILED: '加载失败，请重试',
  LOST_REPORTS_EMPTY: '还没有寻物提醒',
  LOST_REPORTS_EMPTY_GO: '发布一条寻物提醒',
  LOST_REPORT_NEW: '新建提醒',
  LOST_REPORT_EDIT: '编辑',
  LOST_REPORT_CLOSE: '关闭',
  LOST_REPORT_REOPEN: '重新开启',
  LOST_REPORT_CLOSED_TIP: '已关闭，不再参与匹配',
  LOST_REPORT_FORM_TITLE_NEW: '新建寻物提醒',
  LOST_REPORT_FORM_TITLE_EDIT: '编辑寻物提醒',
  FIELD_LOCATION: '遗失楼栋',
  FIELD_KEYWORDS: '关键词',
  FIELD_LOST_DATE: '遗失日期',
  LOST_REPORT_KEYWORDS_PLACEHOLDER: '如「黑色钱包、工牌」，用顿号或逗号分隔',
  LOST_REPORT_LOST_DATE_PLACEHOLDER: '选填，不早于今天',
  LOST_REPORT_CATEGORY_OR_KEYWORD_REQUIRED: '请至少选择一个类别或填写一个关键词',
  LOST_REPORT_KEYWORD_COUNT_LIMIT: '关键词数量超出上限，请删减后再提交',
  LOST_REPORT_KEYWORD_LENGTH_LIMIT: '存在过长的关键词，请精简到字数以内',
  LOST_REPORT_LOST_DATE_INVALID: '遗失日期不能晚于今天',
  LOST_REPORT_SUBMIT: '保存提醒',
  LOST_REPORT_SUBMITTING: '保存中…',
  LOST_REPORT_CANCEL: '取消',
  LOST_REPORT_SAVED: '寻物提醒已保存',
  LOST_REPORT_CLOSED_DONE: '已关闭，不再参与匹配',
  LOST_REPORT_REOPENED_DONE: '已重新开启',
  LOST_REPORT_LIMIT_TIP: '生效中的提醒已达上限，请先关闭已有提醒',
  LOST_REPORT_ACTIVE_TAG: '生效中',
  LOST_REPORT_CLOSED_TAG: '已关闭',

  /* ---------- 校园地图（LF-083） ---------- */
  MAP_TITLE: '校园物品地图',
  MAP_LOADING: '正在加载地图…',
  MAP_EMPTY: '当前条件下暂无可公开物品',
  MAP_OTHER: '其他地点',
  MAP_ALL_ITEMS: '全部物品',
  MAP_GROUP_EMPTY: '该楼栋暂无可公开物品',
  MAP_CLOSE_DRAWER: '收起列表',
  MAP_COUNT_UNIT: '件',
  MAP_LEGEND_HOT: '有可公开物品',
  MAP_LEGEND_EMPTY: '暂无物品',
  MAP_VIEW_LIST: '列表',
  MAP_VIEW_MAP: '地图',
  MAP_BUILDING: '校园楼栋',
  HALL_MY_ITEMS: '我的发布',
  HALL_MY_CLAIMS: '我的认领',
  HALL_LOGOUT: '退出登录',
  HALL_LOGOUT_SUCCESS: '已退出登录',
  HALL_SEARCH_PLACEHOLDER: '搜索标题或简要描述',
  HALL_SEARCH: '筛选',
  HALL_RESET: '重置',
  HALL_CATEGORY_ALL: '全部类别',
  HALL_LOCATION_ALL: '全部地点',
  HALL_STATUS_ALL: '全部状态',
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
  DETAIL_HIDDEN_TITLE: '隐藏核验信息',
  DETAIL_HIDDEN_SCOPE: '（仅发布者和管理员可见）',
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
  DETAIL_PENDING_AUDIT_TIP: '已提交，等待管理员审核，当前仅发布者和管理员可见',
  DETAIL_SENT_BACK_TIP: '发布已被退回，请按退回原因修改后重新提交',
  DETAIL_RETURNED_TIP: '该物品已归还，流程已结束',
  DETAIL_CLOSED_TIP: '该物品已关闭，不再接受申请',
  DETAIL_ABNORMAL_TIP: '该物品因争议异常关闭，仍可提交申诉',
  DETAIL_NO_CLAIM_TIP: '该物品当前不接受新的认领申请',

  /* ---------- 认领申请（LF-025，03-api §3.3） ---------- */
  CLAIM_ENTRY: '申请认领',
  CLAIM_FORM_TITLE: '申请认领',
  CLAIM_FORM_DESC: '填写遗失情况供发布者核验，内容只给发布者和管理员看，不会出现在大厅',
  CLAIM_FORM_DESC_PRIVATE: '这段说明只给发布者看，不会出现在大厅与公开详情',
  CLAIM_LOST_DATE_LABEL: '遗失日期',
  CLAIM_LOST_PLACE_LABEL: '遗失地点',
  CLAIM_DESCRIPTION_LABEL: '未公开特征说明',
  CLAIM_LOST_PLACE_PLACEHOLDER: '如「图书馆三楼自习区」',
  CLAIM_DESCRIPTION_PLACEHOLDER: '写只有失主才知道的细节，如刻字、包内物品、磨损位置',
  CLAIM_SUBMIT: '提交申请',
  CLAIM_SUBMITTING: '提交中…',
  CLAIM_CANCEL: '收起',
  CLAIM_SUBMITTED: '已提交申请，等待发布者核验',
  CLAIM_APPLIED_TIP: '你已申请这件物品，发布者核验前不再重复提交',
  CLAIM_APPLIED_GO: '查看我的认领',
  CLAIM_NEED_LOGIN: '登录后可申请认领',
  CLAIM_LOST_DATE_REQUIRED: '请选择遗失日期',
  CLAIM_LOST_PLACE_REQUIRED: '请填写遗失地点',
  CLAIM_LOST_PLACE_TOO_LONG: '遗失地点过长，请精简',
  CLAIM_DESCRIPTION_REQUIRED: '请填写未公开特征说明',
  CLAIM_DESCRIPTION_TOO_LONG: '说明过长，请精简',
  CLAIM_LOST_DATE_INVALID: '遗失日期不能晚于今天',
  /** 发布者看到自己的物品时不该出现申请入口，这里是兜底提示 */
  CLAIM_SELF_FORBIDDEN: '不能认领自己发布的物品',

  /* ---------- 我的认领（/my/claims） ---------- */
  /* ---------- 我的发布（/my/items） ---------- */
  MY_ITEMS_TITLE: '我的发布',
  MY_ITEMS_DESC: '你发布的拾物都在这里；待审核与已退回不进大厅，被退回的改完可重新提交',
  MY_ITEMS_EMPTY: '还没有发布过拾物信息',
  MY_ITEMS_EMPTY_GO: '去发布一条',
  MY_ITEMS_PUBLISH_ENTRY: '发布拾物',
  MY_ITEMS_LOADING: '正在加载我的发布…',
  MY_ITEMS_LOAD_FAILED: '我的发布加载失败，请重试',
  MY_ITEMS_ADMIN_FORBIDDEN: '管理员请到后台查看物品，这里只列学生自己的发布',
  MY_ITEMS_SEND_BACK_REASON: '退回原因',
  MY_ITEMS_EDIT: '去修改',
  MY_ITEMS_CLAIMS: '查看申请',
  MY_ITEMS_HANDOVER: '去现场交接',
  MY_ITEMS_DETAIL: '查看详情',
  MY_ITEMS_FILTER_ALL: '全部',
  /** 已结束：已归还 / 已关闭 / 争议关闭三类合一，一次请求取回 */
  MY_ITEMS_FILTER_ENDED: '已结束',

  /* ---------- 我的认领（/my/claims） ---------- */
  MY_CLAIMS_TITLE: '我的认领',
  MY_CLAIMS_DESC: '提交过的认领申请都在这里；发布者要求补充时，直接在原申请内补充',
  MY_CLAIMS_EMPTY: '还没有提交过认领申请',
  MY_CLAIMS_EMPTY_GO: '去大厅看看',
  MY_CLAIMS_LOAD_FAILED: '我的认领加载失败，请重试',
  MY_CLAIMS_LOADING: '正在加载我的认领…',
  MY_CLAIMS_ITEM_GONE: '该物品已不可查看',
  MY_CLAIMS_SUPPLEMENT_ASK: '发布者要求补充材料',
  MY_CLAIMS_REJECT_REASON: '拒绝原因',
  MY_CLAIMS_END_REASON: '结束原因',
  MY_CLAIMS_SUPPLEMENT_ENTRY: '补充材料',
  MY_CLAIMS_SUPPLEMENT_TITLE: '补充材料',
  MY_CLAIMS_SUPPLEMENT_SUBMIT: '提交补充',
  MY_CLAIMS_SUPPLEMENT_SUBMITTING: '提交中…',
  MY_CLAIMS_SUPPLEMENT_DONE: '已提交补充，等待发布者重新核验',
  MY_CLAIMS_SUPPLEMENT_CANCEL: '取消',
  /** 单页展示上限：本人申请有限，不做翻页 */
  MY_CLAIMS_LIMIT_TIP: '只展示最近 50 条申请',
  /** 复核：每份被拒申请只给一次，避免靠反复提交试出正确特征 */
  MY_CLAIMS_APPEAL: '申请复核',
  MY_CLAIMS_APPEAL_TITLE: '申请复核',
  MY_CLAIMS_APPEAL_DESC: '对拒绝结果有异议可以申请一次复核，请说明理由；管理员裁定前不能重复提交。',
  MY_CLAIMS_APPEAL_PLACEHOLDER: '如「我补充的特征在物品内侧，仅发布者能看到的那面」',
  MY_CLAIMS_APPEAL_SUBMIT: '提交复核',
  MY_CLAIMS_APPEAL_SUBMITTING: '提交中…',
  MY_CLAIMS_APPEAL_DONE: '已提交复核申请，等待管理员处理',
  MY_CLAIMS_APPEAL_ONCE: '该申请已提交过复核，不能重复提交',

  /* ---------- 发布者核验申请（/my/items/:id/claims） ---------- */
  VERIFY_TITLE: '收到的认领申请',
  VERIFY_DESC: '核对申请人描述的特征是否与物品吻合；通过其中一份后，其余申请自动暂挂',
  VERIFY_BACK: '返回我的发布',
  VERIFY_LOADING: '正在加载申请…',
  VERIFY_LOAD_FAILED: '申请列表加载失败，请重试',
  VERIFY_EMPTY: '这件物品还没有收到认领申请',
  VERIFY_ONLY_PUBLISHER: '只有发布者可以核验申请',
  VERIFY_ITEM_GONE: '该物品不存在或已被关闭',
  VERIFY_APPLICANT: '申请人',
  /** 1002～1004 这类没有登录账号的种子申请人，昵称查不到时的兜底展示 */
  VERIFY_UNKNOWN_APPLICANT: '匿名同学',
  VERIFY_LOST_DATE: '遗失日期',
  VERIFY_LOST_PLACE: '遗失地点',
  VERIFY_DESCRIPTION: '未公开特征说明',
  VERIFY_SUPPLEMENT_ASKED: '已要求补充',
  VERIFY_REJECT_REASON: '拒绝原因',
  VERIFY_ACTION_SUPPLEMENT: '要求补充',
  VERIFY_ACTION_APPROVE: '通过',
  VERIFY_ACTION_REJECT: '拒绝',
  VERIFY_ACTION_LOCKED: '该物品已有认领处理中，不能再核验其他申请',
  /** 已到待交接：此时不是在核验，而是已选定等线下交接，别让发布者以为还能改判 */
  VERIFY_ACTION_LOCKED_HANDOVER: '该物品已选定认领人，等待现场交接，不能再核验其他申请',
  VERIFY_REASON_LABEL: '原因（会发给申请人）',
  VERIFY_REASON_HINT: '请勿写入只有你知道的隐藏特征，否则等于把答案告诉对方',
  VERIFY_SUPPLEMENT_TITLE: '要求补充材料',
  VERIFY_SUPPLEMENT_PLACEHOLDER: '如「请补充贴纸的具体图案，以及外壳上的划痕位置」',
  VERIFY_REJECT_TITLE: '拒绝这份申请',
  VERIFY_REJECT_PLACEHOLDER: '如「描述的特征与物品不符，请核对后再说明」',
  VERIFY_REASON_REQUIRED: '请填写原因',
  VERIFY_REASON_TOO_LONG: '原因过长，请精简',
  VERIFY_SUBMIT: '确认',
  VERIFY_SUBMITTING: '提交中…',
  VERIFY_CANCEL: '取消',
  VERIFY_SUPPLEMENT_DONE: '已要求申请人补充材料',
  VERIFY_APPROVED: '已通过该申请，其余申请自动暂挂',
  VERIFY_REJECTED: '已拒绝该申请',
  VERIFY_CANCEL_CLAIM: '取消本次认领',
  VERIFY_CANCEL_CONFIRM: '我已核实物品仍在我手中，尚未交给对方',
  VERIFY_CANCEL_REASON: '请说明取消原因，例如现场核验时发现特征不符',
  VERIFY_CANCEL_DONE: '已取消本次认领，其他暂挂申请恢复待核验',
  VERIFY_CONFIRM_APPROVE_TITLE: '确认通过这份申请？',
  VERIFY_CONFIRM_APPROVE_DESC: '通过后物品进入认领处理中，其余申请自动暂挂，且不可撤销。',
  VERIFY_CONFIRM_APPROVE_OK: '确认通过',
  /** 详情页入口：仅发布者可见 */
  DETAIL_VIEW_CLAIMS: '查看收到的申请',

  /* ---------- 交接预约与改约（LF-027，03-api §3.4，需求 §5.1.8） ---------- */
  APPOINTMENT_TITLE: '交接预约',
  APPOINTMENT_DESC: '先约定见面时间地点，对方接受后才生效；时间地点只在双方之间可见，不进入大厅。',
  APPOINTMENT_BACK: '返回申请',
  APPOINTMENT_BACK_MY_CLAIMS: '返回我的认领',
  APPOINTMENT_LOADING: '正在加载预约信息…',
  APPOINTMENT_LOAD_FAILED: '预约信息加载失败，请重试',
  APPOINTMENT_ITEM_GONE: '该物品不存在或已被关闭',
  APPOINTMENT_ONLY_BOTH: '只有预约双方可以查看这次预约',
  /** 管理员只读：接受/改约/取消/放弃都不代做，页面也不给按钮 */
  APPOINTMENT_ADMIN_READONLY: '管理员只能查看预约，不能代替双方操作',
  APPOINTMENT_EMPTY: '还没有提出预约方案',
  /** 还没方案时给寻找者的提示：别让他以为是自己漏点了什么 */
  APPOINTMENT_WAIT_PUBLISHER: '还没约定时间，等发布者提出方案',
  APPOINTMENT_SECTION_CURRENT: '当前方案',
  APPOINTMENT_SECTION_HISTORY: '历史方案',
  APPOINTMENT_PROPOSER: '提出人',
  APPOINTMENT_ROLE_PUBLISHER: '发布者',
  APPOINTMENT_ROLE_FINDER: '寻找者',
  APPOINTMENT_WAIT_REPLY: '已提出，等待对方回复',
  APPOINTMENT_WAIT_MINE: '对方已提出方案，等你回复',
  APPOINTMENT_CONFIRMED_TIP: '预约已确认，请按约定时间地点见面',
  APPOINTMENT_CANCELLED_TIP: '这次预约已取消，可重新约定时间',
  APPOINTMENT_EXPIRED_TIP: '这份方案已超时失效，可重新提出',
  APPOINTMENT_SUPERSEDED_TIP: '这份方案已被新的改约替换',
  /** 24 小时是建议时限，06 §1 明确不是硬性唯一时限：只做提示、不做倒计时，数字由 formatAppointmentReplyHint 注入 */
  APPOINTMENT_FORM_PROPOSE: '提出预约',
  APPOINTMENT_FORM_RESCHEDULE: '提出改约',
  APPOINTMENT_FORM_DESC: '填写日期、时间段、校内公共地点和简短备注，提交后等对方接受',
  APPOINTMENT_FORM_SUBMIT: '提交方案',
  APPOINTMENT_FORM_SUBMITTING: '提交中…',
  APPOINTMENT_FORM_CANCEL: '收起',
  APPOINTMENT_DATE_LABEL: '交接日期',
  APPOINTMENT_TIME_LABEL: '时间段',
  APPOINTMENT_PLACE_LABEL: '交接地点',
  APPOINTMENT_PLACE_PLACEHOLDER: '如「图书馆一楼大厅」，写校内公共地点',
  APPOINTMENT_NOTE_LABEL: '备注（选填）',
  APPOINTMENT_NOTE_PLACEHOLDER: '如「我会带一个布袋，方便你装书」',
  APPOINTMENT_DATE_REQUIRED: '请选择交接日期',
  APPOINTMENT_DATE_INVALID: '交接日期不能早于今天',
  APPOINTMENT_TIME_REQUIRED: '请选择开始和结束时间',
  APPOINTMENT_TIME_INVALID: '结束时间要晚于开始时间',
  APPOINTMENT_PLACE_REQUIRED: '请填写交接地点',
  APPOINTMENT_PLACE_TOO_LONG: '交接地点过长，请精简',
  APPOINTMENT_NOTE_TOO_LONG: '备注过长，请精简',
  APPOINTMENT_PROPOSED: '已提交预约方案，等待对方回复',
  APPOINTMENT_RESCHEDULED: '已提交改约方案，等待对方接受',
  APPOINTMENT_ACCEPT: '接受预约',
  APPOINTMENT_ACCEPTING: '接受中…',
  APPOINTMENT_ACCEPTED: '已接受预约，物品进入待交接',
  APPOINTMENT_ACCEPT_CONFIRM_TITLE: '确认接受这个时间地点？',
  APPOINTMENT_ACCEPT_CONFIRM_DESC: '接受后预约生效、物品进入待交接；如需更换时间，之后仍可提出改约。',
  APPOINTMENT_CANCEL_ACTION: '取消预约',
  APPOINTMENT_CANCEL_TITLE: '取消这次预约',
  APPOINTMENT_CANCEL_DESC: '取消只作废这次的时间地点，认领关系不变，之后可以重新约定；对方会在平台内看到这条记录。',
  APPOINTMENT_CANCEL_REASON_LABEL: '取消原因（会展示给对方）',
  APPOINTMENT_CANCEL_PLACEHOLDER: '如「临时有课，想改到周末上午」',
  APPOINTMENT_CANCEL_DONE: '已取消这次预约',
  APPOINTMENT_ABANDON_ACTION: '放弃本次认领',
  APPOINTMENT_ABANDON_TITLE: '放弃本次认领',
  APPOINTMENT_ABANDON_DESC: '放弃后本次认领结束，物品会回到待认领状态供其他同学申请，且不可撤销。',
  APPOINTMENT_ABANDON_REASON_LABEL: '放弃原因（会展示给发布者）',
  APPOINTMENT_ABANDON_PLACEHOLDER: '如「已经找到自己的物品了」',
  APPOINTMENT_ABANDON_DONE: '已放弃本次认领',
  APPOINTMENT_REASON_REQUIRED: '请填写原因',
  APPOINTMENT_REASON_TOO_LONG: '原因过长，请精简',
  APPOINTMENT_SUBMIT: '确认',
  APPOINTMENT_CONFIRM_CANCEL: '取消',
  APPOINTMENT_LOCKED: '当前物品状态不支持预约操作',
  APPOINTMENT_ALREADY_PENDING: '已有一份待回复的方案，先等对方回复或改约',
  /** 入口文案：我的认领与核验页共用，两边说法一致 */
  APPOINTMENT_ENTRY: '约定交接',

  /* ---------- 现场交接与核销（LF-028，§5.1.9） ---------- */
  HANDOVER_TITLE: '现场交接',
  HANDOVER_DESC: '双方按预约见面，发布者核对无误后开始交接；寻找者实际收到物品后，当场输入交接码确认领取。',
  HANDOVER_BACK: '返回交接预约',
  HANDOVER_BACK_APPOINTMENT: '返回预约',
  HANDOVER_LOADING: '正在加载交接信息…',
  HANDOVER_LOAD_FAILED: '交接信息加载失败，请重试',
  HANDOVER_ONLY_BOTH: '只有交接双方可以查看这次交接',
  HANDOVER_ITEM_GONE: '该物品不存在或已被关闭',
  /** 管理员只读：可看时间地点与结果，但不代双方开始或核销 */
  HANDOVER_ADMIN_READONLY: '管理员只能查看交接记录，不能代替双方操作',
  HANDOVER_APPOINTMENT: '约定时间地点',
  HANDOVER_PUBLISHER: '发布者',
  HANDOVER_FINDER: '寻找者',
  HANDOVER_SECTION_CODE: '交接码',
  HANDOVER_SECTION_REDEEM: '确认领取',
  HANDOVER_NOT_STARTED: '还没开始交接，等发布者核对物品后点「开始交接」',
  /** 服务端拒绝原因（mock 与后端同文案） */
  HANDOVER_LOCKED: '当前物品状态不支持交接',
  HANDOVER_NOT_STARTED_YET: '发布者还没有开始交接',
  HANDOVER_START: '开始交接',
  HANDOVER_STARTING: '正在生成交接码…',
  HANDOVER_STARTED: '交接码已生成，请当面告知寻找者',
  HANDOVER_START_HINT: '开始交接只生成一次性交接码；物品是否真的交到对方手里，以核销结果为准。',
  HANDOVER_CODE_LABEL: '一次性交接码',
  HANDOVER_CODE_HINT: '只在本页展示，请当面告知寻找者；不要提前发给他，核销后立即失效。',
  HANDOVER_CODE_EXPIRES_AT: '有效期至',
  HANDOVER_CODE_EXPIRED: '交接码已过期，请重新生成后再告知对方',
  HANDOVER_CODE_REFRESH: '重新生成交接码',
  HANDOVER_CODE_REFRESHING: '正在重新生成…',
  HANDOVER_CODE_REFRESHED: '已重新生成，旧码立即失效',
  HANDOVER_ATTEMPTS_LEFT: '剩余尝试次数',
  HANDOVER_ATTEMPTS_UNIT: '次',
  HANDOVER_ATTEMPTS_USED: '尝试次数已用完，请联系发布者重新生成交接码',
  HANDOVER_FINDER_WAIT: '等发布者开始交接后，再当场输入交接码',
  HANDOVER_FINDER_DESC: '请确认已实际收到物品后再输入；提交成功后不可撤销，物品将被标记为已归还。',
  HANDOVER_CODE_PLACEHOLDER: '输入 6 位数字',
  HANDOVER_CODE_REQUIRED: '请输入交接码',
  HANDOVER_CODE_FORMAT: '交接码是 6 位数字，请核对后重填',
  HANDOVER_SUBMIT: '确认已领取',
  HANDOVER_SUBMITTING: '确认中…',
  HANDOVER_CONFIRM_TITLE: '确认已实际收到物品？',
  HANDOVER_CONFIRM_DESC: '确认表示你已实际收到物品，请勿提前操作。提交后物品标记为已归还，无法撤销。',
  HANDOVER_CONFIRM_OK: '确认',
  HANDOVER_CONFIRM_CANCEL: '取消',
  HANDOVER_DONE: '交接已完成，物品已标记为已归还',
  HANDOVER_DONE_DESC: '该认领申请已完成，其余申请已结束；事后有异议仍可从记录发起申诉，原操作记录不会被删除。',
  HANDOVER_DONE_AT: '完成时间',
  HANDOVER_DONE_ITEM: '物品状态',
  HANDOVER_REDEEMED_STATUS: '已归还',
  /** 交接单三态：按事实推导，不是枚举字段（04-status §10） */
  HANDOVER_STATUS_NOT_STARTED: '未开始',
  HANDOVER_STATUS_PENDING: '待核销',
  HANDOVER_STATUS_DONE: '已完成',
  /** 入口文案：预约页与物品详情共用 */
  HANDOVER_ENTRY: '去现场交接',
  HANDOVER_WAIT_START: '等待发布者开始交接',
  HANDOVER_SECTION_HISTORY: '交接记录',

  /* ---------- 交接异常、举报与关闭发布（LF-029，《规格》§5.1.10） ---------- */
  /** 交接异常：提交后本单冻结，不得自动判成功、也不自动恢复待认领 */
  HANDOVER_ABNORMAL_ENTRY: '提交交接异常',
  STATEMENT_LABEL: '请说明实际交接情况。仅管理员可查阅，提交后无法修改。',
  STATEMENT_SUBMIT: '提交当事人说明',
  STATEMENT_DONE: '说明已交给管理员，交接仍冻结待核查',
  HANDOVER_HISTORY: '查看核销记录',
  HANDOVER_APPEAL: '发起核销后申诉',
  HANDOVER_APPEAL_DESC: '请说明核销后发现的问题。管理员会核实情况，原核销记录将保留。',
  HANDOVER_APPEAL_PLACEHOLDER: '请描述问题和可供核实的事实，勿填写密码或联系方式',
  HANDOVER_APPEAL_DONE: '申诉已提交，处理结果将通过站内消息通知你',
  HANDOVER_ABNORMAL_TITLE: '提交交接异常',
  HANDOVER_ABNORMAL_DESC:
    '出现对方未到场、已交出但对方不确认、怀疑被冒领等情况时提交。提交后本次交接暂停核销与重新生成交接码，等待管理员核查；平台不会据此判为已归还。',
  HANDOVER_ABNORMAL_REASON_LABEL: '异常类型',
  HANDOVER_ABNORMAL_REASON_REQUIRED: '请选择异常类型',
  HANDOVER_ABNORMAL_NOTE_LABEL: '情况说明',
  HANDOVER_ABNORMAL_NOTE_PLACEHOLDER:
    '写清现场情况，如「已把保温杯交给对方，但对方说不是自己的」',
  HANDOVER_ABNORMAL_NOTE_REQUIRED: '请填写情况说明',
  HANDOVER_ABNORMAL_SUBMIT: '提交异常',
  HANDOVER_ABNORMAL_SUBMITTING: '提交中…',
  HANDOVER_ABNORMAL_DONE: '已提交交接异常，等待管理员处理',
  HANDOVER_ABNORMAL_DUPLICATED: '这张交接单已提交过异常，正在处理',
  HANDOVER_ABNORMAL_ONLY_BOTH: '只有交接双方可以提交交接异常',
  HANDOVER_ABNORMAL_REDEEMED: '这次交接已完成，无需提交异常',
  HANDOVER_DISPUTED: '该交接已提交异常，等待管理员处理，暂不能操作',
  HANDOVER_DISPUTED_TIP: '已提交异常，等待管理员处理：本单暂停核销与重新生成交接码。',
  HANDOVER_DISPUTED_BADGE: '争议处理中',
  APPOINTMENT_DISPUTED_TIP: '该交接已提交异常，等待管理员处理：暂不能改约或取消',

  /** 关闭发布：终态 `CLOSED`，绝不写 `RETURNED` */
  CLOSE_ENTRY: '关闭这条发布',
  CLOSE_TITLE: '关闭这条发布',
  CLOSE_DESC:
    '关闭后物品进入已关闭终态，不再接受申请；已收到的申请全部结束，未核销的交接单与交接码一并作废。',
  CLOSE_REASON_LABEL: '关闭原因',
  CLOSE_REASON_REQUIRED: '请选择关闭原因',
  CLOSE_NOTE_LABEL: '补充说明',
  CLOSE_NOTE_PLACEHOLDER: '如「已当面交给失主，对方当场确认」',
  CLOSE_NOTE_REQUIRED: '选择「其他」时必须填写说明',
  CLOSE_NOTE_TOO_LONG: '说明过长，请精简',
  CLOSE_SUBMIT: '确认关闭',
  CLOSE_SUBMITTING: '关闭中…',
  CLOSE_CANCEL: '取消',
  CLOSE_DONE: '已关闭这条发布',
  CLOSE_NOT_ALLOWED: '待审核、已退回或已结束的发布不能关闭',
  CLOSE_DECLARED_TIP:
    '选「已线下归还失主」后，平台记为「线下已归还（发布者声明）」，与「平台核销完成」分开记录。',
  /** 两种「归还」必须文案区分（06 §4） */
  DETAIL_DECLARED_RETURNED:
    '线下已归还（发布者声明）：物品由发布者线下交还，平台未核销，不作为平台归还凭证',
  DETAIL_PLATFORM_RETURNED: '平台核销完成：已通过现场交接码确认领取',

  /** 举报：只记录并转管理员核查，不改物品状态 */
  REPORT_ENTRY: '举报这条发布',
  REPORT_TITLE: '举报这条发布',
  REPORT_DESC: '举报只记录并转管理员核查，不改变物品状态，也不替你开放认领。',
  REPORT_TYPE_LABEL: '举报类型',
  REPORT_TYPE_REQUIRED: '请选择举报类型',
  REPORT_DESCRIPTION_LABEL: '情况说明',
  REPORT_DESCRIPTION_PLACEHOLDER: '写清时间、地点与你看到的情况，管理员据此核查',
  REPORT_DESCRIPTION_REQUIRED: '请填写情况说明',
  REPORT_DESCRIPTION_TOO_LONG: '说明过长，请精简',
  REPORT_SUBMIT: '提交举报',
  REPORT_SUBMITTING: '提交中…',
  REPORT_CANCEL: '取消',
  REPORT_DONE: '已提交，管理员核查中',
  REPORT_DUPLICATED: '你已提交过同类举报，正在处理',
  REPORT_SELF_FORBIDDEN: '不能举报自己发布的物品',
  /** 三种弹层共用的下拉占位与异常上下文缺失提示 */
  SELECT_PLACEHOLDER: '请选择',
  HANDOVER_ABNORMAL_NO_TARGET: '缺少交接单信息，请返回后重试',

  /* 字段标签：页面只引用 key，不写裸字符串 */
  FIELD_TITLE: '物品名称',
  FIELD_CATEGORY: '类别',
  FIELD_PLACE: '拾得地点',
  FIELD_PLACE_DETAIL: '详细位置',
  FIELD_PICKUP_DATE: '拾得日期',
  FIELD_STATUS: '状态',
  FIELD_DESCRIPTION: '简要描述',
  FIELD_HIDDEN_FEATURE: '刻字 / 包内物品 / 特殊损坏等',
  FIELD_CREATED_AT: '发布时间',

  /* 输入框占位，同样只引用 key */
  PLACEHOLDER_TITLE: '如「蓝色保温杯」，10～40 字说明清楚即可',
  PLACEHOLDER_PLACE: '如「东操场看台第三排」',
  PLACEHOLDER_DESCRIPTION: '只写公开可见的特征，不要写姓名、学号、电话',
  PLACEHOLDER_HIDDEN_FEATURE: '只给认领者核对用的细节，如刻字、包内物品、特殊损坏',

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

  /* ---------- 后台管理（LF-050） ---------- */
  ADMIN_ITEMS_TITLE: '物品审核',
  ADMIN_ITEMS_DESC: '审核待发布的拾物信息。退回、下架都必须写明原因，每次状态变更都会记入操作记录。',
  ADMIN_REPORTS_TITLE: '争议举报处理',
  ADMIN_REPORTS_DESC: '处理交接异常与举报：这里只结案并留下结论，物品结局请到「物品审核」操作。',
  ADMIN_NAV_ITEMS: '物品审核',
  ADMIN_NAV_REPORTS: '争议举报',
  ADMIN_BACK_HALL: '返回失物大厅',
  ADMIN_LOADING: '加载中…',
  ADMIN_RETRY: '重试',
  ADMIN_EMPTY: '没有符合筛选条件的内容',
  ADMIN_FILTER_LABEL: '筛选',
  ADMIN_FILTER_ALL: '全部',
  ADMIN_PREV: '上一页',
  ADMIN_NEXT: '下一页',

  /* 物品审核 */
  ADMIN_ITEMS_FILTER_PENDING: '待审核',
  ADMIN_ITEMS_FILTER_BACK: '已退回',
  ADMIN_ITEMS_FILTER_CLOSED: '已下架',
  ADMIN_ITEM_DETAIL: '查看详情',
  ADMIN_ITEM_COLLAPSE: '收起',
  ADMIN_ITEM_HIDDEN: '隐藏核验信息',
  ADMIN_ITEM_PUBLISHER: '发布者',
  ADMIN_APPROVE: '通过',
  ADMIN_APPROVING: '处理中…',
  ADMIN_APPROVE_DONE: '已通过，物品进入待认领',
  ADMIN_SEND_BACK: '退回修改',
  ADMIN_SEND_BACK_DONE: '已退回，发布者可修改后重新提交',
  ADMIN_TAKEDOWN: '下架',
  ADMIN_TAKEDOWN_DONE: '已下架，物品进入已关闭',
  ADMIN_CLOSE_ABNORMAL: '异常关闭',
  ADMIN_CLOSE_ABNORMAL_DONE: '已按异常关闭处理',
  ADMIN_ACTION_LOCKED: '当前状态不允许该操作',
  ADMIN_TAKEDOWN_DISPUTED: '该交接已提交异常，请改用「异常关闭」并等待争议处理',
  ADMIN_REPORT_NO_HANDOVER: '这条举报没有关联交接单，不能冻结或解冻',
  ADMIN_REPORT_HANDOVER_REDEEMED: '该交接已完成核销，不能再冻结或解冻',

  /* 后台动作弹层（退回 / 下架 / 异常关闭 / 处理举报共用） */
  ADMIN_SEND_BACK_TITLE: '退回这条发布',
  ADMIN_SEND_BACK_DESC: '退回后发布者可修改并重新提交，原因会原样告知对方。',
  ADMIN_TAKEDOWN_TITLE: '下架这条发布',
  ADMIN_TAKEDOWN_DESC: '下架后物品进入「已关闭」，不再接受申请，也不会被记为「已归还」。',
  ADMIN_CLOSE_ABNORMAL_TITLE: '异常关闭这条发布',
  ADMIN_CLOSE_ABNORMAL_DESC:
    '用于「可能已交出但证据不足」：物品进入「异常关闭」，不得判为已归还。',
  ADMIN_REASON_LABEL: '处理说明',
  ADMIN_REASON_PLACEHOLDER: '写清依据，当事人会看到这句话',
  ADMIN_REASON_REQUIRED: '请填写处理说明',
  ADMIN_REASON_TOO_LONG: '说明过长，请精简',
  ADMIN_CONFIRM: '确认',
  ADMIN_CANCEL: '取消',
  ADMIN_SUBMITTING: '提交中…',

  /* 操作记录（只读） */
  ADMIN_LOGS_TITLE: '操作记录',
  ADMIN_LOGS_TIP: '记录只增不改，此页不提供编辑入口',
  ADMIN_LOGS_EMPTY: '暂无操作记录',
  ADMIN_LOG_CREATED: '创建',
  ADMIN_LOG_RESUBMITTED: '发布者修改后重新提交',
  /* 写入 close_reason / 日志时用的前缀，只在这里拼，mock 不写裸字符串 */
  ADMIN_REASON_APPROVE: '管理员审核通过',
  ADMIN_REASON_SEND_BACK: '管理员退回',
  ADMIN_REASON_TAKEDOWN: '管理员下架',
  ADMIN_REASON_CLOSE_ABNORMAL: '管理员异常关闭',
  /* 演示数据的创建记录：mock 只保留结果，不保留逐次流转，文案要说清这一点 */
  ADMIN_LOG_SEED_SUBMIT: '提交发布，等待审核',
  ADMIN_LOG_SEED_CURRENT: '演示数据：状态已推进到当前值（历史流转未逐条留存）',

  /* 举报与争议 */
  ADMIN_REPORTS_FILTER_OPEN: '待处理',
  ADMIN_REPORTS_FILTER_DONE: '已处理',
  ADMIN_REPORT_ITEM: '涉及物品',
  ADMIN_REPORT_HANDOVER: '涉及交接单',
  ADMIN_REPORT_REPORTER: '提交人',
  ADMIN_REPORT_NOTE: '情况说明',
  ADMIN_REPORT_ABNORMAL_REASON: '异常类型',
  ADMIN_REPORT_OPEN: '待处理',
  ADMIN_REPORT_HANDLED: '已处理',
  ADMIN_REPORT_HANDLE: '处理',
  ADMIN_EVIDENCE: '查看核验材料和操作记录',
  ADMIN_CUSTODY_CHECK: '双方已核实物品仍由原发布者保管，允许继续当面交接',
  ADMIN_CUSTODY_MISSING: '请核实物品仍由发布者保管。若证据不足，请继续冻结或异常关闭。',
  ADMIN_REVIEW_TITLE: '复核认领申请',
  ADMIN_REVIEW_DESC: '依据原申请和拒绝理由作出复核结论。重新核验由发布者完成。',
  ADMIN_REVIEW_UPHOLD: '维持拒绝并结束原申请',
  ADMIN_REVIEW_REOPEN: '退回发布者重新核验',
  ADMIN_UNFREEZE: '核实后解除冻结',
  ADMIN_REPORT_HANDLE_TITLE: '处理这条举报',
  ADMIN_REPORT_HANDLE_DESC: '选择处理动作并写清依据。动作只结案留结论，不直接改物品状态。',
  ADMIN_REPORT_ACTION_LABEL: '处理动作',
  ADMIN_REPORT_ACTION_REQUIRED: '请选择处理动作',
  ADMIN_REPORT_DONE: '已处理',
  ADMIN_REPORT_ALREADY: '这条举报已经处理过',
  ADMIN_REPORT_RESULT_LABEL: '处理结果',
  ADMIN_REPORT_RESTRICT_HINT: '「限制相关账号」只记录结论，真实封禁由后端执行。',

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

/** 大厅已登录时的问候：不再重复「登录后可…」 */
export function formatHallGreeting(name: string): string {
  return `${name}，你好`
}

/** 未勾选涂抹确认时的提示：引用原文 key，不复制字符串 */
export function formatMaskConfirmRequired(): string {
  return `请先勾选「${MESSAGES.PHOTO_MASK_CONFIRM}」`
}

/** 字符计数：页面只拼数字，文案在常量里 */
export function formatCharCount(current: number, max: number): string {
  return `${current} / ${max}`
}

/** 图片数量提示：上限取自 UPLOAD_MAX_COUNT，避免页面写死 3 */
export function formatImageLimit(max: number): string {
  return `最多 ${max} 张照片`
}

/** 注册密码长度提示：范围取自配置，页面不写死 8 与 64 */
export function formatPasswordRule(min: number, max: number): string {
  return `${min}～${max} 位，需含字母和数字`
}

/** 昵称长度提示：范围取自配置 */
export function formatNicknameLength(min: number, max: number): string {
  return `昵称需 ${min}～${max} 位`
}

/** 收到 N 份申请：核验页标题旁的数量，页面不拼单位 */
export function formatClaimCount(count: number): string {
  return `共 ${count} 份申请`
}

/**
 * 交接预约已确认：06 §1 逐字原文，`{日期} {时间段}` 由调用方格式化后传入。
 * 只在这里拼模板，页面不复制字符串，避免标点被改掉。
 */
export function formatAppointmentAccepted(
  date: string,
  timeRange: string,
  place: string,
): string {
  return `交接预约已确认：${date} ${timeRange}，${place}。`
}

/** 时间段展示：开始–结束，两边都取 HH:mm */
export function formatTimeRange(start: string, end: string): string {
  return `${start}–${end}`
}

/** 建议回复时限提示：小时数取自 APPOINTMENT_REPLY_HOURS，页面不写死 24 */
export function formatAppointmentReplyHint(hours: number): string {
  return `建议 ${hours} 小时内回复；超时只会让这份方案失效，不取消认领、不归还物品。`
}

/** 后台列表总数：页面不自己拼「共 N 条」 */
export function formatAdminTotal(total: number): string {
  return `共 ${total} 条`
}

/**
 * 操作记录的一行摘要：`待审核 → 待认领：审核通过`。
 * 创建记录没有前态，只在末尾给原因，避免出现「→ 待审核：创建」这种读着别扭的箭头。
 */
export function formatOperationLog(
  fromLabel: string | null,
  toLabel: string,
  reason: string,
): string {
  const head = fromLabel ? `${fromLabel} → ${toLabel}` : toLabel
  return `${head}：${reason}`
}

/** 举报处理结果：动作名 + 说明，已处理条目与处理弹层共用 */
export function formatReportHandleResult(actionLabel: string, reason: string): string {
  return `${actionLabel}：${reason}`
}

/**
 * 只有 id、没有昵称时的展示：后台不能编造人名。
 * 种子物品的发布者大多不是注册账号，日志里只能落到 id，标清楚比留空更可查。
 */
export function formatUserId(id: number): string {
  return `用户 #${id}`
}
