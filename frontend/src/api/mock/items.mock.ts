/**
 * 大厅 / 物品接口的 mock
 *
 * 口径（docs/conventions/03-api.md §3.2 + 04-status.md §1）：
 * 1. 列表只返回公开字段，且只含「大厅可见」状态（AVAILABLE / CLAIMING / PENDING_HANDOVER）；
 * 2. 详情按归属裁剪：隐藏核验信息、退回原因、关闭原因只给发布者与管理员；
 *    非可见状态对旁观者一律按 30001 处理，避免用 id 猜状态；
 * 3. 失败也用统一响应体，`message` 是可读原因，由 request.ts 展示。
 *
 * mock 是「后端行为的模拟」，不是假数据兜底：切真实后端时把 mock/index.ts 的
 * MODULE_SWITCH.items 置 false（或 VITE_USE_MOCK=false），api/ 与页面零改动。
 */
import type {
  ApiResponse,
  Claim,
  CloseItemPayload,
  ItemDetail,
  ItemSummary,
  MapLocationGroup,
  MyItemSummary,
  PageResult,
} from '@/api/types'
import { ClaimStatus, ITEM_STATUS_VISIBLE_IN_HALL, ItemStatus } from '@/constants/status'
import { ErrorCode } from '@/constants/error-code'
import { CLOSE_NOTE_MAX, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX } from '@/constants/config'
import { getLocationByCode, OTHER_LOCATION_CODE, resolveLocationCode } from '@/constants/locations'
import {
  ITEM_CLOSE_REASON_LABEL,
  ITEM_CLOSE_REASON_OPTIONS,
  ItemCloseReason,
  UserRole,
} from '@/constants/enums'
import { MESSAGES } from '@/constants/messages'
import { getSession } from '@/utils/session'
import { appendOperationLog } from './admin.data'
import { voidAppointmentsByItem } from './appointments.data'
import { claims, findEffectiveClaim, persistClaims } from './claims.data'
import { findHandoverByItem, voidHandoverByItem } from './handovers.data'
import { hasOpenReportOfItem } from './reports.data'
import { fail, ok, type MockRoute } from './index'

/** 种子数据：公共字段 + 归属人；其余字段由默认值补齐 */
type SeedItem = ItemSummary & {
  publisherId: number
  hiddenFeature?: string
  sendBackReason?: string | null
  closeReason?: string | null
}

