import categories from '../../../shared/categories.json'

export const ITEM_CATEGORIES: readonly string[] = categories

export type ItemCategory = '数码产品' | '证件卡片' | '生活用品' | '书籍资料' | '衣物' | '其他'

export function isItemCategory(value: string): value is ItemCategory {
  return ITEM_CATEGORIES.includes(value)
}
