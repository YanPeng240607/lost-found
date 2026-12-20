// LF-003 仅使用虚构账号与本地示意图。默认只为新库填数据，不覆盖已有操作。
const { applySchema, resetDatabase } = require('../../backend/src/db/migrate');
const { getDb, closeDb, transaction } = require('../../backend/src/db/database');
const { hashPassword } = require('../../backend/src/utils/password');
const { nowIso, localTime } = require('../../backend/src/utils/time');
const { seedPhoto } = require('../../backend/scripts/seed-photos');
const users = require('../../backend/src/repos/users.repo');
const images = require('../../backend/src/repos/items.repo');
const items = require('../../backend/src/services/items.service');
const claims = require('../../backend/src/services/claims.service');
const appointments = require('../../backend/src/services/appointments.service');
const handovers = require('../../backend/src/services/handovers.service');
const reports = require('../../backend/src/services/reports.service');
const admin = require('../../backend/src/services/admin.service');

/**
 * 种子条目与前端 mock（items.mock.ts 1～28）对齐。
 * status 是“流程跑完后期望的物品状态”；imageIndex 对应 normalized/item-XX.jpg。
 * 终态条目（26 RETURNED、27 CLOSED、28 CLOSED_ABNORMAL）不配图，封面留空。
 */
const objects = [
  { title: '第二教学楼捡到深灰折叠雨伞', category: '生活用品', pickupPlace: '第二教学楼门厅伞架', pickupDate: '2026-12-19', description: '黑色折叠伞，收在花箱边，伞面有少量水渍，伞骨完好。', hiddenFeature: '伞柄内侧贴有一张快递标签', status: 'AVAILABLE', imageIndex: 1 },
  { title: '图书馆捡到佳能单反相机', category: '数码产品', pickupPlace: '图书馆三楼自习区', pickupDate: '2026-12-18', description: '黑色单反机身，带镜头和肩带，机身有使用痕迹。', hiddenFeature: '机身底部刻有姓名字母', status: 'CLAIMING', imageIndex: 2 },
  { title: '综合楼捡到棕色帆布托特包', category: '生活用品', pickupPlace: '综合楼一楼长椅', pickupDate: '2026-12-18', description: '帆布托特包，正面有向日葵刺绣，包内放着一本笔记。', hiddenFeature: '包内笔记本写有姓名班级', status: 'PENDING_HANDOVER', imageIndex: 3 },
  { title: '宿舍楼下捡到两把钥匙串', category: '其他', pickupPlace: '7 号宿舍楼下车棚', pickupDate: '2026-12-17', description: '两把钥匙串在一起，带红色布艺挂件，挂扣有磨损。', hiddenFeature: '钥匙扣背面刻有门牌号', status: 'SENT_BACK', imageIndex: 4 },
  { title: '三教捡到一摞教材', category: '书籍资料', pickupPlace: '第三教学楼 204 教室', pickupDate: '2026-12-17', description: '旧书用细绳捆扎，书边有彩色标签，页角轻微卷起。', hiddenFeature: '封面扉页写着姓名首字母', status: 'AVAILABLE', imageIndex: 5 },
  { title: '东操场捡到黄色拉杆行李箱', category: '生活用品', pickupPlace: '东操场看台旁', pickupDate: '2026-12-16', description: '亮黄色 20 寸拉杆箱，侧边挂有碎花小包，轮子完好。', hiddenFeature: '箱内贴有姓名贴纸', status: 'CLAIMING', imageIndex: 6 },
  { title: '活动中心捡到薄荷绿拉杆箱', category: '生活用品', pickupPlace: '大学生活动中心门口', pickupDate: '2026-12-16', description: '浅薄荷绿拉杆箱，伸缩拉杆顺畅，箱体有一处轻微蹭痕。', hiddenFeature: '箱子把手内侧贴有号码贴', status: 'AVAILABLE', imageIndex: 7 },
  { title: '图书馆南门捡到碎花长柄伞', category: '生活用品', pickupPlace: '图书馆南门雨棚下', pickupDate: '2026-12-15', description: '彩色碎花长柄伞，撑开后有圆形纹样，伞骨完好。', hiddenFeature: '伞套内侧绣有姓氏', status: 'AVAILABLE', imageIndex: 8 },
  { title: '图书馆捡到一摞旧书', category: '书籍资料', pickupPlace: '图书馆二楼自习桌', pickupDate: '2026-12-15', description: '四本旧书叠放，封面偏深，玻璃桌面留有书影。', hiddenFeature: '其中一本扉页夹着便签', status: 'AVAILABLE', imageIndex: 9 },
  { title: '综合楼自习室捡到保温杯', category: '生活用品', pickupPlace: '综合楼自习室靠窗座位', pickupDate: '2026-12-14', description: '银色保温杯配小杯盖，杯身无明显划痕，约 500ml。', hiddenFeature: '杯底贴有宿舍号', status: 'AVAILABLE', imageIndex: 10 },
  { title: '北门车棚捡到单把钥匙', category: '其他', pickupPlace: '北门自行车棚车篮', pickupDate: '2026-12-14', description: '一把黄铜色钥匙，串着圆珠链，钥匙柄有磨痕。', hiddenFeature: '钥匙柄刻有宿舍门牌', status: 'AVAILABLE', imageIndex: 11 },
  { title: '二食堂门口捡到拼色折叠伞', category: '生活用品', pickupPlace: '第二食堂门口绿植旁', pickupDate: '2026-12-13', description: '黄、红、白拼色折叠伞，收在灌木丛边，伞面干燥。', hiddenFeature: '伞柄缠有一根深色绳', status: 'AVAILABLE', imageIndex: 12 },
  { title: '图书馆捡到教材与画册', category: '书籍资料', pickupPlace: '图书馆三楼书架旁', pickupDate: '2026-12-13', description: '书架上散放的教材和画册，封面有涂鸦标签。', hiddenFeature: '书脊处写有姓名缩写', status: 'AVAILABLE', imageIndex: 13 },
  { title: '体育馆捡到浅绿双肩小包', category: '生活用品', pickupPlace: '体育馆入口长椅', pickupDate: '2026-12-12', description: '浅薄荷绿小型双肩包，肩带可调节，拉链顺滑。', hiddenFeature: '包内夹层有一张超市小票', status: 'AVAILABLE', imageIndex: 14 },
  { title: '体育馆捡到米色西装外套', category: '衣物', pickupPlace: '体育馆更衣室挂钩', pickupDate: '2026-12-12', description: '米色平驳领外套，挂在衣架上，袖口干净无污渍。', hiddenFeature: '内衬领口缝有姓名布标', status: 'AVAILABLE', imageIndex: 15 },
  { title: '一教捡到黑色单反相机', category: '数码产品', pickupPlace: '第一教学楼大厅', pickupDate: '2026-12-11', description: '黑色单反机身，放在红色桌面上，镜头已盖好。', hiddenFeature: '机身底部刻有姓名字母', status: 'PENDING_AUDIT', imageIndex: 16 },
  { title: '西操场捡到深蓝胸包', category: '生活用品', pickupPlace: '西操场跑道边', pickupDate: '2026-12-11', description: '深蓝色斜挎胸包，侧面有品牌织标，肩带可调节。', hiddenFeature: '包内口袋有一张学生卡', status: 'AVAILABLE', imageIndex: 17 },
  { title: '综合楼捡到黑色保温杯', category: '生活用品', pickupPlace: '综合楼走廊石墙旁', pickupDate: '2026-12-10', description: '黑色随行杯，杯身印有手写体字样，杯盖为旋盖。', hiddenFeature: '杯底贴有姓名贴纸', status: 'AVAILABLE', imageIndex: 18 },
  { title: '一食堂捡到浅绿色手提包', category: '生活用品', pickupPlace: '一食堂二楼取餐处', pickupDate: '2026-12-10', description: '浅绿色手提包，玳瑁色手柄，挂有流苏和蝴蝶挂饰。', hiddenFeature: '包内有一张购书小票', status: 'AVAILABLE', imageIndex: 19 },
  { title: '教学楼捡到黄色折叠雨伞', category: '生活用品', pickupPlace: '教学楼走廊墙角', pickupDate: '2026-12-09', description: '亮黄色折叠伞，斜靠在墙角，伞尖朝向地面。', hiddenFeature: '伞套内侧写有手机号后四位', status: 'AVAILABLE', imageIndex: 20 },
  { title: '宿舍楼下捡到玫粉双肩包', category: '生活用品', pickupPlace: '宿舍楼下快递柜旁', pickupDate: '2026-12-09', description: '玫粉色双肩包，方形前袋，拉链头为黑色。', hiddenFeature: '包内夹层有校园卡', status: 'AVAILABLE', imageIndex: 21 },
  { title: '图书馆捡到透明玻璃茶杯', category: '生活用品', pickupPlace: '图书馆一楼休息区', pickupDate: '2026-12-08', description: '雕花透明玻璃杯，配玻璃碟，杯身有竖向纹路。', hiddenFeature: '杯底刻有姓名缩写', status: 'AVAILABLE', imageIndex: 22 },
  { title: '计算中心捡到白色手机', category: '数码产品', pickupPlace: '计算中心 A 区机位', pickupDate: '2026-12-08', description: '白色直板手机，背面三摄，边框完好，已锁屏。', hiddenFeature: '手机备忘录有姓名备注', status: 'AVAILABLE', imageIndex: 23 },
  { title: '信息楼机房捡到墨绿色手机', category: '数码产品', pickupPlace: '信息楼机房', pickupDate: '2026-12-07', description: '墨绿色直板手机，单摄镜头，背面有轻微手印。', hiddenFeature: '手机壳内侧写有学号', status: 'AVAILABLE', imageIndex: 24 },
  { title: '图书馆捡到白绳钥匙串', category: '其他', pickupPlace: '图书馆三楼阅览桌', pickupDate: '2026-12-07', description: '两把钥匙系在白色编织绳上，绳结整齐，挂扣银色。', hiddenFeature: '其中一把钥匙对应宿舍门', status: 'AVAILABLE', imageIndex: 25 },
  { title: '东操场捡到篮球', category: '其他', pickupPlace: '东操场篮球场', pickupDate: '2026-11-24', description: '标准 7 号球，已交接给失主，发布关闭。', hiddenFeature: '球身用马克笔写了班级简称', status: 'RETURNED', imageIndex: 25 },
  { title: '一食堂捡到校园卡（已关闭）', category: '证件卡片', pickupPlace: '第一食堂一楼收银台', pickupDate: '2026-11-18', description: '发布者已与失主当面确认并关闭发布。', hiddenFeature: '卡面贴有银杏叶贴纸', status: 'CLOSED', imageIndex: 22, closeReason: '已由失主当场认领，发布者关闭' },
  { title: '东操场捡到蓝牙音箱（争议关闭）', category: '数码产品', pickupPlace: '东操场看台后排', pickupDate: '2026-11-15', description: '双方就交接是否完成存在争议，证据不足，保留申诉入口。', hiddenFeature: '音箱底部有一道划痕', status: 'CLOSED_ABNORMAL', imageIndex: 16, closeReason: '证据不足，双方说法不一致' },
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

function claimItem(actor, itemId, row) {
  return claims.createClaim(actor, itemId, {
    lostDate: row.pickupDate,
    lostPlace: row.pickupPlace,
    description: row.hiddenFeature,
  });
}

function arrangeHandover(publisher, applicant, itemId, plan) {
  const proposal = appointments.proposeAppointment(publisher, itemId, plan);
  const appointment = appointments.acceptAppointment(applicant, proposal.id);
  return appointment.handoverId;
}

function populate(photos) {
  const [manager, li, wang, chen, zhou, ning] = addUsers();
  // 发布者轮换；认领/交接流程里需要用到的条目统一由小李(li)发布，方便申请人对照。
  const publishers = [li, li, li, chen, li, li, zhou, li, chen, li, zhou, wang, li, chen, li, ning, li, wang, chen, li, ning, li, wang, chen, li, li, li, li];

  const date = (days) => localTime(new Date(Date.now() + days * 86400000).toISOString()).slice(0, 10);
  const plan = { place: '图书馆一楼服务台旁', startAt: date(1) + 'T14:00:00+08:00',
    endAt: date(1) + 'T15:00:00+08:00', note: '请带上能证明归属的材料' };

  const ids = objects.map((row, index) => {
    const actor = publishers[index];
    const item = items.createItem(actor, { title: row.title, category: row.category,
      pickupPlace: row.pickupPlace, description: row.description, hiddenFeature: row.hiddenFeature,
      pickupDate: row.pickupDate, photoMaskConfirmed: true });
    if (row.imageIndex) {
      const photo = photos[row.imageIndex - 1];
      const url = images.stageImage(item.id, { ...photo,
        path: `/uploads/items/${item.id}_demo.jpg`, createdAt: nowIso() }, 1);
      items.updateItem(actor, item.id, { images: [url] });
    }
    // PENDING_AUDIT 留给后台审核演示；SENT_BACK 走退回流程；其余公开条目先过审。
    if (row.status === 'SENT_BACK') {
      admin.sendBackItem(manager, item.id, { reason: '请补充大致拾得位置，并检查姓名是否已遮挡' });
    } else if (row.status !== 'PENDING_AUDIT') {
      admin.approveItem(manager, item.id);
    }
    return item.id;
  });

  // 2：认领处理中（已选定一份，另一份暂挂）
  claimItem(wang, ids[1], objects[1]);
  const claimCamera = claimItem(chen, ids[1], objects[1]);
  claims.approveClaim(li, claimCamera.id);

  // 6：认领处理中（已选定，未约交接）
  const claimSuitcase = claimItem(wang, ids[5], objects[5]);
  claims.approveClaim(li, claimSuitcase.id);

  // 3：待交接（已选定并确认预约，交接单已生成，尚未核销）
  const claimTote = claimItem(wang, ids[2], objects[2]);
  claims.approveClaim(li, claimTote.id);
  arrangeHandover(li, wang, ids[2], plan);

  // 26：已归还（走完预约、开始交接、核销完成；另一份暂挂随归还结束）
  claimItem(chen, ids[25], objects[25]);
  const claimBall = claimItem(wang, ids[25], objects[25]);
  claims.approveClaim(li, claimBall.id);
  const handoverBall = arrangeHandover(li, wang, ids[25], plan);
  const started = handovers.startHandover(li, handoverBall);
  handovers.redeemHandover(wang, 'seed-completed-26', { handoverId: handoverBall,
    code: started.code, confirmedReceived: true });

  // 27：已关闭（发布者声明已归还，主动关闭）
  items.closeItem(li, ids[26], { declaration: 'HANDED_TO_OWNER', reason: objects[26].closeReason });

  // 28：争议关闭（交接异常上报 → 管理员维持争议 → 异常关闭）
  const claimSpeaker = claimItem(zhou, ids[27], objects[27]);
  claims.approveClaim(li, claimSpeaker.id);
  const handoverSpeaker = arrangeHandover(li, zhou, ids[27], plan);
  const report = reports.createReport(li, { reportType: 'HANDOVER_ABNORMAL', handoverId: handoverSpeaker,
    abnormalReason: 'OTHER', description: '双方对是否交付说法不一致，请核查。' });
  admin.handleReport(manager, report.id, { action: 'MARK_DISPUTED', reason: '证据不足，保留争议记录' });
  admin.closeAbnormalItem(manager, ids[27], { reason: objects[27].closeReason });

  // 其余申请状态演示：待核验、待补充、已拒绝、复核中
  claimItem(chen, ids[4], objects[4]);
  const supplement = claimItem(chen, ids[9], objects[9]);
  claims.requestSupplement(li, supplement.id, { reason: '请补充杯身或杯底的个人标记' });
  const rejected = claimItem(chen, ids[14], objects[14]);
  claims.rejectClaim(li, rejected.id, { reason: '现有证明不足，请补充可核对的购买记录' });
  const appealed = claimItem(wang, ids[13], objects[13]);
  claims.rejectClaim(chen, appealed.id, { reason: '现有证明不足，暂未通过' });
  claims.appealClaim(wang, appealed.id, { reason: '可以补充洗标和购买记录，请复核' });
}

async function seed({ reset = false } = {}) {
  if (reset) resetDatabase();
  applySchema();
  const db = getDb();
  const hasData = () => db.prepare('SELECT 1 FROM users LIMIT 1').get();
  if (hasData()) return false;
  const photos = await Promise.all(Array.from({ length: 25 }, (_, index) => seedPhoto(index + 1)));
  return transaction(() => {
    if (hasData()) return false;
    populate(photos);
    return true;
  });
}

if (require.main === module) {
  seed({ reset: process.argv.includes('--reset') }).then((created) => {
    console.log(created ? '已生成 7 个演示账号与 28 件物品（含终态记录）。' : '数据库已有账号，保留现有数据。');
  }).catch((error) => {
    console.error('初始化失败', error);
    process.exitCode = 1;
  }).finally(closeDb);
}

module.exports = { seed };
