import categories from '../../../shared/categories.json'

export const ITEM_CATEGORIES: readonly string[] = categories

export function isItemCategory(value: string): boolean {
  return ITEM_CATEGORIES.includes(value)
}
