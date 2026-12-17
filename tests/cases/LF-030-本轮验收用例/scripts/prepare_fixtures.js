#!/usr/bin/env node
'use strict';

const { loadEnv, catalog, api, login } = require('./lf030_common');

async function main() {
  const env = loadEnv();
  const cat = catalog();
  console.log(JSON.stringify({ phase: 'prepare', baseUrl: env.baseUrl, sutSha: env.sutSha || null }, null, 2));

  const health = await api(env, 'GET', '/health');
  if (health.json.code !== 0 || !health.json.data || health.json.data.status !== 'up') {
    console.error('health failed', health.json);
    process.exitCode = 1;
    return;
  }

  const token = await login(env, '2023123456');
  const me = await api(env, 'GET', '/auth/me', { token, expected: 0 });
  const hall = await api(env, 'GET', '/items', { expected: 0 });

  let limitedRejected = false;
  try {
    await login(env, '2023123461');
  } catch {
    limitedRejected = true;
  }

  const out = {
    ready: true,
    health: health.json.data,
    me: me.json.data && { account: me.json.data.account || me.json.data.username, role: me.json.data.role },
    hallCount: Array.isArray(hall.json.data?.list || hall.json.data?.items || hall.json.data)
      ? (hall.json.data.list || hall.json.data.items || hall.json.data).length
      : (hall.json.data?.total ?? null),
    limitedLoginRejected: limitedRejected,
    password: cat.password,
    note: '种子大厅公开件数随库状态变化；新库期望约 7 件公开物品（见运行说明）',
  };
  console.log(JSON.stringify(out, null, 2));
  if (!limitedRejected) {
    console.warn('warn: LIMITED 账号登录未被拒绝，请人工复核 accountStatus');
  }
}

main().catch((e) => {
  console.error('prepare_fixtures failed:', e.message);
  console.error('确认已启动: LOSTFOUND_DB=... node start-demo.cjs');
  process.exitCode = 1;
});
