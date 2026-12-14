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
  MyItemSummary,
  PageResult,
} from '@/api/types'
import { ClaimStatus, ITEM_STATUS_VISIBLE_IN_HALL, ItemStatus } from '@/constants/status'
import { ErrorCode } from '@/constants/error-code'
import { CLOSE_NOTE_MAX, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX } from '@/constants/config'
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
    id: 4,
    title: '三教捡到一本《数据结构》习题册',
    category: '书籍资料',
    pickupPlace: '第三教学楼 302 教室',
    pickupDate: '2026-12-08',
    itemStatus: ItemStatus.PENDING_AUDIT,
    coverImageUrl: '/uploads/items/4_20261208190000.png',
    description: '扉页有姓名首字母，内页有大量铅笔批注，待管理员审核。',
    createdAt: '2026-12-08T19:00:00+08:00',
    publisherId: 1001,
    hiddenFeature: '扉页右下角写着「王」字，第 42 页夹了一张蓝色便签',
  },
  {
    id: 5,
    title: '体育馆捡到灰色连帽外套',
    category: '衣物',
    pickupPlace: '体育馆一楼更衣室外长椅',
    pickupDate: '2026-12-07',
    itemStatus: ItemStatus.SENT_BACK,
    coverImageUrl: '/uploads/items/5_20261207211000.png',
    description: '袖口有磨损，口袋内有一张超市小票，已被退回待修改。',
    createdAt: '2026-12-07T21:10:00+08:00',
    publisherId: 1001,
    hiddenFeature: '内衬领口缝有姓名布标',
    sendBackReason: '图片中姓名未涂抹干净，请处理后重新提交',
  },
  {
    id: 1,
    title: '图书馆三楼捡到黑色无线耳机',
    category: '数码产品',
    pickupPlace: '图书馆三楼自习区 A12 座位',
    pickupDate: '2026-12-07',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/1_20261207103000.png',
    description: '耳机盒有一道划痕，已充电，电量为满。',
    createdAt: '2026-12-07T10:30:00+08:00',
    publisherId: 1002,
    hiddenFeature: '耳机盒内侧刻有姓名字母',
  },
  {
    id: 2,
    title: '一食堂捡到校园卡一张',
    category: '证件卡片',
    pickupPlace: '第一食堂二楼收餐处',
    pickupDate: '2026-12-06',
    itemStatus: ItemStatus.CLAIMING,
    coverImageUrl: '/uploads/items/2_20261206121000.png',
    description: '卡面已做涂抹处理，请描述卡号后四位与姓名。',
    createdAt: '2026-12-06T12:10:00+08:00',
    publisherId: 1002,
    hiddenFeature: '卡号后四位为 6621，姓名末字为「婷」',
  },
  {
    id: 3,
    title: '操场看台捡到蓝色保温杯',
    category: '生活用品',
    pickupPlace: '东操场看台第三排',
    pickupDate: '2026-12-05',
    itemStatus: ItemStatus.PENDING_HANDOVER,
    coverImageUrl: null,
    description: '杯身有贴纸，已约定交接时间。',
    createdAt: '2026-12-05T18:05:00+08:00',
    publisherId: 1003,
    hiddenFeature: '杯底贴纸写有宿舍号',
  },
  {
    id: 6,
    title: '图书馆捡到白色充电宝',
    category: '数码产品',
    pickupPlace: '图书馆二楼自助借还机旁',
    pickupDate: '2026-12-04',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/6_20261204153000.png',
    description: '20000mAh，外壳有卡通贴纸，接口为 Type-C。',
    createdAt: '2026-12-04T15:30:00+08:00',
    publisherId: 1003,
    hiddenFeature: '背面贴纸下方有手写英文名',
  },
  {
    id: 7,
    title: '二教捡到红色雨伞',
    category: '生活用品',
    pickupPlace: '第二教学楼门厅伞架',
    pickupDate: '2026-12-03',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: '长柄自动伞，伞骨有一处轻微变形。',
    createdAt: '2026-12-03T09:20:00+08:00',
    publisherId: 1004,
    hiddenFeature: '伞柄内侧贴有一张快递标签',
  },
  {
    id: 8,
    title: '宿舍楼下捡到一串钥匙',
    category: '其他',
    pickupPlace: '7 号宿舍楼下快递柜旁',
    pickupDate: '2026-12-02',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: '三把钥匙，带一个蓝色钥匙扣。',
    createdAt: '2026-12-02T20:45:00+08:00',
    publisherId: 1005,
    hiddenFeature: '钥匙扣背面刻有门牌号',
  },
  {
    id: 9,
    title: '计算中心捡到 U 盘一个',
    category: '数码产品',
    pickupPlace: '计算中心 A 区 12 号机位',
    pickupDate: '2026-12-01',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/9_20261201161500.png',
    description: '银色金属外壳，容量 64G，接口为 USB-A。',
    createdAt: '2026-12-01T16:15:00+08:00',
    publisherId: 1002,
    hiddenFeature: 'U 盘内根目录有一个以姓名命名的文件夹',
  },
  {
    id: 10,
    title: '一食堂捡到黑色围巾',
    category: '衣物',
    pickupPlace: '第一食堂一楼靠窗座位',
    pickupDate: '2026-11-30',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: '针织材质，末端有流苏，已清洗晾干。',
    createdAt: '2026-11-30T13:05:00+08:00',
    publisherId: 1003,
    hiddenFeature: '围巾内侧缝有洗衣标签，写有姓氏',
  },
  {
    id: 11,
    title: '图书馆捡到学生证一本',
    category: '证件卡片',
    pickupPlace: '图书馆一楼大厅还书处',
    pickupDate: '2026-11-29',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/11_20261129103000.png',
    description: '证件照已涂抹，请描述学院与学号后四位。',
    createdAt: '2026-11-29T10:30:00+08:00',
    publisherId: 1004,
    hiddenFeature: '学号后四位 6637，学院为计算机学院',
  },
  {
    id: 12,
    title: '东操场捡到运动水壶',
    category: '生活用品',
    pickupPlace: '东操场篮球场边',
    pickupDate: '2026-11-28',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: '透明塑料水壶，容量 750ml，壶盖为黑色。',
    createdAt: '2026-11-28T17:40:00+08:00',
    publisherId: 1005,
    hiddenFeature: '壶身贴纸写有姓名缩写',
  },
  {
    id: 13,
    title: '二教捡到机械键盘一个',
    category: '数码产品',
    pickupPlace: '第二教学楼 105 教室',
    pickupDate: '2026-11-27',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/13_20261127210000.png',
    description: '87 键，黑色键帽，数据线可拆卸。',
    createdAt: '2026-11-27T21:00:00+08:00',
    publisherId: 1002,
    hiddenFeature: '键盘背面贴有购买日期标签',
  },
  {
    id: 14,
    title: '食堂捡到眼镜一副',
    category: '其他',
    pickupPlace: '第二食堂一楼取餐口',
    pickupDate: '2026-11-26',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: '黑框近视镜，镜片有轻微划痕。',
    createdAt: '2026-11-26T12:25:00+08:00',
    publisherId: 1003,
    hiddenFeature: '镜腿内侧刻有度数',
  },
  {
    id: 15,
    title: '自习室捡到笔记本一本',
    category: '书籍资料',
    pickupPlace: '图书馆四楼自习室 B 区',
    pickupDate: '2026-11-25',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: 'A5 线圈本，封面为深蓝色，内含课程笔记。',
    createdAt: '2026-11-25T22:10:00+08:00',
    publisherId: 1004,
    hiddenFeature: '第 3 页写有姓名与班级',
  },
  {
    id: 16,
    title: '教学楼捡到充电线一根',
    category: '数码产品',
    pickupPlace: '第一教学楼 201 教室讲台',
    pickupDate: '2026-11-24',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: 'Type-C 编织线，长度约 1 米，接口有磨损。',
    createdAt: '2026-11-24T14:00:00+08:00',
    publisherId: 1005,
    hiddenFeature: '线身贴有白色号码贴',
  },
  {
    id: 17,
    title: '球场捡到护腕一只',
    category: '衣物',
    pickupPlace: '西操场羽毛球场',
    pickupDate: '2026-11-23',
    itemStatus: ItemStatus.CLAIMING,
    coverImageUrl: null,
    description: '黑色毛巾护腕，已清洗。',
    createdAt: '2026-11-23T19:30:00+08:00',
    publisherId: 1002,
    hiddenFeature: '内侧绣有姓氏首字母',
  },
  {
    id: 18,
    title: '图书馆捡到保温饭盒',
    category: '生活用品',
    pickupPlace: '图书馆一楼休息区',
    pickupDate: '2026-11-22',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: '双层不锈钢饭盒，外层有卡通图案。',
    createdAt: '2026-11-22T11:45:00+08:00',
    publisherId: 1003,
    hiddenFeature: '饭盒底部贴有姓名贴',
  },
  {
    id: 19,
    title: '体育馆捡到篮球一个',
    category: '其他',
    pickupPlace: '体育馆室内篮球场',
    pickupDate: '2026-11-20',
    itemStatus: ItemStatus.RETURNED,
    coverImageUrl: null,
    description: '标准 7 号球，已归还失主。',
    createdAt: '2026-11-20T16:20:00+08:00',
    publisherId: 1003,
  },
  {
    id: 20,
    title: '一食堂捡到校园卡一张（已关闭）',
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
    id: 21,
    title: '东操场捡到蓝牙音箱（异常关闭）',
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
  {
    // LF-026 核验场景：归属默认账号 1001（学号 2023123456），待认领且已收到多份申请，
    // 用来验证「要求补充 / 通过 / 拒绝」与「通过后其余自动暂挂」
    id: 22,
    title: '东操场捡到蓝色运动水杯',
    category: '生活用品',
    pickupPlace: '东操场看台第三排',
    pickupDate: '2026-12-10',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: null,
    description: '杯身有卡通图案，杯盖内侧有一道裂纹。',
    createdAt: '2026-12-10T17:30:00+08:00',
    publisherId: 1001,
    hiddenFeature: '杯底贴纸印着「2024 秋季运动会」，杯内有半张便利贴',
  },
]

