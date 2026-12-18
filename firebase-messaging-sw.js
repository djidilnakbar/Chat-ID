/* Service worker notifikasi + PWA v9 — satu folder dengan index.html (HTTPS)
   Satu service worker per scope, jadi notifikasi push dan cache/offline berada di file yang sama. */

/* ---------- PWA: cache dasar & halaman offline ---------- */
const CACHE_PREFIX = 'obrolan-apps-';
const CACHE_NAME = CACHE_PREFIX + 'v1';
/* Hanya file yang benar-benar ada di folder ini. Satu per satu, agar satu kegagalan tidak membatalkan instalasi. */
const PRECACHE = ['./icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './badge-96.png'];
/* File yang tidak boleh disentuh cache sama sekali (pengecekan versi & service worker itu sendiri) */
const NEVER_CACHE = ['version.json', 'firebase-messaging-sw.js'];

const OFFLINE_HTML = '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
  '<meta name="theme-color" content="#075e54"><title>Tidak ada koneksi</title>' +
  '<style>' +
  '*{box-sizing:border-box;margin:0;padding:0}' +
  'html,body{min-height:100%}' +
  'body{font-family:Inter,"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;-webkit-font-smoothing:antialiased;background:linear-gradient(160deg,#0f9d88 0%,#075e54 55%,#043b35 100%);color:#fff;min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:calc(24px + env(safe-area-inset-top,0px)) calc(20px + env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) calc(20px + env(safe-area-inset-left,0px))}' +
  'main{width:100%;max-width:380px;background:#fff;color:#0f1c22;border-radius:20px;padding:32px 24px 24px;text-align:center;box-shadow:0 24px 60px rgba(4,30,26,.4)}' +
  '.ic{width:72px;height:72px;border-radius:22px;background:#e8f5f2;color:#075e54;display:flex;align-items:center;justify-content:center;margin:0 auto 20px}' +
  '.ic svg{width:36px;height:36px}' +
  'h1{font-size:21px;font-weight:800;letter-spacing:-.4px;line-height:1.25;margin-bottom:8px}' +
  'p{font-size:14.5px;line-height:1.55;color:#667781;margin-bottom:24px}' +
  'button{width:100%;min-height:48px;border:0;border-radius:14px;background:linear-gradient(135deg,#0b8a79 0%,#075e54 60%,#054a42 100%);color:#fff;font-family:inherit;font-size:15px;font-weight:700;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 10px 24px rgba(7,94,84,.35)}' +
  'button svg{width:18px;height:18px}' +
  'button:active{transform:scale(.98)}' +
  'button:focus-visible{outline:3px solid #14ab95;outline-offset:3px}' +
  '@media (prefers-reduced-motion:reduce){button:active{transform:none}}' +
  '</style></head><body><main role="alert">' +
  '<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg></div>' +
  '<h1>Tidak ada koneksi internet</h1>' +
  '<p>obrolan-apps memerlukan internet untuk memuat pesan. Periksa koneksi Anda, lalu coba lagi. Halaman ini akan dimuat ulang otomatis saat Anda kembali online.</p>' +
  '<button type="button" id="retry"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>Coba lagi</button>' +
  '</main><script>' +
  'document.getElementById("retry").addEventListener("click",function(){location.reload()});' +
  'window.addEventListener("online",function(){location.reload()});' +
  '</script></body></html>';

function offlineResponse() {
  return new Response(OFFLINE_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(PRECACHE.map((u) => cache.add(u).catch(() => {})));
    } catch (err) { /* cache tidak tersedia: lanjutkan, aplikasi tetap berjalan */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_NAME).map((k) => caches.delete(k)));
    } catch (err) { /* abaikan */ }
    await self.clients.claim();
  })());
});

/* Jaringan dulu (situs ini selalu mengirim versi terbaru), cache hanya sebagai cadangan saat offline.
   Dilewati: bukan GET, lintas domain (Firebase, YouTube, dll.), permintaan Range (audio/video), dan file pengecekan versi. */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (NEVER_CACHE.some((n) => url.pathname.endsWith('/' + n) || url.pathname === '/' + n)) return;

  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => offlineResponse()));
    return;
  }

  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {}));
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req);
      if (hit) return hit;
      return Response.error();
    }
  })());
});

/* Apakah ada layar yang sedang TERLIHAT dan sedang membuka chat ini? (hanya itu yang boleh tidak diberi notifikasi) */
async function isViewingChat(chat) {
  if (!chat) return false;
  let cl = [];
  try { cl = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); } catch (e) { return false; }
  const vis = cl.filter(c => c.visibilityState === 'visible');
  if (!vis.length) return false;
  const answers = await Promise.all(vis.map(c => new Promise(res => {
    try {
      const ch = new MessageChannel();
      const t = setTimeout(() => res(false), 500);   /* tidak menjawab = tetap tampilkan notifikasi */
      ch.port1.onmessage = (e) => { clearTimeout(t); res(!!(e.data && e.data.viewing)); };
      c.postMessage({ type: 'who-views', chat }, [ch.port2]);
    } catch (e) { res(false); }
  })));
  return answers.some(Boolean);
}

