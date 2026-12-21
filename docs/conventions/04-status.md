# 04 状态口径与流转约定

> 本章是前后端联调的唯一状态字典。中文名、英文枚举值、流转方向三者以本表为准，其他文档、代码、测试用例引用状态时不得另起叫法。
> 依据：《规格》§4.4、§4.5、§5.3.2。物品状态与申请状态**分开存储、分开流转**，不得合并成一条状态链。

## 1. 物品状态（`items.item_status`）

| 中文名 | 枚举值 | 含义 | 是否终态 | 大厅可见 |
| --- | --- | --- | --- | --- |
| 待审核 | `PENDING_AUDIT` | 已提交，管理员未通过或退回 | 否 | 否 |
| 已退回 | `SENT_BACK` | 管理员退回，等发布者修改后重新提交 | 否 | 否 |
| 待认领 | `AVAILABLE` | 审核通过，可接受新的认领申请 | 否 | 是 |
| 认领处理中 | `CLAIMING` | 已选定一名认领者，暂停新申请 | 否 | 可展示，但不接受申请 |
| 待交接 | `PENDING_HANDOVER` | 预约已被接受，等待现场核销 | 否 | 可展示，但不接受申请 |
| 已归还 | `RETURNED` | 交接码核销成功，平台核销完成 | 是 | 否（可查历史） |
| 已关闭 | `CLOSED` | 发布者关闭或管理员下架，须有原因 | 是 | 否 |
| 异常关闭 | `CLOSED_ABNORMAL` | 可能已交出且证据不足，管理员保留的处理结果 | 是 | 否 |

## 2. 物品状态流转白名单

只允许下表列出的边；未列出的转换一律在前端禁用按钮、在服务端返回 `10002`。
规格 §4.4 列出 12 条物品流转。下表另列 §9 的取消已生效预约操作，原有终态不再推进。

| 起点 | 终点 | 触发操作 | 操作人 | 附加条件 |
| --- | --- | --- | --- | --- |
| `PENDING_AUDIT` | `AVAILABLE` | 审核通过 | 管理员 | 无 |
| `PENDING_AUDIT` | `SENT_BACK` | 退回 | 管理员 | 必须写 `send_back_reason` |
| `SENT_BACK` | `PENDING_AUDIT` | 修改后重新提交 | 发布者 | 必须已修改内容 |
| `AVAILABLE` | `CLAIMING` | 通过一份认领申请 | 发布者 | 事务内同时置该申请 `SELECTED`、其余有效申请 `SUSPENDED` |
| `CLAIMING` | `PENDING_HANDOVER` | 对方接受预约 | 双方 | 预约状态必须为「已生效」 |
| `PENDING_HANDOVER` | `CLAIMING` | 取消已生效预约 | 当事双方 | 交接单作废，保留选定。若同时取消本次认领，仍须再检查恢复待认领的条件 |
| `PENDING_HANDOVER` | `RETURNED` | 交接码核销成功 | 寻找者 | 码有效、未核销、幂等 |
| `CLAIMING` | `AVAILABLE` | 取消本次认领 | 发布者/寻找者 | **必须** `custody_confirmed = true` 且无未决争议，否则返回 `30006` |
| `AVAILABLE` | `CLOSED` | 发布者关闭或管理员下架 | 发布者/管理员 | 必须写 `close_reason`，并通知相关申请人 |
| `CLAIMING` | `CLOSED` | 发布者关闭或管理员下架 | 发布者/管理员 | 同上 |
| `PENDING_HANDOVER` | `CLOSED` | 发布者关闭或管理员下架 | 发布者/管理员 | 同上；已确认预约与未核销交接单同时作废，所有未结束申请转 `ENDED` |
| `CLAIMING` | `CLOSED_ABNORMAL` | 异常关闭 | 管理员 | 必须写原因；不得判为已归还 |
| `PENDING_HANDOVER` | `CLOSED_ABNORMAL` | 异常关闭 | 管理员 | 必须写原因；不得判为已归还 |

终态 `RETURNED` / `CLOSED` / `CLOSED_ABNORMAL` 不再流转，只允许追加申诉与管理员更正记录。

## 3. 申请状态（`claims.claim_status`）

