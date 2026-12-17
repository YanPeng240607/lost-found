# LF-030 静态自审清单

> `node scripts/self_review.js` 应对照本表。勾选不代表业务验收通过。

| # | 检查项 | 期望 |
|---|---|---|
| 1 | 目录含 README、00-索引、cases、fixtures、scripts、concurrency、execution、review、runs、fixed-messages | 是 |
| 2 | cases 文件名覆盖 V01～V06 与 NFR | 是 |
| 3 | 索引 AC 数与 acs.json 一致 | 是 |
| 4 | 固定原文两句与 messages.js / 06-copy 一致 | 是 |
| 5 | 账号/密码/路由/API 与运行说明、seed、routes 一致 | 是 |
| 6 | 交接重生成路径为 `POST /handovers/:id/code` | 是 |
| 7 | 核销 body 含 `confirmedReceived: true` 与 Idempotency-Key | 是 |
| 8 | 明确暂定配置不作门槛 | 是 |
| 9 | §8 排除项未写入正向期望 | 是 |
| 10 | execution 提供 LF031～LF038 入口 | 是 |
| 11 | 未伪造 dry-run 通过证据 | 是 |
| 12 | 分支类型为 `test/` 且未在本任务创建 PR | 是 |
