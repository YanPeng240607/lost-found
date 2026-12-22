# 二期演示素材

先按[运行说明](../../delivery/运行说明.md#7二期演示与验收)启动独立演示库。以下截图用真实 API 和虚构种子生成。

| 顺序 | 画面 | 操作与讲解 |
| --- | --- | --- |
| 1 | [地点组合筛选](F1-location-filter.png) | 在大厅同时选综合大楼、生活用品和关键词「保温杯」。展示组合条件、列表结果，以及 URL 保留筛选。 |
| 2 | [交接前提醒](F2-meeting-notification.png) | 用小王进入站内消息。指出开始时间和交接地点，点击科学计算器直达预约。小李也收到一条提醒。 |
| 3 | [寻物提醒管理](F3-lost-reports.png) · [命中通知](F3-match-notification.png) | 用陈同学展示已有提醒和关闭、重开操作。管理员审核 1 号书包后，从站内消息打开匹配物品。 |
| 4 | [桌面地图](F4-campus-map-desktop.png) · [移动地图](F4-campus-map-mobile.png) | 保留第 1 步的筛选并切换到地图。点综合大楼或选楼栋下拉，核对气泡和物品栏均为 1 件，再点进详情。 |

复拍使用 Node.js 24、本机 Chrome 和已构建的真实 API 前端。脚本中的预约时点和审批操作仅写入临时库。

```sh
npm --prefix frontend run build:api
npm --prefix tests/browser ci
npm --prefix tests/browser run test:v2 -- --screenshots
```
