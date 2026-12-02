import axios from 'axios';
import { useAuth } from '../store/auth';

export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
  timeout: 120000,
});

type SessionRequest = { sessionVersion?: number; retried?: boolean };
let pendingRefresh: { version: number; request: Promise<void> } | undefined;

api.interceptors.request.use((config) => {
  const state = useAuth.getState();
  (config as typeof config & SessionRequest).sessionVersion = state.sessionVersion;
  if (state.token) config.headers.Authorization = `Bearer ${state.token}`;
  return config;
});

async function refreshSession() {
  const state = useAuth.getState();
  if (!state.refreshToken) return;
  if (pendingRefresh?.version === state.sessionVersion) return pendingRefresh.request;

  const refresh = {
    version: state.sessionVersion,
    request: axios.post(`${api.defaults.baseURL}/auth/refresh`, { refreshToken: state.refreshToken }, { timeout: 10000 })
      .then(({ data }) => {
        if (useAuth.getState().sessionVersion === state.sessionVersion) {
          state.rotateSession(data.accessToken, data.refreshToken, data.customer);
        }
      })
      .catch((error) => {
        if (error.response?.status === 401 && useAuth.getState().sessionVersion === state.sessionVersion) {
          state.logout();
        }
        throw error;
      })
      .finally(() => {
        if (pendingRefresh === refresh) pendingRefresh = undefined;
      }),
  };
  pendingRefresh = refresh;
  return refresh.request;
}

api.interceptors.response.use((response) => response, async (error) => {
  const request = error.config as (typeof error.config & SessionRequest) | undefined;
  const state = useAuth.getState();
  if (error.response?.status !== 401 || !request || request.retried || request.url?.startsWith('/auth/') ||
      request.sessionVersion !== state.sessionVersion || !state.refreshToken) throw error;

  request.retried = true;
  if (request.headers.Authorization === `Bearer ${state.token}`) await refreshSession();
  const current = useAuth.getState();
  if (!current.token || current.sessionVersion !== state.sessionVersion) throw error;
  return api(request);
});

export async function signOut() {
  const state = useAuth.getState();
  if (!state.token) return;
  try {
    await api.post('/auth/logout', { refreshToken: state.refreshToken }, { timeout: 5000 });
  } finally {
    if (useAuth.getState().sessionVersion === state.sessionVersion) state.logout();
  }
}

export function statusLabel(status?: string) {
  if (status === 'active') return 'Active';
  if (status === 'suspended') return 'Suspended';
  if (status === 'expired') return 'Expired';
  return status ?? 'Unknown';
}

export function statusHint(status?: string) {
  if (status === 'expired') {
    return 'Your package has expired. Pay your bill to restore internet.';
  }
  if (status === 'suspended') return 'Your account is currently suspended. Please contact support.';
  if (status === 'active') return 'Your internet package is active.';
  return '';
}

export function mbps(kbps?: number) {
  if (!kbps) return '-';
  return `${Math.round(kbps / 1024)} Mbps`;
}