const seeds: SeedItem[] = [
  {
    id: 1,
    title: '第二教学楼捡到深灰折叠雨伞',
    category: '生活用品',
    pickupPlace: '第二教学楼门厅伞架',
    pickupDate: '2026-12-19',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-01.jpg',
    description: '黑色折叠伞，收在花箱边，伞面有少量水渍，伞骨完好。',
    createdAt: '2026-12-19T09:20:00+08:00',
    publisherId: 1002,
    hiddenFeature: '伞柄内侧贴有一张快递标签',
  },
  {
    id: 2,
    title: '图书馆捡到佳能单反相机',
    category: '数码产品',
    pickupPlace: '图书馆三楼自习区',
    pickupDate: '2026-12-18',
    itemStatus: ItemStatus.CLAIMING,
    coverImageUrl: '/uploads/items/normalized/item-02.jpg',
    description: '黑色单反机身，带镜头和肩带，机身有使用痕迹。',
    createdAt: '2026-12-18T15:40:00+08:00',
    publisherId: 1003,
    hiddenFeature: '机身底部刻有姓名字母',
  },
  {
    id: 3,
    title: '综合楼捡到棕色帆布托特包',
    category: '生活用品',
    pickupPlace: '综合楼一楼长椅',
    pickupDate: '2026-12-18',
    itemStatus: ItemStatus.PENDING_HANDOVER,
    coverImageUrl: '/uploads/items/normalized/item-03.jpg',
    description: '帆布托特包，正面有向日葵刺绣，包内放着一本笔记。',
    createdAt: '2026-12-18T11:05:00+08:00',
    publisherId: 1003,
    hiddenFeature: '包内笔记本写有姓名班级',
  },
  {
    id: 4,
    title: '宿舍楼下捡到两把钥匙串',
    category: '其他',
    pickupPlace: '7 号宿舍楼下车棚',
    pickupDate: '2026-12-17',
    itemStatus: ItemStatus.SENT_BACK,
    coverImageUrl: '/uploads/items/normalized/item-04.jpg',
    description: '两把钥匙串在一起，带红色布艺挂件，挂扣有磨损。',
    createdAt: '2026-12-17T19:30:00+08:00',
    publisherId: 1004,
    hiddenFeature: '钥匙扣背面刻有门牌号',
    sendBackReason: '请补充大致拾得位置，并检查姓名是否已遮挡',
  },
  {
    id: 5,
    title: '三教捡到一摞教材',
    category: '书籍资料',
    pickupPlace: '第三教学楼 204 教室',
    pickupDate: '2026-12-17',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-05.jpg',
    description: '旧书用细绳捆扎，书边有彩色标签，页角轻微卷起。',
    createdAt: '2026-12-17T16:12:00+08:00',
    publisherId: 1001,
    hiddenFeature: '封面扉页写着姓名首字母',
  },
  {
    id: 6,
    title: '东操场捡到黄色拉杆行李箱',
    category: '生活用品',
    pickupPlace: '东操场看台旁',
    pickupDate: '2026-12-16',
    itemStatus: ItemStatus.CLAIMING,
    coverImageUrl: '/uploads/items/normalized/item-06.jpg',
    description: '亮黄色 20 寸拉杆箱，侧边挂有碎花小包，轮子完好。',
    createdAt: '2026-12-16T14:45:00+08:00',
    publisherId: 1003,
    hiddenFeature: '箱内贴有姓名贴纸',
  },
  {
    id: 7,
    title: '活动中心捡到薄荷绿拉杆箱',
    category: '生活用品',
    pickupPlace: '大学生活动中心门口',
    pickupDate: '2026-12-16',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-07.jpg',
    description: '浅薄荷绿拉杆箱，伸缩拉杆顺畅，箱体有一处轻微蹭痕。',
    createdAt: '2026-12-16T10:28:00+08:00',
    publisherId: 1005,
    hiddenFeature: '箱子把手内侧贴有号码贴',
  },
  {
    id: 8,
    title: '图书馆南门捡到碎花长柄伞',
    category: '生活用品',
    pickupPlace: '图书馆南门雨棚下',
    pickupDate: '2026-12-15',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-08.jpg',
    description: '彩色碎花长柄伞，撑开后有圆形纹样，伞骨完好。',
    createdAt: '2026-12-15T17:50:00+08:00',
    publisherId: 1002,
    hiddenFeature: '伞套内侧绣有姓氏',
  },
  {
    id: 9,
    title: '图书馆捡到一摞旧书',
    category: '书籍资料',
    pickupPlace: '图书馆二楼自习桌',
    pickupDate: '2026-12-15',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-09.jpg',
    description: '四本旧书叠放，封面偏深，玻璃桌面留有书影。',
    createdAt: '2026-12-15T13:20:00+08:00',
    publisherId: 1004,
    hiddenFeature: '其中一本扉页夹着便签',
  },
  {
    id: 10,
    title: '综合楼自习室捡到保温杯',
    category: '生活用品',
    pickupPlace: '综合楼自习室靠窗座位',
    pickupDate: '2026-12-14',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-10.jpg',
    description: '银色保温杯配小杯盖，杯身无明显划痕，约 500ml。',
    createdAt: '2026-12-14T16:05:00+08:00',
    publisherId: 1001,
    hiddenFeature: '杯底贴有宿舍号',
  },
  {
    id: 11,
    title: '北门车棚捡到单把钥匙',
    category: '其他',
    pickupPlace: '北门自行车棚车篮',
    pickupDate: '2026-12-14',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-11.jpg',
    description: '一把黄铜色钥匙，串着圆珠链，钥匙柄有磨痕。',
    createdAt: '2026-12-14T09:40:00+08:00',
    publisherId: 1005,
    hiddenFeature: '钥匙柄刻有宿舍门牌',
  },
  {
    id: 12,
    title: '二食堂门口捡到拼色折叠伞',
    category: '生活用品',
    pickupPlace: '第二食堂门口绿植旁',
    pickupDate: '2026-12-13',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-12.jpg',
    description: '黄、红、白拼色折叠伞，收在灌木丛边，伞面干燥。',
    createdAt: '2026-12-13T18:15:00+08:00',
    publisherId: 1003,
    hiddenFeature: '伞柄缠有一根深色绳',
  },
  {
    id: 13,
    title: '图书馆捡到教材与画册',
    category: '书籍资料',
    pickupPlace: '图书馆三楼书架旁',
    pickupDate: '2026-12-13',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-13.jpg',
    description: '书架上散放的教材和画册，封面有涂鸦标签。',
    createdAt: '2026-12-13T15:33:00+08:00',
    publisherId: 1002,
    hiddenFeature: '书脊处写有姓名缩写',
  },
  {
    id: 14,
    title: '体育馆捡到浅绿双肩小包',
    category: '生活用品',
    pickupPlace: '体育馆入口长椅',
    pickupDate: '2026-12-12',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-14.jpg',
    description: '浅薄荷绿小型双肩包，肩带可调节，拉链顺滑。',
    createdAt: '2026-12-12T14:20:00+08:00',
    publisherId: 1004,
    hiddenFeature: '包内夹层有一张超市小票',
  },
  {
    id: 15,
    title: '体育馆捡到米色西装外套',
    category: '衣物',
    pickupPlace: '体育馆更衣室挂钩',
    pickupDate: '2026-12-12',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-15.jpg',
    description: '米色平驳领外套，挂在衣架上，袖口干净无污渍。',
    createdAt: '2026-12-12T11:08:00+08:00',
    publisherId: 1001,
    hiddenFeature: '内衬领口缝有姓名布标',
  },
  {
    id: 16,
    title: '一教捡到黑色单反相机',
    category: '数码产品',
    pickupPlace: '第一教学楼大厅',
    pickupDate: '2026-12-11',
    itemStatus: ItemStatus.PENDING_AUDIT,
    coverImageUrl: '/uploads/items/normalized/item-16.jpg',
    description: '黑色单反机身，放在红色桌面上，镜头已盖好。',
    createdAt: '2026-12-11T17:42:00+08:00',
    publisherId: 1005,
    hiddenFeature: '机身底部刻有姓名字母',
  },
  {
    id: 17,
    title: '西操场捡到深蓝胸包',
    category: '生活用品',
    pickupPlace: '西操场跑道边',
    pickupDate: '2026-12-11',
    itemStatus: ItemStatus.CLAIMING,
    coverImageUrl: '/uploads/items/normalized/item-17.jpg',
    description: '深蓝色斜挎胸包，侧面有品牌织标，肩带可调节。',
    createdAt: '2026-12-11T15:26:00+08:00',
    publisherId: 1002,
    hiddenFeature: '包内口袋有一张学生卡',
  },
  {
    id: 18,
    title: '综合楼捡到黑色保温杯',
    category: '生活用品',
    pickupPlace: '综合楼走廊石墙旁',
    pickupDate: '2026-12-10',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-18.jpg',
    description: '黑色随行杯，杯身印有手写体字样，杯盖为旋盖。',
    createdAt: '2026-12-10T16:55:00+08:00',
    publisherId: 1003,
    hiddenFeature: '杯底贴有姓名贴纸',
  },
  {
    id: 19,
    title: '一食堂捡到浅绿色手提包',
    category: '生活用品',
    pickupPlace: '一食堂二楼取餐处',
    pickupDate: '2026-12-10',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-19.jpg',
    description: '浅绿色手提包，玳瑁色手柄，挂有流苏和蝴蝶挂饰。',
    createdAt: '2026-12-10T12:30:00+08:00',
    publisherId: 1004,
    hiddenFeature: '包内有一张购书小票',
  },
  {
    id: 20,
    title: '教学楼捡到黄色折叠雨伞',
    category: '生活用品',
    pickupPlace: '教学楼走廊墙角',
    pickupDate: '2026-12-09',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-20.jpg',
    description: '亮黄色折叠伞，斜靠在墙角，伞尖朝向地面。',
    createdAt: '2026-12-09T18:02:00+08:00',
    publisherId: 1001,
    hiddenFeature: '伞套内侧写有手机号后四位',
  },
  {
    id: 21,
    title: '宿舍楼下捡到玫粉双肩包',
    category: '生活用品',
    pickupPlace: '宿舍楼下快递柜旁',
    pickupDate: '2026-12-09',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-21.jpg',
    description: '玫粉色双肩包，方形前袋，拉链头为黑色。',
    createdAt: '2026-12-09T14:18:00+08:00',
    publisherId: 1005,
    hiddenFeature: '包内夹层有校园卡',
  },
  {
    id: 22,
    title: '图书馆捡到透明玻璃茶杯',
    category: '生活用品',
    pickupPlace: '图书馆一楼休息区',
    pickupDate: '2026-12-08',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-22.jpg',
    description: '雕花透明玻璃杯，配玻璃碟，杯身有竖向纹路。',
    createdAt: '2026-12-08T15:44:00+08:00',
    publisherId: 1002,
    hiddenFeature: '杯底刻有姓名缩写',
  },
  {
    id: 23,
    title: '计算中心捡到白色手机',
    category: '数码产品',
    pickupPlace: '计算中心 A 区机位',
    pickupDate: '2026-12-08',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-23.jpg',
    description: '白色直板手机，背面三摄，边框完好，已锁屏。',
    createdAt: '2026-12-08T10:25:00+08:00',
    publisherId: 1003,
    hiddenFeature: '手机备忘录有姓名备注',
  },
  {
    id: 24,
    title: '信息楼机房捡到墨绿色手机',
    category: '数码产品',
    pickupPlace: '信息楼机房',
    pickupDate: '2026-12-07',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-24.jpg',
    description: '墨绿色直板手机，单摄镜头，背面有轻微手印。',
    createdAt: '2026-12-07T16:37:00+08:00',
    publisherId: 1004,
    hiddenFeature: '手机壳内侧写有学号',
  },
  {
    id: 25,
    title: '图书馆捡到白绳钥匙串',
    category: '其他',
    pickupPlace: '图书馆三楼阅览桌',
    pickupDate: '2026-12-07',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/normalized/item-25.jpg',
    description: '两把钥匙系在白色编织绳上，绳结整齐，挂扣银色。',
    createdAt: '2026-12-07T11:12:00+08:00',
    publisherId: 1001,
    hiddenFeature: '其中一把钥匙对应宿舍门',
  },
  {
    id: 26,
    title: '东操场捡到篮球',
    category: '其他',
    pickupPlace: '东操场篮球场',
    pickupDate: '2026-11-24',
    itemStatus: ItemStatus.RETURNED,
    coverImageUrl: null,
    description: '标准 7 号球，已交接给失主，发布关闭。',
    createdAt: '2026-11-25T10:20:00+08:00',
    publisherId: 1003,
    hiddenFeature: '球身用马克笔写了班级简称',
  },
  {
    id: 27,
    title: '一食堂捡到校园卡（已关闭）',
    category: '证件卡片',
    pickupPlace: '第一食堂一楼收银台',
    pickupDate: '2026-11-18',
    itemStatus: ItemStatus.CLOSED,
    coverImageUrl: null,
    description: '发布者已与失主当面确认并关闭发布。',
    createdAt: '2026-11-18T12:00:00+08:00',
    publisherId: 1002,
    closeReason: '已由失主当场认领，发布者关闭',
  },
  {
    id: 28,
    title: '东操场捡到蓝牙音箱（争议关闭）',
    category: '数码产品',
    pickupPlace: '东操场看台后排',
    pickupDate: '2026-11-15',
    itemStatus: ItemStatus.CLOSED_ABNORMAL,
    coverImageUrl: null,
    description: '双方就交接是否完成存在争议，证据不足，保留申诉入口。',
    createdAt: '2026-11-15T18:50:00+08:00',
    publisherId: 1004,
    closeReason: '证据不足，双方说法不一致',
  },
]

