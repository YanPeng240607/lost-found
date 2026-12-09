/**
 * 物品类别（暂定值，非需求裁定）
 *
 * 《规格》§5.1.2 只要求展示「物品类别」，未给固定清单；06-copy-and-config.md §2
 * 允许自拟，故先给一组可运行取值。改清单只改这里，大厅筛选与发布表单共用。
 */
export const ITEM_CATEGORIES = [
  '数码产品',
  '证件卡片',
  '生活用品',
  '书籍资料',
  '衣物',
  '其他',
] as const

export type ItemCategory = (typeof ITEM_CATEGORIES)[number]

export function isItemCategory(value: string): value is ItemCategory {
  return (ITEM_CATEGORIES as readonly string[]).includes(value)
}
