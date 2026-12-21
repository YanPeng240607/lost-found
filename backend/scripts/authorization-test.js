// LF-049 在自动生成的临时库和本机进程中，逐条核对项目路由与角色约定。
// 规则来自 03-api 和 05-security-privacy，不读取被测路由挂载的权限中间件。
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { suite, sandbox } = require('./checks');
const cleanup = sandbox('authorization');
const { seed } = require('../../database/seed/seed');
const { createApp } = require('../src/app');
const { getDb } = require('../src/db/database');
const { client } = require('./test-client');
const { section, check, finish } = suite('LF-049 服务端路由与角色检查', 'roles', 'LF-049-服务端角色检查.md');

const publicWrites = ['POST /auth/register', 'POST /auth/login'];
const signedIn = ['POST /auth/logout', 'POST /notifications/read-all', 'POST /notifications/:id/read'];
const student = [
  'POST /items', 'PATCH /items/:id', 'POST /items/:id/resubmit', 'POST /items/:id/close',
  'POST /items/:id/images', 'POST /items/:id/claims', 'POST /items/:id/appointments',
  'PATCH /claims/:id', 'POST /claims/:id/request-supplement', 'POST /claims/:id/approve',
  'POST /claims/:id/reject', 'POST /claims/:id/appeal', 'POST /claims/:id/cancel',
  'POST /appointments/:id/accept', 'POST /appointments/:id/reschedule', 'POST /appointments/:id/cancel',
  'POST /appointments/:id/abandon', 'POST /handovers/:id/start', 'POST /handovers/:id/code',
  'POST /handovers/redeem', 'POST /reports', 'POST /reports/:id/statement',
  'POST /lost-reports', 'PATCH /lost-reports/:id', 'POST /lost-reports/:id/close',
  'DELETE /lost-reports/:id', 'POST /lost-reports/:id/reopen'
];
const manager = [
  'POST /admin/items/:id/approve', 'POST /admin/items/:id/send-back', 'POST /admin/items/:id/takedown',
  'POST /admin/items/:id/close-abnormal', 'POST /admin/items/:id/correct', 'POST /admin/items/:id/unfreeze',
  'POST /admin/claims/:id/review', 'POST /admin/reports/:id/handle'
];
const adminReads = [
  'GET /admin/items', 'GET /admin/items/:id', 'GET /admin/items/:id/logs', 'GET /admin/claims',
  'GET /admin/reports', 'GET /admin/logs', 'GET /admin/users'
];
const studentReads = ['GET /lost-reports', 'GET /lost-reports/:id'];

function declaredRoutes() {
  // 项目使用 Express 4。只用路由定义核对清单覆盖率，实际鉴权结果来自下方的 HTTP 响应。
  const folder = path.join(__dirname, '../src/routes');
  const routes = [];
  for (const file of fs.readdirSync(folder).filter((name) => name.endsWith('.routes.js') || name === 'index.js')) {
    const prefix = file === 'index.js' ? '' : '/' + file.split('.')[0];
    for (const { route } of require(path.join(folder, file)).stack) {
      if (!route) continue;
      for (const method of Object.keys(route.methods)) {
        if (method === 'get' && !['/admin', '/lost-reports'].includes(prefix)) continue;
        routes.push(method.toUpperCase() + ' ' + prefix + (route.path === '/' ? '' : route.path));
      }
    }
  }
  return routes;
}
let server;
async function main() {
  section('写接口与受限读取清单');
  const expected = [...publicWrites, ...signedIn, ...student, ...manager, ...adminReads, ...studentReads].sort();
  check('写接口、后台读取与寻物订阅读取均列入独立权限清单',
    JSON.stringify(expected) === JSON.stringify(declaredRoutes().sort()));
  await seed();
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const visitor = client('http://127.0.0.1:' + server.address().port);
  const publisher = await visitor.login('2023123456');
  const admin = await visitor.login('admin');
  const changes = () => getDb().prepare('SELECT total_changes() AS n').get().n;
  const before = changes();
  for (const [title, routes, other] of [
    ['需登录', signedIn, null],
    ['仅学生', [...student, ...studentReads], admin],
    ['仅管理员写入', manager, publisher],
    ['仅管理员读取', adminReads, publisher]
  ]) {
    section(title);
    for (const route of routes) {
      const [method, template] = route.split(' ');
      const url = template.replace(':id', '1');
      const body = method === 'GET' ? undefined : {};
      // 空表单便于同时确认先验身份，再进入业务参数和资源状态判断。
      const anonymous = await visitor.send(method, url, body, 20001);
      const wrongRole = other && await other.send(method, url, body, 20002);
      check(route + ' 拒绝未登录 401' + (other ? ' 和错误角色 403' : ''),
        anonymous.data === null && (!other || wrongRole.data === null));
    }
  }
  section('拒绝请求的副作用');
  check('全部被拒请求未改动任何业务表、消息、日志或会话', changes() === before);
  finish();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  cleanup();
});
