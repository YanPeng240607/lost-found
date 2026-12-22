# 03 接口与数据格式约定

## 1. 基本风格

- 前缀统一 `/api/v1`，资源名小写复数，动作用子路径而非动词式 URL。
- `GET` 查询、`POST` 创建与动作、`PATCH` 局部修改。业务记录禁止物理删除（§05 红线），二期寻物提醒的 `DELETE` 执行关闭。
- 所有接口默认返回 JSON；上传图片用 `multipart/form-data`。
- 登录成功后下发令牌，客户端统一发送 `Authorization: Bearer <token>`。服务端每次请求校验身份、角色和归属。

## 2. 统一响应体

```json
{
  "code": 0,
  "message": "ok",
  "data": {},
  "traceId": "20261204-084219-a1b2"
}
```

| 字段 | 说明 |
| --- | --- |
| `code` | `0` 成功；非 0 见 §4 错误码 |
| `message` | 面向用户可读的原因；失败时必须能说明拒绝理由 |
| `data` | 成功时的业务数据；失败时为 `null` |
| `traceId` | 便于前后端对同一请求排查，前端错误提示里保留 |

- HTTP 状态码：成功 `200`（创建用 `201`）；未登录 `401`；越权 `403`；不存在 `404`；服务异常 `500`。业务规则拒绝（状态不允许、重复申请、交接码错误等）统一 `200` + `code≠0`，便于前端统一处理。
- 禁止静默失败：任何失败必须有 `code` 与 `message`（《规格》§6.3）。

## 3. 接口清单（按模块）

路径中的 `:id` 指资源 id。标注「服务端必须校验」的，前端也要做，但不能只靠前端。

### 3.1 认证

| 方法 | 路径 | 说明 | 校验 |
| --- | --- | --- | --- |
| POST | `/auth/login` | 登录，返回角色与学生/管理员身份 | 区分 `STUDENT` / `ADMIN`；学生 `account` 传 10 位学号，管理员传账号名（如 `admin`），两者不通用 |
| POST | `/auth/register` | 学生注册，成功即下发会话（与登录出参同构） | 学号 10 位纯数字且唯一；昵称 2～8 字符、禁止纯数字、允许重名；密码 8～64 位 ASCII 且含字母+数字、不等于学号；只产生 `STUDENT`，拒绝 `role` 入参 |
| POST | `/auth/logout` | 退出 | 登录态 |
| GET | `/auth/me` | 当前身份与角色 | 登录态 |

登录提交 `{ account, password, expectedRole? }`。两个登录页分别传 `STUDENT` 和 `ADMIN`，与账号身份不符返回 `20002`，不签发会话。注册与登录都返回 `{ token, user, expiresAt }`。`GET /auth/me` 返回用户资料。退出后当前令牌失效，账号受限时撤销该账号全部会话。

### 3.2 拾物信息与大厅

| 方法 | 路径 | 说明 | 校验 |
| --- | --- | --- | --- |
| GET | `/items` | 大厅列表，仅返回 `AVAILABLE` 等公开状态；支持 `category`、`keyword`、`location`、`pickupDateFrom/To` 与分页组合筛选，条件之间为「与」关系 | 只返回公开字段 |
| GET | `/items/mine` | 我的发布：本人发布的全部状态，含待审核、已退回、已关闭 | 登录 + 仅本人；`itemStatus` 可传逗号分隔多状态；按 `createdAt` 倒序，分页 |
| GET | `/items/:id` | 详情；发布者/管理员额外返回隐藏核验信息 | 按角色裁剪字段 |
| POST | `/items` | 提交拾物信息，进入 `PENDING_AUDIT` | 登录 + 必填项 + 涂抹确认 |
| PATCH | `/items/:id` | 退回后修改，或首次回填处理图 | 归属人。`PENDING_AUDIT` 只允许回填 `images`，`SENT_BACK` 允许修改表单 |
| POST | `/items/:id/resubmit` | 修改后重新提交，回到 `PENDING_AUDIT` | 归属人 + 状态 |
| POST | `/items/:id/close` | 关闭发布，进入 `CLOSED`（终态），需原因分类 | 归属人 + `declaration` 必填 + 状态白名单 |
| POST | `/items/:id/images` | 上传**处理后的**图片 | 拒绝原图标记、大小与数量按配置 |

大厅不返回：隐藏核验信息、申请材料、预约时间地点（《规格》§5.1.2）。

**地点筛选与楼栋编码（LF-071/LF-072）**

