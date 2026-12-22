const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { sandbox, suite } = require('./checks');
const cleanup = sandbox('v2');
const config = require('../src/config/app.config');
const { createApp } = require('../src/app');
const { closeDb } = require('../src/db/database');
const { all, one, run } = require('../src/utils/sql');
const { addMinutesIso, todayLocalDate } = require('../src/utils/time');
const { inferLocation } = require('../src/utils/locations');
const { processDue } = require('../src/services/appointments.service');
const { seed } = require('../../database/seed/seed');
const { client } = require('./test-client');
const { checkMatchingCases } = require('./v2-matching-cases');
const { section, check, finish } = suite('LF-085 二期后端自检', 'test:v2', 'LF-085-二期后端自检.md');

function checkUpgrade() {
  const filename = path.join(path.dirname(config.dbFile), 'v1.db');
  const db = new DatabaseSync(filename);
  try {
    for (const migration of fs.readdirSync(config.schemaDir).filter((name) => /^0(?:0[1-9]|1[0-2])_.+\.sql$/.test(name)).sort()) {
      db.exec(fs.readFileSync(path.join(config.schemaDir, migration), 'utf8'));
    }
    db.exec(`
      PRAGMA user_version = 1;
      INSERT INTO users(username,display_name,role,password_hash,password_salt,created_at,updated_at)
        VALUES('2000000001','旧库样本','STUDENT','fixture','fixture','before','before');
      INSERT INTO items(publisher_id,title,category,pickup_place,pickup_date,description,hidden_feature,
        item_status,mask_confirmed,submitted_at,created_at,updated_at)
        VALUES(1,'旧样例','生活用品',' 图书馆一楼  ','2026-01-01','描述','不可公开','AVAILABLE',1,'before','before','before'),
          (1,'模糊地点','生活用品','教学楼东侧','2026-01-01','描述','不可公开','PENDING_HANDOVER',1,'before','before','before');
      INSERT INTO notifications(user_id,item_id,notify_type,content,is_read,created_at)
        VALUES(1,1,'AVAILABLE','旧通知',1,'before');
      INSERT INTO users(username,display_name,role,password_hash,password_salt,created_at,updated_at)
        VALUES('2000000002','旧库认领人','STUDENT','fixture','fixture','before','before');
      INSERT INTO claims(item_id,user_id,lost_date,lost_place,description,claim_status,created_at,updated_at)
        VALUES(2,2,'2026-01-01','教学楼东侧','旧认领','SELECTED','before','before');
      INSERT INTO appointments(item_id,claim_id,proposer_id,start_at,end_at,place,appointment_status,
        reminded_at,created_at,updated_at)
        VALUES(2,1,1,'2026-01-01T04:00:00.000Z','2026-01-01T05:00:00.000Z','旧预约点','CONFIRMED',
          '2026-01-01T05:01:00.000Z','before','before');
    `);
    const tables = ['users', 'items', 'claims', 'appointments', 'notifications'];
    const columns = new Map(tables.map((table) => [table,
      db.prepare(`PRAGMA table_info(${table})`).all().map(({ name }) => name).join(',')]));
    const snapshot = () => tables.map((table) => db.prepare(`SELECT ${columns.get(table)} FROM ${table} ORDER BY id`).all());
    const v1 = snapshot();
    const migrate = () => execFileSync(process.execPath, [path.resolve(__dirname, '../src/db/migrate.js')],
      { env: { ...process.env, LOSTFOUND_DB: filename }, stdio: 'pipe' });
    migrate();
    assert.deepEqual(snapshot(), v1);
    assert.deepEqual(db.prepare('SELECT location_code FROM items ORDER BY id').all().map((row) => row.location_code),
      ['LIBRARY', 'OTHER']);
    assert.equal(db.prepare('SELECT pre_reminded_at FROM appointments').get().pre_reminded_at, null);
    db.prepare("UPDATE items SET location_code='TEACHING_A' WHERE id=1").run();
    migrate();
    assert.deepEqual(snapshot(), v1);
    assert.equal(db.prepare('SELECT location_code FROM items WHERE id=1').get().location_code, 'TEACHING_A');
    check('v1 升级保留原物品、预约、认领和通知，重复迁移保留主动选择',
      db.prepare('PRAGMA user_version').get().user_version === 2 && !db.prepare('PRAGMA foreign_key_check').all().length);
  } finally {
    db.close();
  }
}

