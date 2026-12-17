#!/usr/bin/env node
'use strict';

const caseId = process.argv.includes('--case-id')
  ? process.argv[process.argv.indexOf('--case-id') + 1]
  : 'LF030';

console.log(JSON.stringify({
  caseId,
  action: 'print-only',
  warning: '本脚本不会删除默认演示库。请用新的 LOSTFOUND_DB 启动独立排练库。',
  commands: [
    'cd <repo-root>',
    'export LOSTFOUND_DB="$(mktemp -d)/' + String(caseId).replace(/[^A-Za-z0-9_-]/g, '_') + '.db"',
    'export PORT=3000',
    'node start-demo.cjs',
  ],
  dangerousReset: 'npm --prefix backend run seed:reset  # 仅专用库且已备份',
}, null, 2));
