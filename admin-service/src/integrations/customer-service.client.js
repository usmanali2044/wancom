import axios from 'axios';
import { env } from '../config/env.js';

export const customerService = axios.create({
  baseURL: `${env.CUSTOMER_SERVICE_URL}/internal/admin`, timeout: 10000,
  headers: { 'x-service-secret': env.INTERNAL_SERVICE_SECRET },
});
