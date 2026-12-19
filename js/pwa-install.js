/* Pusat akses instalasi PWA obrolan-apps. Listener browser dipasang sinkron. */
(function () {
  'use strict';

  var deferredPrompt = null;
  var installed = false;
  var menuButton = null;
  var menuPanel = null;
  var installAction = null;
  var installStatus = null;
  var installGuide = null;

  var isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function isStandalone() {
    try {
      return !!((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) ||
        navigator.standalone === true);
    } catch (error) {
      return navigator.standalone === true;
    }
  }

  function setStatus(message) {
    if (installStatus) installStatus.textContent = message;
  }

  function setInstalled() {
    installed = true;
    deferredPrompt = null;
    if (installAction) {
      installAction.disabled = true;
      installAction.setAttribute('aria-disabled', 'true');
      installAction.classList.add('is-installed');
      var title = installAction.querySelector('.pwa-menu-title');
      var description = installAction.querySelector('.pwa-menu-description');
      if (title) title.textContent = 'Terpasang';
      if (description) description.textContent = 'Obrolan-apps sudah terpasang di perangkat ini.';
      var icon = installAction.querySelector('.pwa-menu-icon');
      if (icon) icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
    }
    setStatus('Aplikasi sudah terpasang.');
    if (installGuide) installGuide.hidden = true;
  }

  function showGuide() {
    if (!installGuide) return;
    installGuide.hidden = false;
    var heading = installGuide.querySelector('.pwa-guide-heading');
    var body = installGuide.querySelector('.pwa-guide-body');
    if (isIOS) {
      if (heading) heading.textContent = 'Instal melalui Safari';
      if (body) body.textContent = 'Buka halaman ini di Safari, ketuk tombol Bagikan, lalu pilih “Tambah ke Layar Utama”. Jika pilihan tidak terlihat, gulir daftar tindakan ke bawah.';
      setStatus('Gunakan menu Bagikan untuk menambahkan aplikasi ke Layar Utama.');
      return;
    }

    if (heading) heading.textContent = 'Petunjuk instalasi';
    if (body) body.textContent = 'Jika tombol instalasi browser belum tersedia, buka menu browser lalu pilih “Instal aplikasi” atau “Tambahkan ke layar utama” jika pilihan tersebut tersedia. Pastikan halaman dibuka melalui HTTPS atau localhost, manifest valid, dan service worker aktif.';
    setStatus(deferredPrompt
      ? 'Instalasi tersedia.'
      : 'Browser belum menyediakan dialog instalasi otomatis. Ikuti petunjuk pada panel ini.');
  }

  function updateInstallAvailability() {
    if (installed || isStandalone()) {
      setInstalled();
      return;
    }
    if (deferredPrompt) {
      setStatus('Siap dipasang melalui browser.');
    } else if (isIOS) {
      setStatus('Petunjuk instalasi tersedia untuk Safari.');
    } else {
      setStatus('Instalasi otomatis belum tersedia; lihat petunjuk manual.');
    }
  }

  function closeMenu(returnFocus) {
    if (!menuPanel || menuPanel.hidden) return;
    menuPanel.hidden = true;
    if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
    if (returnFocus && menuButton) menuButton.focus();
  }

  function onDocumentPointerDown(event) {
    if (!menuPanel || menuPanel.hidden) return;
    if (menuPanel.contains(event.target) || menuButton.contains(event.target)) return;
    closeMenu(false);
  }

  function onDocumentKeyDown(event) {
    if (event.key === 'Escape' && menuPanel && !menuPanel.hidden) {
      event.preventDefault();
      closeMenu(true);
    }
  }

  function openMenu() {
    if (!menuPanel || !menuButton) return;
    menuPanel.hidden = false;
    menuButton.setAttribute('aria-expanded', 'true');
    updateInstallAvailability();
    var firstAction = menuPanel.querySelector('button:not([disabled])');
    if (firstAction) firstAction.focus();
  }

  async function onInstallAction(event) {
    event.preventDefault();
    event.stopPropagation();
    if (installed || isStandalone()) {
      setInstalled();
      return;
    }

    if (!deferredPrompt) {
      showGuide();
      return;
    }

    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    setStatus('Menunggu pilihan instalasi dari browser…');
    if (installGuide) installGuide.hidden = true;

    try {
      /* prompt() dipanggil langsung dalam aktivasi klik pengguna. */
      var promptResult = promptEvent.prompt();
      var choice = await Promise.resolve(promptResult).then(function () {
        return promptEvent.userChoice;
      });
      if (choice && choice.outcome === 'accepted') {
        setStatus('Permintaan diterima browser. Menunggu konfirmasi pemasangan…');
      } else {
        setStatus('Instalasi dibatalkan. Anda dapat mencoba lagi melalui menu ini jika browser menyediakan pilihan baru.');
      }
    } catch (error) {
      setStatus('Dialog instalasi tidak dapat dibuka. Periksa dukungan browser dan coba kembali.');
      showGuide();
    }
  }

  function createMenu() {
    var app = document.getElementById('app');
    if (!app || document.getElementById('pwaMenuButton')) return;

    menuButton = document.createElement('button');
    menuButton.type = 'button';
    menuButton.id = 'pwaMenuButton';
    menuButton.className = 'pwa-menu-trigger';
    menuButton.setAttribute('aria-label', 'Buka menu aplikasi');
    menuButton.setAttribute('aria-controls', 'pwaMenuPanel');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

    menuPanel = document.createElement('section');
    menuPanel.id = 'pwaMenuPanel';
    menuPanel.className = 'pwa-menu-panel';
    menuPanel.setAttribute('aria-label', 'Menu aplikasi');
    menuPanel.hidden = true;
    menuPanel.innerHTML = '<div class="pwa-menu-header"><span class="pwa-menu-heading">Menu aplikasi</span><span class="pwa-menu-caption">Obrolan-apps</span></div>' +
      '<button type="button" class="pwa-install-action" id="pwaInstallAction">' +
      '<span class="pwa-menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg></span>' +
      '<span class="pwa-menu-copy"><span class="pwa-menu-title">Install aplikasi</span><span class="pwa-menu-description">Tambahkan Obrolan-apps ke perangkat.</span></span>' +
      '<svg class="pwa-menu-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>' +
      '</button>' +
      '<p class="pwa-install-status" id="pwaInstallStatus" role="status" aria-live="polite"></p>' +
      '<div class="pwa-install-guide" id="pwaInstallGuide" hidden><strong class="pwa-guide-heading">Petunjuk instalasi</strong><p class="pwa-guide-body"></p></div>';

    app.insertBefore(menuButton, app.firstChild);
    app.insertBefore(menuPanel, app.firstChild);
    installAction = menuPanel.querySelector('#pwaInstallAction');
    installStatus = menuPanel.querySelector('#pwaInstallStatus');
    installGuide = menuPanel.querySelector('#pwaInstallGuide');

    menuButton.addEventListener('click', function () {
      if (menuPanel.hidden) openMenu();
      else closeMenu(false);
    });
    installAction.addEventListener('click', onInstallAction);
    document.addEventListener('pointerdown', onDocumentPointerDown);
    document.addEventListener('keydown', onDocumentKeyDown);
    updateInstallAvailability();
  }

  /* Wajib sinkron: Chrome dapat mengirim event sebelum DOM selesai dibuat. */
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    if (installed || isStandalone()) return;
    deferredPrompt = event;
    updateInstallAvailability();
  });

  window.addEventListener('appinstalled', function () {
    setInstalled();
  });

  function initialize() {
    createMenu();
    if (isStandalone()) setInstalled();
    if (window.matchMedia) {
      try {
        var standaloneQuery = window.matchMedia('(display-mode: standalone)');
        var onDisplayModeChange = function () {
          if (isStandalone()) setInstalled();
        };
        if (standaloneQuery.addEventListener) standaloneQuery.addEventListener('change', onDisplayModeChange);
        else if (standaloneQuery.addListener) standaloneQuery.addListener(onDisplayModeChange);
      } catch (error) {
        /* Deteksi awal dan event appinstalled tetap menjadi fallback. */
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
