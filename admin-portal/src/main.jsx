import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { useAuthStore } from './stores/authStore.js';
import { router } from './app/router.jsx';
import './styles.css';
import './theme.css';
import './layouts/workspace.css';
import './layouts/ops-workspace.css';
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30000, retry: 1 } } });
useAuthStore.subscribe((state, previous) => {
  if (state.sessionId !== previous.sessionId || state.staff?.role !== previous.staff?.role) queryClient.clear();
});
ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider></React.StrictMode>);
