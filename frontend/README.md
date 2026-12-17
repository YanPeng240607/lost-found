# 校园失物招领平台前端

Vue 3、Vite、TypeScript、axios 与 vue-router 4。学生端与管理端通过统一请求层访问接口。全栈演示从项目根目录运行 `node start-demo.cjs`，真实账号和场景见 [运行说明](../docs/delivery/运行说明.md)。本页下方的 Mock 样本只供独立前端开发。

| 页面功能 | 实现目录 |
| --- | --- |
| 发布、编辑、手动涂抹 | `src/pages/{publish,item-edit,mask-editor}` |
| 大厅、详情、我的发布与认领 | `src/pages/{hall,item-detail,my-items,my-claims}` |
| 核验、预约、现场交接 | `src/pages/{my-item-claims,appointment,handover}` |
| 审核、复核、争议与日志 | `src/pages/admin`、`src/components/AdminEvidencePanel.vue` |
| 受控图片、站内消息 | `src/api/item-image.ts`、`src/components/NotificationCenter.vue` |

## 发布与退回后修改（LF-023）

| 页面 | 路径 | 状态门槛 |
| --- | --- | --- |
| 发布拾物 | `/publish` | 登录即可；提交后进入 `PENDING_AUDIT` |
| 修改发布 | `/items/:id/edit` | 仅发布者。`SENT_BACK` 可修改，未回填处理图的 `PENDING_AUDIT` 可继续传图 |

- 提交时序（A3 裁定「先建单后传图」）：`POST /items`（不带图）→ 逐张 `POST /items/:id/images` → `PATCH /items/:id` 回填 `images`。
  建单成功但传图失败时保留 `itemId`，按钮变「重试上传」，只补图不重复建单。页面刷新后，从「我的发布」选择「继续上传照片」，重新选择并涂抹后提交。
- 图片最多 `UPLOAD_MAX_COUNT` 张，每张都要过画布；涂抹确认按**每条发布勾一次**，勾选框在表单底部，`PhotoMaskEditor` 传 `show-confirm=false`。
- 修改页：只改文字不要求重新勾选；本次有新增/替换图片才要求重新勾选（换了图就可能带上新的姓名、学号、电话）。
- 字段与校验口径集中在 `src/utils/item-form.ts`，标签/提示语集中在 `src/constants/messages.ts`，字符上限取自 `config.ts`（`ITEM_*_MAX`）。
- 表单字段组件 `src/components/ItemFormFields.vue` 由两页共用，中间留插槽放「图片」区，顺序对齐 W01。

## 照片涂抹（LF-024）

| 内容 | 落点 |
| --- | --- |
| 画布与导出 | `src/components/PhotoMaskEditor.vue` |
| 选图与产物展示 | `src/pages/mask-editor/index.vue` |
| 接入位置 | `src/pages/publish/index.vue`（`/publish` 内步骤，**不新增 URL**） |

- 只做实心涂抹，不提供马赛克与轻度模糊，无 OCR / 人脸识别（`05 §3` 红线）。
- 原图走 `ObjectURL` 内存态，不上传、不写 `localStorage`，组件卸载即 revoke；导出为处理后 JPEG，EXIF 不保留。
- 画笔粗细按 CSS 显示像素解释，落笔时换算成画布线宽；撤销按笔画快照回滚（上限 `MASK_HISTORY_LIMIT`），重置可再撤销。
- 预览为只读视图；未勾选 `PHOTO_MASK_CONFIRM` 不产出文件，勾选在换图后自动重置。
- 画布内部分辨率取原图等比缩到最长边 `MASK_EXPORT_MAX_EDGE`，顺带满足单图大小上限。
- 交互统一 `Pointer Events` + `touch-action: none`，手机手指可涂抹，多点触控只认第一根。
- 上传要求涂抹标志：`uploadItemImage(id, photo, photoMaskConfirmed)` 会带 `photoMaskConfirmed` 表单字段；建单与多图调度留给 LF-023。

## 大厅与详情（LF-022）

| 页面 | 路径 | 可见性口径 |
| --- | --- | --- |
| 失物大厅 | `/` | 只渲染公开字段（类别/图片/地点/日期/简要描述）；列表只含 `AVAILABLE`、`CLAIMING`、`PENDING_HANDOVER` |
| 物品详情 | `/items/:id` | 隐藏核验信息限发布者本人和管理员。非公开状态对旁观者按「不存在或已关闭」处理 |

- 处理中/待交接：可展示，卡片与详情都提示「暂停接受新的申请」，且不渲染任何预约时间地点。
- 大厅筛选：关键词、类别、拾得日期区间；分页默认 12 条（`PAGE_SIZE_DEFAULT`）。
- 类别取值是**暂定**（`src/constants/categories.ts`），需求未给固定清单，改清单只改这一处。
- 详情按 `publisherId === 当前会话 id` 判断归属，命中才请求发布者视角；未登录只拿公开视角。

## 命令

```bash
npm ci
npm run dev:api    # 实际联调，另在项目根目录运行 npm --prefix backend run demo
npm run build:api  # 类型检查后构建同源接口版本
npm run dev        # 默认使用模拟数据，按本地环境变量调整
npm run build      # 按环境变量构建
npm run type-check # 只做类型检查
```

