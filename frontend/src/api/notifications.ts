import { http } from '@/utils/request'
import type { NotificationPage } from './types'

export const fetchNotifications = (page: number, size: number) =>
  http.get<NotificationPage>('/notifications', { page, size }, { silent: true })

export const readNotification = (id: number) =>
  http.post<{ id: number; isRead: boolean }>(`/notifications/${id}/read`, {}, { silent: true })

export const readAllNotifications = () =>
  http.post<{ changed: number }>('/notifications/read-all', {}, { silent: true })
