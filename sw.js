const scope = new URL(self.registration.scope);
const prefix = 'mono:' + scope.pathname + ':';
const version = prefix + '5891bbaf19db596a';
const files = ["assets/Calculator-yMT3NErS.js", "assets/Calendar-DRrVtZQt.js", "assets/Calendar-DlfqkOJW.css", "assets/CalendarWidget-8ZI9Hj-7.js", "assets/CalendarWidget-eQYA_dAU.css", "assets/Convert-DWGb5Qpk.js", "assets/Earth-CUjN-gJB.js", "assets/Notes-Bqg3-riq.css", "assets/Notes-xj8H9wN9.js", "assets/NotesWidget-63ZtGcTA.css", "assets/NotesWidget-DiDR7iYK.js", "assets/Random-BjfsmM63.js", "assets/Random-BwSZZ6-U.css", "assets/Settings-BcvtPkQq.js", "assets/Stopwatch-CI6-Kmax.js", "assets/Timer-x0pFtk-f.js", "assets/World-C8FyQsXs.css", "assets/World-MrP-fWrU.js", "assets/arrow-down-to-line-mqm4Q9BS.js", "assets/backup-_1GqswH-.js", "assets/calendar-model-CMDQzHq7.js", "assets/calendar-state-DVei2jRS.css", "assets/calendar-state-HdCl6feT.js", "assets/chance-model-BJVR1YTZ.js", "assets/chevron-down-pG_3dmzk.js", "assets/chevron-right-DIJjAyT7.js", "assets/circle-B3vsYY-t.js", "assets/decimal-Bfdr6KFH.js", "assets/formula-UcQqPnQE.js", "assets/globe-webgl-DOAhs3B-.js", "assets/land-6YGGfga8.webp", "assets/maths-B5zNTukN.css", "assets/maths-BeSkMKN9.js", "assets/mono-C5MU-Fqh.css", "assets/mono.source-BcgFL_2v.js", "assets/notebookModel-BGBfmsS5.js", "assets/notebookState-NrSG5r2M.js", "assets/plus-BbP2tT_G.js", "assets/rotate-ccw-CR2EhiIh.js", "assets/space-grotesk-latin-ext-wght-normal-D9tNdqV9.woff2", "assets/space-grotesk-latin-wght-normal-BhU9QXUp.woff2", "assets/space-grotesk-vietnamese-wght-normal-D0rl6rjA.woff2", "assets/time-BOIx34xX.js", "assets/time-DoEXPEKS.css", "assets/trash-Y3865kOI.js", "assets/unitModel-nzgeudhI.js", "assets/world-model-CYMn5tjh.js", "icons/mono-192.png", "icons/mono-48.png", "icons/mono-512.png", "index.html", "mono.webmanifest", "third-party-licenses.txt"];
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
