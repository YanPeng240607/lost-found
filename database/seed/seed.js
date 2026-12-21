// LF-003 仅使用虚构账号与本地示意图。默认只为新库填数据，不覆盖已有操作。
const { applySchema, resetDatabase } = require('../../backend/src/db/migrate');
const { getDb, closeDb, transaction } = require('../../backend/src/db/database');
const { hashPassword } = require('../../backend/src/utils/password');
const { nowIso, addMinutesIso, localTime } = require('../../backend/src/utils/time');
const { seedPhoto } = require('../../backend/scripts/seed-photos');
const users = require('../../backend/src/repos/users.repo');
const images = require('../../backend/src/repos/items.repo');
const items = require('../../backend/src/services/items.service');
const claims = require('../../backend/src/services/claims.service');
const appointments = require('../../backend/src/services/appointments.service');
const handovers = require('../../backend/src/services/handovers.service');
const reports = require('../../backend/src/services/reports.service');
const admin = require('../../backend/src/services/admin.service');
const lostReports = require('../../backend/src/services/lost-reports.service');

const objects = [
  ['藏蓝色双肩包', '生活用品', '图书馆一楼', '靠窗座位旁，拉链上有挂饰。', '内袋有蓝色书签'],
  ['深蓝长柄伞', '生活用品', '一教南门', '放在门边伞架上，木质弯柄。', '伞骨有一处红线'],
  ['校园一卡通', '证件卡片', '第二食堂门口', '透明卡套，背面有一张贴纸。', '背面是银杏叶贴纸'],
  ['白色保温杯', '生活用品', '综合楼自习室', '白色杯身，带提环，约半升。', '杯底写着 B17'],
  ['白色蓝牙耳机', '数码产品', '操场东侧看台', '耳机和充电盒在一起。', '右耳有小星星贴纸'],
  ['科学计算器', '数码产品', '理科楼 204', '灰黑色计算器，带保护盖。', '盖子内侧写有公式'],
  ['金属钥匙串', '生活用品', '北门自行车棚', '带一枚圆形挂件，放在车篮里。', '三把钥匙和月亮挂件'],
  ['黑框眼镜', '生活用品', '图书馆三楼', '黑色方框，放在阅览桌上。', '左镜腿有磨痕'],
  ['高等数学教材', '书籍资料', '教学楼东侧', '上册，书边贴有彩色标签。', '第 58 页夹着便签'],
  ['头戴式耳机', '数码产品', '大学生活动中心', '深色耳罩，可折叠收纳。', '头梁内侧有刻字'],
  ['浅灰色外套', '衣物', '体育馆入口', '灰色连帽拉链外套，落在长椅上。', '左口袋有一枚校徽'],
  ['银色 U 盘', '数码产品', '信息楼机房', '银色旋转式外壳，带短挂绳。', '尾部贴着红色圆点']
];

function addUsers() {
  const names = ['管理员', '小李', '小王', '陈同学', '小周', '阿宁', '小吴'];
  return names.map((displayName, index) => {
    const { hash, salt } = hashPassword('Lf12345678');
    const now = nowIso();
    const id = users.create({ username: index ? String(2023123455 + index) : 'admin', displayName,
      role: index ? 'STUDENT' : 'ADMIN', accountStatus: index === 6 ? 'LIMITED' : 'ACTIVE',
      passwordHash: hash, passwordSalt: salt, createdAt: now, updatedAt: now });
    return users.findById(id);
  });
}