async function checkLocations(visitor, publisher, admin) {
  check('存量地点全角归一、最长命中与并列回退规则', inferLocation(' Ａ教二楼 ') === 'TEACHING_A' &&
    inferLocation('综合楼自习室和图书馆') === 'COMPLEX_BUILDING' && inferLocation('A教与B教') === 'OTHER');
  const cup = await visitor.get('/items?location=COMPLEX_BUILDING&category=生活用品&q=保温杯&size=1');
  check('大厅组合地点、分类、关键词与分页', cup.total === 1 && cup.list[0]?.id === 4 &&
    (await visitor.get('/items?location=COMPLEX_BUILDING&category=生活用品&q=保温杯&size=1&page=2')).list.length === 0);
  const cupQuery = '/items?location=COMPLEX_BUILDING&category=生活用品&keyword=保温杯';
  const cupDate = cup.list[0].pickupDate;
  check('组合筛选与日期区间取交集，空地点等同于省略',
    (await visitor.get(cupQuery + '&pickupDateFrom=' + cupDate + '&pickupDateTo=' + cupDate)).total === 1 &&
    (await visitor.get(cupQuery + '&pickupDateFrom=' + todayLocalDate())).total === 0 &&
    (await visitor.get('/items?location=')).total === (await visitor.get('/items')).total);
  const legacyLocations = [
    ['图书馆一楼', 'LIBRARY'], ['图书馆三楼', 'LIBRARY'],
    ['综合楼自习室', 'COMPLEX_BUILDING'], ['大学生活动中心', 'STUDENT_ACTIVITY_CENTER'],
    ['操场东侧看台', 'PLAYGROUND_1'], ['体育馆入口', 'SPORTS_CENTER'],
    ...['一教南门', '教学楼东侧', '理科楼 204', '信息楼机房', '第二食堂门口', '北门自行车棚']
      .map((place) => [place, 'OTHER']),
  ];
  check('F1-AC4 的全部历史地点都按二期规格归类',
    legacyLocations.every(([place, expected]) => inferLocation(place) === expected));
  await visitor.get('/items?location=INVALID', 10001);
  const form = { title: '地点筛选自检', category: '生活用品', pickupPlace: 'A教学楼一楼',
    pickupDate: todayLocalDate(), description: '公开描述', hiddenFeature: '私密核验信息', photoMaskConfirmed: true };
  const legacy = await publisher.post('/items', form);
  await publisher.post('/items', { ...form, locationCode: 'INVALID' }, 10001);
  const explicit = await publisher.post('/items', { ...form, locationCode: 'OTHER' });
  check('旧版发布可自动归类，显式地点不被自由文本覆盖', legacy.locationCode === 'TEACHING_A' &&
    explicit.id !== legacy.id && explicit.locationCode === 'OTHER');
  await publisher.patch('/items/2', { locationCode: 'INVALID' }, 10001);
  const oldForm = one('SELECT * FROM items WHERE id=2');
  const images = all('SELECT path FROM item_images WHERE item_id=2 AND position IS NOT NULL ORDER BY position')
    .map(({ path }) => path);
  const oldSnapshot = [oldForm.title, oldForm.category, oldForm.pickupPlace, oldForm.pickupDate,
    oldForm.description, oldForm.hiddenFeature, images];
  const legacyHash = createHash('sha256').update(JSON.stringify(oldSnapshot)).digest('hex');
  run('UPDATE items SET sent_back_hash=? WHERE id=2', legacyHash);
  await publisher.post('/items/2/resubmit', {}, 10002);
  const changed = await publisher.patch('/items/2', { locationCode: 'LIBRARY' });
  assert.equal(changed.locationCode, 'LIBRARY');
  await publisher.post('/items/2/resubmit');
  const locationProbe = await admin.post('/admin/items/2/approve');
  check('只改楼栋也可重提审核并在公开详情回显', locationProbe.itemStatus === 'AVAILABLE' &&
    (await visitor.get('/items/2')).locationName === '图书馆');

  const map = await visitor.get('/map/items');
  assert.equal(map.locations.length, 27);
  for (const pin of [...map.locations, map.other]) {
    const hall = await visitor.get('/items?itemStatus=AVAILABLE&location=' + pin.code);
    assert.equal(pin.count, hall.total, pin.code);
    assert.deepEqual(pin.items.map(({ id }) => id), hall.list.map(({ id }) => id), pin.code);
    assert.ok(pin.items.every((item) => Object.keys(item).sort().join(',') ===
      'category,coverImageUrl,id,itemStatus,locationCode,pickupDate,pickupPlace,title'), pin.code);
  }
  check('地图 27 个地点与其他分组和大厅 AVAILABLE 一致，空点保留，字段符合白名单',
    map.locations.some(({ count }) => !count) && map.other.x === null);
  const filtered = await visitor.get('/map/items?category=生活用品&q=保温杯');
  check('地图按大厅相同口径做关键词和分类过滤', filtered.other.count === 0 &&
    filtered.locations.flatMap(({ items }) => items.map(({ id }) => id)).join() === '4');
}

