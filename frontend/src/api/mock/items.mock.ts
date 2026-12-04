/**
 * 大厅 / 物品接口的 mock 示例
 *
 * 这是「api 层 mock」的标准写法，其他资源照抄即可：
 * 1. 数据结构直接从 @/api/types 取，和后端 JSON 同构，不另造一套字段名。
 * 2. 成功用 ok()，失败用 fail()，都返回统一响应体，交给 request.ts 统一拆包。
 * 3. 页面永远拿不到裸响应体，只能拿到 data —— 和真实接口行为一致。
 *
 * 联调真实后端时：把 mock/index.ts 里 MODULE_SWITCH.items 置 false（或设
 * VITE_USE_MOCK=false），api/items.ts 一行都不用改。
 */
import type { ItemDetail, ItemSummary, PageResult } from '@/api/types'
import { ItemStatus } from '@/constants/status'
import { ErrorCode } from '@/constants/error-code'
import { PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX } from '@/constants/config'
import { fail, ok, type MockRoute } from './index'

/** 演示数据：字段与后端 items 表对齐（隐藏核验信息只在详情里、且按角色裁剪） */
const items: ItemDetail[] = [
  {
    id: 1,
    title: '图书馆三楼捡到黑色无线耳机',
    category: '数码产品',
    pickupPlace: '图书馆三楼自习区 A12 座位',
    pickupDate: '2026-12-01',
    itemStatus: ItemStatus.AVAILABLE,
    coverImageUrl: '/uploads/items/1_20261201103000.png',
    createdAt: '2026-12-01T10:30:00+08:00',
    description: '耳机盒有一道划痕，已充电，电量为满。',
    publisherId: 1001,
    hiddenFeature: '耳机盒内侧刻有姓名字母',
    sendBackReason: null,
    closeReason: null,
    custodyConfirmed: true,
    publisherDeclaredReturned: false,
  },
  {
    id: 2,
    title: '一食堂捡到校园卡一张',
    category: '证件卡片',
    pickupPlace: '第一食堂二楼收餐处',
    pickupDate: '2026-12-02',
    itemStatus: ItemStatus.CLAIMING,
    coverImageUrl: '/uploads/items/2_20261202121000.png',
    createdAt: '2026-12-02T12:10:00+08:00',
    description: '卡面已做涂抹处理，请描述卡号后四位与姓名。',
    publisherId: 1002,
    custodyConfirmed: true,
    publisherDeclaredReturned: false,
  },
  {
    id: 3,
    title: '操场看台捡到蓝色保温杯',
    category: '生活用品',
    pickupPlace: '东操场看台第三排',
    pickupDate: '2026-11-28',
    itemStatus: ItemStatus.PENDING_HANDOVER,
    coverImageUrl: null,
    createdAt: '2026-11-28T18:05:00+08:00',
    description: '杯身有贴纸，已约定交接时间。',
    publisherId: 1003,
    custodyConfirmed: true,
    publisherDeclaredReturned: false,
  },
]

/** 列表卡片只需要公开字段，避免把隐藏核验信息带到大厅 */
function toSummary(item: ItemDetail): ItemSummary {
  const { id, title, category, pickupPlace, pickupDate, itemStatus, coverImageUrl, createdAt } = item
  return { id, title, category, pickupPlace, pickupDate, itemStatus, coverImageUrl, createdAt }
}

function readString(value: string | undefined): string {
  return (value ?? '').trim()
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function listItems(ctx: { query: Record<string, string> }) {
  const category = readString(ctx.query.category)
  const keyword = readString(ctx.query.keyword)
  const pickupDateFrom = readString(ctx.query.pickupDateFrom)
  const pickupDateTo = readString(ctx.query.pickupDateTo)

  const filtered = items.filter((item) => {
    if (category && item.category !== category) return false
    if (keyword && !`${item.title}${item.description}`.includes(keyword)) return false
    if (pickupDateFrom && item.pickupDate < pickupDateFrom) return false
    if (pickupDateTo && item.pickupDate > pickupDateTo) return false
    return true
  })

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

function getItemDetail(ctx: { params: Record<string, string>; query: Record<string, string> }) {
  const id = Number.parseInt(ctx.params.id ?? '', 10)
  const item = items.find((candidate) => candidate.id === id)
  if (!item) {
    // 失败也走统一响应体，前端提示直接展示这句 message
    return fail(ErrorCode.NOT_FOUND, '该物品不存在或已被发布者关闭')
  }

  // 后端按角色裁剪字段，mock 用 query.view 模拟：view=publisher 才返回隐藏核验信息
  const isPublisherView = ctx.query.view === 'publisher'
  const detail: ItemDetail = { ...item }
  if (!isPublisherView) {
    delete detail.hiddenFeature
  }
  return ok(detail)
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
    path: '/items/:id',
    description: '物品详情：GET /api/v1/items/:id',
    handler: getItemDetail,
  },
  {
    module: 'items',
    method: 'POST',
    path: '/items',
    description: '提交拾物信息：POST /api/v1/items（进入 PENDING_AUDIT）',
    handler: () => {
      // 脚手架阶段只演示「写操作如何返回」，不实现提交校验
      const created: ItemSummary = {
        id: items.length + 1,
        title: '待审核的拾物信息',
        category: '其他',
        pickupPlace: '待填写',
        pickupDate: new Date().toISOString().slice(0, 10),
        itemStatus: ItemStatus.PENDING_AUDIT,
        coverImageUrl: null,
        createdAt: new Date().toISOString(),
      }
      return ok(created, '已提交，等待管理员审核')
    },
  },
]