/** 补齐未在种子里写的字段，避免每处重复 */
const items: ItemDetail[] = seeds.map((seed) => ({
  custodyConfirmed: true,
  publisherDeclaredReturned: false,
  sendBackReason: null,
  closeReason: null,
  images: seed.coverImageUrl ? [seed.coverImageUrl] : [],
  ...seed,
}))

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
  const { id, title, category, pickupPlace, pickupDate, itemStatus, coverImageUrl, description, createdAt } = item
  return { id, title, category, pickupPlace, pickupDate, itemStatus, coverImageUrl, description, createdAt }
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

function listItems(ctx: { query: Record<string, string> }) {
  const category = readString(ctx.query.category)
  const keyword = readString(ctx.query.keyword)
  const pickupDateFrom = readString(ctx.query.pickupDateFrom)
  const pickupDateTo = readString(ctx.query.pickupDateTo)

  const filtered = items
    .filter((item) => isHallVisible(item.itemStatus))
    .filter((item) => {
      if (category && item.category !== category) return false
      if (keyword && !`${item.title}${item.description}`.includes(keyword)) return false
      if (pickupDateFrom && item.pickupDate < pickupDateFrom) return false
      if (pickupDateTo && item.pickupDate > pickupDateTo) return false
      return true
    })
    .sort((a, b) => (a.pickupDate === b.pickupDate ? b.id - a.id : b.pickupDate.localeCompare(a.pickupDate)))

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
      const created: ItemDetail = {
        id: Math.max(...items.map((item) => item.id)) + 1,
        title: payload.title ?? '待填写标题',
        category: payload.category ?? '其他',
        pickupPlace: payload.pickupPlace ?? '待填写',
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
