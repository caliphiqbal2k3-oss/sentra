// SENTRA service worker: keeps the app itself available offline.
// Documents are NOT cached here; they are stored encrypted by the app.
const VERSION = 'sentra-2.5.3';
const SHELL = [
  './',
  './index.html',
  './style.css?v=2.5.3',
  './app.js?v=2.5.3',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/emblem.png?v=2.5.3',
  './icons/emblem-128.png?v=2.5.3',
  './img/wallet-holder.webp?v=2.5.3',
  './img/wallet-front.webp?v=2.5.3',
  './img/wallet-back.webp?v=2.5.3'
];
const PDFJS = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(SHELL);
    try { await c.addAll(PDFJS); } catch (_) { /* not critical */ }
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Never touch Google sign-in or Drive traffic.
  if (url.hostname.endsWith('googleapis.com') || url.hostname.endsWith('google.com') || url.hostname.endsWith('googleusercontent.com')) return;
  const isShell = url.origin === self.location.origin || url.hostname === 'cdnjs.cloudflare.com' || url.hostname === 'cdn.jsdelivr.net';
  if (!isShell) return;
  // The version file must always come fresh from GitHub so update checks work.
  if (url.pathname.endsWith('/version.json')) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    // Pages: try the network first so updates arrive, fall back to the saved copy.
    if (e.request.mode === 'navigate') {
      try {
        const fresh = await fetch(e.request);
        c.put('./index.html', fresh.clone());
        return fresh;
      } catch (_) {
        return (await c.match('./index.html')) || (await c.match('./'));
      }
    }
    const hit = await c.match(e.request);
    if (hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    } catch (err) {
      return new Response('', { status: 504 });
    }
  })());
});
