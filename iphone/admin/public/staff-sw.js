// Staff alert service worker for the Wudayn admin. Shows a short alert and
// opens the matching admin page. Payloads never include member details.
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === 'string' ? data.title.slice(0, 120) : 'تنبيه من وُدَين';
  const body = typeof data.body === 'string' ? data.body.slice(0, 400) : '';
  const page = ['reports', 'support', 'operations', 'overview'].includes(data.page) ? data.page : 'overview';
  event.waitUntil(self.registration.showNotification(title, {
    body, dir: 'rtl', lang: 'ar', icon: '/brand/wudayn-icon.png', badge: '/brand/wudayn-icon.png',
    tag: 'wudayn-staff-' + (data.kind || 'alert'), renotify: true, data: { page },
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL('/#' + (event.notification.data?.page || 'overview'), self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    for (const client of windows) if (new URL(client.url).origin === self.location.origin) { client.navigate(target); return client.focus(); }
    return self.clients.openWindow(target);
  }));
});
