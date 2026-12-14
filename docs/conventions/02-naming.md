# 02 命名与目录约定

> 本章不绑定语言与框架。《规格》未裁定技术栈，因此只固定「什么该叫什么名字、什么该放哪一层」。
> 确定框架后，只允许在 §3 的映射表里补一列，**不改**通用规则。

## 1. 通用命名规则（与语言无关）

| 对象 | 规则 | 正例 | 反例 |
| --- | --- | --- | --- |
| 目录 | 小写 + 连字符 | `item-detail`、`mask-editor` | `ItemDetail`、`item_detail` |
| 普通源文件 | 小写 + 连字符 + 分层后缀 | `items-service`、`handover-code` | `ItemsService`、`itemsService` |
| 类 / 组件 / 类型 | 大驼峰 | `HandoverService`、`ItemCard` | `handoverService` |
| 函数 / 变量 / 方法 | 小驼峰，动词开头 | `submitClaim`、`redeemCode` | `claim_submit`、`doIt` |
| 常量 | 全大写 + 下划线 | `HANDOVER_CODE_TTL_MINUTES` | `codeTtl` |
| 布尔 | `is / has / can` 前缀 | `isPublisher`、`hasDispute`、`canClaim` | `publisher`、`dispute` |
| 校验函数 | `assert` / `ensure` 前缀 | `assertIsPublisher`、`ensureNoDispute` | `checkOwner` |
| 事件 / 回调 | 语义动词，过去式或 `on` 前缀 | `onConfirmReceived`、`claimSubmitted` | `click1` |
| CSS 类名 | 小写 + 连字符，必要时 BEM | `item-card__status` | `itemCard`、`red` |

同一概念只允许一个名字。状态、字段、页面名在本文与 `04-status.md` 定下后，不得另起别名。

## 2. 前端文件组织

按「职责」分层，目录名固定；扩展名由技术栈决定，不写进约定。

```
frontend/
├── pages/          页面级，一个页面一个目录：login/、register/、hall/、item-detail/、publish/、
│                   mask-editor/、item-edit/、my-items/、my-item-claims/、my-claims/、appointment/、handover/、
│                   admin/、not-found/（未匹配路由兜底）
├── components/     可复用块：LoginForm、ItemCard、StatusTag、PhotoMaskEditor、ItemFormFields、
│                   ClaimList、AuditPanel
├── api/            一个后端资源一个文件：items、claims、appointments、handovers、reports、
│                   auth、admin；另有 types（接口类型）与 mock/（模拟数据）
├── constants/      messages（固定原文）、status（状态与中文标签）、enums、config（暂定值）、
│                   categories（物品类别，暂定）、error-code（错误码与兜底文案）
├── utils/          request（统一请求与错误提示）、auth-route（登录落点与回跳校验）、
│                   account-rules（学号/昵称/密码校验，页面与 mock 共用）、
│                   item-form（表单字段与校验口径，发布/编辑共用）、idempotency（幂等键）、
│                   time（时间格式化）、session（登录态）、toast（轻提示）
└── styles/         全局样式与变量
```

两种常见落法（选一种，写进本节表格并在提交里注明）：

| 落法 | `pages/` 下一层 | `components/` 文件名 | `api/` 文件名 |
| --- | --- | --- | --- |
| 单页框架 | 目录 + 页面主文件 | `ItemCard` + 框架扩展名 | `items` + 脚本扩展名 |
| 原生多页 | `hall.html` 等直接入口 | 无构建时用 `item-card` 自定义元素，或省略该层 | `items` + 脚本扩展名 |

**本项目选定（LF-020 起执行）：**

- 技术栈：**Vue 3 + Vite + TypeScript + axios + vue-router 4**，落法取上表「单页框架」。
- `pages/` 下一层为页面目录 + 主文件 `index.vue`（如 `pages/hall/index.vue`）；`admin/` 作为一个页面目录，其下直接放 `login.vue`、`items.vue`、`reports.vue`，不再向下套页面目录。
- `pages/mask-editor/`（照片涂抹，需求 §5.1.4）**暂无独立 URL**：需求原文未裁定，当前不注册路由，作为 `/publish` 流程内的步骤视图；若日后裁定独立地址，先改本节与 §6 路由表，再改代码。画布能力在 `components/PhotoMaskEditor.vue`（实心涂抹、撤销/重置/预览、导出处理后 JPEG），`pages/mask-editor/index.vue` 只做选图与产物展示，`pages/publish/index.vue` 引用它。
- `components/` 文件名用大驼峰 + `.vue`（`ItemCard.vue`、`StatusTag.vue`）。
- `api/` 文件名用资源名 + `.ts`（`items.ts`、`claims.ts`）；mock 统一放 `api/mock/`，返回体与后端同构。
- 请求方法只用 `GET / POST / PATCH / DELETE`（`03-api.md §1`），不提供 `PUT`；写操作一律经 `api/` 层，禁止页面拼地址。
- 请求封装唯一入口 `utils/request.ts`：页面与组件**禁止**直接 `import axios`、禁止写死接口地址、禁止写死假数据。
- 状态枚举与中文映射唯一来源 `constants/status.ts`；固定文案唯一来源 `constants/messages.ts`。


