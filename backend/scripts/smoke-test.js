// LF-041 ～ LF-049。走真实 HTTP 和临时 SQLite，不依赖前端 Mock 或现有演示库。
const { sandbox, suite } = require('./checks');
const cleanup = sandbox('http');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { client } = require('./test-client');
const { createApp } = require('../src/app');
const { seed } = require('../../database/seed/seed');
const { getDb } = require('../src/db/database');
const { localTime, todayLocalDate, addHoursIso } = require('../src/utils/time');
const limits = require('../src/config/app.config');
const { section, check, finish } = suite('R3 后端接口回归记录', 'smoke', '后端冒烟测试记录.md');

const absent = (row, keys) => keys.split(' ').every((key) => !Object.hasOwn(row, key));
const denied = async (name, request) => check(name, (await request) === null);
const note = { reason: '演示核查，双方已补充情况说明' };
const appointment = { startAt: localTime(addHoursIso(48)).slice(0,10) + 'T10:00:00+08:00',
  endAt: localTime(addHoursIso(48)).slice(0,10) + 'T11:00:00+08:00', place: '校史馆服务台', note: '请当面核对' };
const form = { title: '蓝色帆布袋', category: '生活用品', pickupPlace: '图书馆北门', pickupDate: todayLocalDate(),
  description: '一只浅蓝色的帆布袋', hiddenFeature: '内侧有橙色标签S26', photoMaskConfirmed: true };