/** 补齐未在种子里写的字段，避免每处重复；旧文本地点按名称/别名反查楼栋编码 */
const items: ItemDetail[] = seeds.map((seed) => {
  const locationCode = seed.locationCode ?? resolveLocationCode(seed.pickupPlace)
  const locationName = locationCode ? (getLocationByCode(locationCode)?.name ?? null) : null
  return {
    custodyConfirmed: true,
    publisherDeclaredReturned: false,
    sendBackReason: null,
    closeReason: null,
    images: seed.coverImageUrl ? [seed.coverImageUrl] : [],
    ...seed,
    locationCode,
    locationName,
  }
})

/**
 * 物品状态覆盖层：种子太长，不整体落盘，只把接口改过的状态记下来。
 *
 * 为什么需要：认领通过会把物品推到 CLAIMING，若只改内存，刷新后物品回到 AVAILABLE，
 * 而申请仍是「已选定 / 暂挂」，两边对不上；真实后端不会出现这种状态。
 * key 带版本号，结构变化时旧覆盖自然失效。
 */
const STATUS_STORAGE_KEY = 'lf.mock.item-status.v1'
const statusOverrides: Record<string, ItemStatus> = loadStatusOverrides()

function loadStatusOverrides(): Record<string, ItemStatus> {
  try {
    const raw = window.localStorage.getItem(STATUS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (typeof parsed !== 'object' || parsed === null) return {}
    const result: Record<string, ItemStatus> = {}
    for (const [id, status] of Object.entries(parsed)) {
      if (typeof status === 'string') result[id] = status as ItemStatus
    }
    return result
  } catch {
    return {}
  }
}

function persistStatusOverrides(): void {
  try {
    window.localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(statusOverrides))
  } catch {
    // 配额满或被禁用：只影响刷新后能否复原，不影响当次会话
  }
}