| 中文名 | 枚举值 | 含义 | 是否终态 | 计入「有效申请」 |
| --- | --- | --- | --- | --- |
| 待核验 | `PENDING_VERIFY` | 已提交，等发布者处理 | 否 | 是 |
| 待补充 | `PENDING_SUPPLEMENT` | 发布者要求补充材料 | 否 | 是 |
| 已选定 | `SELECTED` | 发布者已通过，进入预约环节 | 否 | 是 |
| 暂挂 | `SUSPENDED` | 同物品另一份被通过，暂不处理 | 否 | 是 |
| 已拒绝 | `REJECTED` | 发布者拒绝，须给不泄露隐藏特征的原因 | 否（可复核） | 否 |
| 复核中 | `UNDER_REVIEW` | 已拒绝后申请管理员复核 | 否 | 是 |
| 已完成 | `COMPLETED` | 与物品 `RETURNED` 同时成立 | 是 | 否 |
| 已结束 | `ENDED` | 放弃、取消或物品已关闭，须写 `end_reason` | 是 | 否 |

## 4. 申请状态流转白名单

> 在 §4.5 的 13 条流转之外，关闭发布时按 §5.1.10 结束尚在核验或等待补充的申请，保留结束原因。

| 起点 | 终点 | 触发操作 | 操作人 | 附加条件 |
| --- | --- | --- | --- | --- |
| `PENDING_VERIFY` | `PENDING_SUPPLEMENT` | 要求补充 | 发布者 | 物品仍为 `AVAILABLE` |
| `PENDING_SUPPLEMENT` | `PENDING_VERIFY` | 在原申请内补充材料 | 申请人 | **不新建申请** |
| `PENDING_VERIFY` | `SELECTED` | 通过该申请 | 发布者 | 物品 `AVAILABLE`，事务内改物品与其他申请 |
| `PENDING_VERIFY` | `REJECTED` | 拒绝 | 发布者 | 必须写原因，且原因不得含隐藏核验信息 |
| `PENDING_SUPPLEMENT` | `REJECTED` | 拒绝 | 发布者 | 同上；补充未满足可直接拒绝 |
| `PENDING_VERIFY` | `SUSPENDED` | 同物品另份申请被通过 | 系统 | 不写「冒领」「审核失败」 |
| `PENDING_SUPPLEMENT` | `SUSPENDED` | 同物品另份申请被通过 | 系统 | 同上 |
| `SUSPENDED` | `PENDING_VERIFY` | 取消本次认领后恢复核验 | 系统/发布者 | 必须 `custody_confirmed = true` 且无未决争议 |
| `REJECTED` | `UNDER_REVIEW` | 申请复核 | 申请人 | 不开启「重复申请」通道 |
| `SELECTED` | `COMPLETED` | 交接码核销成功 | 寻找者 | 与物品 `RETURNED` 同事务 |
| `SELECTED` | `ENDED` | 放弃或取消本次认领 | 双方 | 必须写 `end_reason` |
| `SUSPENDED` | `ENDED` | 物品已归还或其他关闭原因 | 系统 | `end_reason` 固定为「物品已归还」或关闭原因 |
| `PENDING_VERIFY` | `ENDED` | 关闭发布 | 系统 | 写入公开的关闭原因 |
| `PENDING_SUPPLEMENT` | `ENDED` | 关闭发布 | 系统 | 写入公开的关闭原因 |
| `REJECTED` | `ENDED` | 复核维持拒绝或物品已结束 | 管理员/系统 | 必须写原因 |

**不存在**的边：`PENDING_SUPPLEMENT → SELECTED`（必须先补充回到待核验再通过）、`PENDING_SUPPLEMENT → COMPLETED`、`UNDER_REVIEW → ENDED`（复核结论未知，不得跨过 `REJECTED`）。

`UNDER_REVIEW` 的复核结论原文未细列，实现只允许两种落地：维持拒绝（`UNDER_REVIEW → REJECTED → ENDED`），或经管理员明确裁定后回到 `PENDING_VERIFY`（属规格外裁定，必须记入 `operation_logs` 并标注依据）。**不得**用复核开通无限次提交。

## 5. 禁止的状态操作（评审红线）

