const { once } = require('node:events');
const config = require('./config/app.config');
const { applySchema } = require('./db/migrate');
const { closeDb } = require('./db/database');
const { createApp } = require('./app');
const { processDue } = require('./services/appointments.service');
const { ensureKeyAvailable } = require('./utils/secret');

async function startServer({ allowAlternatePort = false } = {}) {
  applySchema();
  ensureKeyAvailable();
  processDue();
  const app = createApp();
  async function listen(port) {
    const server = app.listen(port, config.host);
    await once(server, 'listening');
    return server;
  }

  let server;
  try {
    server = await listen(config.port);
  } catch (error) {
    if (error.code !== 'EADDRINUSE' || !allowAlternatePort) throw error;
    console.log('默认端口已占用，本次演示使用另一个本地端口。');
    server = await listen(0);
  }
  const timer = setInterval(() => {
    try {
      processDue();
    } catch (error) {
      console.error('预约提醒处理失败，下一轮将重试', error.code);
    }
  }, config.reminderIntervalMs);
  timer.unref();
  const base = config.host.includes(':') ? '[' + config.host + ']' : config.host;
  const url = `http://${base}:${server.address().port}/`;
  console.log(`校园失物招领 ${url}`);
  console.log(`数据库 ${config.dbFile}`);
  const stop = () => server.close();
  server.once('close', () => {
    clearInterval(timer);
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    closeDb();
  });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  return { server, url };
}

if (require.main === module) {
  startServer().catch((error) => {
    closeDb();
    console.error('启动失败', error.code === 'EADDRINUSE' ? '端口已占用，请修改 PORT 或停止原有服务。' : error.message);
    process.exitCode = 1;
  });
}
module.exports = { startServer };