/**
 * 关闭信息覆盖层：LF-029 的关闭原因与「线下已归还（发布者声明）」标记。
 * 种子只落状态覆盖会丢这两项，刷新后详情页的关闭原因就会消失，所以单独记一份。
 */
interface CloseOverride {
  closeReason: string
  publisherDeclaredReturned: boolean
}

const CLOSE_STORAGE_KEY = 'lf.mock.item-close.v1'

function loadCloseOverrides(): Record<string, CloseOverride> {
  try {
    const raw = window.localStorage.getItem(CLOSE_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (typeof parsed !== 'object' || parsed === null) return {}
    const result: Record<string, CloseOverride> = {}
    for (const [id, value] of Object.entries(parsed)) {
      if (typeof value !== 'object' || value === null) continue
      const record = value as Partial<CloseOverride>
      if (typeof record.closeReason === 'string' && typeof record.publisherDeclaredReturned === 'boolean') {
        result[id] = {
          closeReason: record.closeReason,
          publisherDeclaredReturned: record.publisherDeclaredReturned,
        }
      }
    }
    return result
  } catch {
    return {}
  }
}

const closeOverrides: Record<string, CloseOverride> = loadCloseOverrides()

function persistCloseOverrides(): void {
  try {
    window.localStorage.setItem(CLOSE_STORAGE_KEY, JSON.stringify(closeOverrides))
  } catch {
    // 同状态覆盖：写不进去只影响刷新后能否复原
  }
}

for (const item of items) {
  const override = statusOverrides[String(item.id)]
  if (override) item.itemStatus = override
  const closed = closeOverrides[String(item.id)]
  if (closed) {
    item.closeReason = closed.closeReason
    item.publisherDeclaredReturned = closed.publisherDeclaredReturned
  }
}

/** 列表卡片只带公开字段，避免把隐藏核验信息带到大厅 */
function toSummary(item: ItemDetail): ItemSummary {
  const {
    id,
    title,
    category,
    pickupPlace,
    locationCode,
    locationName,
    pickupDate,
    itemStatus,
    coverImageUrl,
    description,
    createdAt,
  } = item
  return {
    id,
    title,
    category,
    pickupPlace,
    locationCode,
    locationName,
    pickupDate,
    itemStatus,
    coverImageUrl,
    description,
    createdAt,
  }
}

/** 我的发布行：在摘要基础上补本人可见的退回原因与交接单入口 */
function toMySummary(item: ItemDetail): MyItemSummary {
  return {
    ...toSummary(item),
    sendBackReason: item.itemStatus === ItemStatus.SENT_BACK ? (item.sendBackReason ?? null) : null,
    handoverId:
      item.itemStatus === ItemStatus.PENDING_HANDOVER ? (findHandoverByItem(item.id)?.id ?? null) : null,
  }
}

/**
 * 供 claims.mock 复用：认领申请要按 itemId 校验物品状态与发布者，还要带标题给列表。
 * 不导出整个数组，避免别的模块直接改状态绕过接口。
 */
export function findMockItem(id: number): ItemDetail | undefined {
  return items.find((item) => item.id === id)
}

/**
 * 供 admin.mock 做后台列表与创建记录回填：只读副本。
 * 返回副本而不是数组本身，后台拿到后即使原地改字段也影响不到 mock 数据。
 */
export function listMockItems(): ItemDetail[] {
  return items.map((item) => ({ ...item }))
}

/**
 * 供 claims.mock 在「通过申请」时把物品推进到 CLAIMING（03-api.md §3.3 同事务要求）。
 * 只开这一个写口，其余字段仍由 items 自己的接口负责。
 */
export function setMockItemStatus(id: number, status: ItemStatus): ItemDetail | undefined {
  const item = findMockItem(id)
  if (!item) return undefined
  item.itemStatus = status
  statusOverrides[String(id)] = status
  persistStatusOverrides()
  return item
}

/**
 * 关闭类终态的落盘口：状态 + 关闭原因 + 发布者声明标志。
 *
 * 前台「关闭发布」与后台「下架 / 异常关闭」共用这一个写口，避免三处各写一遍覆盖逻辑，
 * 也避免哪一天有人给下架顺手写上 `publisherDeclaredReturned: true`。
 * 只接受 CLOSED / CLOSED_ABNORMAL——`RETURNED` 只能由交接码核销产生（04-status §5 红线）。
 *
 * 调用方负责收尾申请、交接单与预约；这里只管物品自身字段。
 */
export function applyItemClosure(
  id: number,
  status: ItemStatus,
  closeReason: string,
  publisherDeclaredReturned: boolean,
): ItemDetail | undefined {
  if (status !== ItemStatus.CLOSED && status !== ItemStatus.CLOSED_ABNORMAL) return undefined
  const item = setMockItemStatus(id, status)
  if (!item) return undefined
  item.closeReason = closeReason
  item.publisherDeclaredReturned = publisherDeclaredReturned
  closeOverrides[String(id)] = { closeReason, publisherDeclaredReturned }
  persistCloseOverrides()
  return item
}

function readString(value: string | undefined): string {
  return (value ?? '').trim()
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function isHallVisible(status: ItemStatus): boolean {
  return ITEM_STATUS_VISIBLE_IN_HALL.includes(status)
}

/** 大厅可见且命中筛选条件的明细（列表与地图聚合共用同一套筛选口径） */
function visibleFiltered(ctx: { query: Record<string, string> }): ItemDetail[] {
  const category = readString(ctx.query.category)
  const keyword = readString(ctx.query.keyword)
  const location = readString(ctx.query.location)
  const itemStatus = readString(ctx.query.itemStatus)
  const pickupDateFrom = readString(ctx.query.pickupDateFrom)
  const pickupDateTo = readString(ctx.query.pickupDateTo)

  return items
    .filter((item) => isHallVisible(item.itemStatus))
    .filter((item) => {
      if (category && item.category !== category) return false
      if (keyword && !`${item.title}${item.description}`.includes(keyword)) return false
      if (location) {
        if (location === OTHER_LOCATION_CODE) {
          // 选「其他」：只落未归入任何预置楼栋的物品；已归入具体楼栋的不出现
          if (item.locationCode && item.locationCode !== OTHER_LOCATION_CODE) return false
        } else if (item.locationCode !== location) {
          return false
        }
      }
      if (itemStatus && item.itemStatus !== itemStatus) return false
      if (pickupDateFrom && item.pickupDate < pickupDateFrom) return false
      if (pickupDateTo && item.pickupDate > pickupDateTo) return false
      return true
    })
    .sort((a, b) => (a.pickupDate === b.pickupDate ? b.id - a.id : b.pickupDate.localeCompare(a.pickupDate)))
}

function listItems(ctx: { query: Record<string, string> }) {
  const filtered = visibleFiltered(ctx)

  const page = parsePositiveInt(ctx.query.page, 1)
  const size = Math.min(parsePositiveInt(ctx.query.size, PAGE_SIZE_DEFAULT), PAGE_SIZE_MAX)
  const start = (page - 1) * size

  const result: PageResult<ItemSummary> = {
    list: filtered.slice(start, start + size).map(toSummary),
    total: filtered.length,
    page,
    size,
  }
  return ok(result)
}

/** 地图聚合：按楼栋分组返回物品与数量，坐标来自楼栋字典（对齐后端 GET /map/items） */
function listMapItems(ctx: { query: Record<string, string> }) {
  const byCode = new Map<string, MapLocationGroup>()
  const otherItems: ItemSummary[] = []

  for (const detail of visibleFiltered(ctx)) {
    const summary = toSummary(detail)
    const code = summary.locationCode
    const loc = code ? getLocationByCode(code) : undefined
    if (!code || code === OTHER_LOCATION_CODE || !loc) {
      otherItems.push(summary)
      continue
    }
    let group = byCode.get(code)
    if (!group) {
      group = { code: loc.code, name: loc.name, zone: loc.zone, x: loc.x, y: loc.y, count: 0, items: [] }
      byCode.set(code, group)
    }
    group.items.push(summary)
    group.count += 1
  }

  const other = otherItems.length
    ? { code: OTHER_LOCATION_CODE, name: '其他', zone: null, x: null, y: null, count: otherItems.length, items: otherItems }
    : null

  return ok({ locations: [...byCode.values()], other })
}

/**
 * 我的发布（03-api §3.2 `GET /items/mine`）。
 *
 * 与大厅的区别：含待审核、已退回、已关闭等不进大厅的状态，且只给本人看。
 * 退回原因只在 SENT_BACK 时给——状态推进后再返回旧原因会让人以为还能改稿。
 * 管理员不走这里：后台列表有自己的接口与字段口径，避免两处各说一套。
 */
function listMyItems(ctx: { query: Record<string, string> }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, MESSAGES.SESSION_EXPIRED)
  if (viewer.role === UserRole.ADMIN) {
    return fail(ErrorCode.FORBIDDEN, MESSAGES.MY_ITEMS_ADMIN_FORBIDDEN)
  }

  const wanted = readString(ctx.query.itemStatus)
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)

  const filtered = items
    .filter((item) => item.publisherId === viewer.id)
    .filter((item) => wanted.length === 0 || wanted.includes(item.itemStatus))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)

  const page = parsePositiveInt(ctx.query.page, 1)
  const size = Math.min(parsePositiveInt(ctx.query.size, PAGE_SIZE_DEFAULT), PAGE_SIZE_MAX)
  const start = (page - 1) * size

  const result: PageResult<MyItemSummary> = {
    list: filtered.slice(start, start + size).map(toMySummary),
    total: filtered.length,
    page,
    size,
  }
  return ok(result)
}

