// 视图只列出允许返回的字段，不对数据库行做整体展开。
const config = require('../config/app.config');
const { localTime } = require('../utils/time');
const { PUBLIC_STATES } = require('../constants/status');
const { locationByCode, OTHER_LOCATION } = require('../utils/locations');

function mapItem(row) {
  return {
    id: row.id, title: row.title, category: row.category, pickupPlace: row.pickupPlace,
    locationCode: locationByCode.has(row.locationCode) ? row.locationCode : OTHER_LOCATION,
    pickupDate: row.pickupDate, itemStatus: row.itemStatus, coverImageUrl: row.coverImageUrl
  };
}

function publicItem(row) {
  const item = mapItem(row);
  return { ...item, locationName: locationByCode.get(item.locationCode).name,
    description: row.description, createdAt: localTime(row.createdAt) };
}

function mineItem(row) {
  return {
    ...publicItem(row), sendBackReason: row.itemStatus === 'SENT_BACK' ? row.sendBackReason : null,
    handoverId: row.itemStatus === 'PENDING_HANDOVER' ? row.handoverId : null,
    handoverDisputed: Boolean(row.handoverDisputed)
  };
}

function itemDetail(row, privateAccess, admin = false) {
  const detail = { ...publicItem(row), publisherId: row.publisherId, images: row.images };
  if (privateAccess) Object.assign(detail, {
    hiddenFeature: row.hiddenFeature, sendBackReason: row.sendBackReason, closeReason: row.closeReason,
    publisherDeclaredReturned: Boolean(row.publisherDeclaredReturned),
    custodyConfirmed: Boolean(row.custodyConfirmed)
  });
  if (admin) {
    detail.publisherName = row.publisherName;
    if (row.handoverDisputed != null) detail.handoverDisputed = Boolean(row.handoverDisputed);
  }
  return detail;
}

function claim(row) {
  return {
    id: row.id, itemId: row.itemId, applicantId: row.userId, applicantName: row.applicantName,
    lostDate: row.lostDate, lostPlace: row.lostPlace, description: row.description,
    claimStatus: row.claimStatus, supplementReason: row.supplementReason, rejectReason: row.rejectReason,
    endReason: row.endReason, appealedAt: localTime(row.appealedAt), appealReason: row.appealReason,
    completedAt: localTime(row.completedAt), createdAt: localTime(row.createdAt),
    itemTitle: row.itemTitle, itemStatus: row.itemStatus,
    itemCoverImageUrl: PUBLIC_STATES.includes(row.itemStatus) || row.claimStatus === 'COMPLETED'
      ? row.itemCoverImageUrl : undefined
  };
}

function appointment(row) {
  return {
    id: row.id, itemId: row.itemId, claimId: row.claimId, publisherId: row.publisherId,
    applicantId: row.applicantId, proposerId: row.proposerId, itemTitle: row.itemTitle,
    startAt: localTime(row.startAt), endAt: localTime(row.endAt), place: row.place, note: row.note,
    appointmentStatus: row.appointmentStatus, createdAt: localTime(row.createdAt),
    cancelReason: row.cancelReason, handoverId: row.handoverId ?? undefined
  };
}

function handover(row) {
  const active = !row.voidedAt && !row.redeemedAt && Boolean(row.startedAt);
  return {
    id: row.id, itemId: row.itemId, claimId: row.claimId, appointmentId: row.appointmentId,
    publisherId: row.publisherId, applicantId: row.applicantId, itemTitle: row.itemTitle,
    startedAt: localTime(row.startedAt), redeemedAt: localTime(row.redeemedAt),
    disputedAt: localTime(row.disputedAt), createdAt: localTime(row.createdAt),
    codeExpiresAt: active ? localTime(row.codeExpiresAt) : undefined,
    codeAttemptsLeft: active ? Math.max(0, config.HANDOVER_CODE_MAX_ATTEMPTS - row.codeAttempts) : undefined,
    place: row.place, startAt: localTime(row.startAt), endAt: localTime(row.endAt),
    itemStatus: row.itemStatus, claimStatus: row.claimStatus, redeemedBy: row.redeemedBy
  };
}

function report(row, admin = false) {
  return {
    id: row.id, reportType: row.reportType, itemId: row.itemId, claimId: row.claimId,
    handoverId: row.handoverId, abnormalReason: row.abnormalReason, description: row.description,
    reporterId: row.reporterId, reporterName: admin ? row.reporterName : undefined,
    statement: admin ? row.statement : undefined, statementAt: admin ? localTime(row.statementAt) : undefined,
    peerId: admin ? row.peerId : undefined, peerName: admin ? row.peerName : undefined,
    createdAt: localTime(row.createdAt), handled: Boolean(row.handledAt), handledAt: localTime(row.handledAt),
    handleAction: row.handleAction, handleReason: admin ? row.handleReason : undefined,
    restrictedUserId: admin ? row.restrictedUserId : undefined
  };
}

function log(row) {
  return {
    id: row.id, entityType: row.entityType, entityId: row.entityId,
    itemId: row.entityType === 'ITEM' ? row.entityId : undefined,
    action: row.action, fromStatus: row.fromStatus, toStatus: row.toStatus,
    operatorId: row.operatorId, operatorName: row.operatorName ?? '系统',
    reason: row.reason || row.detail || row.action, createdAt: localTime(row.createdAt)
  };
}

module.exports = { publicItem, mapItem, mineItem, itemDetail, claim, appointment, handover, report, log };
