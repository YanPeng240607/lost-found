// Render 等云托管环境的生产启动入口：先幂等初始化演示数据（已有数据时不覆盖），再启动服务。
const { seed } = require('./database/seed/seed');
const { startServer } = require('./backend/src/server');

async function main() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 13) || (major === 23 && minor < 4)) {
    throw new Error('需要带有 node:sqlite 的 Node.js 环境（>= 22.13，建议 Node.js 24）。');
  }
  console.log(await seed() ? '已初始化虚构演示数据。' : '沿用已有数据库，不会重置。');
  await startServer({ allowAlternatePort: false });
}

main().catch((error) => {
  console.error('启动失败', error.code === 'EADDRINUSE' ? '端口已占用，请修改 PORT。' : error.message);
  process.exitCode = 1;
});
