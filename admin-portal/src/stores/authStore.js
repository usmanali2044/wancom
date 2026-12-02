import { create } from 'zustand';

localStorage.removeItem('wancom-admin-session');

export const useAuthStore = create((set) => ({
  staff: null,
  accessToken: null,
  sessionId: null,
  status: 'checking',
  setSession: ({ staff, accessToken, sessionId }) => set({ staff, accessToken, sessionId, status: 'signed-in' }),
  clearSession: () => set({ staff: null, accessToken: null, sessionId: null, status: 'signed-out' }),
  setCheckStatus: (status) => set({ status }),
}));
