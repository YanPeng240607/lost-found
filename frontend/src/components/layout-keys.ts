/** 大厅侧栏筛选绑定：大厅持有状态，传给 AppSidebar */
export interface HallSidebarFilters {
  keyword: string
  category: string
  /** 楼栋编码（shared/locations.json）；空表示不按地点筛选 */
  location: string
  itemStatus: string
  pickupDateFrom: string
  pickupDateTo: string
}

export interface HallSidebarBinding {
  filters: HallSidebarFilters
  apply: () => void
  reset: () => void
}
