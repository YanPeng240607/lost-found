/**
 * 校园楼栋字典（LF-071/LF-073）
 *
 * 唯一来源：shared/locations.json（顶层为楼栋数组，末条为 OTHER 兜底）。
 * 前端、后端、迁移回填与测试数据不得另写一份楼栋清单；新增/调整楼栋改 shared/locations.json。
 */
import locationsData from '../../../shared/locations.json'

/** 楼栋条目（与 shared/locations.json 同构） */
export interface LocationEntry {
  code: string
  name: string
  zone: string | null
  aliases: string[]
  x: number | null
  y: number | null
}

/** 兜底编码：未能归入任何预置楼栋的地点；不画 Pin、不参与地点得分 */
export const OTHER_LOCATION_CODE = 'OTHER'

/** 分区编码 → 展示名（纯前端展示用，不进后端契约） */
const ZONE_LABELS: Record<string, string> = {
  LIVING: '生活区',
  SPORTS: '运动区',
  CORE: '核心公共区',
  TEACHING: '教学区',
  COLLEGE: '学院楼群',
}

/** 全部可选项（预置 + 其他），供下拉遍历 */
export const LOCATION_OPTIONS: LocationEntry[] = locationsData as LocationEntry[]

/** 兜底「其他」条目 */
export const OTHER_LOCATION: LocationEntry = LOCATION_OPTIONS.find(
  (item) => item.code === OTHER_LOCATION_CODE,
) ?? { code: OTHER_LOCATION_CODE, name: '其他', zone: null, aliases: [], x: null, y: null }

/** 27 个预置楼栋（排除 OTHER） */
export const LOCATION_LIST: LocationEntry[] = LOCATION_OPTIONS.filter(
  (item) => item.code !== OTHER_LOCATION_CODE,
)

export interface LocationGroup {
  zone: string
  label: string
  children: LocationEntry[]
}

/** 按分区分组的下拉选项（OTHER 单独放最后，不并入分区） */
export const LOCATION_GROUPS: LocationGroup[] = Object.keys(ZONE_LABELS)
  .map((zone) => ({
    zone,
    label: ZONE_LABELS[zone],
    children: LOCATION_LIST.filter((item) => item.zone === zone),
  }))
  .filter((group) => group.children.length > 0)

const locationByCode = new Map(LOCATION_OPTIONS.map((item) => [item.code, item]))

/** 按编码取楼栋；查不到返回 undefined */
export function getLocationByCode(code: string | null | undefined): LocationEntry | undefined {
  if (!code) return undefined
  return locationByCode.get(code)
}

/** 按编码取展示名；查不到回退原编码文本，避免下拉空白 */
export function getLocationName(code: string | null | undefined): string {
  return getLocationByCode(code)?.name ?? code ?? ''
}

/**
 * 用地点文本反查楼栋编码（兼容旧自由文本数据）。
 * 先匹配名称，再匹配别名；都不命中返回 null，调用方按空/OTHER 处理。
 */
export function resolveLocationCode(text: string | null | undefined): string | null {
  const raw = (text ?? '').trim()
  if (!raw) return null
  const direct = LOCATION_LIST.find((item) => item.name === raw)
  if (direct) return direct.code
  const byAlias = LOCATION_LIST.find((item) => item.aliases.includes(raw))
  if (byAlias) return byAlias.code
  // 旧文本形如「图书馆三楼自习区」：包含楼栋名也归到该楼栋
  const contains = LOCATION_LIST.find((item) => raw.includes(item.name))
  if (contains) return contains.code
  return null
}