| 禁止 | 原因 |
| --- | --- |
| `PENDING_AUDIT → AVAILABLE` 由发布者触发 | 绕过审核（§5.2.2） |
| `PENDING_HANDOVER → RETURNED` 不经核销（含「到点自动归还」） | §5.1.9、§5.1.10 |
| 任一状态直接 `→ 待认领`，未经保管确认 | §5.3.3 |
| `SUSPENDED → REJECTED`（判定冒领） | 暂挂不是冒领结论（§4.5） |
| 同一物品同时存在 2 条 `SELECTED` | §5.1.7 |
| 新建第 2 条申请替代「补充材料」 | §5.1.5 |
| 用申请状态覆盖物品的保管状态 | §5.3.2 |
| 物理删除 `operation_logs` 或改写历史结论 | §5.2.3 |

## 6. 一致性不变量（后端事务必须保证）

1. 同一物品最多 1 条 `SELECTED`；同一物品同时最多 1 条「待回复」预约方案。
2. 同一 `(item_id, user_id)` 只允许存在 1 条申请记录（唯一索引 `uk_claims_item_user`），补充、复核、放弃都在原记录上完成。
3. 物品 `RETURNED` ⇒ 对应申请 `COMPLETED`，两者同事务写入，且记录双方与完成时间。
4. 物品 `RETURNED` 时，其余 `SUSPENDED` 申请一律转 `ENDED`，`end_reason = 物品已归还`。
5. 物品 `AVAILABLE` 时不存在 `SELECTED` 申请；物品 `CLAIMING` 时必须有且仅有 1 条 `SELECTED`。
6. `custody_confirmed = false` 或存在未决 `reports` 时，禁止任何「恢复待认领 / 恢复其他申请核验」的流转。
7. 状态每变更一次，向 `operation_logs` 追加一条：`from_status`、`to_status`、`operator_id`、`reason`、`created_at`。记录只增不改。
8. 发布者关闭发布（`→ CLOSED`）是同事务四改：物品 `CLOSED` + `close_reason`、所有未结束申请 `ENDED`（`end_reason` 写明关闭原因）、未核销交接单作废、未结束预约作废；不得写 `RETURNED`，也不得把「发布者声明」当成平台归还。
9. 交接单 `disputed_at` 非空 ⇒ 该单冻结：不能开始 / 换码 / 核销，相关预约不能改约 / 取消 / 放弃，发布者也不能自行关闭该发布；物品保持 `PENDING_HANDOVER`。解冻只由管理员裁定，不得在前端自行清除。

## 7. 字段口径

| 字段 | 所在表 | 说明 |
| --- | --- | --- |
| `item_status` | `items` | 只能取 §1 的枚举值 |
| `claim_status` | `claims` | 只能取 §3 的枚举值 |
| `custody_confirmed` | `items` | 是否已确认物品在发布者手中；取消认领、恢复核验的前置条件 |
| `publisher_declared_returned` | `items` | 「线下已归还（发布者声明）」，**不得**与 `RETURNED` 混写 |
| `send_back_reason` | `items` | 管理员退回原因，必填 |
| `close_reason` | `items` | 关闭/下架原因，必填 |
| `reject_reason` | `claims` | 拒绝原因，必填，禁止包含隐藏核验信息 |
| `end_reason` | `claims` | 结束原因，必填 |
| `completed_at` | `claims` | 核销完成时间 |
| `redeemed_at` | `handovers` | 核销时间，成功时写入一次 |
| `disputed_at` | `handovers` | 交接异常进入争议处理的时间；非空即冻结本单，管理员处理后才解冻 |
| `operation_logs`（追加表） | `operation_logs` | `item_id`、`from_status`（创建记录为 `null`）、`to_status`、`operator_id`、`reason`、`created_at`；只允许 `INSERT`，后台只读展示 |

状态中文名只用于展示层，由前端常量模块 `status` 统一映射；后端与数据库只认枚举值。

**管理员动作与记录的关系**（LF-050）：审核通过、退回、下架、异常关闭都改变物品状态，各追加一条 `operation_logs`；处理举报只结案留结论（`handled`、`handleAction`、`handleReason`），**不改变物品状态，因此不写物品状态记录**——冻结与解冻只动 `handovers.disputed_at`，属于交接单上的事实，结论仍在举报单里。

## 8. 预约状态（`appointments.appointment_status`）

预约只描述「这次约定的时间地点」是否有效，它失效**不代表认领结束**，也不直接改物品状态（《规格》§5.1.8 第 5、6 条）。

