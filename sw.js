// Keeps a copy of the app on the device so it opens without internet
const CACHE = 'goran-pos-v1';
const LIBS = [
    'https://cdn.tailwindcss.com/',
    'https://cdn.jsdelivr.net/npm/chart.js',
    'https://unpkg.com/html5-qrcode',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/fa-solid-900.woff2',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/fa-brands-400.woff2',
    'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+Arabic:wght@400;500;600;700;800&display=swap'
];
const MODULES = ['app', 'auth', 'firestore'].map(n => `https://www.gstatic.com/firebasejs/11.6.1/firebase-${n}.js`);
const STATIC_HOSTS = ['cdn.tailwindcss.com', 'cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com',
    'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];

async function save(cache, url, options) {
    const res = await fetch(url, options);
    if (res.ok || res.type === 'opaque') await cache.put(url, res);
}

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then(async (cache) => {
        await cache.add('/');
        await Promise.allSettled([
            ...LIBS.map(u => save(cache, u, u.includes('webfonts') ? {} : { mode: 'no-cors' })),
            ...MODULES.map(u => save(cache, u, { mode: 'cors' }))
        ]);
        await self.skipWaiting();
    }));
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // The page: newest version when online, saved copy when offline
    if (req.mode === 'navigate' && url.origin === self.location.origin) {
        event.respondWith(fetch(req).then((res) => {
            if (res.ok) {
                const copy = res.clone();
                event.waitUntil(caches.open(CACHE).then(c => c.put('/', copy)));
            }
            return res;
        }).catch(() => caches.match('/')));
        return;
    }

    // Libraries and fonts: saved copy first (database traffic is never cached here)
    if (STATIC_HOSTS.includes(url.hostname)) {
        event.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
            if (res.ok || res.type === 'opaque') {
                const copy = res.clone();
                event.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)));
            }
            return res;
        })));
    }
});