function populate(photos) {
  const [manager, li, wang, chen, zhou, ning] = addUsers();
  const date = (days) => localTime(new Date(Date.now() + days * 86400000).toISOString()).slice(0, 10);
  lostReports.create(chen, { category: '生活用品', locationCode: 'COMPLEX_BUILDING', keywords: '保温杯' });
  lostReports.create(chen, { category: '生活用品', locationCode: 'LIBRARY', keywords: '双肩包' });
  const owners = [li, li, li, li, li, li, li, li, wang, zhou, wang, ning];
  const ids = objects.map(([title, category, pickupPlace, description, hiddenFeature], index) => {
    const actor = owners[index];
    const item = items.createItem(actor, { title, category, pickupPlace, description, hiddenFeature,
      pickupDate: date(-(index % 6 + 1)), photoMaskConfirmed: true });
    const url = images.stageImage(item.id, { ...photos[index],
      path: `/uploads/items/${item.id}_demo.jpg`, createdAt: nowIso() }, 1);
    items.updateItem(actor, item.id, { images: [url] });
    if (index === 1) admin.sendBackItem(manager, item.id, { reason: '请补充大致拾得位置，并检查伞柄处的姓名是否已遮挡' });
    if (index > 1) admin.approveItem(manager, item.id);
    return item.id;
  });
  const claim = (number, actor, description) => claims.createClaim(actor, ids[number - 1], {
    lostDate: date(-7), lostPlace: objects[number - 1][2], description
  });
  const plan = { place: '图书馆一楼服务台旁', startAt: date(1) + 'T14:00:00+08:00',
    endAt: date(1) + 'T15:00:00+08:00', note: '请带上能证明归属的材料' };
  const soonStart = localTime(addMinutesIso(20));
  const soonEnd = localTime(addMinutesIso(50));
  const soon = soonStart.slice(0, 10) === soonEnd.slice(0, 10)
    ? { ...plan, startAt: soonStart, endAt: soonEnd } : plan;
  // 现场异常和历史交接使用当日时段，科学计算器使用即将开始的预约。
  const localNow = localTime(nowIso());
  const session = {
    ...plan,
    startAt: localNow.slice(0, 13) + ':00:00+08:00',
    endAt: date(0) + 'T23:59:59.999+08:00'
  };
  function arrange(number, applicant, accept = true) {
    const publisher = owners[number - 1];
    const selected = claim(number, applicant, objects[number - 1][4]);
    claims.approveClaim(publisher, selected.id);
    let when = number === 6 ? soon : plan;
    if ([7, 8, 10].includes(number) && Date.parse(session.endAt) > Date.now() + 5000) when = session;
    const row = appointments.proposeAppointment(publisher, ids[number - 1], when);
    return accept ? appointments.acceptAppointment(applicant, row.id).handoverId : row.id;
  }
  claim(3, wang, '卡套背面贴了一片银杏叶');
  claim(3, chen, '透明卡套，边角有细小划痕');
  const cup = claim(4, wang, '白色保温杯，带提环');
  claims.requestSupplement(li, cup.id, { reason: '请说明杯底是否有个人标记' });
  claim(5, chen, '充电盒表面有磨损');
  arrange(5, wang, false);
  claim(6, chen, '盖子上有一张小贴纸');
  arrange(6, wang);
  const dispute = arrange(7, wang);
  reports.createReport(li, { reportType: 'HANDOVER_ABNORMAL', handoverId: dispute,
    abnormalReason: 'HANDED_NOT_CONFIRMED', description: '物品已交给对方，现场断网，尚未确认。' });
  claim(8, chen, '黑色方框，鼻托有磨损');
  const finished = arrange(8, wang);
  const { code } = handovers.startHandover(li, finished);
  handovers.redeemHandover(wang, 'seed-completed-8', { handoverId: finished, code, confirmedReceived: true });
  claim(9, zhou, '书页中夹着便签');
  items.closeItem(wang, ids[8], { declaration: 'HANDED_TO_OWNER' });
  const issue = arrange(10, li);
  const original = reports.createReport(zhou, { reportType: 'HANDOVER_ABNORMAL', handoverId: issue,
    abnormalReason: 'OTHER', description: '双方对是否交付说法不一致，请核查。' });
  admin.handleReport(manager, original.id, { action: 'MARK_DISPUTED', reason: '证据不足，保留争议记录' });
  admin.closeAbnormalItem(manager, ids[9], { reason: '双方说法不一致，现有材料无法确认交付' });
  const appeal = claim(11, li, '灰色外套，口袋里有东西');
  claims.rejectClaim(wang, appeal.id, { reason: '现有证明不足' });
  claims.appealClaim(li, appeal.id, { reason: '可以补充洗标和购买记录，请复核' });
  const rejected = claim(12, chen, '黑色挂绳且侧面有标记');
  claims.rejectClaim(ning, rejected.id, { reason: '特征与实物不符' });
  reports.createReport(wang, { reportType: 'FAKE_PUBLISH', itemId: ids[11],
    description: '同一物品疑似重复发布，请管理员核实。' });
}

async function seed({ reset = false } = {}) {
  if (reset) resetDatabase();
  applySchema();
  const db = getDb();
  const hasData = () => db.prepare('SELECT 1 FROM users LIMIT 1').get();
  if (hasData()) return false;
  const photos = await Promise.all(objects.map((_, index) => seedPhoto(index + 1)));
  return transaction(() => {
    if (hasData()) return false;
    populate(photos);
    return true;
  });
}

if (require.main === module) {
  seed({ reset: process.argv.includes('--reset') }).then((created) => {
    console.log(created ? '已生成 7 个演示账号与 12 件物品。' : '数据库已有账号，保留现有数据。');
  }).catch((error) => {
    console.error('初始化失败', error);
    process.exitCode = 1;
  }).finally(closeDb);
}

module.exports = { seed };
