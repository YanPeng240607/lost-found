# 校园失物招领平台

《Web前端开发技术与UI设计》课程项目，Vue 3 + TypeScript、Express、SQLite。

## 本地演示

安装 Node.js 24 和 npm，在包含本文件的目录运行下列命令。macOS 也可双击 [启动演示.command](启动演示.command)。

```sh
node start-demo.cjs
```

首次需要联网安装依赖。启动脚本构建真实接口版前端，初始化空库并打印访问地址。打开终端给出的地址，默认是 [失物大厅](http://127.0.0.1:3000/)。按 Control + C 停止，重启保留数据。

- 学生登录用 `2023123456`（发布者）或 `2023123457`（认领人），管理员从 `/admin/login` 用 `admin`。演示密码均为 `Lf12345678`。
- 用普通窗口和无痕窗口分别登录两个学生。新建演示库中，从「科学计算器」进入交接，或在两个窗口分别打开 `/handovers/1`。
- [运行说明与六个演示场景](docs/delivery/运行说明.md) · [R3 任务对照表](docs/delivery/R3开发交付清单.md) · [开发回归记录](tests/reports/LF-057-联调与开发回归.md)
- [数据库与 ER 图](docs/database/数据模型与数据字典.md) · [接口约定](docs/conventions/03-api.md) · [权限和状态检查](docs/delivery/服务端权限与状态校验说明.md)

仅做前端练习时可使用 [模拟数据模式](frontend/README.md)。课程联调和验收请使用上述一体化命令，或采用运行说明中的双终端方式。

## 二期 R3 联调

服务启动时将 v1 SQLite 增量升级到 v2。二期后端提供地点筛选、交接前 30 分钟提醒、寻物订阅与规则匹配，以及公开地图聚合接口。用 `npm --prefix backend run test:v2` 在临时库运行自检。接口参数和演示步骤见 [二期 API](docs/conventions/03-api.md#38-二期-r3-联调接口)与[运行说明](docs/delivery/运行说明.md#二期-r3-演示与自检)。

## 目录与分工

| 分工 | 目录 | 放什么 |
| --- | --- | --- |
| 需求 | `docs/requirements/` | 需求规格说明书、用例、页面草图 |
| 公共开发约定 | `docs/conventions/` | 分支、提交说明、命名、接口约定、状态口径 |
| 前端 | `frontend/` | 前端工程，包括学生端和管理员端 |
| 后端 | `backend/` | 后端工程，包括接口、权限校验、状态流转 |
| 数据库 | `docs/database/`、`database/` | 说明文档放 `docs/database/`；建表脚本放 `database/schema/`；演示数据放 `database/seed/` |
| 测试 | `tests/` | 验收用例放 `tests/cases/`，对应 V01～V06；测试记录放 `tests/reports/` |

文档配图和原型截图放在 `docs/assets/`。