| 中文名 | 枚举值 | 含义 | 是否终态 | 大厅可见 |
| --- | --- | --- | --- | --- |
| 待回复 | `PENDING_REPLY` | 一方已提出方案，等另一方接受或改约 | 否 | 否 |
| 已生效 | `CONFIRMED` | 对方已接受，物品进入待交接 | 否 | 否 |
| 已失效 | `SUPERSEDED` | 被新的改约方案替换 | 是 | 否 |
| 已超时 | `EXPIRED` | 超过建议回复时限，只失效该方案 | 是 | 否 |
| 已取消 | `CANCELLED` | 任一方取消（含寻找者放弃认领） | 是 | 否 |

时间地点属「仅双方与管理员可见」字段，任何列表与公开详情都不返回（§7.1）。

## 9. 预约状态流转白名单

| 从 | 到 | 触发动作 | 谁能做 | 约束 |
| --- | --- | --- | --- | --- |
| （无） | `PENDING_REPLY` | 发布者提出方案 | 发布者 | 物品为 `CLAIMING` 或到期未交接的 `PENDING_HANDOVER`，已有 `SELECTED` 且无待回复或生效方案 |
| `PENDING_REPLY` | `CONFIRMED` | 接受 | 非提出人的另一方 | 物品仍为 `CLAIMING` / `PENDING_HANDOVER` |
| `PENDING_REPLY` | `SUPERSEDED` | 改约（旧的待回复方案） | 任一方 | 同时只保留 1 条待回复方案 |
| `PENDING_REPLY` | `CANCELLED` | 取消 | 任一方 | 原因必填 |
| `CONFIRMED` | `CANCELLED` | 取消 | 任一方 | 原因必填；物品由 `PENDING_HANDOVER` 退回 `CLAIMING` |
| `CONFIRMED` | `SUPERSEDED` | 新的改约被接受 | 系统 | 原预约被替换，同时作废旧交接单 |
| `PENDING_REPLY` | `EXPIRED` | 超过回复时限或约定时段已结束 | 系统 | 保留选定和已有生效预约 |
| `CONFIRMED` | `EXPIRED` | 到点仍未开始且无争议 | 系统 | 物品**仍停在待交接**，不得当作已归还（§5 红线） |
| `PENDING_REPLY` / `CONFIRMED` | `CANCELLED` | 寻找者放弃本次认领 | 寻找者本人 | 认领转 `ENDED`，物品回 `AVAILABLE`，该物品全部预约作废 |

补充三条口径：

1. **已生效时改约**：新方案先以 `PENDING_REPLY` 挂起，原 `CONFIRMED` 仍然有效；新方案被接受后才替换，未被接受则原方案继续有效。
2. **超时不改变物品或申请状态**。服务启动、每分钟和相关请求时检查到期记录。未回复提案超过 `APPOINTMENT_REPLY_HOURS` 暂定时限或已过结束时间即过期。已确认但尚未开始、无争议的预约到期后可重新提出方案。已开始或已冻结时只发一次核查提醒。
3. **管理员只读**：上表「谁能做」里的「任一方 / 另一方」只指发布者与被选定的寻找者。管理员可以查看预约（含时间地点），但不能提出、接受、改约、取消或代认领人放弃。

## 10. 交接单状态（`handovers`）

交接单没有独立的枚举字段，状态**按事实推导**，避免再维护一套与字段不同步的枚举：

| 中文名 | 判定条件 | 含义 | 是否终态 |
| --- | --- | --- | --- |
| 未开始 | `startedAt` 为空 | 发布者还没点「开始交接」，没有交接码 | 否 |
| 待核销 | `startedAt` 有值且 `redeemedAt` 为空 | 交接码已生成，等寻找者当面输入 | 否 |
| 争议处理中 | `disputedAt` 有值且 `redeemedAt` 为空 | 一方提交了交接异常，本单冻结，等待管理员核查 | 否 |
| 已核销 | `redeemedAt` 有值 | 核销成功，物品 `RETURNED`、申请 `COMPLETED` | 是 |

交接阶段与争议标志按下表处理。

