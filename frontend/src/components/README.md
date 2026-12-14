# 公共通用组件目录
#
# 只放可复用的展示/交互块（LoginForm、ItemCard、StatusTag、ClaimList、AuditPanel 等），
# 禁止把完整业务页面、页面布局、路由级容器放这里。
#
# 约定：文件名大驼峰 + .vue（ItemCard.vue），props 用小驼峰，事件用语义动词。
#
# LoginForm.vue：学生 / 管理员登录共用块，由 role prop 决定文案、校验角色与落点；
# 页面 pages/login/、pages/admin/login.vue 只传 role，不重复写登录逻辑。
#
# PhotoMaskEditor.vue：照片涂抹画布（需求 §5.1.4）。只做实心涂抹，图片走 ObjectURL 内存态，
# 原图不上传；导出处理后 JPEG 经 masked 事件抛出。选图与产物展示在 pages/mask-editor/。
# 多图流程传 show-confirm=false，确认勾选收到表单层统一做一次。
#
# ItemFormFields.vue：拾物信息表单字段（公开信息 + 隐藏核验信息），pages/publish/ 与
# pages/item-edit/ 共用；公开与隐藏之间留默认插槽给「图片」区，顺序对齐 W01。
# 只做字段与计数，校验口径在 utils/item-form.ts，不发请求。
#
# ReportDialog.vue：关闭发布 / 举报 / 交接异常三种弹层共用块（LF-029），由 mode prop 决定
# 文案、原因选项与调用的接口（closeItem 或 submitReport）；自己校验、自己报错，成功后
# 只发 submitted / close，页面负责重新拉数据。详情页、交接页、预约页不重复写这套表单。
#
# AdminActionDialog.vue：后台动作弹层共用块（LF-050）。退回 / 下架 / 异常关闭只填说明，
# 处理举报多一个「动作」下拉（options 为空数组时不显示）。组件只做本地校验与展示，
# 提交与刷新交给父页面——只有页面知道该调哪个接口、成功后要重拉什么。
