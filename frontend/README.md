# 前端工程（LF-020 脚手架 + LF-021 登录）

技术栈：Vue 3 + Vite + TypeScript + axios + vue-router 4。已完成工程骨架与两个登录入口，其余业务页面仍是空壳。

## 命令

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # vue-tsc 类型检查 + 生产构建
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

守卫行为（`src/utils/auth-route.ts` + `src/router/index.ts`）：

- 未登录访问需登录页 → 学生页去 `/login?redirect=…`，`/admin/**` 去 `/admin/login?redirect=…`
- 已登录学生访问 `/admin/**` → 拦回 `/`，提示「后台管理页面仅管理员可访问」
- 已登录访问任一登录页 → 学生回 `/`，管理员回 `/admin/items`
- `redirect` 只接受站内路径（拒 `//evil.com`、`http://…`、含反斜杠），学生不会被回跳到后台
- 角色与入口不符（如学生在 `/login` 用管理员账号）→ 清会话并提示从另一入口登录

登录失败统一展示后端 `message`（登录接口传 `silent: true`，由表单内联显示，不重复弹提示）；登录页不提供注册入口，注册细则《规格》未裁定。

## mock 开关

1. 全局：`.env.local` 里 `VITE_USE_MOCK=false`（开发环境默认开启）。
2. 按模块：`VITE_MOCK_MODULES=items,auth`，未列出的模块走真实后端。
3. 代码内：`src/api/mock/index.ts` 的 `MODULE_SWITCH` 改 `false`。

mock 返回体与后端完全一致（`{code,message,data,traceId}`），并走 `request.ts` 同一套拆包/报错/登录失效逻辑；切真实接口时 `api/` 层无需改动。

## mock 测试账号

| 账号 | 密码 | 角色 |
| --- | --- | --- |
| `student` | `12345678` | STUDENT |
| `admin` | `12345678` | ADMIN |