| 从 | 到 | 触发动作 | 谁能做 | 约束 |
| --- | --- | --- | --- | --- |
| （无） | 未开始 | 预约被接受时服务端生成交接单 | 系统 | 物品 `PENDING_HANDOVER`；一物品仅 1 张 |
| 未开始 | 待核销 | 开始交接 / 重新生成交接码 | 发布者 | 物品仍 `PENDING_HANDOVER`；未核销；码 6 位数字，`HANDOVER_CODE_TTL_MINUTES` 内有效 |
| 待核销 | 待核销 | 重新生成交接码 | 发布者 | 旧码立即失效，尝试次数重置为 `HANDOVER_CODE_MAX_ATTEMPTS` |
| 待核销 | 已核销 | 寻找者输入正确交接码并确认领取 | 寻找者本人 | 未过期、未超次数、未核销；同事务改物品与申请 |
| 待核销 | （作废） | 预约取消 / 寻找者放弃认领 / 发布者关闭发布 | 双方 / 发布者 | 未核销的交接单连同交接码一并作废 |
| 未开始 / 待核销 | 争议处理中 | 任一方提交交接异常 | 双方 | 写 `disputed_at`；物品状态不动，不得自动恢复待认领 |

补充口径：

1. **未核销不得标已归还**：`PENDING_HANDOVER → RETURNED` 只能由核销产生，不因超时、取消或页面操作发生（§5 红线）。
2. **核销成功是同事务三改**：物品 `RETURNED`、该申请 `COMPLETED`、其余 `SUSPENDED` 申请转 `ENDED`（`end_reason = 物品已归还`），并记录完成时间。
3. **失败原因必须分开**：码错误/过期 `30004`、已核销 `30005`、次数超限 `30009`；次数用尽只能重新生成，不锁人、不锁单。
4. **管理员只读**：可查看交接状态与约定时间地点，但不能开始交接、重新生成或代寻找者核销。
5. **争议冻结不是归还**：`disputed_at` 只冻结本单，物品保持 `PENDING_HANDOVER`、申请保持 `SELECTED`；「可能已交出且证据不足」时不得自动恢复待认领（§5 红线），处理结果由管理员在 `/admin/reports/:id/handle` 裁定。

## 11. 寻物订阅状态（`lost_reports.status`，LF-071/LF-078）

| 中文名 | 枚举值 | 含义 | 参与匹配 |
| --- | --- | --- | --- |
| 有效 | `ACTIVE` | 新建后的默认状态 | 是 |
| 已关闭 | `CLOSED` | 用户主动关闭，或「删除」操作的结果；记录保留，不物理删除 | 否 |

| 起点 | 终点 | 操作 | 条件 |
| --- | --- | --- | --- |
| （无） | `ACTIVE` | 新建订阅 | 当前用户 `ACTIVE` 订阅数 < `LOST_REPORT_ACTIVE_LIMIT_PER_USER` |
| `ACTIVE` | `ACTIVE` | 编辑订阅 | 仅本人；编辑后仍须满足「类别与关键词至少一项」 |
| `ACTIVE` | `CLOSED` | 关闭或删除 | 仅本人；幂等，已关闭再关闭返回成功 |
| `CLOSED` | `ACTIVE` | 重新开启 | 仅本人；重新开启后有效订阅数不得超过上限 |

关闭订阅不删除已发送的匹配通知与去重记录；重新开启后，此前已通知过的（订阅，物品）仍不重发。订阅只对本人可见，不提供公开的寻物列表。

## 12. 站内通知类型（`notifications.notify_type`，LF-071）

通知类型为英文大写下划线枚举，页面负责翻译为中文。二期在一期既有类型之外新增两类：

| 枚举值 | 中文名 | 触发 | 跳转与内容 |
| --- | --- | --- | --- |
| `MEETING_SOON` | 交接前提醒 | 已生效预约开始前 `APPOINTMENT_PRE_REMIND_MINUTES` 分钟内，双方各一次 | 直达预约/交接详情；含 `+08:00` 时间与地点，只发双方 |
| `MATCH_FOUND` | 匹配到疑似物品 | 订阅与新上架物品打分达标（≥ `MATCH_SCORE_THRESHOLD`） | 直达物品详情；只用公开字段，不含隐藏核验信息与发布者身份 |

其余一期类型（`ITEM_SUBMITTED`、`ITEM_RESUBMITTED`、`ITEM_CLOSED`、`REPLY_EXPIRED`、`MEETING_OVERDUE` 等）口径不变。通知内容与跳转契约见 03-api.md §3.7、§3.8。

