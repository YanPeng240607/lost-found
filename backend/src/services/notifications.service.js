const { parsePagination } = require('../utils/pagination');
const { localTime, nowIso } = require('../utils/time');
// 站内通知：只在平台内提醒，不接微信/短信
const notificationsRepo = require('../repos/notifications.repo');
const usersRepo = require('../repos/users.repo');
const { AppError } = require('../utils/app-error');
const { ERROR_CODE } = require('../constants/error-code');

function notifyUser(userId, { itemId = null, appointmentId = null, type, content }) {
  if (!userId) {
    return;
  }
  notificationsRepo.insert({ userId, itemId, appointmentId, notifyType: type, content, createdAt: nowIso() });
}

function notifyAdmins({ itemId = null, type, content }) {
  for (const adminId of usersRepo.listAdminIds()) {
    notifyUser(adminId, { itemId, type, content });
  }
}

function listMine(user, query) {
  const unreadOnly = query.unreadOnly === 'true' || query.unreadOnly === '1';
  const { page, size, offset } = parsePagination(query);
  const results = notificationsRepo.listByUser({ userId: user.id, unreadOnly, offset, limit: size });
  return { ...results, page, size, list: results.list.map(({ appointmentId, ...entry }) => ({
    ...entry, appointmentId: appointmentId ?? undefined,
    isRead: Boolean(entry.isRead), createdAt: localTime(entry.createdAt)
  })) };
}

function markRead(user, id) {
  const notification = notificationsRepo.findById(id);
  if (!notification) {
    throw new AppError(ERROR_CODE.NOT_FOUND, '通知不存在');
  }
  if (notification.userId !== user.id) {
    throw new AppError(ERROR_CODE.NOT_OWNER, '只能操作自己的通知');
  }
  notificationsRepo.markRead(id, user.id);
  return { id, isRead: true };
}

function markAllRead(user) {
  const changed = notificationsRepo.markAllRead(user.id);
  return { changed };
}

module.exports = { notifyUser, notifyAdmins, listMine, markRead, markAllRead };