## 目录职责

| 目录 | 放什么 | 禁止 |
| --- | --- | --- |
| `src/api` | 接口封装、mock 数据 | 页面直接 `import axios` |
| `src/components` | 公共通用组件 | 完整业务页面 |
| `src/constants` | 状态枚举、固定文案、配置常量 | 散落的魔法数字 / 文案副本 |
| `src/pages` | 业务页面 | 页面内写死假数据 |
| `src/utils` | `request.ts`、会话、提示 | 业务规则 |
| `src/styles` | 全局样式与变量 | 页面私有样式 |
| `src/router` | 路由表与守卫 | 业务请求 |

## 登录入口（LF-021）

两入口分离，不做同一页面上的身份切换（《规格》§5.1.1「学生登录前台，管理员登录后台」）。

| 入口 | 路径 | 只接受 |
| --- | --- | --- |
| 学生登录 | `/login` | `STUDENT` |
| 管理员登录 | `/admin/login` | `ADMIN` |
| 学生注册 | `/register` | 只产生 `STUDENT` |

守卫行为（`src/utils/auth-route.ts` + `src/router/index.ts`）：

- 未登录访问需登录页 → 学生页去 `/login?redirect=…`，`/admin/**` 去 `/admin/login?redirect=…`
- 已登录学生访问 `/admin/**` → 拦回 `/`，提示「后台管理页面仅管理员可访问」
- 已登录访问任一登录页或注册页 → 学生回 `/`，管理员回 `/admin/items`
- `redirect` 只接受站内路径（拒 `//evil.com`、`http://…`、含反斜杠），学生不会被回跳到后台，也不会被回跳到登录/注册页
- 角色与入口不符（如学生在 `/login` 用管理员账号）→ 清会话并提示从另一入口登录

登录与注册失败统一展示后端 `message`（接口传 `silent: true`，由表单内联显示，不重复弹提示）。

## 注册（LF-021 补充）

需求 §5.1.1 第 2 条未裁定注册细则，取最简可运行方案。平台**不收集真实姓名**，昵称只用于站内展示；注册入口只在学生侧，管理员入口不出现注册链接。

| 字段 | 规则（暂定值，`config.ts` + `utils/account-rules.ts`） |
| --- | --- |
| 学号 | 固定 10 位纯数字；全角数字自动转半角；唯一（服务端查）；**登录时只填学号** |
| 昵称 | 2～8 字符（按码点）；中英文/数字/下划线/连字符；空格仅限单个且不在首尾；禁止纯数字；允许重名 |
| 密码 | 8～64 位 ASCII 可见字符（不含空格与中文）；至少含字母和数字；不得等于学号；不 trim |
| 确认密码 | 与密码逐字相等 |

不做验证码、邮箱/手机校验、密码强度分级、昵称敏感词库。

| 内容 | 落点 |
| --- | --- |
| 注册页 | `src/pages/register/index.vue`（`/register`） |
| 校验口径 | `src/utils/account-rules.ts`（页面与 mock 共用，正则不写两套） |
| 接口 | `src/api/auth.ts` 的 `register()` → `POST /auth/register` |
| 出参 | 与登录同构（`{ token, user }`），成功后直接 `setSession` 回大厅，不让用户再登一次 |
| 错误码 | 学号重复返回 `30008`（`ACCOUNT_EXISTS`） |

- 大厅右上角：未登录显示「登录 / 注册」，已登录显示「我的发布 / 我的认领 / 退出登录」，副标题随之从「登录后可…」变成「XX，你好」。
- 登录态读 `src/utils/session.ts` 的 `sessionState`（`shallowRef` 镜像），登录、退出后按钮即时切换，不需要刷新页面。
- 退出登录先调 `POST /auth/logout`，**请求失败也照清本地会话**（断网必须能退出），清完回大厅。
- 用户对象字段是 `nickname` 而不是 `name`；会话结构变更时 `isSession` 会把旧数据判为无效，要求重新登录。
- mock 注册账号写在 `lf.mock.accounts.v2`（模拟数据库，刷新后仍可登录），内置账号仍以代码为准、不写盘。

## 认领申请（LF-025）

| 内容 | 落点 |
| --- | --- |
| 申请入口 | `pages/item-detail/index.vue`：已登录 + 非发布者 + 物品 `AVAILABLE` 时 footer 出现「申请认领」，点击内联展开三项表单，不跳页 |
| 我的认领 | `pages/my-claims/index.vue`（`/my/claims`）：带物品标题与申请状态；`PENDING_SUPPLEMENT` 可在原申请内补充 |
| 表单口径 | `utils/claim-form.ts`（详情页与我的认领共用，mock 同口径再校验） |
| mock | `api/mock/claims.mock.ts`（三个接口）+ `api/mock/claims.data.ts`（种子与存储） |