- 楼栋字典唯一来源为 `shared/locations.json`（27 个预置地点 + `OTHER` 兜底），编码 `code`、中文名 `name`、分区 `zone`、别名 `aliases`、SVG 坐标 `x/y` 均以该文件为准；前端、后端、迁移回填与测试数据不得另写一份清单。
- `GET /items` 查询参数 `location` 为楼栋 `code`：不传或为空表示不按地点筛选；传入字典中不存在的编码返回 `10001`，不静默返回全部。`OTHER` 物品在按具体楼栋筛选时不出现，不选地点时照常展示。
- 发布（`POST /items`）与退回修改（`PATCH /items/:id`）接受 `locationCode`；取值必须是字典 `code` 或 `OTHER`，非法编码返回 `10001`。未传时服务端按 `pickupPlace` 文本推断回填，保证旧客户端仍可发布。
- 大厅列表与公开详情在公开摘要之外返回 `locationCode` 与 `locationName`（楼栋中文名），属公开信息；不新增任何私有字段。`pickupPlace` 继续保存并展示地点文本（可含楼栋名与详细位置），长度仍受 `ITEM_PLACE_MAX = 30` 约束。

**我的发布（LF-052 补，D1）：** `GET /items/mine` 只列 `publisher_id = 当前登录人` 的物品，与大厅的差别是**不按状态裁剪**——待审核、已退回、已关闭都要让发布者自己看得见，否则「我发布的东西去哪了」无从回答。返回在公开摘要之外多三个字段，且都只对本人返回：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `sendBackReason` | string \| null | 退回原因；**仅 `SENT_BACK` 时给值**，状态推进后置空，避免被读成「还能改稿」 |
| `handoverId` | number \| null | 待交接时的交接单 id，用于列表直达交接页；其余状态为空 |
| `handoverDisputed` | boolean | 当前交接是否冻结，用于禁用关闭等操作 |

管理员不走这里（返回 `20002`）：后台列表有自己的字段口径（含隐藏核验信息与发布者昵称），两处混用会各说一套。

**关闭发布（LF-029、LF-047）**

`POST /items/:id/close` 请求体 `{ declaration, reason? }`：

- `declaration` 三选一：`HANDED_TO_OWNER`（已线下归还失主）/ `NO_LONGER_CUSTODY`（不再保管）/ `OTHER`（其他）；`OTHER` 时 `reason` 必填。分类名写入 `close_reason`，选第一项时另置 `publisher_declared_returned = true`。
- 物品状态**只进 `CLOSED`**，绝不写 `RETURNED`：「已归还」只能由交接码核销产生（04-status §5 红线）。
- 同事务四改：物品 `CLOSED` + `close_reason`、该物品所有未结束申请转 `ENDED`（`end_reason` 写明关闭原因）、未核销交接单作废、未结束预约作废。
- 允许状态 `AVAILABLE` / `CLAIMING` / `PENDING_HANDOVER`；已是 `CLOSED` 时按 §5 幂等返回成功且不重复写；存在未决争议时拒绝关闭（`10002`），交管理员核查。

**图片与建单的时序（LF-023、LF-042）**

图片挂在物品 id 上，建单时无 id 可挂，故 `POST /items` 的 `images` 字段可选、可为空；
建单成功后逐张 `POST /items/:id/images`，再 `PATCH /items/:id` 回填 `images`。
因此 `PATCH /items/:id` 有两个允许分支：① 状态 `PENDING_AUDIT` 且**只改 `images`**（回填，属同一次提交）；
② 状态 `SENT_BACK` 且为归属人（修改被退回的发布）。其它情况一律 `10002`。

建单带 `photoMaskConfirmed: true`。上传采用 multipart，每次包含一个 `file` 和 `photoMaskConfirmed=true`，成功返回 `{ url }`。文件按内容去重，回填的相对路径必须属于本单。未回填时暂不进入审核队列，可从「我的发布」继续传图。再次提交已完成的同一组路径只返回原结果。读取 `/uploads/items/:name` 时按物品可见性鉴权。

普通详情中 `publisherId` 用于判断本人。已登录的其他学生可收到自己的 `myClaim` 摘要。仅发布者、选定或完成认领的本人和管理员可见详情中的 `handoverId` 和 `handoverDisputed`。交接地点与时间另走受限接口。

### 3.3 认领申请

