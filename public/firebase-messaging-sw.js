importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyBmWLc8FNgmieCVgRFKf3T-JjImhp7Ex2I',
  authDomain: 'addabuzz-live-usa.firebaseapp.com',
  projectId: 'addabuzz-live-usa',
  storageBucket: 'addabuzz-live-usa.firebasestorage.app',
  messagingSenderId: '593716749745',
  appId: '1:593716749745:web:ce60ac4d6dc68f41c94990',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message:', payload);
  const { title, body, icon, data } = payload.notification ?? {};
  const notificationTitle = title ?? 'AddaBuzz Live';
  const notificationOptions = {
    body: body ?? 'New notification',
    icon: icon ?? '/brand/addabuzz-official-logo-192.png',
    badge: '/brand/addabuzz-official-logo-192.png',
    data: data ?? payload.data,
    tag: payload.collapseKey ?? 'addabuzz-notification',
    renotify: true,
  };
  self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url ?? '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === targetUrl && 'focus' in client) {
          return client.focus();
        }
      }
      return clients.openWindow(targetUrl);
    })
  );
});