const scope = new URL(self.registration.scope);
const prefix = 'mono:' + scope.pathname + ':';
const version = prefix + '3f97d6c4fe2414b0';
const files = ["assets/Calculator-GEp_cTnB.js", "assets/Calendar-DlfqkOJW.css", "assets/Calendar-Yl8f_cwe.js", "assets/CalendarWidget-UYMt5OAy.js", "assets/CalendarWidget-eQYA_dAU.css", "assets/Convert-BVdePYyM.js", "assets/Earth-DbZd-Myx.js", "assets/Notes-Bqg3-riq.css", "assets/Notes-CDqWf5fM.js", "assets/NotesWidget-63ZtGcTA.css", "assets/NotesWidget-B41J6OOJ.js", "assets/Random-BwSZZ6-U.css", "assets/Random-DntGkXDg.js", "assets/Settings-CRToLNOF.js", "assets/Stopwatch-CEQbTOgY.js", "assets/Timer-sy-J6HmK.js", "assets/World-Bh-YrDGh.js", "assets/World-C8FyQsXs.css", "assets/arrow-down-to-line-eJ68EC7i.js", "assets/backup-BzaQUinV.js", "assets/calendar-model-CMDQzHq7.js", "assets/calendar-state-C9ACc33A.js", "assets/calendar-state-DVei2jRS.css", "assets/chance-model-BJVR1YTZ.js", "assets/chevron-down-B2DQVAHn.js", "assets/chevron-right-ChVvRIyy.js", "assets/circle-DYsBD-NB.js", "assets/decimal-Bfdr6KFH.js", "assets/formula-UcQqPnQE.js", "assets/globe-webgl-Dcidi7Dy.js", "assets/index-C5MU-Fqh.css", "assets/index-mGU7GMeh.js", "assets/land-6YGGfga8.webp", "assets/maths-B5zNTukN.css", "assets/maths-DIqkhP95.js", "assets/notebookModel-BGBfmsS5.js", "assets/notebookState-LnKI3vwr.js", "assets/plus-B8IdwUL2.js", "assets/rotate-ccw-BFJcUgx6.js", "assets/space-grotesk-latin-ext-wght-normal-D9tNdqV9.woff2", "assets/space-grotesk-latin-wght-normal-BhU9QXUp.woff2", "assets/space-grotesk-vietnamese-wght-normal-D0rl6rjA.woff2", "assets/time-CIPXzoq0.js", "assets/time-DoEXPEKS.css", "assets/trash-JkIPpQeX.js", "assets/unitModel-nzgeudhI.js", "assets/world-model-CYMn5tjh.js", "icons/mono-192.png", "icons/mono-48.png", "icons/mono-512.png", "index.html", "mono.webmanifest", "third-party-licenses.txt"];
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