| 方法 | 路径 | 说明 | 校验 |
| --- | --- | --- | --- |
| POST | `/items/:id/claims` | 提交认领申请 | 登录 + 非发布者 + 物品 `AVAILABLE` + 无有效申请；`lostDate`、`lostPlace`、`description` 三项必填 |
| GET | `/items/:id/claims` | 发布者查看收到的申请 | 仅该物品发布者/管理员；带申请人昵称，按 `createdAt` 倒序 |
| GET | `/claims/mine` | 我的申请 | 仅本人；带 `itemTitle`/`itemCoverImageUrl`，按 `createdAt` 倒序，分页 |
| PATCH | `/claims/:id` | 在原申请内补充材料 | 申请人 + 状态 `PENDING_SUPPLEMENT`；入参与提交申请同构，不新建申请 |
| POST | `/claims/:id/request-supplement` | 要求补充 | 发布者 + 物品仍 `AVAILABLE` + 状态 `PENDING_VERIFY`；`reason` 必填，≤ `CLAIM_REASON_MAX` |
| POST | `/claims/:id/approve` | 通过该申请 | 发布者 + 物品 `AVAILABLE` + 状态 `PENDING_VERIFY`，事务内改物品与其余申请状态 |
| POST | `/claims/:id/reject` | 拒绝，需不泄露隐藏特征的原因 | 发布者 + 状态 `PENDING_VERIFY` / `PENDING_SUPPLEMENT`；`reason` 必填，≤ `CLAIM_REASON_MAX` |
| POST | `/claims/:id/appeal` | 申请管理员复核 | 申请人 + 状态 `REJECTED`；`reason` 必填；**每份申请只允许一次**（`appealedAt` 非空即拒绝），防止靠反复提交试出隐藏特征 |
| POST | `/claims/:id/cancel` | 取消本次选定 | 选定双方，必填 `reason`。发布者须传 `custodyConfirmed: true`。已开始交接后寻找者不能单方面恢复认领 |

通过操作必须在**同一事务**内完成：物品 `AVAILABLE → CLAIMING`、该申请 `→ SELECTED`、其余有效申请 `→ SUSPENDED`、后续暂停新申请。因此**同时只能选定一人**：物品已不处于 `AVAILABLE` 时，再通过其他申请返回 `10002`。`PENDING_SUPPLEMENT → SELECTED` 不存在，必须先补充回到 `PENDING_VERIFY`。

申请字段（LF-025，三项都必填，缺项无法核验）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `lostDate` | string | 遗失日期 `YYYY-MM-DD`，不得晚于提交当天 |
| `lostPlace` | string | 遗失地点，≤ `CLAIM_LOST_PLACE_MAX` |
| `description` | string | 未公开特征说明，≤ `CLAIM_DESCRIPTION_MAX` |

这三项只给发布者与管理员看，**不出现在大厅与公开详情**；材料图片（`proofImages`）本轮不做，接口另议。

详情接口 `GET /items/:id` 对非发布者额外返回 `myClaim: { id, claimStatus } | null`，只用于「已申请」按钮态，**不代替申请列表**（列表仍走 `/claims/mine`，避免详情接口返回他人材料）。物品进入「待交接」后，双方额外拿到 `handoverId`（§3.5），用于「去现场交接」入口；旁观者拿不到。

物品进入 `RETURNED` / `CLOSED` / `CLOSED_ABNORMAL` 等非公开状态后，详情不再对旁观者开放（按 `30001`），但**发布者、管理员与该物品上被选定过的认领人**（`SELECTED` / `COMPLETED`）仍可查看，用于确认领取结果；此时 `myClaim` 返回其最后一条选定或已完成的申请，只作「我的认领」入口，其余字段仍按公开详情裁剪。

### 3.4 预约

| 方法 | 路径 | 说明 | 校验 |
| --- | --- | --- | --- |
| POST | `/items/:id/appointments` | 发布者提出预约方案 | 发布者 + 物品 `CLAIMING` 或未交接超时的 `PENDING_HANDOVER`，无待回复与生效方案 |
| GET | `/items/:id/appointments` | 查看当前方案与历史 | 仅双方与管理员 |
| POST | `/appointments/:id/accept` | 接受，预约生效 | 对方 + 待回复状态 |
| POST | `/appointments/:id/reschedule` | 提交改约方案，替换待回复原方案 | 双方任一方 + 旧方案置为失效 |
| POST | `/appointments/:id/cancel` | 取消待回复或已确认预约并通知对方 | 双方任一方 + 原因。交接已开始时还须发布者核实保管 |
| POST | `/appointments/:id/abandon` | 放弃本次认领，需原因 | 寻找者 + 原因 |

约束：同一物品同时只有 1 条待回复方案；改约替代待回复方案，但只有改约被接受后才替换原已确认预约；接受后物品 `CLAIMING → PENDING_HANDOVER`；超时只让该提案失效，不取消认领、不改物品状态。

