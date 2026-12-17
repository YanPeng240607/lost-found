# LF-030 本轮验收材料（校园失物招领 v1）

任务：**LF-030 需求覆盖、测试数据与 V01～V06 验收用例设计**（R1）。本目录为可执行验收设计，**不是** LF-031～LF-038 的已跑通报告。

**勿宣称 LF-030 业务验收完成**：全量 AC 默认 **待执行**；静态自审通过 ≠ 验收通过。

## 范围

- 《规格》V1.0 验收场景 `V01`～`V06`（§7.1）与非功能 §7.2，展开为可执行用例（角色/会话/fixture/API 意图/页面/断言/SQL/清理）
- 覆盖用例 `U-001`～`U-016`、`A-001`～`A-004` 中落入 V01～V06 / §7.2 的验收点
- 固定提示原文仅摘自《规格》§5.3.5 与 `docs/conventions/06-copy-and-config.md`；无固定原文处写「须明确拒绝，无固定原文」，**不编造**
- 暂定配置（`shared/limits.json` / 06 §3）**不作通过门槛**；状态枚举以 `04-status.md` 为准
- 每条用例标注证据分类：浏览器 UI / 真实后端 / SQLite
- **范围排除（§8）不得当作正向期望**：即时聊天、到点自动归还、代管点、管理员分级、寻物启事、智能匹配、人脸/OCR 自动涂抹

## 被测栈（已对照 `dev` 核实）

| 项 | 值 |
|---|---|
| 启动 | 项目根目录 `node start-demo.cjs`（Node.js 24 + `node:sqlite`） |
| 默认学生端 | `http://127.0.0.1:3000/` |
| 管理员入口 | `http://127.0.0.1:3000/admin/login` |
| 健康检查 | `GET /api/v1/health` → `code=0`, `data.status=up` |
| API 前缀 | `/api/v1` |
| 鉴权 | `Authorization: Bearer <token>`（登录 `POST /auth/login` 返回 `token`；前端真实会话键 `lf.api.session`） |
| 幂等头 | `Idempotency-Key`（核销必带） |
| 数据库 | 默认 `backend/data/lostfound-v1.db`；新库排练用 `LOSTFOUND_DB` |
| 演示密码 | 种子统一 `Lf12345678` |
| 记录 SHA | `LF030_SUT_SHA=`(`git rev-parse HEAD`) |

开发联调可选：`npm --prefix backend run demo` + `npm --prefix frontend run dev:api`（Vite 默认 `:5173`，`/api` 与 `/uploads` 代理到后端）。**验收以 `start-demo.cjs` 一体化构建为准**（`build:api`），不要与 mock 会话 `lf.session` 混用。

## 目录

| 路径 | 用途 |
|---|---|
| [00-索引.md](./00-索引.md) | AC ↔ case_id ↔ 任务 ↔ 证据分类 |
| [cases/](./cases/) | V01～V06 与 §7.2 可执行用例 |
| [fixtures/](./fixtures/) | catalog / env.example / 数据准备 |
| [scripts/](./scripts/) | prepare / reset 指引 / helpers / self_review / verify |
| [concurrency/SEQ.md](./concurrency/SEQ.md) | 争领选定、核销幂等、自我认领、改约互斥等 |
| [execution/LF031.md](./execution/LF031.md) … [LF038.md](./execution/LF038.md) | 后续 R1 执行入口（非完成报告） |
| [review/](./review/) | 自审清单；dry-run/evidence 初始为空 |
| [runs/](./runs/) | 本地密钥与原始输出（gitignore） |
| [fixed-messages.md](./fixed-messages.md) | 已裁定原文摘录 |

## 快速命令

```bash
# 1) 新库启动（推荐每次场景排练）
cd <repo-root>
LOSTFOUND_DB="$(mktemp -d)/lf030.db" PORT=3000 node start-demo.cjs

# 2) 本目录准备
cd tests/cases/LF-030-本轮验收用例
cp fixtures/env.example runs/.env.local   # 编辑 BASE_URL / SUT SHA
set -a; source runs/.env.local; set +a
node scripts/self_review.js
node scripts/prepare_fixtures.js          # 检查健康与种子账号可达
node scripts/verify_api_db.js             # 抽样 API +（可选）SQLite 只读断言
```

开发自测脚本（仓库已有，验收可参考但**不能替代**本目录用例）：`npm --prefix backend test`、`npm --prefix tests/browser test`。

## 状态纪律

- 用例默认 **待执行**
- 未跑不标通过；不编造运行证据
- 已排除能力不得作为期望：即时聊天；到点自动归还/自动收货；代管点；管理员分级；寻物启事；OCR/人脸自动涂抹
- 下游执行记录写入 `tests/reports/`（LF-031～LF-038 完成标准）