/**
 * 旁观者可见的字段：去掉隐藏核验信息与处理原因。
 * `publisherDeclaredReturned` 特意保留——它是「线下已归还（发布者声明）」与
 * 「平台核销完成」的区分依据，当事人（含被选定过的认领人）需要看到，不是隐藏核验信息。
 */
function toPublicDetail(item: ItemDetail): ItemDetail {
  const detail: ItemDetail = { ...item }
  delete detail.hiddenFeature
  delete detail.sendBackReason
  delete detail.closeReason
  delete detail.myClaim
  return detail
}

/**
 * 该人在这件物品上被选定过的申请（已选定 / 已完成）。
 *
 * 用途有二：① 物品归还或关闭后，原认领人仍是当事人，允许继续打开详情回看结果；
 * ② 此时「有效申请」集合里已没有他的记录（COMPLETED / ENDED 是终态），
 * 详情页的「查看我的申请」入口要靠这条兜底，否则归还后按钮就消失了。
 */
function findSettledClaim(itemId: number, applicantId: number | undefined): Claim | undefined {
  if (typeof applicantId !== 'number') return undefined
  return claims.find(
    (claim) =>
      claim.itemId === itemId &&
      claim.applicantId === applicantId &&
      (claim.claimStatus === ClaimStatus.SELECTED || claim.claimStatus === ClaimStatus.COMPLETED),
  )
}

