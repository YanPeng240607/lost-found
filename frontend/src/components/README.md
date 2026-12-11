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
