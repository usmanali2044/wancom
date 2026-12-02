import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { createHmac } from 'crypto';

const secret = process.env.INTERNAL_SERVICE_SECRET;
const demoSecret = process.env.DEMO_GATEWAY_SECRET;
const billing = axios.create({ baseURL: 'http://127.0.0.1:3002', timeout: 15000 });
const customer = axios.create({ baseURL: 'http://127.0.0.1:3000', timeout: 15000 });

function sign(payload) {
  return createHmac('sha256', demoSecret).update(JSON.stringify(payload)).digest('hex');
}

test('health endpoint', async (t) => {
  try {
    const { data } = await billing.get('/health');
    assert.equal(data.service, 'billing-service');
    assert.equal(data.demoMode, true);
  } catch {
    t.skip('billing service not running');
  }
});

test('end-to-end invoice payment activation path when services are up', async (t) => {
  if (!secret || !demoSecret || !process.env.WANCOM_E2E_CUSTOMER_PASSWORD) {
    t.skip('isolated demo service credentials were not configured');
    return;
  }
  let healthOk = true;
  try {
    await Promise.all([billing.get('/health'), customer.get('/health')]);
  } catch {
    healthOk = false;
  }
  if (!healthOk) {
    t.skip('services not running');
    return;
  }

  const { data: invoices } = await billing.get('/internal/invoices', {
    headers: { 'x-service-secret': secret, 'x-actor-role': 'admin', 'x-actor-id': '1' },
    params: { pageSize: 50 },
  });
  let open = (invoices.items || []).find((inv) => ['issued', 'partial', 'overdue'].includes(inv.status) && Number(inv.balanceDue) > 0);

  if (!open) {
    const { data: list } = await customer.get('/internal/billing/customers', {
      headers: { 'x-service-secret': secret },
      params: { page: 1, pageSize: 20, cities: 'Rawalpindi' },
    });
    const target = list.items[0];
    assert.ok(target?.customerId);
    await billing.post(`/internal/invoices/generate/${target.customerId}`, {}, {
      headers: { 'x-service-secret': secret, 'x-actor-role': 'super_admin', 'x-actor-id': '1' },
    });
    const refreshed = await billing.get('/internal/invoices', {
      headers: { 'x-service-secret': secret, 'x-actor-role': 'admin', 'x-actor-id': '1' },
      params: { customerId: target.customerId, pageSize: 20 },
    });
    open = (refreshed.data.items || []).find((inv) => ['issued', 'partial', 'overdue'].includes(inv.status));
  }

  if (!open) {
    t.skip('no open invoice available for e2e payment');
    return;
  }

  const { data: snapshot } = await customer.get(`/internal/billing/customers/${open.customerId}/billing-snapshot`, {
    headers: { 'x-service-secret': secret },
  });
  const login = await customer.post('/auth/login', { username: snapshot.username, password: process.env.WANCOM_E2E_CUSTOMER_PASSWORD });
  const token = login.data.accessToken;
  const pay = await customer.post('/api/customer/me/payments', {
    invoiceId: open.id,
    amount: Number(open.balanceDue),
    method: 'demo_card',
    idempotencyKey: `test-e2e-${open.id}-${Date.now()}`,
  }, { headers: { Authorization: `Bearer ${token}` } });

  assert.equal(pay.data.payment.status, 'initiated');
  const paymentId = pay.data.payment.id;

  const forged = await billing.post(`/internal/payments/${paymentId}/demo-result`, { outcome: 'success' }, {
    headers: { 'x-service-secret': secret, 'x-actor-id': String(open.customerId), 'x-actor-role': 'customer' },
    validateStatus: () => true,
  });
  assert.equal(forged.status, 401);

  const ok = await customer.post(`/api/customer/me/payments/${paymentId}/demo-result`, { outcome: 'success' }, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(ok.data.payment.status, 'succeeded');

  await billing.post('/internal/jobs/retry-service-actions', {}, {
    headers: { 'x-service-secret': secret, 'x-actor-role': 'super_admin', 'x-actor-id': '1' },
  });

  const { data: invoiceAfter } = await billing.get(`/internal/invoices/${open.id}`, {
    headers: { 'x-service-secret': secret, 'x-actor-role': 'admin', 'x-actor-id': '1' },
  });
  assert.equal(invoiceAfter.status, 'paid');
  assert.equal(Number(invoiceAfter.balanceDue), 0);

  const webhookPayload = {
    paymentId,
    outcome: 'success',
    providerReference: pay.data.payment.providerReference,
  };
  const dup = await billing.post('/internal/demo-gateway/webhook', webhookPayload, {
    headers: { 'x-demo-signature': sign(webhookPayload) },
  });
  assert.equal(dup.data.payment.status, 'succeeded');
  assert.equal(dup.data.idempotent, true);
});
