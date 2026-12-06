/* sw-notify.js — imported into the Workbox service worker (vite.config.js,
   workbox.importScripts). A tap on the daily reminder (reminder.ts, shown by
   App with registration.showNotification) opens Lexicon at notification.data.hash:
   an open window is focused and told to go there, otherwise a new one opens. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const hash = (event.notification.data && event.notification.data.hash) || '#/learn/review';
  const scope = self.registration.scope;
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = list.find((c) => c.url.startsWith(scope));
    if (client) {
      await client.focus();
      client.postMessage({ type: 'lw-open', hash });
      return;
    }
    await self.clients.openWindow(new URL(hash, scope).href);
  })());
});
