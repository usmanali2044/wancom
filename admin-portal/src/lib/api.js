import axios from 'axios';
import { useAuthStore } from '../stores/authStore.js';

const baseURL = import.meta.env.VITE_ADMIN_API_URL || 'http://localhost:3001/api';
export const api = axios.create({ baseURL });
const browserAuth = axios.create({
  baseURL, withCredentials: true, timeout: 15_000, headers: { 'X-WANCOM-Session': 'browser' },
});

let queued = Promise.resolve();
function lockSession(action) {
  if (navigator.locks) return navigator.locks.request(`wancom-auth:${baseURL}`, action);
  const next = queued.then(action);
  queued = next.catch(() => {});
  return next;
}

let restoring;
export function restoreSession() {
  restoring ??= lockSession(async () => {
    const state = useAuthStore.getState();
    if (!['checking', 'unavailable'].includes(state.status)) return;
    state.setCheckStatus('checking');
    try {
      const { data } = await browserAuth.post('/auth/refresh', {});
      state.setSession(data);
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) state.clearSession();
      else state.setCheckStatus('unavailable');
    }
  }).finally(() => { restoring = undefined; });
  return restoring;
}

export function signIn(form, dealerPortal) {
  return lockSession(async () => {
    const { data } = await browserAuth.post(dealerPortal ? '/auth/dealer-login' : '/auth/login', form);
    useAuthStore.getState().setSession(data);
  });
}

export function signOut() {
  return lockSession(async () => {
    const state = useAuthStore.getState();
    if (!state.sessionId) return;
    await browserAuth.post('/auth/logout', { sessionId: state.sessionId }, {
      headers: { Authorization: `Bearer ${state.accessToken}` },
    });
    state.clearSession();
  });
}

api.interceptors.request.use((config) => {
  const { accessToken, sessionId } = useAuthStore.getState();
  config.wancomSessionId = sessionId;
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use((response) => response, async (error) => {
  const original = error.config;
  if (error.response?.status !== 401 || !original?.wancomSessionId || original._retried ||
      original.wancomSessionId !== useAuthStore.getState().sessionId || original.url?.startsWith('/auth/')) throw error;

  original._retried = true;
  await lockSession(async () => {
    const state = useAuthStore.getState();
    if (state.sessionId !== original.wancomSessionId ||
        original.headers.Authorization !== `Bearer ${state.accessToken}`) return;
    try {
      const { data } = await browserAuth.post('/auth/refresh', { sessionId: state.sessionId });
      state.setSession(data);
    } catch (refreshError) {
      if ([401, 403].includes(refreshError.response?.status)) state.clearSession();
      throw refreshError;
    }
  });

  if (original.wancomSessionId !== useAuthStore.getState().sessionId) throw error;
  return api(original);
});