async function checkReports(visitor, publisher, finder, admin) {
  const form = { category: '生活用品', locationCode: 'LIBRARY', keywords: '  ＵＳＢ，usb、蓝色！  ' };
  await visitor.post('/lost-reports', form, 20001);
  await admin.post('/lost-reports', form, 20002);
  await finder.post('/lost-reports', { userId: 1, ...form }, 10001);
  await finder.post('/lost-reports', { locationCode: 'LIBRARY' }, 10001);
  await finder.post('/lost-reports', { ...form, keywords: '一 二 三 四 五 六' }, 10001);
  await finder.post('/lost-reports', { ...form, lostDate: '9999-01-01' }, 10001);
  const created = await finder.post('/lost-reports', form);
  const url = '/lost-reports/' + created.id;
  assert.equal(created.keywords, 'usb 蓝色');
  assert.equal((await finder.get(url)).locationCode, 'LIBRARY');
  await publisher.get(url, 20003);
  await publisher.patch(url, { keywords: '越权' }, 20003);
  await publisher.post(url + '/close', {}, 20003);
  await publisher.post(url + '/reopen', {}, 20003);
  await publisher.send('DELETE', url, undefined, 20003);
  check('订阅接口使用实际会话，拦截伪造作者和其他学生查询、编辑、关闭、重开及删除',
    (await publisher.get('/lost-reports')).total === 0);

  const closed = (await finder.send('DELETE', url)).data;
  assert.equal(closed.status, 'CLOSED');
  assert.deepEqual(await finder.post(url + '/close'), closed);
  assert.equal((await finder.patch(url, { keywords: '改关键词' }, 10002)), null);
  const writes = await Promise.all(Array.from({ length: config.LOST_REPORT_ACTIVE_LIMIT_PER_USER + 1 },
    () => finder.send('POST', '/lost-reports', form, null)));
  const active = writes.filter(({ code }) => code === 0);
  assert.equal(active.length, config.LOST_REPORT_ACTIVE_LIMIT_PER_USER);
  assert.equal(writes.filter(({ code }) => code === 10001).length, 1);
  await finder.post(url + '/reopen', {}, 10001);
  await finder.post(`/lost-reports/${active[0].data.id}/close`);
  const reopened = await finder.post(url + '/reopen');
  check('并发创建与重新开启均校验上限，软关闭可重启，查询按状态分页',
    reopened.status === 'ACTIVE' && (await finder.get('/lost-reports?status=CLOSED&size=1')).total === 1 &&
    (await finder.patch(url, { category: null, keywords: '图书馆' })).keywords === '图书馆');
}

async function checkMatchNotice(finder, admin) {
  const itemId = 1;
  const receive = async () => (await finder.get('/notifications?size=50')).list
    .filter((notice) => notice.itemId === itemId && notice.notifyType === 'MATCH_FOUND');
  assert.equal((await receive()).length, 0);
  await admin.post('/admin/items/1/approve');
  await admin.post('/admin/items/1/approve');
  const notices = await receive();
  assert.equal(notices.length, 1);
  assert.match(notices[0].content, /藏蓝色双肩包/);
  assert.doesNotMatch(JSON.stringify(notices[0]), /书签|hiddenFeature|publisherId|appointmentId/);
  await finder.post(`/notifications/${notices[0].id}/read`);
  check('真实 HTTP 审核产生一条精简匹配通知，可打开公开详情并标记已读',
    (await receive())[0].isRead && (await finder.get('/items/1')).title === '藏蓝色双肩包');
}

