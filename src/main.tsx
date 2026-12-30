import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary, limparServiceWorkersECaches } from './components/AppErrorBoundary.tsx';
import './index.css';

const PRELOAD_RELOAD_KEY = 'megasena_preload_reload_once';
const DEV_SW_CLEANED_KEY = 'megasena_dev_sw_cleaned_once';

function safeSessionGet(key: string): string | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignora erro de acesso ao sessionStorage
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    if (safeSessionGet(PRELOAD_RELOAD_KEY) === '1') return;
    event.preventDefault();
    safeSessionSet(PRELOAD_RELOAD_KEY, '1');
    limparServiceWorkersECaches().finally(() => {
      window.location.reload();
    });
  });

  if (import.meta.env.DEV && 'serviceWorker' in navigator) {
    const tinhaController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .getRegistrations()
      .then(async (registrations) => {
        if (registrations.length === 0) return;
        await limparServiceWorkersECaches();
        if (tinhaController && safeSessionGet(DEV_SW_CLEANED_KEY) !== '1') {
          safeSessionSet(DEV_SW_CLEANED_KEY, '1');
          window.location.reload();
        }
      })
      .catch(() => {
        // Ignora erro ao inspecionar Service Workers em dev
      });
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