`appointments` 字段（状态取值见 04-status.md §8）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `itemId` / `claimId` | number | 预约、物品、被选定的申请 |
| `publisherId` / `applicantId` | number | 双方 id，页面据此判断当前登录人是哪一方 |
| `proposerId` | number | 本次方案的提出人。改约由对方提出，因此「提出人 ≠ 发布者」，接受动作要排除提出人自己 |
| `place` | string | 校内公共地点，≤ 30 字 |
| `startAt` / `endAt` | string | ISO 8601 带 `+08:00` 偏移，如 `2026-12-15T14:00:00+08:00` |
| `note` | string \| null | 简短备注，选填，≤ 100 字 |
| `appointmentStatus` | string | 取值见 04-status.md §8 |
| `createdAt` | string | 创建时间 |
| `cancelReason` | string \| null | 取消（含放弃认领）原因，必填项落在这里 |
| `handoverId` | number \| 缺省 | 预约被接受时服务端生成的交接单 id（§3.5）；未生效的预约没有该字段，页面据此决定是否给交接入口 |

请求体只接受 `place`、`startAt`、`endAt`、`note` 四个字段，其余字段（尤其 `appointmentStatus`）一律忽略，防止前端越权改状态。

### 3.5 交接与核销

| 方法 | 路径 | 说明 | 校验 |
| --- | --- | --- | --- |
| POST | `/handovers/:id/start` | 开始交接，生成一次性交接码 | 发布者 + 物品 `PENDING_HANDOVER` + 未核销 |
| POST | `/handovers/:id/code` | 重新生成交接码，旧码立即失效、尝试次数重置 | 发布者 + 未核销 + 物品 `PENDING_HANDOVER` |
| GET | `/handovers/:id` | 查询当前状态与核销结果（页面卡住先查这里） | 仅双方与管理员 |
| POST | `/handovers/redeem` | 寻找者输入交接码并确认领取 | 寻找者本人 + 未核销 + 次数限制 |

交接单由服务端在**预约被接受**时生成，不在前端创建；`appointments.handoverId` 指回来。一物品同时只有 1 张交接单。

`handovers` 字段（状态按事实推导，见 04-status.md §10）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `itemId` / `claimId` | number | 交接单、物品、被选定的申请 |
| `appointmentId` | number | 关联预约 |
| `publisherId` / `applicantId` | number | 双方 id，页面据此判断当前登录人是哪一方 |
| `itemTitle` | string | 物品标题，页面直接展示，不必再拉详情 |
| `code` | string \| 缺省 | 6 位数字明文。**仅在发布者调用 `start` 或 `code` 时返回**；寻找者、管理员、任何列表都拿不到；核销后不再返回 |
| `codeExpiresAt` | string \| 缺省 | 交接码失效时间（ISO）。`HANDOVER_CODE_TTL_MINUTES` 为暂定值（06 §3） |
| `codeAttemptsLeft` | number \| 缺省 | 剩余尝试次数，双方都可见。为 `0` 时只能重新生成 |
| `startedAt` | string \| null | 开始交接的时间；为空表示未开始 |
| `redeemedAt` | string \| null | 核销完成时间；有值即终态 |
| `statementReportId` | number 或缺省 | 未决异常的另一方待补充说明时可见 |
| `disputedAt` | string \| null | 进入争议处理的时间（提交交接异常时写入）；有值即冻结本单（LF-029） |
| `createdAt` | string | 生成时间 |
| `place` / `startAt` / `endAt` | string | 取自关联预约，现场照着这个见面（仅双方与管理员可见） |

核销接口规则：

1. 交接码只对发布者返回明文，任何列表/详情接口不得带出（《规格》§5.1.9）。
2. 必须幂等：请求带 `Idempotency-Key`，同一账号以相同 key 和相同内容重试时重放首次已保存的成功或错误结果。换内容须换 key，冲突返回 `10001`。已成功后换 key 重新核销返回 `30005`。
3. 成功响应同时体现：物品 `RETURNED`、该申请 `COMPLETED`、其余 `SUSPENDED` 申请以「物品已归还」结束、记录双方与完成时间。
4. 失败必须区分「码错误/已过期」「已核销」「次数超限」，前端据此提示，不得统一成「操作失败」：分别返回 `30004` / `30005` / `30009`。
5. 核销前置校验：若存在未决争议或「可能已交出」标记，禁止恢复到可认领状态，返回 `30006`。
6. `POST /handovers/redeem` 必传 `{ handoverId, code, confirmedReceived: true }`。寻找者实际收到物品后才可确认。`code` 为字符串，保留前导零。
7. `POST /handovers/:id/start` 的幂等语义：已有**有效**交接码时原样返回，不换码（否则发布者重复点一下就把刚告知对方的码弄失效）；要换码必须显式调 `/code`。
8. 预约被取消、或寻找者放弃认领后，未核销的交接单作废（连同交接码），不得再核销。
9. `disputedAt` 有值即冻结本单：`start` / `code` / `redeem` 与预约的改约、取消、放弃一律拒绝（`10002` / `30006`）；物品保持 `PENDING_HANDOVER`，**不自动恢复待认领**。管理员通过举报处理裁定解冻。若原处理意见维持冻结，后续核实保管可走单独的解冻接口。

