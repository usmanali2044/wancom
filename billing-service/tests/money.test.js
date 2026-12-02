import test from 'node:test';
import assert from 'node:assert/strict';
import { addMoney, discountAmount, money, mulMoney, subMoney } from '../src/lib/money.js';
import { buildInvoiceDraft } from '../src/modules/invoices/invoice.engine.js';

test('money helpers avoid float drift', () => {
  assert.equal(money(10.005), 10.01);
  assert.equal(addMoney(0.1, 0.2), 0.3);
  assert.equal(subMoney(100, 0.3), 99.7);
  assert.equal(mulMoney(2500, 0.1), 250);
});

test('fixed and percentage discounts', () => {
  assert.equal(discountAmount(2500, { type: 'fixed', value: 250 }), 250);
  assert.equal(discountAmount(2500, { type: 'percentage', value: 10 }), 250);
  assert.equal(discountAmount(100, { type: 'fixed', value: 250 }), 100);
});

test('existing subscriber installation fee is zero', () => {
  const draft = buildInvoiceDraft({
    customerId: 1,
    city: 'Karachi',
    isExistingSubscriber: true,
    package: { id: 3, name: '25Mbps-Monthly', monthlyPricePkr: 2500, installationFeePkr: 2200 },
    discount: { id: 1, name: 'Loyalty', type: 'fixed', value: 250 },
    activeAddons: [{ code: 'tv_cable', name: 'TV Cable', monthlyPricePkr: 600 }],
  }, { chargeInstallation: true });

  assert.equal(draft.installationTotal, 0);
  assert.equal(draft.discountTotal, 250);
  assert.equal(draft.totalBeforeCredit, 2850);
  assert.ok(draft.items.some((i) => i.type === 'addon'));
  assert.ok(!draft.items.some((i) => i.type === 'installation'));
});

test('new connection installation fee when authorized and not existing', () => {
  const draft = buildInvoiceDraft({
    customerId: 2,
    city: 'Islamabad',
    isExistingSubscriber: false,
    package: { id: 1, name: '10Mbps-Monthly', monthlyPricePkr: 1500, installationFeePkr: 2000 },
    discount: null,
    activeAddons: [],
  }, { chargeInstallation: true });

  assert.equal(draft.installationTotal, 2000);
  assert.equal(draft.totalBeforeCredit, 3500);
  assert.ok(draft.items.some((i) => i.type === 'installation'));
});