- 三项必填：遗失日期（不得晚于今天）、遗失地点（≤ `CLAIM_LOST_PLACE_MAX`）、未公开特征说明（≤ `CLAIM_DESCRIPTION_MAX`）。材料图片本轮不做。
- 已有有效申请时不再给第二个入口：详情页 footer 变成「查看我的认领」，提示「你已申请这件物品」；重复提交返回 `30003`。
- 错误口径：自我认领 `30002`、物品非待认领 `10002`、未登录 `20001`、参数不合法 `10001`，页面直接展示后端 `message`。
- 申请内容只给发布者与管理员看，**不进大厅与公开详情**；详情接口对非发布者对带回 `myClaim: { id, claimStatus }`，仅用于按钮态。
- mock 种子：默认账号 `2023123456` 在 6 件物品上有申请，覆盖已完成 / 已选定 / 暂挂 / 待补充 / 待核验 / 已拒绝；另有 2 条属于他人，用来验证「只看自己的」。
- 认领申请存 `localStorage` 的 `lf.mock.claims.v2`，刷新后仍在；清掉该 key 回到种子（v1 因新增 `applicantName` 已作废）。

## 发布者核验（LF-026）

| 内容 | 落点 |
| --- | --- |
| 入口 | 详情页发布者态 footer 的「查看收到的申请」（仅在 `isPublisher` 时出现） |
| 核验页 | `pages/my-item-claims/index.vue`（`/my/items/:id/claims`）：列出该物品全部申请，含申请人昵称、遗失日期/地点、未公开特征说明，并在顶部展示物品的隐藏核验信息作对照 |
| 操作 | 待核验 → 要求补充 / 通过 / 拒绝；待补充 → 只能拒绝（`PENDING_SUPPLEMENT → SELECTED` 不存在）；物品离开 `AVAILABLE` 后按钮全部隐藏并提示原因 |
| 复核 | `pages/my-claims/index.vue`：`REJECTED` 且未用过复核时出现「申请复核」，填理由后转「复核中」，**每份只有一次** |
| mock | `api/mock/claims.mock.ts` 新增 5 个接口；通过时同一函数内改物品与其他申请，模拟事务 |

- 通过必须二次确认（不可撤销）。确认后：物品 `AVAILABLE → CLAIMING`、该申请 `→ SELECTED`、其余「待核验 / 待补充」全部 `→ SUSPENDED`（文案是「暂挂」，不写「冒领」）。
- 原因（要求补充 / 拒绝 / 复核）自由填写，必填且 ≤ `CLAIM_REASON_MAX`；拒绝弹层明确提示「请勿写入只有你知道的隐藏特征」。
- 物品状态落在 `lf.mock.item-status.v1`（只存被接口改过的状态），否则刷新后物品回到「待认领」而申请仍是「已选定」，两边对不上。
- 核验样本：物品 22「东操场捡到蓝色运动水杯」归属 `2023123456`，带 3 份申请（两份待核验、一份待补充），登录后进详情点「查看收到的申请」即可走完整流程。
- 管理员通过后台举报与复核页面选择维持拒绝或交回发布者重新核验。

## mock 开关

`dev:api` 和 `build:api` 强制使用同源 `/api/v1`。前端开发服务器将 `/api` 和 `/uploads` 转给 `VITE_PROXY_TARGET`。真实模式与模拟模式分别使用 `lf.api.session` 和 `lf.session` 保存会话。下列配置用于普通开发模式。

1. 全局：`.env.local` 里 `VITE_USE_MOCK=false`（开发环境默认开启）。
2. 按模块：`VITE_MOCK_MODULES=items,auth`，未列出的模块走真实后端。
3. 代码内：`src/api/mock/index.ts` 的 `MODULE_SWITCH` 改 `false`。

两种模式使用相同的 `{code,message,data,traceId}` 响应结构。模拟模式的账号、物品编号、消息和后台取证能力与真实服务有差异。

## mock 测试账号

| 账号（学号） | 密码 | 角色（id） | 昵称 / 学号 |
| --- | --- | --- | --- |
| `2023123456` | `Lf12345678` | STUDENT（id 1001） | 小李 / `2023123456`（物品 3 的认领人） |
| `2023123457` | `Lf12345678` | STUDENT（id 1003） | 小王 / `2023123457`（物品 3 的发布者） |
| `admin` | `Lf12345678` | ADMIN（id 9001） | 管理员 / — |

- 种子密码遵守注册规则（8~64 位、含字母与数字、不能与学号相同），不是纯数字；改密码规则时这三个账号要一起跟着改。

- **学生只认学号**，没有 `student` 这类字母账号（早期版本有，现已删除）；登录框标签就是「学号」。
- 管理员仍用账号名 `admin` 从 `/admin/login` 登录，管理员入口不出现注册链接。
- 自助注册的账号：学号就是注册时填的那个，也是唯一的登录凭据；昵称只用于展示。mock 下注册数据存 `lf.mock.accounts.v2`，清掉这个 key 即回到只有内置账号的初始状态；桶里非 10 位学号格式的键会被忽略。

说明：拾物 mock 里 4、5 号物品归属 id 1001，用学号 `2023123456` 登录即可练习「退回后修改」；隐藏核验字段只有归属人可见。
