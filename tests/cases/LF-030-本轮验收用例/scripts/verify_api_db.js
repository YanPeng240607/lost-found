#!/usr/bin/env node
'use strict';

const { loadEnv, api, login } = require('./lf030_common');

async function main() {
  const env = loadEnv();
  const checks = [];

  const health = await api(env, 'GET', '/health', { expected: 0 });
  checks.push({ name: 'health', ok: health.json.data.status === 'up' });

  const li = await login(env, '2023123456');
  const wang = await login(env, '2023123457');
  const admin = await login(env, 'admin');

  const item3 = await api(env, 'GET', '/items/3', { token: li, expected: 0 });
  checks.push({ name: 'item3-publisher-detail', ok: item3.json.code === 0 });

  const guest = await api(env, 'GET', '/items/3');
  const guestData = guest.json.data || {};
  const leaked = Object.prototype.hasOwnProperty.call(guestData, 'hiddenFeature') && guestData.hiddenFeature;
  checks.push({ name: 'public-detail-hides-hiddenFeature', ok: !leaked });

  const claims = await api(env, 'GET', '/items/3/claims', { token: li, expected: 0 });
  checks.push({ name: 'publisher-lists-claims', ok: claims.json.code === 0 });

  const selfClaim = await api(env, 'POST', '/items/3/claims', {
    token: li,
    body: { lostDate: '2026-12-01', lostPlace: '图书馆', description: 'should-fail-self-claim' },
  });
  checks.push({ name: 'self-claim-30002', ok: selfClaim.json.code === 30002 });

  const adminItems = await api(env, 'GET', '/admin/items', { token: admin, expected: 0 });
  checks.push({ name: 'admin-items', ok: adminItems.json.code === 0 });

  const studentAdmin = await api(env, 'GET', '/admin/items', { token: wang });
  checks.push({ name: 'student-admin-forbidden', ok: studentAdmin.json.code === 20002 || studentAdmin.res.status === 403 });

  const ho = await api(env, 'GET', '/handovers/1', { token: li, expected: 0 });
  checks.push({ name: 'handover-1', ok: ho.json.code === 0 });

  const failed = checks.filter((c) => !c.ok);
  console.log(JSON.stringify({ sutSha: env.sutSha || null, checks, failed: failed.length }, null, 2));
  if (failed.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('verify_api_db failed:', e.message);
  process.exitCode = 1;
});
