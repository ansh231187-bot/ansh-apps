import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

// Early Google Maps Platform quota / auth error interception (Case A demo key defense)
declare global {
  interface Window {
    gm_authFailure?: () => void;
    __gmpQuotaNotified?: boolean;
  }
}

const dispatchGmpQuotaExceeded = () => {
  if (typeof window === 'undefined' || window.__gmpQuotaNotified) return;
  window.__gmpQuotaNotified = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

if (typeof window !== 'undefined') {
  window.gm_authFailure = () => {
    dispatchGmpQuotaExceeded();
  };
  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    originalConsoleError(...args);
    const joined = args
      .map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.message : ''))
      .join(' ');
    if (
      /OverQuotaMapError|QuotaExceededError|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT/i.test(joined) &&
      /google|maps|tile|places/i.test(joined)
    ) {
      dispatchGmpQuotaExceeded();
    }
  };
}

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({immediate: true});
  } else {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => undefined);
    if ('caches' in window) {
      void caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.includes('workbox') || k.includes('precache'))
              .map((k) => caches.delete(k)),
          ),
        )
        .catch(() => undefined);
    }
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

