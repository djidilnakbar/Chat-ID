# Implementasi PWA Obrolan-apps

## Ringkasan

Pusat akses instalasi sekarang menggunakan satu tombol menu tiga titik global pada aplikasi. Menu tersebut memuat satu tindakan instalasi, status pemasangan, serta petunjuk manual untuk Safari/iOS dan browser yang belum mengirim `beforeinstallprompt`.

Implementasi mempertahankan pendaftaran service worker yang sudah dipakai aplikasi untuk Firebase Cloud Messaging. Service worker tidak diganti dengan versi sederhana karena itu dapat mengganggu notifikasi pesan.

## File yang diubah

- `index.html` — nama halaman dan warna tema PWA putih; tag manifest dan ikon yang sudah ada dipertahankan.
- `manifest.json` — nama aplikasi `Obrolan-apps`, short name, serta warna tema/latar putih.
- `js/pwa-install.js` — mengganti notifikasi Install sementara dengan satu menu permanen; listener `beforeinstallprompt` dipasang sinkron.
- `css/pwa-install.css` — gaya menu responsif, fokus keyboard, safe-area, dan dukungan reduced motion.
- `service-worker.js` — versi cache shell dinaikkan agar precache shell yang telah berubah memakai cache baru; alur push/Firebase dipertahankan.
- `offline.html` — warna tema putih dan tag ikon Apple Touch ditambahkan.

## Aset yang dipakai

- `icon-192.png` — 192 × 192, purpose `any`.
- `icon-512.png` — 512 × 512, purpose `any`.
- `icon-maskable-512.png` — 512 × 512, purpose `maskable`.
- `apple-touch-icon.png` — ikon iOS yang sudah tersedia.

## Pemeriksaan yang dilakukan

- Sintaks JavaScript diperiksa dengan `node --check` pada `js/pwa-install.js`, `service-worker.js`, dan `js/app.js`.
- JSON manifest berhasil dibaca sebagai JSON valid.
- Dimensi dan format PNG sesuai deklarasi manifest.
- Semua 27 entri precache mengarah ke file yang tersedia.
- Referensi lokal script, stylesheet, manifest, dan ikon pada halaman utama/offline diperiksa.
- CSS PWA berhasil diparse tanpa error sintaks.
- Pemeriksaan interaksi browser otomatis tidak selesai dijalankan pada lingkungan pemeriksaan ini; jangan menganggap pengujian lintas perangkat sudah dilakukan.

## Uji manual di Chrome DevTools

1. Sajikan folder ini melalui HTTPS atau `localhost`; service worker tidak dapat diaktifkan pada origin HTTP biasa.
2. Buka DevTools → Application → Manifest. Periksa nama, `start_url`, scope, warna, dan ketiga ikon.
3. Buka Application → Service Workers. Pastikan `service-worker.js` aktif dan halaman berada dalam scope yang benar.
4. Buka Application → Cache Storage. Pastikan cache `obrolan-apps-shell-v3` berisi shell dan aset lokal.
5. Pada browser yang memenuhi syarat instalasi, tunggu event `beforeinstallprompt`, lalu pilih menu tiga titik di dalam aplikasi dan tekan Install aplikasi.
6. Uji pembatalan prompt; status harus menjelaskan pembatalan dan menu tetap dapat digunakan.
7. Untuk uji offline, aktifkan Network → Offline, lalu muat ulang halaman. Halaman offline harus tersedia setelah precache berhasil.
8. Uji menu dengan mouse/sentuhan, tombol Tab/Enter, Escape, dan klik di luar. Pastikan hanya satu pemicu menu dan satu tindakan Install terlihat.
9. Pada iPhone/iPad, buka melalui Safari dan pilih menu aplikasi → Install aplikasi untuk melihat petunjuk Bagikan → Tambah ke Layar Utama.

## Batasan verifikasi

Browser automation end-to-end dan pengujian fisik pada iOS/Android belum berhasil dijalankan dalam lingkungan ini. Dukungan `beforeinstallprompt` tetap bergantung pada browser, HTTPS/localhost, kelayakan manifest, service worker, dan kriteria instalasi browser.
