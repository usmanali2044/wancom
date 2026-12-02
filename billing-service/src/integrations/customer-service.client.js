import axios from 'axios';
import { randomUUID } from 'crypto';
import { env } from '../config/env.js';

export const customerService = axios.create({
  baseURL: env.CUSTOMER_SERVICE_URL,
  timeout: 10000,
  headers: {
    'x-service-secret': env.INTERNAL_SERVICE_SECRET,
  },
});

customerService.interceptors.request.use((config) => {
  config.headers['x-request-id'] = config.headers['x-request-id'] || randomUUID();
  return config;
});

export async function fetchBillingSnapshot(customerId) {
  const { data } = await customerService.get(`/internal/billing/customers/${customerId}/billing-snapshot`);
  return data;
}

export async function listBillingCustomers({ page = 1, pageSize = 100, cities } = {}) {
  const { data } = await customerService.get('/internal/billing/customers', {
    params: {
      page,
      pageSize,
      cities: Array.isArray(cities) ? cities.join(',') : cities,
    },
  });
  return data;
}

export async function patchServiceStatus(customerId, body) {
  const { data } = await customerService.patch(`/internal/billing/customers/${customerId}/service-status`, body);
  return data;
}

export async function postRenewalApplied(customerId, body) {
  const { data } = await customerService.post(`/internal/billing/customers/${customerId}/renewal-applied`, body);
  return data;
}

export async function registerInitialInvoice(customerId, invoiceId) {
  await customerService.post(`/internal/billing/customers/${customerId}/initial-invoice`, { invoiceId });
}