### 3.6 异常、举报与后台

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/reports` | 提交交接异常、虚假发布、恶意拖延举报，需说明与类型 |
| GET | `/admin/items` | 待审核与全部物品（含隐藏核验信息） |
| POST | `/admin/items/:id/approve` | 审核通过，`PENDING_AUDIT → AVAILABLE` |
| POST | `/admin/items/:id/send-back` | 退回并给出原因，`PENDING_AUDIT → SENT_BACK` |
| POST | `/admin/items/:id/takedown` | 下架，`→ CLOSED` |
| POST | `/admin/items/:id/close-abnormal` | 异常关闭，`→ CLOSED_ABNORMAL`，必须写原因 |
| GET | `/admin/reports` | 举报/复核/异常列表 |
| POST | `/admin/reports/:id/handle` | 冻结、标记争议、更正结果、限制账号 |
| GET | `/admin/items/:id/logs` | 操作记录（只读） |

管理员接口全部走 `requireAdmin`；管理员不审批单次认领，不代替发布者做特征核验（《规格》§5.2）。

**`POST /reports` 请求体与规则（LF-029、LF-047）**

请求体 `{ reportType, itemId?, handoverId?, abnormalReason?, description }`，`description` 必填，上限见 06 §3。

| `reportType` | 必带字段 | 说明 |
| --- | --- | --- |
| `HANDOVER_ABNORMAL` | `handoverId` + `abnormalReason` | 交接异常。只给交接双方提交；原因四选一（对方未到场 / 已交出但对方未确认 / 怀疑被冒领 / 其他）。提交后该单写 `disputedAt` 冻结，物品状态不动 |
| `FAKE_PUBLISH` | `itemId` | 虚假发布投诉 |
| `MALICIOUS_DELAY` | `itemId` | 恶意拖延举报（《规格》§5.1.10 第 7 条与虚假发布并列） |
| `POST_HANDOVER_APPEAL` | `handoverId` | 已核销交接的当事人申诉，保留原结果 |
| `CLAIM_APPEAL` | — | **不从这里提**，走原申请内的 `/claims/:id/appeal`（每份申请只给一次） |

规则：

1. 只记录并转管理员核查，**不改物品、申请、预约状态**：不自行开放认领、不伪造成功、不出现「已自动归还」类表述。
2. 同一人对同一对象重复提交同类未决举报返回 `10002`；交接异常按「一单一条未决异常」判重，另一方也不再重复冻结。
3. 不能举报自己发布的物品；管理员不能在前台代提交（`20002`）；已核销的交接单不接受异常上报。
4. 后台列表与处理接口（`GET /admin/reports`、`POST /admin/reports/:id/handle`）由 LF-050 接入页面，口径见下。

**后台接口口径（LF-048、LF-050）**

`GET /admin/items` 支持 `itemStatus`（物品状态枚举，不传即全部）、`page`、`size`，返回 `ItemDetail` 列表（管理员可见隐藏核验信息）。排序：待审核按 `createdAt` 正序（先来先审），其余按最新在前。每行额外补 `publisherName`（发布者昵称，查不到时留空，由页面回退成 `用户 #id`）——只给 id 的话，管理员判断不了「这个人是不是刚被举报过」。

`GET /admin/reports` 每行额外补 `reporterName`（提交人昵称，同上回退）；`reporterId` 仍是判断重复提交的依据，不做展示替代。这两个昵称字段**只由后台接口返回**，前台接口一律不带，避免大厅与公开详情泄露发布者身份。

`GET /admin/items/:id/logs` 返回 `OperationLog[]`，按 `createdAt` 正序：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | number | 记录 id |
| `itemId` | number | 物品 id |
| `fromStatus` | string \| null | 变更前状态；创建记录为 `null` |
| `toStatus` | string | 变更后状态 |
| `operatorId` | number | 操作人 id |
| `operatorName` | string \| 缺省 | 操作人昵称；种子数据无昵称时前端显示「用户 #id」 |
| `reason` | string | 变更原因，必填 |
| `createdAt` | string | 记录时间 |

`send-back`、`takedown`、`close-abnormal` 的请求体统一为 `{ reason }`（必填，上限见 06 §3 `ADMIN_REASON_MAX`）。四类审核动作的状态落点：

| 接口 | 状态流转 | 连带处理 |
| --- | --- | --- |
| `approve` | `PENDING_AUDIT → AVAILABLE` | 无；重复调用幂等返回成功 |
| `send-back` | `PENDING_AUDIT → SENT_BACK` | 写 `send_back_reason`，发布者可修改后重新提交 |
| `takedown` | `AVAILABLE / CLAIMING / PENDING_HANDOVER → CLOSED` | 未结束申请置 `ENDED`、未核销交接单作废、未结束预约作废；**不写** `publisherDeclaredReturned` |
| `close-abnormal` | `CLAIMING / PENDING_HANDOVER → CLOSED_ABNORMAL` | 同上；用于「可能已交出但证据不足」，**不得**判为已归还 |