async function checkReminders(publisher, finder, thirdParty) {
  const start = addMinutesIso(24 * 60);
  const end = addMinutesIso(15, start);
  const counts = (id) => one("SELECT count(*) AS n FROM notifications WHERE notify_type='MEETING_SOON' AND appointment_id=?", id).n;
  const setTime = (id) => run('UPDATE appointments SET start_at=?,end_at=? WHERE id=?', start, end, id);
  const live = one("SELECT id FROM appointments WHERE item_id=6 AND appointment_status='CONFIRMED'").id;
  const pending = one("SELECT id FROM appointments WHERE item_id=5 AND appointment_status='PENDING_REPLY'").id;
  const disputed = one("SELECT id FROM appointments WHERE item_id=7 AND appointment_status='CONFIRMED'").id;
  run("DELETE FROM notifications WHERE notify_type='MEETING_SOON' AND appointment_id=?", live);
  run('UPDATE appointments SET pre_reminded_at=NULL WHERE id=?', live);
  for (const id of [live, pending, disputed]) setTime(id);
  processDue(addMinutesIso(-31, start));
  assert.equal(counts(live), 0);
  processDue(addMinutesIso(-30, start));
  assert.equal(counts(live), 2);
  processDue(addMinutesIso(-29, start));
  closeDb();
  execFileSync(process.execPath, ['-e',
    "require('./src/services/appointments.service').processDue(process.argv[1])", addMinutesIso(-28, start)],
  { cwd: path.resolve(__dirname, '..'), stdio: 'pipe' });
  const partyNotices = await Promise.all([publisher, finder].map((party) => party.get('/notifications?size=50')));
  const outsider = await thirdParty.get('/notifications?size=50');
  check('31 分钟不提醒，30 分钟各提醒一次，多轮处理和进程重启不重发',
    counts(live) === 2 && one('SELECT item_status FROM items WHERE id=6').itemStatus === 'PENDING_HANDOVER');
  check('提醒仅双方可见，含物品和预约 ID、北京时间及地点',
    partyNotices.every(({ list }) => list.filter((notice) => notice.appointmentId === live &&
      notice.itemId === 6 && notice.content.includes('+08:00') && notice.content.includes('图书馆一楼服务台旁')).length === 1) &&
    !outsider.list.some((notice) => notice.appointmentId === live));
  assert.equal(counts(pending), 0);
  assert.equal(counts(disputed), 0);

  const proposedStart = addMinutesIso(48 * 60);
  const date = proposedStart.slice(0, 10);
  const proposal = await publisher.post(`/appointments/${live}/reschedule`,
    { startAt: date + 'T13:00:00+08:00', endAt: date + 'T14:00:00+08:00', place: '现教中心入口' });
  await finder.post(`/appointments/${proposal.id}/accept`);
  setTime(proposal.id);
  run('UPDATE appointments SET pre_reminded_at=NULL WHERE id=?', live);
  processDue(addMinutesIso(-29, start));
  assert.equal(counts(live), 2);
  assert.equal(counts(proposal.id), 2);
  await publisher.post(`/appointments/${proposal.id}/cancel`, { reason: '双方另约时间' });
  const extra = await publisher.post('/items/6/appointments',
    { startAt: date + 'T15:00:00+08:00', endAt: date + 'T16:00:00+08:00', place: '现教中心入口' });
  await finder.post(`/appointments/${extra.id}/accept`);
  setTime(extra.id);
  processDue(start);
  assert.equal(counts(extra.id), 0);
  await publisher.post(`/appointments/${extra.id}/cancel`, { reason: '双方另约时间' });
  processDue(addMinutesIso(-29, start));
  check('待回复、冻结、到点未提醒及取消的预约均跳过，确认改约后仅新方案提醒',
    counts(extra.id) === 0 && counts(pending) === 0 && counts(disputed) === 0 && counts(proposal.id) === 2);
}

let server;
async function main() {
  section('迁移与数据完整性');
  checkUpgrade();
  assert.equal(await seed(), true);
  section('LF-077 匹配规则与数据库通知');
  checkMatchingCases(check);
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const visitor = client('http://127.0.0.1:' + server.address().port);
  const [publisher, finder, thirdParty, admin] = await Promise.all(
    ['2023123456', '2023123457', '2023123458', 'admin'].map(visitor.login));
  section('地点筛选与校园地图 HTTP 回归');
  await checkLocations(visitor, publisher, admin);
  section('寻物订阅 HTTP 权限与校验');
  await checkMatchNotice(thirdParty, admin);
  await checkReports(visitor, publisher, finder, admin);
  section('交接提前提醒与改约取消');
  await checkReminders(publisher, finder, thirdParty);
  finish();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  cleanup();
});
