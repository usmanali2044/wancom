import axios from 'axios';
import { env } from '../config/env.js';

const client = axios.create({ baseURL: env.ADMIN_SERVICE_URL, timeout: 10000, headers: { 'x-service-secret': env.INTERNAL_SERVICE_SECRET } });
export async function recordDealerCommission({ dealerId, paymentId, customerId, invoiceId, collectedAmount }) {
  if (!dealerId) return null;
  const { data } = await client.post(`/internal/dealers/${dealerId}/commissions`, { paymentId, customerId, invoiceId, collectedAmount });
  return data;
}