/** 待交接的物品才有交接单入口；其他状态一律不给，避免页面出现死链 */
function handoverIdOf(item: ItemDetail): number | null {
  if (item.itemStatus !== ItemStatus.PENDING_HANDOVER) return null
  return findHandoverByItem(item.id)?.id ?? null
}

/**
 * 交接单是否已进入争议处理（03-api §3.5 `disputedAt`）。
 * 预约页靠这个字段锁住改约/取消，交接页直接读交接单上的 `disputedAt`；
 * 两者同源，不会一个页面说冻结、另一个页面还给按钮。
 */
function handoverDisputedOf(item: ItemDetail): boolean {
  return Boolean(findHandoverByItem(item.id)?.disputedAt)
}

function getItemDetail(ctx: { params: Record<string, string> }) {
  const id = Number.parseInt(ctx.params.id ?? '', 10)
  const item = items.find((candidate) => candidate.id === id)
  if (!item) {
    return fail(ErrorCode.NOT_FOUND, '该物品不存在或已被发布者关闭')
  }

  const viewer = getSession()?.user
  const isOwner = viewer?.id === item.publisherId
  const isAdmin = viewer?.role === UserRole.ADMIN

  // 非公开状态（已归还 / 已关闭）对旁观者连存在性都不该确认：按 30001 处理。
  // 例外：该物品上被选定过的认领人仍是当事人，归还后要能打开详情回看（《规格》§5.1.9）。
  if (!isHallVisible(item.itemStatus) && !isOwner && !isAdmin && !findSettledClaim(item.id, viewer?.id)) {
    return fail(ErrorCode.NOT_FOUND, '该物品不存在或已被发布者关闭')
  }

  if (isOwner || isAdmin) {
    return ok({
      ...item,
      handoverId: handoverIdOf(item),
      handoverDisputed: handoverDisputedOf(item),
    })
  }

  const publicDetail = toPublicDetail(item)
  // 只有登录人自己的申请才回带：详情页据此显示「已申请」而不是再给一次申请入口
  if (viewer) {
    const mine = findEffectiveClaim(item.id, viewer.id) ?? findSettledClaim(item.id, viewer.id)
    publicDetail.myClaim = mine ? { id: mine.id, claimStatus: mine.claimStatus } : null
    // 待交接时给认领人一个直达交接页的入口；别人拿不到这个 id
    if (mine && handoverIdOf(item)) publicDetail.handoverId = handoverIdOf(item)
    // 争议状态只给当事人：旁观者不该据此推断交接进展
    if (mine) publicDetail.handoverDisputed = handoverDisputedOf(item)
  }
  return ok(publicDetail)
}

/**
 * 写接口的公共校验：存在性、登录、归属。
 * 返回 null 表示通过，否则返回可直接交给 request.ts 展示的失败响应。
 */
function assertOwner(
  id: string | undefined,
  action: string,
): { item: ItemDetail } | { error: ApiResponse<null> } {
  const parsed = Number.parseInt(id ?? '', 10)
  const item = items.find((candidate) => candidate.id === parsed)
  if (!item) return { error: fail(ErrorCode.NOT_FOUND, '该物品不存在或已被发布者关闭') }

  const viewer = getSession()?.user
  if (!viewer) return { error: fail(ErrorCode.UNAUTHORIZED, '请先登录后再操作') }
  if (viewer.id !== item.publisherId) {
    return { error: fail(ErrorCode.NOT_OWNER, `只有发布者才能${action}`) }
  }
  return { item }
}

/** 每个物品已上传的图片计数，用来生成稳定的假路径 */
const uploadedImageCount = new Map<number, number>()

