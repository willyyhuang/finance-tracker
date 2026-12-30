import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StoreProvider } from '../src/data/store';
import { Shell } from '../src/Shell';
import '../src/styles.css';
import { demoApi } from './api';

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <StoreProvider api={demoApi}><Shell onSignOut={() => location.reload()} /></StoreProvider>
  </QueryClientProvider>,
);
