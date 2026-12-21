// 时间点入库存 UTC。出参统一为学校所在时区，纯日期不转换。
const { COLLEGE_TIMEZONE } = require('../config/app.config');
const offsetMs = (Number(COLLEGE_TIMEZONE.slice(1, 3)) * 60 + Number(COLLEGE_TIMEZONE.slice(4))) *
  (COLLEGE_TIMEZONE.startsWith('-') ? -1 : 1) * 60_000;

const nowIso = () => new Date().toISOString();
const addMinutesIso = (minutes, now = nowIso()) => new Date(Date.parse(now) + minutes * 60_000).toISOString();
const addHoursIso = (hours) => addMinutesIso(hours * 60);
const isPast = (iso) => Boolean(iso) && Date.parse(iso) <= Date.now();

function localTime(iso) {
  if (!iso) return null;
  return new Date(Date.parse(iso) + offsetMs).toISOString().slice(0, -1) + COLLEGE_TIMEZONE;
}

function todayLocalDate() {
  return localTime(nowIso()).slice(0, 10);
}

function isDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function utcInstant(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value) ||
      !isDateString(value.slice(0, 10)) || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

module.exports = { nowIso, addMinutesIso, addHoursIso, isPast, localTime, isDateString, todayLocalDate, utcInstant };
