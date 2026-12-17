# 并发与互斥序列（LF-030）

> 未跑不标通过。结果 JSON 建议落 `runs/SEQ-XX-<mode>.json`，并记录 `LF030_SUT_SHA`。

## SEQ-01 双人同时选定（LF035 / V05-AC3 / NFR-AC5）

| 项 | 内容 |
|---|---|
| Fixtures | 物品 3 两份 `PENDING_VERIFY`（小王、陈同学） |
| A/B | 发布者会话并发 `POST /api/v1/claims/{idA}/approve` 与 `.../{idB}/approve` |
| 合法结果 | 恰好 1 条 `SELECTED`；另一请求失败（`10002` 或唯一约束）；物品不会出现两名选定者 |
| SQL | `SELECT status, COUNT(*) FROM claims WHERE item_id=3 GROUP BY status` |

## SEQ-02 核销幂等重放（LF032/LF036 / V02-AC5 / V06-AC1）

| 项 | 内容 |
|---|---|
| Fixtures | 交接单可核销（新约或排练库） |
| 模式 | 同一 `Idempotency-Key` + 同一 `{handoverId,code,confirmedReceived:true}` 连续两次 `POST /handovers/redeem` |
| 合法结果 | 两次业务结果一致；物品仅一次 `RETURNED`；无第二条完成记录 |
| 变体 | 成功后换 key 再核销 → `30005` |

## SEQ-03 第二份待回复预约（LF033 / V03-AC1）

| 项 | 内容 |
|---|---|
| Fixtures | 已有 `PENDING_REPLY` |
| A/B | 并发或顺序再次 `POST /items/:id/appointments` |
| 合法结果 | 后到 `30007`；仍仅一份待回复 |

## SEQ-04 自我认领与越权核销（LF035/LF037）

| 项 | 内容 |
|---|---|
| A | 发布者 `POST /items/:id/claims` → `30002` |
| B | 非选定寻找者 `POST /handovers/redeem` → `20003`/`10002` |
| C | 管理员 `POST /handovers/:id/start` → 拒绝 |

## 记录模板

```json
{
  "seq": "SEQ-01",
  "sutSha": "",
  "baseUrl": "",
  "startedAt": "",
  "result": "待执行",
  "notes": ""
}
```