/** 上传处理后的图片：mock 不解析 multipart，按「已收到一张处理图」模拟 */
function uploadItemImage(ctx: { params: Record<string, string> }) {
  const checked = assertOwner(ctx.params.id, '上传该物品的图片')
  if ('error' in checked) return checked.error

  const { item } = checked
  const count = (uploadedImageCount.get(item.id) ?? 0) + 1
  uploadedImageCount.set(item.id, count)

  const url = `/uploads/items/${item.id}_${count}_masked.jpg`
  item.images = [...(item.images ?? []), url]
  item.coverImageUrl = item.coverImageUrl ?? url
  return ok({ url }, '已上传')
}

/** PATCH /items/:id：待审核只允许回填图片；已退回可改全部字段 */
function updateItem(ctx: { params: Record<string, string>; body?: unknown }) {
  const checked = assertOwner(ctx.params.id, '修改该发布')
  if ('error' in checked) return checked.error

  const { item } = checked
  const payload = (ctx.body ?? {}) as Partial<ItemDetail>
  const images = Array.isArray(payload.images) ? payload.images : null

  if (item.itemStatus === ItemStatus.PENDING_AUDIT) {
    // A3 裁定「先建单后传图」：建单后紧接着回填图片是允许的，其它字段等审核结果
    if (!images) {
      return fail(ErrorCode.STATUS_NOT_ALLOWED, '待审核的发布只能回填图片，其它修改请等待审核结果')
    }
    item.images = images
    item.coverImageUrl = images[0] ?? item.coverImageUrl
    return ok(item, '图片已保存')
  }

  if (item.itemStatus !== ItemStatus.SENT_BACK) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '只有被退回的发布可以修改')
  }

  if (typeof payload.title === 'string') item.title = payload.title
  if (typeof payload.category === 'string') item.category = payload.category
  if (typeof payload.pickupPlace === 'string') item.pickupPlace = payload.pickupPlace
  if (typeof payload.locationCode === 'string') {
    item.locationCode = payload.locationCode || null
    item.locationName = payload.locationCode ? (getLocationByCode(payload.locationCode)?.name ?? null) : null
  }
  if (typeof payload.pickupDate === 'string') item.pickupDate = payload.pickupDate
  if (typeof payload.description === 'string') item.description = payload.description
  if (typeof payload.hiddenFeature === 'string') item.hiddenFeature = payload.hiddenFeature
  if (images) {
    item.images = images
    item.coverImageUrl = images[0] ?? null
  }
  return ok(item, '已保存修改')
}

/** POST /items/:id/resubmit：已退回 → 待审核 */
function resubmitItem(ctx: { params: Record<string, string> }) {
  const checked = assertOwner(ctx.params.id, '重新提交该发布')
  if ('error' in checked) return checked.error

  const { item } = checked
  if (item.itemStatus !== ItemStatus.SENT_BACK) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '只有被退回的发布可以重新提交')
  }

  // 状态同样走覆盖层，刷新后不会退回「已退回」
  const fromStatus = item.itemStatus
  setMockItemStatus(item.id, ItemStatus.PENDING_AUDIT)
  item.sendBackReason = null

  // 退回 → 重新提交也是一次状态变更，后台要能看到「改完又交上来了」
  const operator = getSession()?.user
  appendOperationLog({
    itemId: item.id,
    fromStatus,
    toStatus: ItemStatus.PENDING_AUDIT,
    operatorId: operator?.id ?? item.publisherId,
    ...(operator?.nickname ? { operatorName: operator.nickname } : {}),
    reason: MESSAGES.ADMIN_LOG_RESUBMITTED,
  })

  return ok(toSummary(item), '已重新提交，等待管理员审核')
}

/** 能关闭的状态：待审核、已退回与三种终态都不行（04-status §2 白名单） */
function canCloseItem(item: ItemDetail): boolean {
  return (
    item.itemStatus === ItemStatus.AVAILABLE ||
    item.itemStatus === ItemStatus.CLAIMING ||
    item.itemStatus === ItemStatus.PENDING_HANDOVER
  )
}

/** 只认 declaration 与选填 reason，其余字段一律忽略 */
function readClosePayload(body: unknown): CloseItemPayload | null {
  if (typeof body !== 'object' || body === null) return null
  const raw = body as Record<string, unknown>
  if (
    typeof raw.declaration !== 'string' ||
    !ITEM_CLOSE_REASON_OPTIONS.includes(raw.declaration as ItemCloseReason)
  ) {
    return null
  }
  if (raw.reason !== undefined && typeof raw.reason !== 'string') return null
  return {
    declaration: raw.declaration as ItemCloseReason,
    ...(typeof raw.reason === 'string' ? { reason: raw.reason } : {}),
  }
}

/**
 * POST /items/:id/close：发布者关闭发布（LF-029）。
 *
 * 同事务做四件事：物品进 `CLOSED`（绝不写 `RETURNED`）、所有未结束申请转 `ENDED`、
 * 未核销交接单与未结束预约作废、记录关闭原因与「发布者声明」标记。
 * 关闭不是归还，也不是判其他人冒领（04-status §5、§6）。
 */
