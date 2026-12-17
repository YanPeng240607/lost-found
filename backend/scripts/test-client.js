// 只对本次测试在回环地址上临时启动的服务发请求。
const assert = require('node:assert/strict');

function client(origin, token) {
  const auth = token ? { Authorization: 'Bearer ' + token } : {};
  const resource = (path) => fetch(origin + path, { headers: auth });
  async function send(method, path, body, expected = 0, key) {
    const headers = { ...auth };
    if (key) headers['Idempotency-Key'] = key;
    if (body != null && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      if (typeof body !== 'string') body = JSON.stringify(body);
    }
    const result = await fetch(origin + '/api/v1' + path, { method, body, headers });
    const json = await result.json();
    const label = method + ' ' + path;
    assert.deepEqual(Object.keys(json).sort(), ['code','data','message','traceId'], label);
    assert.ok(json.traceId && json.traceId === result.headers.get('x-trace-id'), label);
    assert.ok(json.message && !json.message.includes('undefined'), label);
    assert.match(result.headers.get('cache-control'), /no-store/);
    if (expected !== null) assert.equal(json.code, expected, label + ' ' + json.message);
    const http = { 20001: 401, 20002: 403, 20003: 403, 30001: 404, 50000: 500 };
    if (json.code) {
      assert.equal(result.status, http[json.code] || 200, label);
      assert.equal(json.data, null, label);
    } else {
      assert.ok([200,201].includes(result.status), label);
    }
    return json;
  }
  const get = async (path, expected) => (await send('GET', path, undefined, expected)).data;
  const post = async (path, body = {}, expected, key) => (await send('POST', path, body, expected, key)).data;
  const patch = async (path, body, expected) => (await send('PATCH', path, body, expected)).data;
  const login = async (account) => client(origin, (await post('/auth/login', { account, password: 'Lf12345678' })).token);
  return { get, post, patch, send, resource, login };
}

module.exports = { client };
