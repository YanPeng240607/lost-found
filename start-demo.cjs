// 从项目根目录运行 node start-demo.cjs。仅在本地演示，默认保留演示库中已有的账号与操作。
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function npm(directory, args) {
  const windows = process.platform === 'win32';
  const task = spawnSync(windows ? 'npm.cmd' : 'npm', args, {
    cwd: path.join(__dirname, directory),
    shell: windows, stdio: 'inherit',
  });
  if (task.error || task.status !== 0) throw new Error('请检查 ' + directory + ' 目录下的 npm 输出与网络环境。');
}

function installIfNeeded(directory) {
  const folder = path.join(__dirname, directory);
  const manifest = require(path.join(folder, 'package.json'));
  const packages = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  if (!packages.every((name) => fs.existsSync(path.join(folder, 'node_modules', name, 'package.json')))) {
    console.log('正在安装 ' + directory + ' 依赖…');
    npm(directory, ['ci', '--include=dev', '--no-audit', '--no-fund', '--prefer-offline']);
  }
}

async function main() {
  process.chdir(__dirname);
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 13) || (major === 23 && minor < 4)) {
    throw new Error('请安装带有 node:sqlite 的 Node.js 环境，建议使用 Node.js 24。');
  }
  installIfNeeded('backend');
  installIfNeeded('frontend');
  npm('frontend', ['run', 'build:api']);
  const { seed } = require('./database/seed/seed');
  const { startServer } = require('./backend/src/server');
  try {
    console.log(await seed() ? '已初始化虚构演示数据。' : '沿用已有数据库，不会重置。');
    const { url } = await startServer({ allowAlternatePort: !process.env.PORT });
    console.log('管理员入口 ' + url + 'admin/login');
    console.log('演示账号见 docs/delivery/运行说明.md。按 Control + C 可停止服务。');
    if (process.argv.includes('--open') && process.platform === 'darwin' && /^http:\/\/(?:localhost|127\.0\.0\.1):/.test(url)) {
      spawnSync('open', [url], { stdio: 'ignore' });
    }
  } catch (error) {
    require('./backend/src/db/database').closeDb();
    throw error;
  }
}

main().catch((error) => {
  console.error('启动失败', error.message);
  process.exitCode = 1;
});
