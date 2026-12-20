const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000';

/**
 * Tells the backend a page crashed, which raises an alert. Never throws and never
 * waits: the page is already broken, and reporting must not make it worse.
 */
export function reportCrash(error, componentStack) {
  try {
    void fetch(`${BACKEND_URL}/api/v1/client-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        app: 'admin',
        message: (String(error) || 'Unknown error').slice(0, 1000),
        stack: `${error?.stack ?? ''}\n${componentStack ?? ''}`.trim().slice(0, 6000),
        path: window.location.pathname.slice(0, 500),
      }),
    }).catch(() => {});
  } catch {
    // Nothing useful left to do.
  }
}