存在未决交接争议（`handovers.disputedAt` 非空）时，`takedown` 返回 `10002` 并提示改用 `close-abnormal`：保留交接记录和原争议证据，异常关闭会标记未核销交接单作废。

**`POST /admin/reports/:id/handle` 的 `action` 与 `reason` 均必填：**

| `action` | 效果 | 适用类型 |
| --- | --- | --- |
| `FREEZE_HANDOVER` | 交接单写/保持 `disputedAt`，物品状态不动 | 交接异常 |
| `UNFREEZE_HANDOVER` | 清 `disputedAt`，双方可继续核销或重新生成码 | 交接异常 |
| `MARK_DISPUTED` | 举报标记「争议成立」，只留结论 | 复核以外 |
| `CORRECT_RESULT` | 记录改判依据，只留结论 | 复核以外 |
| `RESTRICT_ACCOUNT` | `targetUserId` 仅限涉事学生，限制后撤销其会话并记录 `restrictedUserId` | 复核以外 |

`reports` 的处理字段：`handled`、`handledAt`、`handleAction`、`handleReason`、`restrictedUserId`（仅 `RESTRICT_ACCOUNT` 有值）。

5. 处理动作只结案留结论，**不直接改物品、申请、预约状态**；物品结局统一走 `takedown` / `close-abnormal`，避免两个入口写出互相矛盾的结论。
6. 已处理的举报不可重复处理（`10002`）。
7. 冻结或解冻使用异常单已绑定的 `handoverId`。已核销或作废的交接单禁止操作。保管不明时须核实并传 `custodyConfirmed: true` 才可解冻。
8. 操作记录只增不改：只提供 `GET`，后台页面不提供任何编辑或删除入口（05-security-privacy）。

### 3.7 凭据、证据与站内消息的补充接口

| 方法 | 路径 | 返回或约束 |
| --- | --- | --- |
| GET | `/health` | 公开存活检查，返回 `{ status: "up" }` |
| GET | `/items/:id/reports` | 学生仅查看本人提交记录，管理员可查该物品全部举报 |
| POST | `/reports/:id/statement` | 交接异常未处理时，另一方补一份 `{ description }`，供管理员核查 |
| GET | `/admin/items/:id` | 管理员核查数据含 `item, claims, appointments, handover, reports, logs`，交接不带码 |
| POST | `/admin/items/:id/correct` | 已归还或关闭后追加 `{ reason }`，不得传 `targetStatus` |
| POST | `/admin/items/:id/unfreeze` | 待处理异常已结案且仍冻结，传 `{ reason, custodyConfirmed: true }`，原结论保留 |
| POST | `/admin/claims/:id/review` | `CLAIM_APPEAL` 专用。传 `{ action, reason }`，`MAINTAIN_REJECT` 维持拒绝并结束，`REOPEN_VERIFY` 退回发布者核验 |
| GET | `/admin/claims`、`/admin/users`、`/admin/logs` | 管理员只读分页查询。日志可选 `entityType`、`entityId` |
| GET | `/notifications` | 仅本人，支持 `unreadOnly=true` 和分页，附 `unreadCount` |
| POST | `/notifications/:id/read`、`/notifications/read-all` | 标记本人一条或全部已读 |

通知类型 `notifyType`（枚举以 04-status.md 为准）：一期沿用 `ITEM_SUBMITTED`、`ITEM_RESUBMITTED`、`ITEM_CLOSED`、`REPLY_EXPIRED`、`MEETING_OVERDUE` 等；二期新增两类：

| 类型 | 触发 | 内容与跳转 |
| --- | --- | --- |
| `MEETING_SOON` | 已生效（`CONFIRMED`）预约开始前 `APPOINTMENT_PRE_REMIND_MINUTES` 分钟内，向发布者与认领人各发一次 | 含物品名称、`+08:00` 交接开始时间与交接地点；点击直达对应预约/交接详情并标记已读；只发双方，不进公开接口 |
| `MATCH_FOUND` | 寻物订阅与新上架物品规则匹配达标（阈值 `MATCH_SCORE_THRESHOLD`），审核事务内发送 | `itemId` 为匹配物品；含物品名称、类别与公开拾得地点，不含隐藏核验信息、发布者身份或申请材料；点击直达物品详情并标记已读 |

