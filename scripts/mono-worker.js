const scope = new URL(self.registration.scope);
const prefix = 'mono:' + scope.pathname + ':';
const version = prefix + '__MONO_REVISION__';
const files = [/* __MONO_FILES__ */];
const shell = new URL('index.html', scope).href;
const assets = new Set(files.map((file) => new URL(file, scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll([...assets].map((url) => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== version)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  const entry = request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === new URL(shell).pathname);
  if (!entry && !assets.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    return (await cache.match(entry ? shell : request)) ?? fetch(request);
  })());
});
