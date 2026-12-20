/* global self */
// Imported by the generated service worker (vite.config.ts, workbox.importScripts).
// Shows the reminders sent by the server, and opens the app when one is tapped.

self.addEventListener('push', (event) => {
  let message = { title: 'Tonus', body: '', tag: 'tonus' };
  try {
    message = { ...message, ...event.data.json() };
  } catch {
    // Not JSON: show the default title.
  }
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      tag: message.tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      lang: 'fr',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => 'focus' in client);
      return open ? open.focus() : self.clients.openWindow('/');
    }),
  );
});
