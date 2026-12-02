import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRoleMasking, maskEmail, maskPhone, maskProviderRef } from '../src/lib/masking.js';

test('manager masking hides sensitive fields', () => {
  assert.equal(maskEmail('user@example.test'), 'us***@example.test');
  assert.match(maskPhone('03009048696'), /^03\*+\d{2}$/);
  assert.match(maskProviderRef('DEMO-CARD-4821abcd'), /DEMO|\*{4}/);

  const masked = applyRoleMasking({
    email: 'customer@example.com',
    phone: '03001234567',
    providerReference: 'DEMO-JAZZCASH-12345678',
    notes: 'internal note',
    ipAddress: '127.0.0.1',
    transactions: [{
      id: 1,
      eventType: 'demo_success',
      provider: 'jazzcash',
      providerReference: 'DEMO-JAZZCASH-12345678',
      signatureVerified: true,
      safeResponseJson: { secret: 'nope' },
      createdAt: new Date().toISOString(),
    }],
  }, 'manager');

  assert.equal(masked.email, 'cu***@example.com');
  assert.equal(masked.notes, undefined);
  assert.equal(masked.ipAddress, undefined);
  assert.equal(masked.transactions[0].safeResponseJson, undefined);
  assert.match(masked.transactions[0].providerReference, /\*{4}/);
});

test('admin role keeps operational fields', () => {
  const payload = { email: 'a@b.com', notes: 'keep', phone: '03001112233' };
  assert.deepEqual(applyRoleMasking(payload, 'admin'), payload);
});