管理员取证可见异常另一方的 `peerName`、`statement` 与 `statementAt`。站内消息不附申请材料和交接码。接口的操作角色与验收证据见 [服务端检查说明](../delivery/服务端权限与状态校验说明.md)。

### 3.8 寻物订阅（LF-071/LF-078/LF-080）

> 订阅只对订阅人本人可见，不是公开的「寻物启事」列表；匹配结果只产生站内提醒，不创建认领申请、不改变物品或申请状态。打分口径与去重规则见 [智能匹配规则口径](../requirements/智能匹配规则口径.md)。

| 方法 | 路径 | 说明 | 校验 |
| --- | --- | --- | --- |
| GET | `/lost-reports` | 本人订阅列表，分页，含 `ACTIVE` 与 `CLOSED` | 登录 + 仅本人；管理员访问返回 `20002` |
| GET | `/lost-reports/:id` | 订阅详情 | 仅本人；非本人返回 `20003`，不存在返回 `30001` |
| POST | `/lost-reports` | 创建订阅，默认 `ACTIVE` | 登录；`ACTIVE` 条数 < `LOST_REPORT_ACTIVE_LIMIT_PER_USER`；类别与关键词至少一项 |
| PATCH | `/lost-reports/:id` | 编辑订阅条件 | 仅本人；编辑后仍须满足「类别与关键词至少一项」 |
| POST | `/lost-reports/:id/close` | 关闭订阅，置 `CLOSED`（不物理删除） | 仅本人；幂等，已关闭再关闭返回成功 |
| DELETE | `/lost-reports/:id` | 与关闭操作等价，置 `CLOSED`（不物理删除） | 同 `/lost-reports/:id/close` |
| POST | `/lost-reports/:id/reopen` | 重新开启，置 `ACTIVE` | 仅本人；重新开启后有效订阅数不得超过上限，超限返回 `10001` |

订阅字段：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | number | 系统生成 | 订阅 ID |
| `category` | string \| null | 与 `keywords` 至少一项 | 物品类别，取值同现有类别清单（数码产品、证件卡片、生活用品、书籍资料、衣物、其他） |
| `locationCode` | string \| null | 否 | 丢失楼栋编码，取 `shared/locations.json` 的 `code` 或 `OTHER`；为空表示不限地点 |
| `locationName` | string \| null | 服务端回填 | 楼栋中文名，随 `locationCode` 带出 |
| `keywords` | string[] | 与 `category` 至少一项 | 去重后 ≤ `LOST_REPORT_KEYWORD_MAX_COUNT` 个，每个归一化后 ≤ `LOST_REPORT_KEYWORD_MAX_LENGTH` 字；服务端按规则口径切分、归一化与去重 |
| `lostDate` | string \| null | 否 | 丢失日期 `YYYY-MM-DD`，不得晚于提交当天 |
| `status` | string | 系统写入 | `ACTIVE`（有效，参与匹配）/ `CLOSED`（已关闭，不参与匹配） |
| `createdAt` / `updatedAt` | string | 系统写入 | UTC ISO，出参经 `localTime()` 转 `+08:00` |

权限与约束：

1. 未登录访问返回 `20001`；管理员访问学生订阅接口返回 `20002`；操作他人订阅返回 `20003`。
2. 单个学生 `ACTIVE` 订阅上限取 `LOST_REPORT_ACTIVE_LIMIT_PER_USER`（暂定值 5）；超出上限的创建或重新开启返回 `10001`，提示先关闭已有订阅。`CLOSED` 订阅不计入上限。
3. 业务记录不得物理删除（§1）；「删除」一律置 `CLOSED`。关闭不删除已发送的匹配通知与去重记录；重新开启后此前已通知过的（订阅，物品）仍不重发。
4. 创建、编辑、重新开启订阅**不回溯**匹配已上架物品，只对之后审核通过的物品生效。
5. 订阅响应与匹配通知中检索不到 `hiddenFeature` 等隐藏核验字段，也不返回发布者身份信息。

### 3.9 校园地图聚合（LF-071/LF-082/LF-083）

| 方法 | 路径 | 说明 | 校验 |
| --- | --- | --- | --- |
| GET | `/map/items` | 公开只读，按楼栋聚合 `AVAILABLE` 待认领物品，返回楼栋坐标、数量与精简物品列表 | 公开；不登录即可访问 |

楼栋坐标取 [共享字典](../../shared/locations.json)，以校园 SVG 的 `viewBox="0 0 1000 520"` 为准。艺术设计学院和文科实验楼的点位按二期需求 §3.1.2 允许范围微调以便区分，楼栋编码和分区沿用原约定。

查询参数：

| 参数 | 说明 |
| --- | --- |
| `category` | 按类别过滤，口径与大厅一致 |
| `keyword` | 关键词过滤，口径与大厅 `keyword` 一致（契约统一用 `keyword`，不用 `q`） |

