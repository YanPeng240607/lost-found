// 各套自检各自使用独立临时库；默认只输出到终端，传 --report 才更新版本记录。
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');

function sandbox(name) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'lostfound-' + name + '-'));
  process.env.LOSTFOUND_DB = path.join(folder, 'test.db');
  return () => {
    require('../src/db/database').closeDb();
    fs.rmSync(folder, { recursive: true, force: true });
  };
}

function suite(title, command, filename, directory = 'backend') {
  const results = [];
  let group = '公共检查';
  function section(text) {
    group = text;
    console.log('\n' + text);
  }
  function check(name, condition) {
    assert.ok(condition, group + ' / ' + name);
    results.push([group, name]);
    console.log('通过  ' + name);
  }
  function finish() {
    const summary = `共 ${results.length} 项，全部通过。`;
    console.log(summary);
    if (!process.argv.includes('--report')) return;
    const output = path.resolve(__dirname, '../../tests/reports', filename);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    const time = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
    const lines = ['# ' + title, '', `运行时间为 ${time}（北京时间），环境为 Node.js ${process.version}。`,
      '', '在 `' + directory + '/` 目录运行 `npm run ' + command + '`' + ' 可在独立临时库中复查。',
      '', 'R3 开发自测' + summary, '', '| 序号 | 场景 | 检查项 | 结果 |', '| ---: | --- | --- | --- |',
      ...results.map(([area, name], index) => `| ${index + 1} | ${area} | ${name} | 通过 |`), ''];
    fs.writeFileSync(output, lines.join('\n'));
  }
  return { section, check, finish };
}

module.exports = { sandbox, suite };
