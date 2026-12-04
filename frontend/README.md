# 前端工程（LF-020 脚手架）

技术栈：Vue 3 + Vite + TypeScript + axios + vue-router 4。当前只有工程骨架与空页面，**不含任何业务逻辑**。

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
