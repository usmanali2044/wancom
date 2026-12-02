import assert from 'node:assert/strict';
import test from 'node:test';
import { browserMode, clearBrowserSession, portalOrigins, readBrowserSession, sendSession } from '../src/modules/auth/browser-session.js';

function response() {
  return {
    headers: {},
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.code = code; return this; },
    json(data) { this.body = data; return this; },
    cookie(name, value, options) { this.stored = { name, value, options }; return this; },
    clearCookie(name, options) { this.cleared = { name, options }; return this; },
  };
}

test('browser sessions require a configured portal origin and are not cacheable', () => {
  for (const origin of [undefined, 'https://another-site.invalid', 'null']) {
    const res = response();
    browserMode({ get: (name) => name === 'origin' ? origin : 'browser' }, res, () => assert.fail('Origin accepted'));
    assert.equal(res.code, 403);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
  const req = { get: (name) => name === 'origin' ? portalOrigins[0] : 'browser' };
  const res = response();
  let allowed = false;
  browserMode(req, res, () => { allowed = true; });
  assert.equal(allowed, true);
  assert.equal(req.browserSession, true);
});

test('a browser refresh credential is HTTP-only, path restricted and excluded from the JSON response', () => {
  const req = { browserSession: true, secure: true, get: () => 'extra=0; wancom_staff_session=rotating.jwt; other=3' };
  const res = response();
  sendSession(req, res, { accessToken: 'access', refreshToken: 'rotating.jwt', sessionId: 42, staff: {} });
  assert.deepEqual(res.body, { accessToken: 'access', sessionId: 42, staff: {} });
  assert.deepEqual(res.stored, {
    name: 'wancom_staff_session', value: 'rotating.jwt',
    options: { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/auth' },
  });
  assert.equal(readBrowserSession(req), 'rotating.jwt');
  clearBrowserSession(req, res);
  assert.deepEqual(res.cleared.options, res.stored.options);
  assert.equal(readBrowserSession({ get: () => 'other_wancom_staff_session=other' }), undefined);
});

test('existing API clients continue receiving the refresh JWT without a browser cookie', () => {
  const res = response();
  sendSession({}, res, { accessToken: 'access', refreshToken: 'refresh', sessionId: 42, staff: {} });
  assert.deepEqual(res.body, { accessToken: 'access', refreshToken: 'refresh', staff: {} });
  assert.equal(res.stored, undefined);
});
