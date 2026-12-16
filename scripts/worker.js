const prefix = 'teirecho:' + self.registration.scope + ':';
const cacheName = prefix + '__BUILD_ID__';
const files = [/* __BUILD_FILES__ */];
const shell = new URL('./index.html', self.registration.scope).href;
const root = new URL(self.registration.scope);
const localFiles = new Set(files.map((file) => new URL(file, root).href));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map((file) => new Request(new URL(file, root), { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== root.origin) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && (url.pathname === root.pathname || url.pathname === new URL(shell).pathname)) {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(shell)) || fetch(request))());
  } else if (localFiles.has(request.url)) {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(request)) || fetch(request))());
  }
});
