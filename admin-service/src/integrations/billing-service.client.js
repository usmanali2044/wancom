import axios from 'axios';
import { randomUUID } from 'crypto';
import { env } from '../config/env.js';

export const billingService = axios.create({
  baseURL: env.BILLING_SERVICE_URL || 'http://127.0.0.1:3002',
  timeout: 15000,
  headers: { 'x-service-secret': env.INTERNAL_SERVICE_SECRET },
});

export function billingHeaders(user, requestId) {
  return {
    'x-service-secret': env.INTERNAL_SERVICE_SECRET,
    'x-actor-id': String(user.id),
    'x-actor-role': user.role,
    'x-actor-cities': (user.cities || []).join(','),
    'x-actor-dealer-id': user.dealerId ? String(user.dealerId) : '',
    'x-actor-dealer-ids': (user.allowedDealerIds || []).join(','),
    'x-actor-branch-ids': (user.allowedBranchIds || []).join(','),
    'x-request-id': requestId || randomUUID(),
  };
}
