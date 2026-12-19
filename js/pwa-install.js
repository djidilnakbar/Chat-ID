/* Obrolan-apps PWA install: satu pusat akses di Setelan > Preferensi. */
(function () {
  'use strict';

  /* Listener wajib dipasang sinkron saat skrip di head dieksekusi. */
  var deferredPrompt = null;
  var installButton = null;
  var installStatus = null;
  var installed = false;
  var promptInProgress = false;
  var isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (error) {
      /* Mode standalone tidak tersedia pada browser ini. */
    }
    return navigator.standalone === true;
  }

  function setStatus(message, state) {
    if (!installStatus || !installButton) return;
    installStatus.textContent = message;
    installButton.dataset.pwaState = state || 'info';
  }

  function setInstalled() {
    installed = true;
    deferredPrompt = null;
    if (!installButton) return;
    installButton.disabled = true;
    installButton.setAttribute('aria-disabled', 'true');
    installButton.setAttribute('aria-label', 'Obrolan-apps sudah terpasang');
    setStatus('Terpasang di perangkat ini', 'installed');
  }

  function updateStatus() {
    if (installed || isStandalone()) {
      setInstalled();
      return;
    }
    if (!installButton) return;

    installButton.disabled = false;
    installButton.removeAttribute('aria-disabled');
    if (deferredPrompt) {
      setStatus('Siap dipasang di perangkat ini', 'ready');
    } else if (isIOS) {
      setStatus('Panduan: Bagikan, lalu Tambah ke Layar Utama', 'manual');
    } else if (!window.isSecureContext) {
      setStatus('Install memerlukan HTTPS atau localhost', 'unavailable');
    } else if (!('serviceWorker' in navigator)) {
      setStatus('Browser ini tidak mendukung service worker', 'unavailable');
    } else {
      setStatus('Jika tersedia, gunakan menu browser: Install aplikasi atau Tambahkan ke layar utama', 'manual');
    }
  }

  function showManualGuide() {
    if (isIOS) {
      setStatus('Safari: ketuk Bagikan, gulir, lalu pilih Tambah ke Layar Utama.', 'manual');
      return;
    }
    if (!window.isSecureContext) {
      setStatus('Buka website melalui HTTPS atau localhost agar instalasi PWA dapat memenuhi syarat.', 'unavailable');
      return;
    }
    if (!('serviceWorker' in navigator)) {
      setStatus('Browser ini tidak menyediakan dukungan service worker untuk PWA.', 'unavailable');
      return;
    }
    setStatus('Buka menu browser, lalu pilih Install aplikasi atau Tambahkan ke layar utama jika tersedia. Pastikan manifest valid dan service worker aktif.', 'manual');
  }

  function onInstallClick() {
    if (installed || isStandalone() || promptInProgress) {
      updateStatus();
      return;
    }

    if (!deferredPrompt) {
      showManualGuide();
      return;
    }

    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    promptInProgress = true;
    setStatus('Menunggu pilihan instalasi browser...', 'pending');

    try {
      var promptPromise = promptEvent.prompt();
      Promise.resolve(promptPromise).then(function () {
        return promptEvent.userChoice;
      }).then(function (choice) {
        promptInProgress = false;
        if (choice && choice.outcome === 'accepted') {
          setStatus('Permintaan instalasi diterima browser. Menunggu konfirmasi pemasangan...', 'pending');
        } else {
          setStatus('Instalasi dibatalkan. Anda dapat mencoba lagi melalui menu browser jika tersedia.', 'manual');
        }
      }).catch(function () {
        promptInProgress = false;
        setStatus('Browser tidak dapat membuka dialog instalasi. Coba melalui menu browser.', 'unavailable');
      });
    } catch (error) {
      promptInProgress = false;
      setStatus('Browser tidak dapat membuka dialog instalasi. Coba melalui menu browser.', 'unavailable');
    }
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    if (installed || isStandalone()) return;
    deferredPrompt = event;
    updateStatus();
  });

  window.addEventListener('appinstalled', function () {
    setInstalled();
  });

  function initialize() {
    installButton = document.getElementById('pwaInstallAction');
    installStatus = document.getElementById('pwaInstallStatus');
    if (!installButton || !installStatus) return;

    installButton.addEventListener('click', onInstallClick);
    updateStatus();

    /* Registrasi service worker dikelola oleh app.js agar tidak ada alur registrasi kedua. */
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
