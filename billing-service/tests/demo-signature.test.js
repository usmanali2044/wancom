import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

process.env.DATABASE_URL ||= 'mysql://unit-test@127.0.0.1:3306/isp_billing_test';
process.env.INTERNAL_SERVICE_SECRET ||= randomBytes(32).toString('hex');
process.env.DEMO_GATEWAY_SECRET ||= randomBytes(32).toString('hex');

const { signDemoPayload, verifyDemoSignature } = await import('../src/modules/payments/payments.service.js');

test('demo HMAC signature verifies', () => {
  const payload = { paymentId: 12, outcome: 'success', providerReference: 'DEMO-CARD-abc' };
  const signature = signDemoPayload(payload);
  assert.equal(verifyDemoSignature(payload, signature), true);
  assert.equal(verifyDemoSignature(payload, 'bad'), false);
});

test('client cannot forge success without valid signature', () => {
  const payload = { paymentId: 1, outcome: 'success', providerReference: 'x' };
  assert.equal(verifyDemoSignature(payload, undefined), false);
  assert.equal(verifyDemoSignature({ ...payload, outcome: 'failed' }, signDemoPayload(payload)), false);
});
