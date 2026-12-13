/* Notificaciones push. Workbox lo carga dentro del service worker
   (vite.config.js → workbox.importScripts). */

self.addEventListener('push', (event) => {
  let datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch {
    datos = { cuerpo: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(datos.titulo || 'Almuerzo de la Oficina', {
      body: datos.cuerpo || '',
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      tag: datos.tag || 'almuerzo',
      renotify: true,
      data: { url: datos.url || '/' },
    })
  );
});

// Al tocar el aviso: enfoca la app si ya está abierta o la abre.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => v.url.startsWith(self.location.origin));
      if (abierta) {
        abierta.navigate(url);
        return abierta.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
