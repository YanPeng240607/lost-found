# 前端工程（LF-020 脚手架 + LF-021 登录 + LF-022 大厅/详情 + LF-024 涂抹 + LF-023 发布/修改）

技术栈：Vue 3 + Vite + TypeScript + axios + vue-router 4。已完成工程骨架、两个登录入口、失物大厅、物品详情、照片涂抹、发布拾物与退回后修改；其余业务页面仍是空壳。

## 发布与退回后修改（LF-023）

| 页面 | 路径 | 状态门槛 |
| --- | --- | --- |
| 发布拾物 | `/publish` | 登录即可；提交后进入 `PENDING_AUDIT` |
| 修改发布 | `/items/:id/edit` | 仅归属人 + `SENT_BACK`，其它状态给出口返回详情 |

- 提交时序（A3 裁定「先建单后传图」）：`POST /items`（不带图）→ 逐张 `POST /items/:id/images` → `PATCH /items/:id` 回填 `images`。
  建单成功但传图失败时保留 `itemId`，按钮变「重试上传」，只补图不重复建单。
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
| 物品详情 | `/items/:id` | 隐藏核验信息只给发布者本人；非公开状态对旁观者按「不存在或已关闭」处理 |

- 处理中/待交接：可展示，卡片与详情都提示「暂停接受新的申请」，且不渲染任何预约时间地点。
- 大厅筛选：关键词、类别、拾得日期区间；分页默认 12 条（`PAGE_SIZE_DEFAULT`）。
- 类别取值是**暂定**（`src/constants/categories.ts`），需求未给固定清单，改清单只改这一处。
- 详情按 `publisherId === 当前会话 id` 判断归属，命中才请求发布者视角；未登录只拿公开视角。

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
| `student` | `12345678` | STUDENT（id 1001） |
| `admin` | `12345678` | ADMIN（id 9001） |

说明：拾物 mock 里 4、5 号物品归属 id 1001，用 `student` 登录即可练习「退回后修改」；隐藏核验字段只有归属人可见。
