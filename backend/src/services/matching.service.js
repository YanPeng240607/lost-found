const { MATCH_SCORE_THRESHOLD } = require('../config/app.config');
const reports = require('../repos/lost-reports.repo');
const { nowIso } = require('../utils/time');
const { locationByCode, inferLocation, normalizeText } = require('../utils/locations');
const { splitKeywords } = require('../utils/match-keywords');
const { notifyUser } = require('./notifications.service');

const DATE_SCORES = [[1, 10], [3, 7], [7, 4], [14, 2]];
const DAY_MS = 24 * 60 * 60 * 1000;

function scoreLocation(reportCode, itemCode) {
  const reportZone = locationByCode.get(reportCode)?.zone;
  const itemZone = locationByCode.get(itemCode)?.zone;
  if (!reportZone || !itemZone) return 0;
  if (reportCode === itemCode) return 25;
  return reportZone === itemZone ? 10 : 0;
}

function scoreMatch(report, item) {
  const reportCategory = normalizeText(report.category);
  const category = reportCategory && reportCategory !== '其他' && reportCategory === normalizeText(item.category) ? 40 : 0;
  const itemCode = locationByCode.has(item.locationCode) ? item.locationCode : inferLocation(item.pickupPlace);
  const location = scoreLocation(report.locationCode, itemCode);
  const haystack = normalizeText(item.title) + ' ' + normalizeText(item.description);
  const tokens = splitKeywords(report.keywords);
  const hits = tokens.filter((token) => haystack.includes(token));
  const keyword = tokens.length ? Math.round(25 * hits.length / tokens.length) : 0;
  const days = report.lostDate ? Math.abs(Date.parse(item.pickupDate) - Date.parse(report.lostDate)) / DAY_MS : Infinity;
  const date = DATE_SCORES.find(([lastDay]) => days <= lastDay)?.[1] ?? 0;
  return { category, location, keyword, date, total: category + location + keyword + date };
}

// 由审核事务调用，状态变更、去重标记和每条通知一起提交。
function notifyForApprovedItem(item) {
  if (item.itemStatus !== 'AVAILABLE') return;
  for (const report of reports.matchCandidates(item.publisherId)) {
    if (scoreMatch(report, item).total < MATCH_SCORE_THRESHOLD) continue;
    if (!reports.recordMatch(report.id, item.id, nowIso())) continue;
    notifyUser(report.userId, {
      itemId: item.id,
      type: 'MATCH_FOUND',
      content: `有一件疑似与你的寻物提醒相符的物品已上架：${item.title}（${item.category}，${item.pickupPlace}）。请查看详情，是否认领由你决定。`
    });
  }
}

module.exports = { scoreMatch, notifyForApprovedItem };