响应按楼栋分组：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `code` | string | 楼栋 `code`；兜底组为 `OTHER` |
| `name` | string | 楼栋中文名 |
| `zone` | string \| null | 分区编码，对齐字典 `zone`；`OTHER` 为 `null` |
| `x` / `y` | number \| null | SVG 坐标，对齐字典；`OTHER` 为 `null`，不绘制 Pin |
| `count` | number | 该楼栋当前 `AVAILABLE` 物品数 |
| `items` | object[] | 精简物品列表，字段白名单见下 |

精简物品字段（不超过大厅公开摘要）：`id`、`title`、`category`、`pickupPlace`、`locationCode`、`locationName`、`pickupDate`、`coverImageUrl`、`itemStatus`。

约束：

1. 仅聚合 `item_status = 'AVAILABLE'`；`CLAIMING`、`PENDING_HANDOVER`、`PENDING_AUDIT`、`SENT_BACK`、`RETURNED`、`CLOSED`、`CLOSED_ABNORMAL` 均不计入。地图数量口径是「待认领」，与大厅默认列表中状态为 `AVAILABLE` 且同楼栋的结果一致；`CLAIMING`、`PENDING_HANDOVER` 为大厅可见状态，可在大厅状态筛选中单独查看，不计入地图聚合。
2. 字段白名单之外一律不返回：隐藏核验信息、发布者身份、申请材料、预约时间地点、交接码与交接单号。
3. `locationCode = OTHER` 或为空的待认领物品不绘制 Pin，以「其他地点」汇总入口单独列出数量。
4. 地图为本地 SVG 平面简图，不加载外部地图脚本、瓦片或第三方 Key；断网时地图仍可显示。

## 4. 错误码

| code | 含义 | HTTP |
| --- | --- | --- |
| `0` | 成功 | 200 / 201 |
| `10001` | 参数缺失或格式错误 | 200 |
| `10002` | 当前状态不允许该操作 | 200 |
| `20001` | 未登录或会话失效 | 401 |
| `20002` | 角色无权访问（学生访问后台等） | 403 |
| `20003` | 非资源归属人 | 403 |
| `30001` | 资源不存在 | 404 |
| `30002` | 不能认领自己发布的物品 | 200 |
| `30003` | 已有有效申请，不重复创建 | 200 |
| `30004` | 交接码错误或已过期 | 200 |
| `30005` | 交接码已核销，不重复核销 | 200 |
| `30006` | 存在未决争议或可能已交出，禁止恢复待认领 | 200 |
| `30007` | 已有待回复方案，不能新增第二份 | 200 |
| `30008` | 注册时学号已被占用 | 200 |
| `30009` | 交接码尝试次数用尽，需发布者重新生成 | 200 |
| `50000` | 服务端异常 | 500 |

## 5. 分页、筛选与时间

- 分页参数 `page`（从 1 开始）、`size`（暂定默认 12，上限 50，配置见 `06-copy-and-config.md`）。
- 列表响应：`{ "list": [], "total": 0, "page": 1, "size": 12 }`。
- 大厅筛选支持 `category`、`keyword`、`location`（楼栋 `code`）、`pickupDateFrom/To`，各条件按「与」组合；`location` 口径见 §3.2。
- 时间入参出参一律 ISO 8601 带偏移（`+08:00`），数据库存 UTC；展示层按浏览器本地时区格式化。
- 日期型字段（拾得日期）用 `YYYY-MM-DD`，不参与时区换算。

## 6. 幂等与并发

| 操作 | 要求 |
| --- | --- |
| 提交拾物信息 | 前端按钮提交后禁用；服务端对同一用户短时间重复提交做去重 |
| 提交认领申请 | 数据库唯一索引保证「同一人同一物品仅一条有效申请」 |
| 通过认领申请 | SQLite `BEGIN IMMEDIATE` 写事务内重新检查状态，加部分唯一索引，保证同一物品同时仅选定一人 |
| 核销交接码 | `Idempotency-Key` + 唯一索引，保证不产生第二条交接记录 |
| 驳回/关闭/取消 | 幂等：对已是目标状态的请求返回成功且不重复写操作记录 |

## 7. 前后端联调约定

1. 接口先定字段再写页面；字段变更当天同步 `03-api.md` 并通知对方。
2. 后端未就绪时，前端用 `api/` 层的 mock 返回同一响应体结构，禁止在页面组件里直接写死假数据。
3. 联调以 `docs/conventions/04-status.md` 的枚举为准，前端不做状态字符串拼接映射。
4. 任何「按钮不可点」的地方，后端仍需返回明确错误码，测试按 `tests/cases/` 的 V01～V06 验证双端拦截。
