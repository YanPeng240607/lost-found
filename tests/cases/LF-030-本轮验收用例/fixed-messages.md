# 固定提示原文（LF-030）

> 仅摘录《规格》§5.3.5 与 `docs/conventions/06-copy-and-config.md` §1 已裁定句。未列出者：**须明确拒绝，无固定原文**，不得编造措辞作为失败理由。

| 键 | 原文（逐字，含标点） | 出现位置 |
|---|---|---|
| `PHOTO_MASK_CONFIRM` | 已检查并涂抹照片中的姓名、学号和电话 | 发布/编辑提交前确认；后端 `photoMaskConfirmed === true` 校验 |
| `CLAIM_RECEIVE_CONFIRM` | 确认表示你已实际收到物品，请勿提前操作。 | 寻找者核销确认前；后端 `confirmedReceived === true` |

实现对照：

- 后端：`backend/src/constants/messages.js`
- 前端：`frontend/src/constants/messages.ts`（须与上表一致）

禁止作为状态/旧规则期望出现：到点自动已归还；把对方沉默当收货；代管点；管理员分级；寻物启事大厅。
