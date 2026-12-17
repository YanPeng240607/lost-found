#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./lf030_common');

const required = [
  'README.md',
  '00-索引.md',
  'acs.json',
  'fixed-messages.md',
  'cases/V01.md',
  'cases/V02.md',
  'cases/V03.md',
  'cases/V04.md',
  'cases/V05.md',
  'cases/V06.md',
  'cases/NFR.md',
  'cases/manifest.json',
  'fixtures/catalog.json',
  'fixtures/env.example',
  'fixtures/数据准备与清理.md',
  'concurrency/SEQ.md',
  'execution/LF031.md',
  'execution/LF032.md',
  'execution/LF033.md',
  'execution/LF034.md',
  'execution/LF035.md',
  'execution/LF036.md',
  'execution/LF037.md',
  'execution/LF038.md',
  'review/self-review-checklist.md',
  'scripts/lf030_common.js',
  'scripts/prepare_fixtures.js',
  'scripts/reset_namespace.js',
  'scripts/verify_api_db.js',
  'scripts/self_review.js',
];

const missing = required.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
const acs = JSON.parse(fs.readFileSync(path.join(ROOT, 'acs.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/catalog.json'), 'utf8'));
const fixed = fs.readFileSync(path.join(ROOT, 'fixed-messages.md'), 'utf8');
const msgOk =
  fixed.includes('已检查并涂抹照片中的姓名、学号和电话') &&
  fixed.includes('确认表示你已实际收到物品，请勿提前操作。');

const out = {
  missing,
  acCount: acs.count,
  catalogAccounts: catalog.accounts.length,
  fixedMessagesOk: msgOk,
  ok: missing.length === 0 && acs.count >= 30 && catalog.accounts.length === 7 && msgOk,
};
console.log(JSON.stringify(out, null, 2));
if (!out.ok) process.exitCode = 1;