const claim = { lostDate: todayLocalDate(), lostPlace: '图书馆', description: '里面有贴纸' };
function upload(bytes, flag = 'true', name = 'masked.png', mime = 'image/png') {
  const data = new FormData();
  if (flag) data.set('photoMaskConfirmed', flag);
  data.set('file', new Blob([bytes], { type: mime }), name);
  return data;
}
let server;
async function main() {
  await seed();
  const db = getDb();
  const scalar = (sql, ...params) => Object.values(db.prepare(sql).get(...params))[0];
  const status = (id) => scalar('SELECT item_status FROM items WHERE id=?', id);
  const state = (id) => scalar('SELECT claim_status FROM claims WHERE id=?', id);
  const logs = () => scalar('SELECT count(*) FROM operation_logs');
  const notices = () => scalar('SELECT count(*) FROM notifications');
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const visitor = client(origin);
  section('LF-040、LF-041 服务与会话');
  check('健康检查响应带业务码、消息、数据、追踪号，禁止缓存', Boolean(await visitor.get('/health')));
  await denied('不存在的 API 统一返回 30001 和 HTTP 404', visitor.get('/unknown', 30001));
  await denied('损坏的 JSON 返回 10001', visitor.post('/items', '{', 10001));
  await denied('未登录写入返回 20001 和 HTTP 401', visitor.post('/items', form, 20001));
  await denied('未登录不能查后台', visitor.get('/admin/items', 20001));
  await denied('失效会话无法读取身份', client(origin, 'expired').get('/auth/me', 20001));
  const registration = { account: '2099123456', password: 'DemoPass77', nickname: '杨同学' };
  await denied('注册不能指定管理员角色', visitor.post('/auth/register', { ...registration, role: 'ADMIN' }, 10001));
  await denied('短学号无法注册', visitor.post('/auth/register', { ...registration, account: '234' }, 10001));
  await denied('纯数字昵称无法注册', visitor.post('/auth/register', { ...registration, nickname: '2026' }, 10001));
  await denied('弱密码无法注册', visitor.post('/auth/register', { ...registration, password: '12345678' }, 10001));
  const joined = await visitor.post('/auth/register', registration);
  check('注册仅生成学生身份和有期限的会话', joined.user.role === 'STUDENT' &&
    joined.user.studentNo === registration.account && Date.parse(joined.expiresAt) > Date.now() &&
    absent(joined.user,'password passwordHash passwordSalt'));
  check('会话表中只有令牌摘要', scalar('SELECT token_hash FROM sessions WHERE user_id=?', joined.user.id) !== joined.token);
  await denied('归一化全角数字后仍不能重复注册', visitor.post('/auth/register',
    { ...registration, account: '２０９９１２３４５６' }, 30008));
  const fresh = client(origin, joined.token);
  check('当前身份取自会话', (await fresh.get('/auth/me')).nickname === registration.nickname);
  await fresh.post('/auth/logout');
  await denied('登出后旧令牌立即失效', fresh.get('/auth/me', 20001));
  await denied('密码不匹配无法登录', visitor.post('/auth/login', { account: 'admin', password: 'wrong' }, 10001));
  await denied('受限演示账号无法登录', visitor.post('/auth/login',
    { account: '2023123461', password: 'Lf12345678' }, 20002));
  const sessionCount = scalar('SELECT count(*) FROM sessions');
  await denied('学生不能从管理员入口获取会话', visitor.post('/auth/login',
    { account: '2023123456', password: 'Lf12345678', expectedRole: 'ADMIN' }, 20002));
  check('角色入口不符不新建会话', scalar('SELECT count(*) FROM sessions') === sessionCount);
  const [admin, li, wang, chen, zhou, ning] = await Promise.all(
    ['admin','2023123456','2023123457','2023123458','2023123459','2023123460'].map(visitor.login));
  const manager = await admin.get('/auth/me');
  check('管理员无学生学号且无分级字段', manager.role === 'ADMIN' && absent(manager,'studentNo level roleLevel'));
  check('学生登录可读取本人昵称和学号', (await li.get('/auth/me')).studentNo === '2023123456');
  await denied('学生进入后台返回 20002 和 HTTP 403', li.get('/admin/items', 20002));
  await denied('学生不能查询账号清单', wang.get('/admin/users', 20002));
  await denied('学生不能代处理举报', wang.post('/admin/reports/1/handle', note, 20002));
  await denied('管理员不能代学生发布', admin.post('/items', form, 20002));
  await denied('管理员不能单独审批认领', admin.post('/claims/1/approve', {}, 20002));
  await denied('管理员不能代任一方接受预约', admin.post('/appointments/1/accept', {}, 20002));
  check('后台账号查询不返回凭证', (await admin.get('/admin/users')).list.every((u) =>
    absent(u,'password passwordSalt passwordHash token tokenHash')));

  section('LF-043 大厅、筛选与最小披露');
  const hall = await visitor.get('/items');
  check('大厅仅列出三类公开状态', hall.total === 7 && hall.list.every((r) =>
    ['AVAILABLE','CLAIMING','PENDING_HANDOVER'].includes(r.itemStatus)));
  check('公开列表逐字段白名单',
    hall.list.every((r) => Object.keys(r).sort().join(',') ===
      'category,coverImageUrl,createdAt,description,id,itemStatus,locationCode,locationName,pickupDate,pickupPlace,title'));
  check('公开封面全部是相对路径', hall.list.every((r) => r.coverImageUrl.startsWith('/uploads/items/')));
  check('搜索按地点匹配', (await visitor.get('/items?keyword=理科楼')).list[0].id === 6);
  check('搜索不匹配隐藏答案', (await visitor.get('/items?keyword=B17')).total === 0);
  check('按分类筛选', (await visitor.get('/items?category=数码产品')).total === 3);
  const day = hall.list[0].pickupDate;
  const dates = await visitor.get('/items?pickupDateFrom=' + day + '&pickupDateTo=' + day);
  check('日期筛选首尾均包含', dates.total >= 1 && dates.list.every((r) => r.pickupDate === day));
  const page1 = await visitor.get('/items?page=1&size=2');
  const page2 = await visitor.get('/items?page=2&size=2');
  check('分页稳定且总数不变', page1.total === 7 && page2.list.length === 2 &&
    new Set([...page1.list,...page2.list].map((r) => r.id)).size === 4);
  await denied('无效日期拒绝查询', visitor.get('/items?pickupDateFrom=2025-02-29', 10001));
  await denied('日期范围不能颠倒', visitor.get('/items?pickupDateFrom=2025-02-28&pickupDateTo=2024-01-01', 10001));
  await denied('页码须为正整数', visitor.get('/items?page=0', 10001));
  await denied('无效编号不能隐式转为整数', visitor.get('/items/3.0', 10001));
  await denied('游客不可读待审核物品', visitor.get('/items/1', 30001));
  await denied('无关同学不可读退回物品', wang.get('/items/2', 30001));
  await denied('游客无法访问已归还历史', visitor.get('/items/8', 30001));
  const publicRow = await visitor.get('/items/6');
  check('待交接详情不展示隐藏特征、双方约定、申请材料或交接单',
    absent(publicRow,'hiddenFeature publisherName studentNo claims place startAt endAt handoverId code myClaim'));
  check('发布者与管理员可对照核验信息', (await li.get('/items/6')).hiddenFeature === '盖子内侧写有公式' &&
    (await admin.get('/items/6')).hiddenFeature === '盖子内侧写有公式');
  const selected = await wang.get('/items/6');
  check('被选定者可定位交接但仍不能读核验答案', selected.myClaim.claimStatus === 'SELECTED' &&
    selected.handoverId === 1 && absent(selected, 'hiddenFeature claims startAt endAt place'));
  const waiting = await chen.get('/items/6');
  check('暂挂者只能看到自己的状态', waiting.myClaim.claimStatus === 'SUSPENDED' &&
    absent(waiting, 'handoverId handoverDisputed hiddenFeature'));
  check('已完成当事人能从历史定位核销记录', (await wang.get('/items/8')).handoverId === 3);
  await denied('暂挂结束后不能查询他人的核销详情', chen.get('/items/8', 30001));
  await denied('普通申请人不能查看他人材料', wang.get('/items/3/claims', 20003));
  await denied('暂挂者不能查预约', chen.get('/items/6/appointments', 20003));
  check('我的发布按本人和多选状态过滤', (await li.get('/items/mine?itemStatus=SENT_BACK,PENDING_AUDIT')).total === 2);
  check('我的申请只返回本人，结束后不提供无权访问的封面',
    (await chen.get('/claims/mine')).list.every((c) => c.applicantId === 4 && (c.itemId !== 8 || !c.itemCoverImageUrl)));

  section('LF-042 处理图、退回修改与审核');
  await denied('拒绝缺少涂抹确认的发布', li.post('/items', { ...form, photoMaskConfirmed: false }, 10001));
  await denied('拒绝原图字段', li.post('/items', { ...form, originalUrl: '/original' }, 10001));
  await denied('不能创建时直接引用别人的图片', li.post('/items', { ...form, images: publicRow.images }, 10001));
  await denied('隐藏核验信息不能为空', li.post('/items', { ...form, hiddenFeature: ' ' }, 10001));
  await denied('拾得日期不能晚于今天', li.post('/items', { ...form, pickupDate: '2999-12-31' }, 10001));
  const obj = await li.post('/items', { ...form, publisherId: 3, itemStatus: 'AVAILABLE' });
  const item = '/items/' + obj.id;
  const audit = '/admin' + item;
  check('发布者与初始状态由服务器决定', obj.itemStatus === 'PENDING_AUDIT' && obj.publisherId === 2);
  check('相同表单短时重试复用待审核记录', (await li.post('/items', form)).id === obj.id);
  check('无图草稿不进入后台审核队列', (await admin.get('/admin/items?itemStatus=PENDING_AUDIT')).total === 1);
  await denied('未回填处理图不能通过审核', admin.post(audit + '/approve', {}, 10002));
  await denied('发布者不能直接改为待认领', li.patch(item, { itemStatus: 'AVAILABLE' }, 10002));
  await denied('发布者不能调管理员接口自审', li.post(audit + '/approve', {}, 20002));
  const png = (background) => sharp({ create: { width: 32, height: 20, channels: 3, background } })
    .withMetadata().png().toBuffer();
  const blue = await png('#2e83ac');
  const images = item + '/images';
  await denied('其他同学不能上传到本条发布', wang.post(images, upload(blue), 20003));
  await denied('未确认的处理图不接收', li.post(images, upload(blue, ''), 10001));
  await denied('拒绝标记原图的文件名', li.post(images, upload(blue, 'true', 'original.png'), 10001));
  await denied('拒绝只有图片扩展名的非图片', li.post(images, upload('not an image'), 10001));
  await denied('拒绝声明格式与实际内容不符', li.post(images, upload(blue, 'true', 'x.jpeg', 'image/jpeg'), 10001));
  await denied('单文件超过配置上限有明确错误', li.post(images, upload(Buffer.alloc(limits.UPLOAD_MAX_MB * 1024 ** 2 + 1)), 10001));
  const first = await li.post(images, upload(blue));
  const second = await li.post(images, upload(await png('#cbb6a1')));
  check('上传返回相对路径且相同内容重传不重复写入',
    first.url.startsWith('/uploads/items/') && first.url === (await li.post(images, upload(blue))).url);
  check('未关联图片不能直接访问', (await li.resource(first.url)).status === 404);
  await denied('不能关联其他物品的图', li.patch(item, { images: [first.url,publicRow.images[0]] }, 10001));
  await denied('同一处理图不能重复占位', li.patch(item, { images: [first.url, first.url] }, 10001));
  const ready = await li.patch(item, { images: [second.url, first.url] });
  check('回填按选定顺序设置封面', ready.coverImageUrl === second.url && ready.images[1] === first.url);
  check('关联后待审图片仍仅发布者和管理员可访问',
    (await visitor.resource(first.url)).status === 404 && (await wang.resource(first.url)).status === 404 &&
    (await admin.resource(first.url)).ok);
  const photo = await li.resource(first.url);
  const info = await sharp(Buffer.from(await photo.arrayBuffer())).metadata();
  check('处理图重编码为 JPEG，移除拍摄元数据', photo.headers.get('content-type') === 'image/jpeg' &&
    info.format === 'jpeg' && !info.exif && !info.xmp && !info.iptc);
  check('待审核记录仅后台可见且能核查全部图片',
    (await admin.get('/admin/items?itemStatus=PENDING_AUDIT')).list.some((r) => r.id === obj.id && r.images.length === 2) &&
    (await visitor.get('/items?keyword=帆布袋')).total === 0);
  await denied('回填完成后不允许在审核中替换', li.patch(item, { images: [first.url] }, 10002));
  await denied('退回原因必填', admin.post(audit + '/send-back', {}, 10001));
  await admin.post(audit + '/send-back', { reason: '请补充拾得位置' });
  check('本人可查看退回原因', (await li.get(item)).sendBackReason === '请补充拾得位置');
  await denied('原内容不能直接重提', li.post(item + '/resubmit', {}, 10002));
  await denied('非发布者不可编辑', wang.patch(item, { title: '其他物品' }, 20003));
  await denied('退回编辑不能写入他人身份', li.patch(item, { publisherId: 3 }, 10001));
  await li.patch(item, { pickupPlace: '图书馆北门台阶' });
  check('修改后重新提交回到待审核', (await li.post(item + '/resubmit')).itemStatus === 'PENDING_AUDIT');
  await denied('不能绕过审核查看已重提物品', visitor.get(item, 30001));
  check('管理员通过后大厅和图片可见', (await admin.post(audit + '/approve')).itemStatus === 'AVAILABLE' &&
    (await visitor.get('/items?keyword=帆布袋')).total === 1 && (await visitor.resource(first.url)).ok);
  const afterApproval = logs();
  await admin.post(audit + '/approve');
  check('重复审核不会二次写入记录', logs() === afterApproval);
  await denied('已通过不能再退回', admin.post(audit + '/send-back', note, 10002));
  await denied('已通过不能继续替换图片', li.post(images, upload(blue), 10002));

  section('LF-044 原申请补充、拒绝与一次复核');
  await denied('自我认领返回 30002', li.post(item + '/claims', claim, 30002));
  await denied('未通过审核不能认领', wang.post('/items/1/claims', claim, 10002));
  await denied('遗失地点必填', wang.post(item + '/claims', { ...claim, lostPlace: '' }, 10001));
  const primary = await wang.post(item + '/claims', claim);
  const other = await chen.post(item + '/claims', claim);
  const rc = await zhou.post(item + '/claims', claim);
  const mainPath = '/claims/' + primary.id;
  const secondPath = '/claims/' + other.id;
  const rcPath = '/claims/' + rc.id;
  check('同一学生可同时发布另一物品和寻找本件物品',
    (await wang.get('/items/mine')).total > 0 && primary.claimStatus === 'PENDING_VERIFY');
  await denied('重复认领返回 30003', wang.post(item + '/claims', claim, 30003));
  await denied('申请者不能核验自己的申请', wang.post(mainPath + '/approve', {}, 20003));
  await denied('补充要求不得照抄隐藏答案', li.post(mainPath + '/request-supplement', { reason: form.hiddenFeature }, 10001));
  await denied('拒绝原因不能带有隐藏编号', li.post(rcPath + '/reject', { reason: '应有 S26 标记' }, 10001));
  await denied('拒绝不能没有原因', li.post(rcPath + '/reject', {}, 10001));
  await li.post(rcPath + '/reject', { reason: '提供的特征与实物不符' });
  check('拒绝单人不关闭发布', state(rc.id) === 'REJECTED' && status(obj.id) === 'AVAILABLE');
  await denied('拒绝后也不能新建一条猜答案', zhou.post(item + '/claims', claim, 30003));
  await denied('其他人不能替申请人复核', chen.post(rcPath + '/appeal', note, 20003));
  await zhou.post(rcPath + '/appeal', note);
  check('复核仍属于原申请并进入管理员队列', state(rc.id) === 'UNDER_REVIEW' &&
    (await admin.get('/admin/reports?handled=false')).list.some((r) => r.claimId === rc.id));
  await denied('不能跳过复核直接关闭', li.post(item + '/close', { declaration: 'NO_LONGER_CUSTODY' }, 10002));
  await denied('复核结论未定不能选中他人', li.post(mainPath + '/approve', {}, 10002));
  await denied('管理员不能以复核为由直接通过', admin.post('/admin' + rcPath + '/review', { ...note, action: 'APPROVE' }, 10001));
  await admin.post('/admin' + rcPath + '/review', { ...note, action: 'REOPEN_VERIFY' });
  check('管理员可留依据退回发布者重新核验', state(rc.id) === 'PENDING_VERIFY' &&
    scalar("SELECT count(*) FROM operation_logs WHERE action='REOPEN_VERIFY' AND entity_id=?", rc.id) === 1);
  await li.post(rcPath + '/reject', { reason: '仍缺乏有效证明' });
  await denied('重新核验后拒绝不能再次复核', zhou.post(rcPath + '/appeal', note, 10002));
  const reviewId = scalar('SELECT id FROM claims WHERE item_id=11');
  await denied('复核不能按普通举报含糊处理', admin.post('/admin/reports/3/handle', { ...note, action: 'MARK_DISPUTED' }, 10001));
  await admin.post('/admin/claims/' + reviewId + '/review', { ...note, action: 'MAINTAIN_REJECT' });
  check('维持拒绝先退回已拒绝再转已结束', state(reviewId) === 'ENDED' &&
    scalar("SELECT count(*) FROM operation_logs WHERE entity_type='CLAIM' AND entity_id=? AND from_status='UNDER_REVIEW' AND to_status='REJECTED'", reviewId) === 1);
  await li.post(mainPath + '/request-supplement', { reason: '请补充内部标记' });
  await denied('待补充不能跳过材料直接通过', li.post(mainPath + '/approve', {}, 10002));
  await denied('他人不能替申请者补充', chen.patch(mainPath, claim, 20003));
  const revised = await wang.patch(mainPath, { ...claim, description: form.hiddenFeature });
  check('补充仍为原编号且总申请数不变', revised.id === primary.id && revised.claimStatus === 'PENDING_VERIFY' &&
    (await li.get(item + '/claims')).length === 3);
  await denied('不能无限编辑待核验材料', wang.patch(mainPath, claim, 10002));
  await li.post(secondPath + '/request-supplement', { reason: '请补充内部标记' });

  section('LF-044 选定事务与恢复条件');
  const before = [logs(), notices()];
  db.exec(`CREATE TEMP TRIGGER fail_select BEFORE UPDATE OF claim_status ON claims WHEN NEW.claim_status='SUSPENDED'
    BEGIN SELECT RAISE(ABORT,'test rollback'); END;`);
  assert.throws(() => require('../src/services/claims.service').approveClaim({ id: 2 }, primary.id), /test rollback/);
  db.exec('DROP TRIGGER fail_select');
  check('模拟暂挂失败，选定、物品状态、通知和日志全部回滚', state(primary.id) === 'PENDING_VERIFY' &&
    state(other.id) === 'PENDING_SUPPLEMENT' && status(obj.id) === 'AVAILABLE' && logs() === before[0] && notices() === before[1]);
  await li.post(mainPath + '/approve');
  check('通过同时选定、暂挂其他有效申请、锁定新申请，已拒绝保持原状',
    state(primary.id) === 'SELECTED' && state(other.id) === 'SUSPENDED' && state(rc.id) === 'REJECTED' && status(obj.id) === 'CLAIMING');
  await denied('暂挂不能被直接标为拒绝', li.post(secondPath + '/reject', note, 10002));
  await denied('暂挂不能被同时选中', li.post(secondPath + '/approve', {}, 10002));
  await denied('认领处理中拒绝新申请', ning.post(item + '/claims', claim, 10002));
  await denied('发布者取消须确认仍在手中', li.post(mainPath + '/cancel', note, 30006));
  await denied('旁人不能取消选定', chen.post(mainPath + '/cancel', { ...note, custodyConfirmed: true }, 20003));
  const r = await ning.post('/reports', { itemId: obj.id, reportType: 'MALICIOUS_DELAY', description: '核实是否拖延' });
  await denied('仍有未决举报即便勾选保管也不能恢复',
    li.post(mainPath + '/cancel', { ...note, custodyConfirmed: true }, 30006));
  await admin.post('/admin/reports/' + r.id + '/handle', { action: 'CORRECT_RESULT', ...note });
  await li.post(mainPath + '/cancel', { ...note, custodyConfirmed: true });
  check('确认保管且无争议才恢复待核验，不自动选中下一人',
    status(obj.id) === 'AVAILABLE' && state(primary.id) === 'ENDED' && state(other.id) === 'PENDING_VERIFY');
  await li.post(secondPath + '/approve');

  section('LF-045 预约、改约、超时与放弃');
  const proposals = item + '/appointments';
  await denied('选定者不能代发布者发首个方案', chen.post(proposals, appointment, 20003));
  await denied('非当事人不能查约定', wang.get(proposals, 20003));
  await denied('不接受逆序时间', li.post(proposals, { ...appointment, endAt: appointment.startAt }, 10001));
  await denied('不接受无时区的时间点', li.post(proposals, { ...appointment, endAt: appointment.endAt.slice(0,19) }, 10001));
  await denied('不接受校内地点为空的方案', li.post(proposals, { ...appointment, place: ' ' }, 10001));
  const firstPlan = await li.post(proposals, appointment);
  check('提出预约不等于生效', firstPlan.appointmentStatus === 'PENDING_REPLY' && status(obj.id) === 'CLAIMING');
  const proposal = '/appointments/' + firstPlan.id;
  await denied('待回复方案唯一，重复返回 30007', li.post(proposals, appointment, 30007));
  await denied('不能自提自批', li.post(proposal + '/accept', {}, 20003));
  await denied('已结束的申请人无法接受预约', wang.post(proposal + '/accept', {}, 20003));
  const counter = await chen.post(proposal + '/reschedule', { ...appointment, place: '图书馆一层' });
  check('改约替换未生效的提案且只保留一条待回复',
    (await li.get(proposals)).map((row) => row.appointmentStatus).join(',') === 'PENDING_REPLY,SUPERSEDED');
  await denied('不能接受已失效的提案', chen.post(proposal + '/accept', {}, 10002));
  const accepted = await li.post('/appointments/' + counter.id + '/accept');
  check('对方接受后物品待交接，生成未开始的交接单', accepted.appointmentStatus === 'CONFIRMED' &&
    status(obj.id) === 'PENDING_HANDOVER' && (await li.get('/handovers/' + accepted.handoverId)).startedAt === null);
  await denied('待交接拒绝新申请', ning.post(item + '/claims', claim, 10002));
  const activePath = '/appointments/' + accepted.id;
  const pending = await li.post(activePath + '/reschedule', appointment);
  check('新时间地点待回复前原预约保持生效', (await chen.get(proposals)).some((row) =>
    row.id === accepted.id && row.appointmentStatus === 'CONFIRMED' && row.place === '图书馆一层'));
  await denied('确认预约不能并行提出两份改约', chen.post(activePath + '/reschedule', appointment, 30007));
  const updated = await chen.post('/appointments/' + pending.id + '/accept');
  check('改约生效后创建新单且旧单作废', updated.handoverId !== accepted.handoverId &&
    (await admin.get('/handovers/' + accepted.handoverId)).voided &&
    (await li.get(proposals)).filter((r) => r.appointmentStatus === 'CONFIRMED').length === 1);
  await denied('作废的交接单不能重新开始', li.post('/handovers/' + accepted.handoverId + '/start', {}, 10002));
  const renewed = '/appointments/' + updated.id;
  await denied('取消预约必须有原因', chen.post(renewed + '/cancel', {}, 10001));
  await chen.post(renewed + '/cancel', note);
  check('取消生效预约保留选定并通知对方', status(obj.id) === 'CLAIMING' && state(other.id) === 'SELECTED' &&
    (await li.get('/notifications')).list.some((n) => n.itemId === obj.id && n.notifyType === 'APPOINTMENT_CANCELLED'));
  db.prepare('UPDATE appointments SET created_at=? WHERE id=1').run(addHoursIso(-limits.APPOINTMENT_REPLY_HOURS - 1));
  check('超时仅作废提案，保留选定关系', (await wang.get('/items/5/appointments'))[0].appointmentStatus === 'EXPIRED' &&
    status(5) === 'CLAIMING' && state(5) === 'SELECTED');
  const noShow = await li.post('/items/5/appointments', appointment);
  await denied('过时方案不能影响新的协商', wang.post('/appointments/1/abandon', note, 10002));
  await wang.post('/appointments/' + noShow.id + '/accept');
  db.prepare('UPDATE appointments SET start_at=?,end_at=? WHERE id=?').run(addHoursIso(-2),addHoursIso(-1),noShow.id);
  const expired = await li.get('/items/5/appointments');
  check('到点未见面仍待交接，不自动归还或开放',
    expired[0].appointmentStatus === 'EXPIRED' && status(5) === 'PENDING_HANDOVER' && state(5) === 'SELECTED');
  const reminded = notices();
  await wang.get('/items/5/appointments');
  check('超时提醒只发一次且送达双方', reminded === notices() &&
    scalar("SELECT count(*) FROM notifications WHERE item_id=5 AND notify_type='MEETING_OVERDUE'") === 2);
  const next = await li.post('/items/5/appointments', appointment);
  await denied('发布者不能代申请人放弃', li.post('/appointments/' + next.id + '/abandon', note, 20003));
  await wang.post('/appointments/' + next.id + '/abandon', note);
  check('寻找者在未交物时放弃，原暂挂申请恢复待核验',
    status(5) === 'AVAILABLE' && state(4) === 'PENDING_VERIFY' && state(5) === 'ENDED');

  section('LF-046 交接码、次数与一次核销');
  const codePath = '/handovers/1';
  const redeem = '/handovers/redeem';
  const payload = (code) => ({ handoverId: 1, confirmedReceived: true, code });
  const key = 'integration-redeem-1';
  await denied('普通旁观者看不到交接单', zhou.get(codePath, 20003));
  await denied('申请人不能生成交接码', wang.post(codePath + '/start', {}, 20003));
  await denied('管理员不能生成交接码', admin.post(codePath + '/start', {}, 20002));
  await denied('管理员不能代领取', admin.post(redeem, payload('000000'), 20002, key));
  await denied('未开始时不能换码', li.post(codePath + '/code', {}, 10002));
  const start = await li.post(codePath + '/start');
  check('仅开始操作取得指定位数的码和到期时间',
    /^\d+$/.test(start.code) && start.code.length === limits.HANDOVER_CODE_LENGTH &&
    Math.abs(Date.parse(start.codeExpiresAt) - Date.now() - limits.HANDOVER_CODE_TTL_MINUTES * 60000) < 5000);
  check('重复开始仍为原码且不重复记账', (await li.post(codePath + '/start')).code === start.code &&
    scalar("SELECT count(*) FROM operation_logs WHERE entity_type='HANDOVER' AND entity_id=1 AND action='START'") === 1);
  for (const [who, account] of [['发布者', li], ['寻找者', wang], ['管理员', admin]]) {
    check(who + '普通状态查询无明文交接码及随机数', absent(await account.get(codePath), 'code codeNonce nonce'));
  }
  await denied('现场开始后不允许用改约覆盖记录', wang.post('/appointments/2/reschedule', appointment, 30006));
  await denied('现场开始后寻找者不能自行取消预约', wang.post('/appointments/2/cancel', note, 30006));
  await denied('现场开始后寻找者不能自行放弃恢复认领', wang.post('/appointments/2/abandon', note, 30006));
  await denied('没有幂等键不核销', wang.post(redeem, payload(start.code), 10001));
  await denied('没有实际收到的确认不核销', wang.post(redeem, { ...payload(start.code), confirmedReceived: false }, 10001, key));
  await denied('码格式不对不能核销', wang.post(redeem, payload('abc'), 10001, key));
  await denied('发布者不能自己核销', li.post(redeem, payload(start.code), 20003, key));
  await denied('暂挂者即使知道码也不能核销', chen.post(redeem, payload(start.code), 20003, key));
  const rotated = await li.post(codePath + '/code');
  check('换码产生新码且次数重置', rotated.code !== start.code && rotated.codeAttemptsLeft === limits.HANDOVER_CODE_MAX_ATTEMPTS);
  await denied('旧码立即失效返回 30004', wang.post(redeem, payload(start.code), 30004, 'bad-1'));
  await denied('同键重试旧码复用失败结果', wang.post(redeem, payload(start.code), 30004, 'bad-1'));
  check('失败重试只扣一次额度', (await wang.get(codePath)).codeAttemptsLeft === limits.HANDOVER_CODE_MAX_ATTEMPTS - 1);
  await denied('同键不能绑定另一份请求', wang.post(redeem, payload(rotated.code), 10001, 'bad-1'));
  for (let i = 2; i <= limits.HANDOVER_CODE_MAX_ATTEMPTS; i++) {
    await wang.post(redeem, payload(start.code), i === limits.HANDOVER_CODE_MAX_ATTEMPTS ? 30009 : 30004, 'bad-' + i);
  }
  await denied('尝试次数耗尽，即使原码正确也返回 30009', wang.post(redeem, payload(rotated.code), 30009, 'locked'));
  await li.post(codePath + '/code');
  db.prepare('UPDATE handovers SET code_expires_at=? WHERE id=1').run(addHoursIso(-1));
  await denied('过期码返回 30004', wang.post(redeem, payload(start.code), 30004, 'expired'));
  const active = await li.post(codePath + '/code');
  const data = payload(active.code);
  const snapshot = [logs(),notices()];
  db.exec(`CREATE TEMP TRIGGER fail_completion BEFORE UPDATE OF claim_status ON claims WHEN NEW.claim_status='COMPLETED'
    BEGIN SELECT RAISE(ABORT, 'test rollback'); END;`);
  assert.throws(() => require('../src/services/handovers.service').redeemHandover({ id: 3 }, key, data), /test rollback/);
  db.exec('DROP TRIGGER fail_completion');
  check('模拟标记完成时出错，单据、物品、申请、幂等结果和日志一并回滚', status(6) === 'PENDING_HANDOVER' &&
    state(7) === 'SELECTED' && !scalar('SELECT redeemed_at FROM handovers WHERE id=1') && notices() === snapshot[1] &&
    logs() === snapshot[0] && !scalar('SELECT count(*) FROM idempotency_keys WHERE handover_id=1 AND response_code=0'));
  db.prepare('UPDATE appointments SET start_at=?,end_at=? WHERE id=2').run(addHoursIso(-2),addHoursIso(-1));
  check('已开始交接过点只提醒，不代核销、不丢失当前交接单',
    (await wang.get(codePath)).itemStatus === 'PENDING_HANDOVER' && state(7) === 'SELECTED');
  const success = await wang.post(redeem, data, 0, key);
  check('正确核销同写已归还与已完成，并记录领取人和时间', success.itemStatus === 'RETURNED' &&
    success.claimStatus === 'COMPLETED' && success.redeemedBy === 3 && success.completedAt && success.endedClaimCount === 1);
  check('其他暂挂申请结束且原因固定为物品已归还', state(6) === 'ENDED' &&
    scalar('SELECT end_reason FROM claims WHERE id=6') === '物品已归还');
  const after = [logs(),notices()];
  const replay = await wang.post(redeem, data, 0, key);
  check('同键返回原成功结果，日志和通知均不重复', JSON.stringify(success) === JSON.stringify(replay) &&
    logs() === after[0] && notices() === after[1]);
  await denied('其他键再次核销返回 30005', wang.post(redeem, data, 30005, 'other'));
  await denied('旁人持同一幂等键仍不返回历史结果', chen.post(redeem, data, 20003, key));
  await denied('已完成单不能重新发码', li.post(codePath + '/code', {}, 30005));
  check('成功只有一份记录，随机数已清除',
    scalar("SELECT count(*) FROM operation_logs WHERE entity_type='HANDOVER' AND entity_id=1 AND action='REDEEM'") === 1 &&
    scalar('SELECT count(*) FROM idempotency_keys WHERE handover_id=1 AND response_code=0') === 1 &&
    scalar('SELECT code_nonce FROM handovers WHERE id=1') === null);
  const evidence = await admin.get('/admin/items/6');
  check('核销记录可查且交接摘要不含码', (await wang.get(codePath)).redeemedAt &&
    evidence.handover.redeemedAt && absent(evidence.handover, 'code codeNonce'));
  check('操作记录、通知和幂等结果不写入交接码或请求键',
    ['SELECT reason,detail FROM operation_logs','SELECT content FROM notifications',
      'SELECT response_message,response_data FROM idempotency_keys'].every((sql) => {
      const value = JSON.stringify(db.prepare(sql).all());
      return !value.includes(key) && !new RegExp('(?<![0-9])' + active.code + '(?![0-9])').test(value);
    }));

  section('LF-047 异常、申诉与关闭');
  const report = { reportType: 'HANDOVER_ABNORMAL', handoverId: 2,
    abnormalReason: 'HANDED_NOT_CONFIRMED', description: '当面交接后双方说明不一致' };
  await denied('举报必须有类型', wang.post('/reports', { itemId: 3, description: '情况' }, 10001));
  await denied('无说明的举报不受理', wang.post('/reports', { itemId: 3, reportType: 'FAKE_PUBLISH' }, 10001));
  await denied('无关学生不能发起交接异常', zhou.post('/reports', report, 20003));
  await denied('同一单只保留一个未结异常', wang.post('/reports', report, 10002));
  await denied('认领复核只能从原申请发起', wang.post('/reports', { ...report, reportType: 'CLAIM_APPEAL' }, 10001));
  await denied('未核销不能发起核销后申诉', wang.post('/reports', { ...report, reportType: 'POST_HANDOVER_APPEAL' }, 10002));
  await denied('已核销不能再报现场异常', wang.post('/reports', { ...report, handoverId: 1 }, 10002));
  const postAppeal = await wang.post('/reports', {
    reportType: 'POST_HANDOVER_APPEAL', handoverId: 1, description: '完成后发现缺失一项附件，请复查' });
  check('原当事人可从记录申诉，不改写核销结论', postAppeal.handoverId === 1 && status(6) === 'RETURNED' && state(7) === 'COMPLETED');
  await admin.post('/admin/reports/' + postAppeal.id + '/handle', { ...note, action: 'CORRECT_RESULT' });
  await admin.post('/admin/items/6/correct', note);
  check('更正只追加说明，保持核销证据与时间', status(6) === 'RETURNED' && (await wang.get(codePath)).redeemedAt === success.redeemedAt);
  await denied('禁止管理员直接改判物品终态', admin.post('/admin/items/6/correct', { ...note, targetStatus: 'CLOSED' }, 10002));
  await denied('已归还不能再关闭', li.post('/items/6/close', { declaration: 'OTHER', ...note }, 10002));
  await denied('冻结时发布者不能开始交接', li.post('/handovers/2/start', {}, 30006));
  await denied('冻结时不能换码', li.post('/handovers/2/code', {}, 30006));
  await denied('冻结时不能核销', wang.post(redeem, { ...payload('000000'), handoverId: 2 }, 30006, 'disputed'));
  await denied('冻结时不能改约', wang.post('/appointments/3/reschedule', appointment, 30006));
  await denied('冻结时即使声称仍保管也不能取消预约', li.post('/appointments/3/cancel', { ...note, custodyConfirmed: true }, 30006));
  await denied('冻结时不能放弃并重新开放认领', wang.post('/appointments/3/abandon', note, 30006));
  await denied('冻结时发布者不得自行关闭', li.post('/items/7/close', { declaration: 'HANDED_TO_OWNER' }, 10002));
  await denied('管理员不能用普通下架跳过争议', admin.post('/admin/items/7/takedown', note, 10002));
  check('可能已交物的单据保持冻结，物品待交接，申请仍选定',
    (await li.get('/handovers/2')).disputedAt && status(7) === 'PENDING_HANDOVER' && state(8) === 'SELECTED' &&
    scalar('SELECT custody_confirmed FROM items WHERE id=7') === 0);
  check('学生仅见自己提交的说明', (await li.get('/items/7/reports')).length === 1 &&
    (await wang.get('/items/7/reports')).length === 0 && (await zhou.get('/items/7/reports')).length === 0);
  const statementPath = '/reports/1/statement';
  check('只有另一方收到补充说明入口', (await wang.get('/handovers/2')).statementReportId === 1 &&
    !(await li.get('/handovers/2')).statementReportId && !(await admin.get('/handovers/2')).statementReportId);
  const account = { description: '见面后仍未收到物品，请核查。' };
  await denied('管理员不能代为撰写当事人说明', admin.post(statementPath, account, 20002));
  await denied('无关学生不能提交说明', zhou.post(statementPath, account, 20003));
  await denied('异常上报人不能冒充另一方填写', li.post(statementPath, account, 20003));
  await denied('当事人说明不能为空', wang.post(statementPath, {}, 10001));
  await wang.post(statementPath, account);
  await denied('同一异常单不能覆盖已提交说明', wang.post(statementPath, account, 10002));
  check('管理员可查原报告和对方说明，双方不互读私有说明，交接保持冻结',
    (await admin.get('/admin/items/7')).reports[0].statement === account.description &&
    !(await li.get('/items/7/reports'))[0].statement && (await wang.get('/handovers/2')).disputedAt &&
    !(await wang.get('/handovers/2')).statementReportId);
  await denied('未查明保管不能解冻', admin.post('/admin/reports/1/handle', { ...note, action: 'UNFREEZE_HANDOVER' }, 30006));
  await denied('不能绕过未决举报直接解冻', admin.post('/admin/items/7/unfreeze', { ...note, custodyConfirmed: true }, 10002));
  await admin.post('/admin/reports/1/handle', { action: 'FREEZE_HANDOVER', ...note });
  check('维持冻结结案不等于交接成功', (await li.get('/handovers/2')).disputedAt && status(7) === 'PENDING_HANDOVER');
  await denied('不能改写已办结的举报', admin.post('/admin/reports/1/handle', { ...note, action: 'UNFREEZE_HANDOVER' }, 10002));
  await denied('学生无法追加管理员解冻记录', wang.post('/admin/items/7/unfreeze', { ...note, custodyConfirmed: true }, 20002));
  const recheck = await admin.post('/admin/items/7/unfreeze', { ...note, custodyConfirmed: true });
  check('后续查明仍由发布者保管，追加解冻记录但不自动恢复认领',
    recheck.handover.disputedAt === null && recheck.item.custodyConfirmed && status(7) === 'PENDING_HANDOVER' &&
    recheck.reports[0].handleAction === 'FREEZE_HANDOVER');
  await denied('上报异常原因仅允许四种类别', wang.post('/reports', { ...report, abnormalReason: 'NO' }, 10001));
  const notMet = await wang.post('/reports', { ...report, abnormalReason: 'NOT_MET', description: '对方未到场' });
  await admin.post('/admin/reports/' + notMet.id + '/handle', { ...note, action: 'UNFREEZE_HANDOVER' });
  check('未见面的争议可从原举报解冻', !(await li.get('/handovers/2')).disputedAt);
  await li.post('/handovers/2/start');
  const reported = await li.post('/reports', report);
  await admin.post('/admin/reports/' + reported.id + '/handle', { ...note, action: 'MARK_DISPUTED' });
  await denied('标记争议成立仍不得重开认领', li.post('/claims/8/cancel', { ...note, custodyConfirmed: true }, 30006));
  await denied('异常关闭须有原因', admin.post('/admin/items/7/close-abnormal', {}, 10001));
  await admin.post('/admin/items/7/close-abnormal', { reason: '材料不足，不能确认实际交付' });
  check('证据不足只异常关闭，结束申请并作废交接单', status(7) === 'CLOSED_ABNORMAL' && state(8) === 'ENDED' &&
    (await admin.get('/handovers/2')).voided && !scalar('SELECT redeemed_at FROM handovers WHERE id=2'));
  await denied('普通待认领不得跨阶段异常关闭', admin.post('/admin/items/3/close-abnormal', note, 10002));
  check('非法关闭的收尾动作也已回滚', state(1) === 'PENDING_VERIFY' && state(2) === 'PENDING_VERIFY');
  await denied('非发布者不能关闭物品', chen.post(item + '/close', { declaration: 'HANDED_TO_OWNER' }, 20003));
  await denied('发布者必须选择关闭原因', li.post(item + '/close', {}, 10001));
  await denied('选择其他须补充说明', li.post(item + '/close', { declaration: 'OTHER' }, 10001));
  const toCancel = await li.post(proposals, appointment);
  const toVoid = await chen.post('/appointments/' + toCancel.id + '/accept');
  await li.post('/handovers/' + toVoid.handoverId + '/start');
  const closed = await li.post(item + '/close', { declaration: 'HANDED_TO_OWNER' });
  check('线下声明写已关闭，绝不写作平台核销', closed.itemStatus === 'CLOSED' && closed.publisherDeclaredReturned &&
    !scalar('SELECT redeemed_at FROM handovers WHERE id=?', toVoid.handoverId));
  check('关闭同时作废预约和交接单、结束申请、通知相关学生',
    (await admin.get('/handovers/' + toVoid.handoverId)).voided && state(other.id) === 'ENDED' &&
    (await li.get(proposals)).every((a) => !['PENDING_REPLY','CONFIRMED'].includes(a.appointmentStatus)) &&
    (await chen.get('/notifications')).list.some((n) => n.itemId === obj.id && n.notifyType === 'ITEM_CLOSED'));
  check('下线后原公开图片也不可由游客访问', (await visitor.resource(first.url)).status === 404);
  await denied('旧交接单不能核销已关闭物品', chen.post(redeem,
    { ...payload('000000'), handoverId: toVoid.handoverId }, 10002, 'closed'));

  section('LF-048、LF-049 后台、只读记录与通知');
  const pendingReports = await admin.get('/admin/reports?handled=false');
  check('后台按未处理筛选', pendingReports.total > 0 && pendingReports.list.every((row) => !row.handled));
  await denied('普通学生无权看操作日志', wang.get('/admin/logs', 20002));
  await denied('后台日志不提供删除入口', admin.send('DELETE', '/admin/logs/1', undefined, 30001).then((r) => r.data));
  await denied('后台日志不提供编辑入口', admin.patch('/admin/logs/1', note, 30001));
  const timeline = await admin.get(audit + '/logs');
  check('发布详情时间线只含本物品且按先后顺序',
    timeline.length >= 6 && timeline.every((entry,i) => entry.itemId === obj.id &&
      entry.toStatus && entry.reason && (!i || timeline[i-1].id < entry.id)));
  const detail = await admin.get(audit);
  check('管理员可查完整核验、预约与操作证据', detail.claims.length === 3 &&
    detail.appointments.length >= 3 && detail.logs.length > timeline.length);
  await denied('举报处理必须填写依据', admin.post('/admin/reports/4/handle', { action: 'MARK_DISPUTED' }, 10001));
  await denied('物品举报不能直接冻结其他交接', admin.post('/admin/reports/4/handle', { action: 'FREEZE_HANDOVER', ...note }, 10001));
  await denied('举报不能用于限制无关账号', admin.post('/admin/reports/4/handle',
    { action: 'RESTRICT_ACCOUNT', targetUserId: 2, ...note }, 10001));
  const result = await admin.post('/admin/reports/4/handle', { action: 'RESTRICT_ACCOUNT', ...note });
  check('限制涉及学生且记录依据，不改变物品当前状态', result.restrictedUserId === 6 &&
    result.handleReason === note.reason && status(12) === 'AVAILABLE');
  await denied('被限制后已有会话即刻失效', ning.get('/auth/me', 20001));
  await denied('被限制后不能再次登录', visitor.post('/auth/login', { account: '2023123460', password: 'Lf12345678' }, 20002));
  await denied('管理员下架必须填写原因', admin.post('/admin/items/12/takedown', {}, 10001));
  await admin.post('/admin/items/12/takedown', { reason: '核查确认为重复发布' });
  check('管理员另行下架，记录关闭原因', status(12) === 'CLOSED' &&
    (await admin.get('/items/12')).closeReason === '核查确认为重复发布');
  const unread = await li.get('/notifications?unreadOnly=true');
  check('站内消息仅属于本人，未读数量和筛选一致', unread.unreadCount === unread.total &&
    unread.list.length && unread.list.every((m) => m.userId === 2 && !m.isRead));
  const notification = '/notifications/' + unread.list[0].id + '/read';
  await denied('不能替他人标为已读', wang.post(notification, {}, 20003));
  await li.post(notification);
  await li.post(notification);
  check('同一消息反复已读只扣一次未读数', (await li.get('/notifications')).unreadCount === unread.total - 1);
  const others = (await wang.get('/notifications')).unreadCount;
  await li.post('/notifications/read-all');
  check('全部已读只作用于本人且可以重试', (await li.get('/notifications')).unreadCount === 0 &&
    (await li.post('/notifications/read-all')).changed === 0 && (await wang.get('/notifications')).unreadCount === others);
  check('回归完成后外键和 SQLite 文件保持完整',
    db.prepare('PRAGMA foreign_key_check').all().length === 0 && scalar('PRAGMA integrity_check') === 'ok');

  finish();
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  cleanup();
});
