/** 大厅侧栏筛选绑定：大厅持有状态，传给 AppSidebar */
export interface HallSidebarFilters {
  keyword: string
  category: string
  itemStatus: string
  pickupDateFrom: string
  pickupDateTo: string
}

export interface HallSidebarBinding {
  filters: HallSidebarFilters
  apply: () => void
  reset: () => void
}