不允许：页面目录里再套页面、接口请求散落在页面代码里、`components/` 里混入整页布局。

## 3. 后端分层

按「路由 → 控制器 → 服务 → 数据访问」四层，业务规则与状态流转**只写在服务层**。

| 层 | 职责 | 通用名 | 脚本栈落法 | JVM 栈落法 |
| --- | --- | --- | --- | --- |
| 路由 | 定义 URL 与中间件，不写业务 | `items-route` | `items.route.js` | 控制器上的路径注解 |
| 控制器 | 取参、校验、调服务、组装响应 | `items-controller` | `items.controller.js` | `ItemController` |
| 服务 | 状态流转、事务、业务规则 | `handover-service` | `handover.service.js` | `HandoverService` |
| 数据访问 | 只做增删改查，不含判断 | `items-repo` | `items.repo.js` | `ItemMapper` |
| 中间件 | 单职责 | `requireLogin`、`requireAdmin`、`requireOwner` | `middlewares/auth.js` | `AuthInterceptor` |
| 常量 | 状态、错误码 | `item-status`、`error-code` | `constants/item-status.js` | `ItemStatus` 枚举 |
| 配置 | 未裁定数值 | `app-config` | `config/app.config.js` | `application.yml` |

禁止：控制器里直接改状态；服务层直接拼 SQL；数据访问层做权限判断。

## 4. 数据库命名（`database/schema/`）

| 对象 | 规则 | 示例 |
| --- | --- | --- |
| 表 | 小写复数 snake_case | `users`、`items`、`claims`、`appointments`、`handovers`、`operation_logs` |
| 字段 | snake_case | `pickup_place`、`item_status` |
| 主键 | `id` | `id` |
| 外键 | `<单数表名>_id` | `item_id`、`claim_id`、`user_id` |
| 状态字段 | `*_status` 结尾 | `item_status`、`claim_status` |
| 原因字段 | `*_reason` 结尾 | `send_back_reason`、`reject_reason`、`end_reason` |
| 时间字段 | `*_at` 结尾，`created_at`/`updated_at` 必备 | `completed_at`、`redeemed_at` |
| 布尔字段 | `is_` / `has_` 前缀 | `is_publisher_declared` |
| 索引 | `idx_<表>_<字段>`；唯一索引 `uk_<表>_<字段>` | `uk_claims_item_user` |
| 建表脚本 | `NNN_<动作>_<表>.sql`，三位序号 | `001_create_users.sql` |

表清单与职责（字段细则放 `docs/database/`，本表只定归属）：

| 表 | 职责 |
| --- | --- |
| `users` | 学生与管理员账号，`role` 区分 `STUDENT` / `ADMIN` |
| `items` | 拾物信息：公开字段、隐藏核验信息、处理后的图片、`item_status`、退回原因 |
| `claims` | 认领申请、补充材料、`claim_status`、拒绝/结束原因 |
| `appointments` | 预约方案与改约历史，同一物品只允许 1 条待回复方案 |
| `handovers` | 交接记录、交接码状态、核销结果、双方与完成时间 |
| `reports` | 举报、复核申请、交接异常 |
| `operation_logs` | 追加型操作记录，禁止更新与删除 |
| `notifications` | 平台内提醒（不接微信、短信） |

## 5. 接口与数据字段

| 层 | 规则 | 示例 |
| --- | --- | --- |
| URL 路径 | 小写复数、连字符 | `/api/v1/items`、`/api/v1/handovers/:id/code` |
| JSON 字段 | 小驼峰（DB 为下划线，在数据访问层转换） | `pickupPlace`、`itemStatus` |
| 枚举值 | 全大写英文，取值见 `04-status.md` | `PENDING_AUDIT`、`SUSPENDED` |
| 时间 | ISO 8601 带偏移 | `2026-12-04T08:42:19+08:00` |
| 日期 | `YYYY-MM-DD` | `"pickupDate": "2026-12-01"` |
| 图片地址 | 相对路径 `/uploads/items/<itemId>_<ts>.<ext>` | 不返回服务器绝对路径 |

中文只出现在界面与文档；代码、接口、数据库一律不存中文状态名，靠 `constants/status` 做中英映射。

## 6. 前端页面路由（URL 层，与技术栈无关）

