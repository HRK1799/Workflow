// Read Quran's service worker: shows pushed reminders and notices from masjids you follow, and opens the
// app's reminder screen, or the masjid's page, when one is tapped.
// It caches nothing, so the app is always the latest version.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let r = {};
  try { r = e.data ? e.data.json() : {}; } catch { r = { title: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(r.title || 'Read Quran', {
    body: r.body || '', tag: r.tag || undefined, renotify: Boolean(r.tag), data: r,
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const r = e.notification.data || {};
  const q = r.kind === 'adhkar'
    ? new URLSearchParams({ adhkar: r.set === 'evening' ? 'evening' : 'morning' })
    : new URLSearchParams({ reminder: r.kind || 'salat', level: r.level || 'easy', prayer: r.prayer || '', tag: r.tag || '' });
  const url = new URL(r.kind === 'masjid' ? `./masjid.html?m=${encodeURIComponent(r.id || '')}` : `./?${q}`, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.navigate(url).then((w) => (w || c).focus());
    return self.clients.openWindow(url);
  }));
});
