// Shows booking alerts on the owner's phone. Registered by PhoneAlertsPanel for
// /admin only; it caches nothing. Messages come from src/lib/phone-push.ts.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
    let alert = {};
    try { alert = event.data.json(); } catch { /* shown as a plain alert below */ }
    // Always show something: phones cut off sites that receive alerts silently.
    event.waitUntil(self.registration.showNotification(alert.title || 'Booking update', {
        body: alert.body || '',
        icon: '/icon.png',
        data: { url: alert.url || '/admin' },
    }));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const url = new URL(event.notification.data?.url || '/admin', self.location.origin);
    event.waitUntil((async () => {
        if (url.origin === self.location.origin) {
            const open = await self.clients.matchAll({ type: 'window' });
            const admin = open.find(c => new URL(c.url).pathname.startsWith('/admin'));
            if (admin) {
                try {
                    await admin.focus();
                    if (await admin.navigate(url.href)) return;
                } catch { /* open it fresh below */ }
            }
        }
        await self.clients.openWindow(url.href);
    })());
});
