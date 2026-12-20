import { registerSW } from 'virtual:pwa-register';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Registers the service worker and keeps the installed app up to date.
 *
 * An app installed on Android often stays in memory for days without reloading, so the
 * browser never looks for a new version on its own. We check when the app comes back to
 * the foreground and every hour. With `registerType: 'autoUpdate'`, the page reloads by
 * itself once the new version has taken over. Data lives in IndexedDB, so it survives.
 */
export function setUpServiceWorker() {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) void registration.update().catch(() => undefined);
      };
      setInterval(check, HOUR_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}
