// LF-004、LF-046、LF-057：两个独立 Node 进程共用一个临时 SQLite 文件，模拟同时操作与服务重启。
const { sandbox, suite } = require('./checks');
const cleanup = sandbox('race');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const { client } = require('./test-client');
const { seed } = require('../../database/seed/seed');
const { getDb, closeDb } = require('../src/db/database');
const { todayLocalDate } = require('../src/utils/time');
const { section, check, finish } = suite('跨进程并发与重启回归', 'race', 'LF-057-并发与重启回归.md');
const processes = new Set();

function start() {
  const child = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0' }, stdio: ['ignore','pipe','pipe']
  });
  processes.add(child);
  child.once('exit', () => processes.delete(child));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('测试服务启动超时')), 15000);
    let output = '';
    child.stdout.on('data', (part) => {
      output += part;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) {
        clearTimeout(timer);
        resolve(match[0]);
      }
    });
    child.stderr.on('data', (part) => { output += part; });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error(output)); });
  });
}
async function stopAll() {
  await Promise.all([...processes].map((child) => {
    const done = once(child, 'exit');
    child.kill('SIGTERM');
    return done;
  }));
}
const resultCodes = (responses) => responses.map((r) => r.code).sort((a,b) => a-b).join(',');
async function main() {
  await seed();
  closeDb();
  section('跨进程写入');
  const [a,b] = await Promise.all([start(),start()]);
  check('两个真实服务进程连接同一临时库', a !== b && processes.size === 2);
  const login = (account) => client(a).post('/auth/login', { account, password: 'Lf12345678' });
  const [li, wang, zhou] = await Promise.all(['2023123456','2023123457','2023123459'].map(login));
  const publisher = [client(a,li.token), client(b,li.token)];
  const scalar = (sql) => Object.values(getDb().prepare(sql).get())[0];
  const claim = { lostDate: todayLocalDate(), lostPlace: '综合楼', description: '提环处有磨损' };
  const creates = await Promise.all([a,b].map((origin) => client(origin,zhou.token).send('POST','/items/4/claims',claim,null)));
  check('相同用户双端同时提交，仅一份成功、另一份返回 30003',
    resultCodes(creates) === '0,30003' && scalar('SELECT count(*) FROM claims WHERE user_id=5 AND item_id=4') === 1);
  const approvals = await Promise.all(publisher.map((p,i) => p.send('POST','/claims/' + (i+1) + '/approve',{},null)));
  check('同时选中不同申请时一份成功、另一份因状态变化被拒绝', resultCodes(approvals) === '0,10002');
  check('同一物品仅一份选定、一份暂挂且状态为认领处理中',
    scalar("SELECT count(*) FROM claims WHERE item_id=3 AND claim_status='SELECTED'") === 1 &&
    scalar("SELECT count(*) FROM claims WHERE item_id=3 AND claim_status='SUSPENDED'") === 1 &&
    scalar("SELECT item_status FROM items WHERE id=3") === 'CLAIMING');
  const open = await Promise.all(publisher.map((p) => p.post('/handovers/1/start')));
  check('并发开始交接仅生成一份有效码',
    open[0].code === open[1].code && scalar("SELECT count(*) FROM operation_logs WHERE entity_type='HANDOVER' AND entity_id=1 AND action='START'") === 1);
  section('首次重启与核销竞争');
  await stopAll();
  const [c,d] = await Promise.all([start(),start()]);
  const again = await client(c,li.token).post('/handovers/1/start');
  check('重启后会话、未过期交接码与有效期均可恢复',
    again.code === open[0].code && again.codeExpiresAt === open[0].codeExpiresAt);
  const body = { handoverId: 1, code: again.code, confirmedReceived: true };
  const send = (url, key) => client(url,wang.token).send('POST','/handovers/redeem',body,null,key);
  const keys = ['parallel-a','parallel-b'];
  const contenders = await Promise.all([send(c,keys[0]),send(d,keys[1])]);
  check('不同幂等键同时核销，一次成功、一次返回 30005', resultCodes(contenders) === '0,30005');
  const winner = contenders.findIndex((row) => row.code === 0);
  const ok = contenders[winner].data;
  const count = scalar('SELECT count(*) FROM operation_logs');
  const notifications = scalar('SELECT count(*) FROM notifications');
  const repeats = await Promise.all(Array.from({ length: 12 }, (_,i) => send(i % 2 ? c : d,keys[winner])));
  check('两进程连续重放相同请求 12 次，均复用原结果',
    repeats.every((row) => row.code === 0 && JSON.stringify(row.data) === JSON.stringify(ok)));
  check('日志、消息与核销凭证仅写一份', count === scalar('SELECT count(*) FROM operation_logs') &&
    notifications === scalar('SELECT count(*) FROM notifications') &&
    scalar('SELECT count(*) FROM idempotency_keys WHERE handover_id=1 AND response_code=0') === 1 &&
    scalar("SELECT count(*) FROM operation_logs WHERE entity_type='HANDOVER' AND entity_id=1 AND action='REDEEM'") === 1);
  check('平台归还、申请完成与其他暂挂结束同时成立', ok.itemStatus === 'RETURNED' &&
    scalar("SELECT count(*) FROM claims WHERE item_id=6 AND claim_status='COMPLETED'") === 1 &&
    scalar("SELECT count(*) FROM claims WHERE item_id=6 AND claim_status='ENDED' AND end_reason='物品已归还'") === 1);
  section('核销后再重启');
  await stopAll();
  closeDb();
  const keyFile = process.env.LOSTFOUND_DB + '.key';
  fs.renameSync(keyFile, keyFile + '.backup');
  try {
    let blocked = false;
    try { await start(); } catch (error) { blocked = error.message.includes('交接密钥缺失'); }
    check('丢失配套密钥时明确阻止启动，不生成第二份密钥', blocked && !fs.existsSync(keyFile));
  } finally {
    fs.renameSync(keyFile + '.backup', keyFile);
  }
  const last = await start();
  const replay = await send(last,keys[winner]);
  check('全部连接关闭再启动，原键仍能读取成功结果', replay.code === 0 && replay.data.redeemedAt === ok.redeemedAt);
  check('新键重复核销仍被拒绝', (await send(last,'after-restart')).code === 30005);
  check('重启未改写任何历史记录，数据库仍完整', count === scalar('SELECT count(*) FROM operation_logs') &&
    !getDb().prepare('PRAGMA foreign_key_check').all().length && scalar('PRAGMA integrity_check') === 'ok');
  finish();
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await stopAll();
  cleanup();
});
