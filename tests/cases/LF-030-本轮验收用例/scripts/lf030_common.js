#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function loadEnv() {
  const envPath = path.join(ROOT, 'runs', '.env.local');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const i = t.indexOf('=');
      if (i <= 0) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] == null) process.env[k] = v;
    }
  }
  return {
    baseUrl: (process.env.LF030_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, ''),
    apiPrefix: process.env.LF030_API_PREFIX || '/api/v1',
    password: process.env.LF030_PASSWORD || 'Lf12345678',
    sutSha: process.env.LF030_SUT_SHA || '',
  };
}

function catalog() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'catalog.json'), 'utf8'));
}

async function api(env, method, p, { token, body, key, expected } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (key) headers['Idempotency-Key'] = key;
  let payload = body;
  if (payload != null && !(payload instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    if (typeof payload !== 'string') payload = JSON.stringify(payload);
  }
  const res = await fetch(env.baseUrl + env.apiPrefix + p, { method, headers, body: payload });
  const json = await res.json();
  if (expected != null && json.code !== expected) {
    const err = new Error(method + ' ' + p + ' expected code ' + expected + ' got ' + json.code + ' ' + json.message);
    err.response = json;
    throw err;
  }
  return { res, json };
}

async function login(env, account) {
  const { json } = await api(env, 'POST', '/auth/login', {
    body: { account, password: env.password },
    expected: 0,
  });
  if (!json.data || !json.data.token) throw new Error('login missing token for ' + account);
  return json.data.token;
}

module.exports = { ROOT, loadEnv, catalog, api, login };
