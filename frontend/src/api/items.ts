/**
 * 拾物信息与大厅接口（03-api.md §3.2）
 *
 * 页面只能调这里的函数，禁止直接写 axios、禁止在页面里拼 '/items' 之类的地址。
 * 每个函数返回的已经是 data（request.ts 已拆包），失败会抛 ApiError 并已提示。
 */
import { http } from '@/utils/request'
import type { RequestOptions } from '@/utils/request'
import type {
  CampusMapResult,
  CloseItemPayload,
  CreateItemPayload,
  ItemDetail,
  ItemListQuery,
  ItemSummary,
  MaskedPhoto,
  MyItemListQuery,
  MyItemSummary,
  PageResult,
  UpdateItemPayload,
} from './types'

/** 大厅列表，仅返回公开字段；筛选只支持 category / keyword / pickupDateFrom / pickupDateTo */
export function fetchItemList(
  query: ItemListQuery = {},
  options: RequestOptions = {},
): Promise<PageResult<ItemSummary>> {
  return http.get<PageResult<ItemSummary>>('/items', query, options)
}

/** 校园地图聚合：按楼栋分组返回可公开物品与数量，复用大厅同一套筛选条件（03-api §3.2 `/map/items`） */
export function fetchCampusMap(
  query: ItemListQuery = {},
  options: RequestOptions = {},
): Promise<CampusMapResult> {
  return http.get<CampusMapResult>('/map/items', query, options)
}

/**
 * 我的发布（03-api §3.2 `GET /items/mine`）：只返回当前登录人发布的，
 * 含待审核、已退回等不进大厅的状态，并带上退回原因与交接单 id。
 * `itemStatus` 可传逗号分隔的多状态。
 */
export function fetchMyItems(
  query: MyItemListQuery = {},
  options: RequestOptions = {},
): Promise<PageResult<MyItemSummary>> {
  return http.get<PageResult<MyItemSummary>>('/items/mine', query, options)
}

/** 物品详情。view='publisher' 时后端按归属人返回隐藏核验信息 */
export function fetchItemDetail(
  id: number | string,
  view?: 'publisher',
  options: RequestOptions = {},
): Promise<ItemDetail> {
  return http.get<ItemDetail>(`/items/${id}`, view ? { view } : undefined, options)
}

/** 提交拾物信息，成功后进入 PENDING_AUDIT */
export function createItem(payload: CreateItemPayload): Promise<ItemSummary> {
  return http.post<ItemSummary>('/items', payload)
}

/** 修改被退回的发布（仅 SENT_BACK 状态可改） */
export function updateItem(id: number | string, payload: UpdateItemPayload): Promise<ItemDetail> {
  return http.patch<ItemDetail>(`/items/${id}`, payload)
}

/** 修改后重新提交，回到 PENDING_AUDIT */
export function resubmitItem(id: number | string): Promise<ItemSummary> {
  return http.post<ItemSummary>(`/items/${id}/resubmit`)
}

/**
 * 关闭发布，原因必填。
 *
 * 关闭把物品推进 `CLOSED`（终态），**不会**写成 `RETURNED`：
 * 「已归还」只能由交接码核销产生，「线下已归还（发布者声明）」另行记录（04-status §5）。
 */
export function closeItem(
  id: number | string,
  payload: CloseItemPayload,
  options: RequestOptions = {},
): Promise<ItemSummary> {
  return http.post<ItemSummary>(`/items/${id}/close`, payload, options)
}

/**
 * 上传处理后的图片。
 *
 * 只接收画布导出的处理图，原图不得上传（05-security-privacy §3）。
 * 服务端会再校验 `photoMaskConfirmed`，未置位直接拒绝，前端勾选不是唯一关口。
 */
export function uploadItemImage(
  id: number | string,
  photo: MaskedPhoto,
  photoMaskConfirmed: boolean,
): Promise<{ url: string }> {
  const form = new FormData()
  form.append('file', photo.blob, photo.fileName)
  form.append('photoMaskConfirmed', String(photoMaskConfirmed))
  return http.post<{ url: string }>(`/items/${id}/images`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}