/* Gambar besar notifikasi: isi pesan ditulis besar & tebal agar mudah dibaca (dibuat otomatis per pesan) */
async function makeNotifImage(title, body) {
  try {
    body = String(body || '').replace(/\s+/g, ' ').trim();
    if (!body || typeof OffscreenCanvas === 'undefined') return '';
    title = String(title || '').trim();
    const W = 1200, H = 600, P = 72;
    const c = new OffscreenCanvas(W, H);
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#14ab95'); bg.addColorStop(0.55, '#0a7a6c'); bg.addColorStop(1, '#054a42');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.07)';
    g.beginPath(); g.arc(W - 90, 70, 250, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(120, H + 40, 200, 0, Math.PI * 2); g.fill();
    const FONT = '"Inter","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
    const maxW = W - P * 2;
    /* nama pengirim */
    let name = title;
    g.font = '600 42px ' + FONT;
    while (name.length > 1 && g.measureText(name).width > maxW) name = name.slice(0, -1);
    if (name !== title) name = name.trimEnd() + '…';
    g.fillStyle = 'rgba(255,255,255,0.82)'; g.textBaseline = 'alphabetic';
    g.fillText(name, P, P + 38);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(P, P + 62, 72, 5);
    /* isi pesan: huruf sebesar mungkin yang masih muat */
    const top = P + 118, bottom = H - P + 10;
    const wrap = (size) => {
      g.font = '700 ' + size + 'px ' + FONT;
      const lines = []; let cur = '';
      for (let w of body.split(' ')) {
        while (g.measureText(w).width > maxW) {
          let k = w.length; while (k > 1 && g.measureText(w.slice(0, k)).width > maxW) k--;
          if (cur) { lines.push(cur); cur = ''; }
          lines.push(w.slice(0, k)); w = w.slice(k);
        }
        const t = cur ? cur + ' ' + w : w;
        if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
      }
      if (cur) lines.push(cur);
      return lines;
    };
    let size = 92, lines = wrap(size);
    while (size > 46 && lines.length * size * 1.22 > bottom - top) { size -= 4; lines = wrap(size); }
    const lh = size * 1.22, maxLines = Math.max(1, Math.floor((bottom - top) / lh));
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      let last = lines[maxLines - 1];
      while (last.length > 1 && g.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last.trimEnd() + '…';
    }
    g.font = '700 ' + size + 'px ' + FONT; g.fillStyle = '#ffffff';
    lines.forEach((ln, i) => g.fillText(ln, P, top + size * 0.92 + i * lh));
    const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return 'data:image/jpeg;base64,' + btoa(bin);
  } catch (e) { return ''; }
}

self.addEventListener('push', (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch (e) { p = {}; }
  const d = p.data || p;
  const n = p.notification || {};
  const title = d.title || n.title || 'Pesan baru';
  const body = d.body || n.body || '';
  const key = d.key || d.tag || ('push_' + Date.now());
  const chat = d.chat || '';
  event.waitUntil((async () => {
    /* Satu-satunya alasan menahan notifikasi: chat ini sedang dibuka & terlihat di layar */
    if (await isViewingChat(chat)) return;
    const img = await makeNotifImage(title, body);
    const full = {
      body,
      tag: key,
      icon: './icon-192.png',
      badge: './badge-96.png',
      lang: 'id',
      ...(img ? { image: img } : {}),
      vibrate: [180, 80, 180],
      renotify: true,
      silent: false,
      requireInteraction: false,
      actions: [{ action: 'open', title: 'Buka chat' }],
      data: { chat },
      timestamp: Date.now()
    };
    try {
      await self.registration.showNotification(title, full);
    } catch (e1) {
      /* Cadangan: opsi minimal agar notifikasi TETAP muncul walau gambar/aksi ditolak perangkat */
      try { await self.registration.showNotification(title, { body, tag: key, icon: './icon-192.png', data: { chat } }); }
      catch (e2) { await self.registration.showNotification(title, { body, data: { chat } }); }
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const chat = (event.notification.data && event.notification.data.chat) || '';
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if ('focus' in c) { await c.focus(); if (chat) c.postMessage({ type: 'open-chat', chat }); return; }
    }
    const url = new URL('./', self.registration.scope);
    if (chat) url.searchParams.set('openchat', chat);
    await self.clients.openWindow(url.href);
  })());
});

/* Langganan push berubah/kedaluwarsa: minta halaman daftar ulang */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(self.clients.matchAll({ includeUncontrolled: true }).then(l => l.forEach(c => c.postMessage({ type: 'resubscribe' }))));
});