| 页面 | 路径 |
| --- | --- |
| 失物大厅 | `/` |
| 物品详情 | `/items/:id` |
| 发布拾物 | `/publish` |
| 修改被退回的发布 | `/items/:id/edit` |
| 我的发布 / 我的申请 | `/my/items`、`/my/claims` |
| 发布者核验收到的申请 | `/my/items/:id/claims`（挂在物品下，与 `/my/items` 列表区分） |
| 预约单 | `/appointments/:id`（`:id` 是**物品 id**，一物品一页） |
| 现场交接 | `/handovers/:id`（`:id` 是**交接单 id**，随预约的 `handoverId` 返回） |
| 学生登录 | `/login` |
| 学生注册 | `/register` |
| 管理员登录 | `/admin/login` |
| 管理员审核 / 举报 | `/admin/items`、`/admin/reports` |
| 未匹配兜底 | `/:pathMatch(.*)*`（框架级 404，不白屏、不吞登录态） |

两个登录入口**职责分离**（《规格》§5.1.1「学生登录前台，管理员登录后台」）：`/login` 只接受学生账号，`/admin/login` 只接受管理员账号。不做同一页面上的身份切换下拉，也不把「发布者 / 寻找者」做成互斥账号类型。常量名 `STUDENT_LOGIN_ROUTE` / `ADMIN_LOGIN_ROUTE`，不再共用单个 `LOGIN_ROUTE`。

守卫跳转口径：

| 场景 | 落点 |
| --- | --- |
| 未登录访问需登录的学生页 | `/login?redirect=<fullPath>` |
| 未登录访问 `/admin/**` | `/admin/login?redirect=<fullPath>` |
| 已登录学生访问 `/admin/**` | 拦回 `/`，提示「后台管理页面仅管理员可访问」 |
| 已登录访问任一登录页或注册页 | 学生回 `/`，管理员回 `/admin/items` |
| 登录 / 注册成功 | `redirect` 为站内合法路径则回跳；否则学生 `/`、管理员 `/admin/items` |
| 角色与入口不符 | 清会话，留在原登录页并提示从另一入口登录 |

**注册口径（LF-021 补充）**：需求 §5.1.1 第 2 条原文未裁定注册细则，按最简可运行方案实现，不新增强制规则。

- 入口只在学生侧：大厅右上角「登录 / 注册」两按钮，登录页底部「还没注册？去注册」；管理员入口不出现注册链接。
- 字段只三个：学号（唯一，**唯一的登录凭据**）、昵称、密码 + 确认密码（前端一致性校验）。**不收集真实姓名**，昵称只用于站内展示（如大厅「XX，你好」）。
- 登录口径：**学生只填学号**，登录框标签即「学号」，不提供 `student` 之类字母账号；管理员用账号名 `admin` 走 `/admin/login`，两者互不串用。
- 字段规则（暂定值，不作文档硬指标，数值集中在 `config`、正则集中在 `utils/account-rules`，前端与后端/ mock 同一套）：
  - 学号：固定 **10 位纯数字**，全角数字先转半角，唯一性由服务端查。
  - 昵称：**2～8 个字符**（按 Unicode 码点计），只允许中英文、数字、下划线、连字符；空格只能单个且不能出现在首尾；**禁止纯数字**（避免与学号混淆）；**允许重名**。
  - 密码：**8～64 位 ASCII 可见字符**（不含空格与中文），至少同时含字母和数字；不得与学号相同；不做 trim（首尾空格是密码的一部分）。
- 接口 `POST /auth/register` 只产生 `STUDENT` 角色，**不接受 `role` 入参**，管理员账号不走自助注册；学号重复返回 `30008`。
- 注册成功直接下发会话（与登录同构），前端 `setSession` 后回大厅，不让用户再登一次。
- 不做验证码、邮箱/手机校验、密码复杂度分级、昵称敏感词库、昵称唯一性：原文未裁定，不新增细则。

**认领申请口径（LF-025）**：需求 §5.1.5 只要求「说明遗失情况」，字段与校验按最小可核验方案实现。

- 入口在详情页：`AVAILABLE` + 已登录 + 非发布者时出现「申请认领」，表单**内联展开**，不新增路由、不跳页。
- 三项必填：遗失日期（`YYYY-MM-DD`，不晚于今天）、遗失地点、未公开特征说明；数值在 `config`，校验在 `utils/claim-form`（页面与 mock 共用）。
- 同一物品同一人只允许 1 条有效申请（`30003`）：已有申请时详情页只显示「已申请」，补充材料在原申请内完成（`/my/claims`），**不新建第二条**。
- 申请内容只给发布者与管理员看，不进大厅与公开详情；详情接口只回带 `myClaim: { id, claimStatus }` 供按钮态使用。
- 材料图片本轮不做；`proofImages` 字段先不落地。

路由路径与接口路径是两套，不要互相照抄。

**剩余待裁定：照片涂抹页无独立 URL。** 见 §2 `pages/mask-editor/` 说明，暂作 `/publish` 内步骤。

## 7. 禁止事项

- 用拼音或缩写命名（`wuPin`、`ly`）。
- 把中文状态名写进枚举值或数据库。
- 同一概念多套叫法。
- 把原图留在上传目录（§5.1.4 只允许处理后图片）。
- 在页面代码里直接写接口地址，绕过 `api/` 层。