function closeItem(ctx: { params: Record<string, string>; body: unknown }) {
  const checked = assertOwner(ctx.params.id, '关闭该发布')
  if ('error' in checked) return checked.error
  const { item } = checked

  // 幂等：已是目标状态直接返回成功，不重复写状态与申请（03-api §5）
  if (item.itemStatus === ItemStatus.CLOSED) return ok(toSummary(item), MESSAGES.CLOSE_DONE)
  if (!canCloseItem(item)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.CLOSE_NOT_ALLOWED)
  }
  // 争议未决时不能自行关闭：交接单与证据会被一并作废，管理员无从核查
  if (hasOpenReportOfItem(item.id) || handoverDisputedOf(item)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_DISPUTED)
  }

  const payload = readClosePayload(ctx.body)
  if (!payload) return fail(ErrorCode.INVALID_PARAM, MESSAGES.CLOSE_REASON_REQUIRED)

  const note = payload.reason?.trim() ?? ''
  if (payload.declaration === ItemCloseReason.OTHER && !note) {
    return fail(ErrorCode.INVALID_PARAM, MESSAGES.CLOSE_NOTE_REQUIRED)
  }
  if ([...note].length > CLOSE_NOTE_MAX) {
    return fail(ErrorCode.INVALID_PARAM, MESSAGES.CLOSE_NOTE_TOO_LONG)
  }

  const label = ITEM_CLOSE_REASON_LABEL[payload.declaration]
  const closeReason = note ? `${label}：${note}` : label
  const endReason = `发布者关闭了这条发布：${closeReason}`
  const declared = payload.declaration === ItemCloseReason.HANDED_TO_OWNER
  const fromStatus = item.itemStatus

  // 物品：只进 CLOSED；「已归还」只能由交接码核销产生（04-status §5 红线）
  applyItemClosure(item.id, ItemStatus.CLOSED, closeReason, declared)

  // 所有未结束申请一律结束，含已选定者：关闭不等于判其他人冒领（§5.3.2）
  for (const claim of claims) {
    if (claim.itemId !== item.id) continue
    if (claim.claimStatus === ClaimStatus.COMPLETED || claim.claimStatus === ClaimStatus.ENDED) continue
    claim.claimStatus = ClaimStatus.ENDED
    claim.endReason = endReason
  }
  persistClaims()

  // 未核销交接单与未结束预约一并作废，别留下还能核销的码或还能改约的方案
  voidHandoverByItem(item.id)
  voidAppointmentsByItem(item.id, endReason)

  // 状态变更留痕：后台复盘「谁在什么时候关了哪条、为什么」全靠这条
  const operator = getSession()?.user
  appendOperationLog({
    itemId: item.id,
    fromStatus,
    toStatus: ItemStatus.CLOSED,
    operatorId: operator?.id ?? item.publisherId,
    ...(operator?.nickname ? { operatorName: operator.nickname } : {}),
    reason: endReason,
  })

  return ok(toSummary(item), MESSAGES.CLOSE_DONE)
}

export const itemMockRoutes: MockRoute[] = [
  {
    module: 'items',
    method: 'GET',
    path: '/items',
    description: '大厅列表：GET /api/v1/items',
    handler: listItems,
  },
  {
    module: 'items',
    method: 'GET',
    path: '/map/items',
    description: '校园地图聚合：GET /api/v1/map/items（按楼栋分组物品与数量）',
    handler: listMapItems,
  },
  {
    module: 'items',
    method: 'GET',
    path: '/items/mine',
    description: '我的发布：GET /api/v1/items/mine（仅本人，含未进大厅的状态）',
    handler: listMyItems,
  },
  {
    module: 'items',
    method: 'GET',
    path: '/items/:id',
    description: '物品详情：GET /api/v1/items/:id（按归属裁剪）',
    handler: getItemDetail,
  },
  {
    module: 'items',
    method: 'POST',
    path: '/items',
    description: '提交拾物信息：POST /api/v1/items（进入 PENDING_AUDIT，图片先建单后上传）',
    handler: (ctx) => {
      // 只演示写接口如何返回；必填校验、涂抹确认校验由后端负责
      const payload = (ctx.body ?? {}) as Partial<ItemSummary & { hiddenFeature?: string }>
      const owner = getSession()?.user.id ?? 1001
      const createdCode = payload.locationCode || resolveLocationCode(payload.pickupPlace)
      const created: ItemDetail = {
        id: Math.max(...items.map((item) => item.id)) + 1,
        title: payload.title ?? '待填写标题',
        category: payload.category ?? '其他',
        pickupPlace: payload.pickupPlace ?? '待填写',
        locationCode: createdCode,
        locationName: createdCode ? (getLocationByCode(createdCode)?.name ?? null) : null,
        pickupDate: payload.pickupDate ?? new Date().toISOString().slice(0, 10),
        itemStatus: ItemStatus.PENDING_AUDIT,
        coverImageUrl: null,
        images: [],
        description: payload.description ?? '',
        createdAt: new Date().toISOString(),
        publisherId: owner,
        hiddenFeature: payload.hiddenFeature,
        custodyConfirmed: true,
        publisherDeclaredReturned: false,
        sendBackReason: null,
        closeReason: null,
      }
      items.push(created)
      return ok(toSummary(created), '已提交，等待管理员审核')
    },
  },
  {
    module: 'items',
    method: 'POST',
    path: '/items/:id/images',
    description: '上传处理后的图片：POST /api/v1/items/:id/images（原图不得上传）',
    handler: uploadItemImage,
  },
  {
    module: 'items',
    method: 'PATCH',
    path: '/items/:id',
    description: '修改发布：PATCH /api/v1/items/:id（待审核仅回填图片，已退回可改字段）',
    handler: updateItem,
  },
  {
    module: 'items',
    method: 'POST',
    path: '/items/:id/resubmit',
    description: '重新提交：POST /api/v1/items/:id/resubmit（SENT_BACK → PENDING_AUDIT）',
    handler: resubmitItem,
  },
  {
    module: 'items',
    method: 'POST',
    path: '/items/:id/close',
    description: '关闭发布：POST /api/v1/items/:id/close（→ CLOSED，原因必填，申请转 ENDED）',
    handler: closeItem,
  },
]
