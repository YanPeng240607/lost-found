/**
 * 品类视觉映射：大厅卡片无图占位的图标与颜色
 *
 * 不用色块底色，封面统一走页面浅底；类别只靠线条图标和暖棕色区分。
 * 新增类别在此补一行即可，未知值回落「其他」。
 */
import type { ItemCategory } from './categories'

export type CategoryGlyph = 'device' | 'card' | 'umbrella' | 'book' | 'clothes' | 'other'

export interface CategoryVisual {
  /** 占位图标色 */
  fg: string
  glyph: CategoryGlyph
}

const FALLBACK: CategoryVisual = {
  fg: '#7b6a57',
  glyph: 'other',
}

export const CATEGORY_VISUAL: Record<ItemCategory, CategoryVisual> = {
  数码产品: { fg: '#7a5634', glyph: 'device' },
  证件卡片: { fg: '#85603a', glyph: 'card' },
  生活用品: { fg: '#7c5d3d', glyph: 'umbrella' },
  书籍资料: { fg: '#785636', glyph: 'book' },
  衣物: { fg: '#825c44', glyph: 'clothes' },
  其他: FALLBACK,
}

export function getCategoryVisual(category: string): CategoryVisual {
  return CATEGORY_VISUAL[category as ItemCategory] ?? FALLBACK
}
