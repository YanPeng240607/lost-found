#!/usr/bin/env node
'use strict';

/**
 * 轻量助手：把常用验收动作收成子命令，供步骤里引用。
 * 用法：
 *   node scripts/run_helper.js login 2023123456
 *   node scripts/run_helper.js health
 *   node scripts/run_helper.js self-claim 3
 */
const { loadEnv, api, login } = require('./lf030_common');

async function main() {
  const env = loadEnv();
  const [cmd, ...args] = process.argv.slice(2);
  if (!cmd || cmd === 'help') {
    console.log('commands: health | login <account> | me <account> | self-claim <itemId> | hall');
    return;
  }
  if (cmd === 'health') {
    console.log(JSON.stringify((await api(env, 'GET', '/health')).json, null, 2));
    return;
  }
  if (cmd === 'login') {
    const token = await login(env, args[0]);
    console.log(JSON.stringify({ account: args[0], token: token.slice(0, 8) + '…' }, null, 2));
    return;
  }
  if (cmd === 'me') {
    const token = await login(env, args[0]);
    console.log(JSON.stringify((await api(env, 'GET', '/auth/me', { token })).json, null, 2));
    return;
  }
  if (cmd === 'hall') {
    console.log(JSON.stringify((await api(env, 'GET', '/items')).json, null, 2));
    return;
  }
  if (cmd === 'self-claim') {
    const token = await login(env, '2023123456');
    const itemId = args[0] || '3';
    console.log(JSON.stringify((await api(env, 'POST', '/items/' + itemId + '/claims', {
      token,
      body: { lostDate: '2026-12-01', lostPlace: '测试地点', description: 'self-claim-probe' },
    })).json, null, 2));
    return;
  }
  throw new Error('unknown command ' + cmd);
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
