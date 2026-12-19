/* Obrolan-apps: satu alur pengenalan dan akses pemasangan PWA. */
(function () {
  'use strict';

  var STORAGE_KEY = 'obrolan-apps:pwa-intro-seen:v2';
  var deferredPrompt = null;
  var introState = 'hidden';
  var installed = false;
  var introTimer = null;
  var introDeadline = 0;
  var introCard = null;
  var permanentSlot = null;
  var permanentButton = null;
  var permanentHint = null;
  var isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var reducedMotion = false;
  var displayModeQuery = null;

  try {
    reducedMotion = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (error) {
    reducedMotion = false;
  }

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (error) {
      /* Gunakan fallback iOS di bawah. */
    }
    return navigator.standalone === true;
  }

  function storageHasSeenIntro() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function markIntroSeen() {
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch (error) {
      /* State memori tetap mencegah pengulangan selama halaman aktif. */
    }
  }

  function ensurePermanentElements() {
    if (permanentSlot) return;
    permanentSlot = document.getElementById('pwaInstallSlot');
    permanentButton = document.getElementById('pwaPermanentInstall');
    permanentHint = document.getElementById('pwaInstallHint');
    if (permanentButton) permanentButton.addEventListener('click', onPermanentInstallClick);
  }

  function getManualInstructions() {
    var ua = navigator.userAgent || '';
    if (isIOS) return 'Safari: ketuk Bagikan, lalu pilih Tambahkan ke Layar Utama.';
    if (/Edg\//.test(ua)) return 'Buka menu browser, lalu pilih Aplikasi atau Instal situs ini sebagai aplikasi.';
    if (/Android/.test(ua)) return 'Buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke layar utama jika tersedia.';
    return 'Buka menu browser, lalu cari opsi Instal aplikasi atau Buat pintasan.';
  }

  function showPermanentAccess() {
    ensurePermanentElements();
    if (!permanentSlot || installed || isStandalone()) return;
    permanentSlot.hidden = false;
    permanentSlot.setAttribute('aria-hidden', 'false');
    if (permanentHint) permanentHint.textContent = '';
    if (permanentButton) {
      permanentButton.disabled = false;
      permanentButton.setAttribute('aria-label', 'Install aplikasi Obrolan-apps');
      applyThemeContrast();
    }
  }

  function hidePermanentAccess() {
    ensurePermanentElements();
    if (!permanentSlot) return;
    permanentSlot.hidden = true;
    permanentSlot.setAttribute('aria-hidden', 'true');
    if (permanentHint) permanentHint.textContent = '';
  }

  function applyThemeContrast() {
    if (!permanentButton) return;
    var color = '';
    try { color = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim(); } catch (error) {}
    if (!color) color = '#075e54';
    var rgb = color.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
    if (rgb) {
      var hex = rgb[1];
      if (hex.length === 3) hex = hex.split('').map(function (part) { return part + part; }).join('');
      var channels = [0, 2, 4].map(function (index) { return parseInt(hex.slice(index, index + 2), 16) / 255; });
      var linear = channels.map(function (value) { return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4); });
      var luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
      permanentButton.style.color = luminance > 0.179 ? '#14211e' : '#ffffff';
    } else {
      permanentButton.style.color = '#ffffff';
    }
  }

  function removeIntro() {
    if (introCard && introCard.parentNode) introCard.parentNode.removeChild(introCard);
    introCard = null;
  }

  function closeIntro(reason) {
    if (introState === 'closed' || introState === 'closing') return;
    introState = 'closed';
    if (introTimer !== null) {
      window.clearTimeout(introTimer);
      introTimer = null;
    }
    var card = introCard;
    if (!card) {
      showPermanentAccess();
      return;
    }
    card.setAttribute('aria-hidden', 'true');
    card.setAttribute('inert', '');
    card.style.pointerEvents = 'none';
    function finish() {
      if (introCard === card) removeIntro();
      if (!installed && !isStandalone()) showPermanentAccess();
    }
    if (reason === 'timeout' || reducedMotion || typeof card.animate !== 'function') {
      finish();
      return;
    }
    introState = 'closing';
    try {
      var desktop = window.matchMedia && window.matchMedia('(min-width: 700px)').matches;
      var from = desktop ? 'translateY(0) scale(1)' : 'translate(-50%, 0) scale(1)';
      var to = desktop ? 'translateY(12px) scale(.98)' : 'translate(-50%, 12px) scale(.98)';
      var animation = card.animate([{ opacity: 1, transform: from }, { opacity: 0, transform: to }], {
        duration: 180, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards'
      });
      animation.finished.then(finish).catch(finish);
    } catch (error) { finish(); }
  }

  function startCountdown() {
    if (introState !== 'visible' || introTimer !== null) return;
    introDeadline = Date.now() + 2000;
    var fill = introCard && introCard.querySelector('.pwa-notification-progress-fill');
    if (fill) {
      fill.style.transform = 'scaleX(1)';
      if (typeof fill.animate === 'function') {
        try {
          fill.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
            duration: 2000, easing: 'linear', fill: 'forwards'
          });
        } catch (error) {
          fill.style.transition = 'transform 2000ms linear';
          window.requestAnimationFrame(function () { if (introState === 'visible') fill.style.transform = 'scaleX(0)'; });
        }
      } else {
        fill.style.transition = 'transform 2000ms linear';
        window.requestAnimationFrame(function () { if (introState === 'visible') fill.style.transform = 'scaleX(0)'; });
      }
    }
    introTimer = window.setTimeout(function checkDeadline() {
      var remaining = introDeadline - Date.now();
      if (remaining > 0) {
        introTimer = window.setTimeout(checkDeadline, remaining);
        return;
      }
      introTimer = null;
      closeIntro('timeout');
    }, 2000);
  }

  function createIntro(manual) {
    if (introState !== 'hidden' || installed || isStandalone()) return;
    introState = 'visible';
    markIntroSeen();
    var card = document.createElement('section');
    card.className = 'pwa-notification';
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'Pengenalan pemasangan aplikasi');
    var icon = document.createElement('span');
    icon.className = 'pwa-notification-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M12 3v11"/><path d="m7.5 9.5 4.5 4.5 4.5-4.5"/><path d="M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/></svg>';
    var copy = document.createElement('span');
    copy.className = 'pwa-notification-text';
    copy.textContent = manual ? getManualInstructions() : 'Pasang Obrolan-apps agar lebih mudah dibuka.';
    var close = document.createElement('button');
    close.className = 'pwa-notification-close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Tutup pemberitahuan install');
    close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" focusable="false"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    close.addEventListener('click', function () { closeIntro('dismiss'); });
    card.appendChild(icon);
    card.appendChild(copy);
    if (!manual) {
      var install = document.createElement('button');
      install.className = 'pwa-notification-install';
      install.type = 'button';
      install.textContent = 'Install';
      install.setAttribute('aria-label', 'Install Obrolan-apps');
      install.addEventListener('click', onIntroInstallClick);
      card.appendChild(install);
    }
    card.appendChild(close);
    var track = document.createElement('span');
    track.className = 'pwa-notification-progress';
    track.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('span');
    fill.className = 'pwa-notification-progress-fill';
    track.appendChild(fill);
    card.appendChild(track);
    document.body.appendChild(card);
    introCard = card;
    if (reducedMotion || typeof card.animate !== 'function') {
      card.style.opacity = '1';
      startCountdown();
      return;
    }
    try {
      var desktop = window.matchMedia && window.matchMedia('(min-width: 700px)').matches;
      var hiddenTransform = desktop ? 'translateY(-12px) scale(.98)' : 'translate(-50%, -12px) scale(.98)';
      var shownTransform = desktop ? 'translateY(0) scale(1)' : 'translate(-50%, 0) scale(1)';
      var entrance = card.animate([{ opacity: 0, transform: hiddenTransform }, { opacity: 1, transform: shownTransform }], {
        duration: 220, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards'
      });
      entrance.finished.then(function () {
        if (introState !== 'visible' || introCard !== card) return;
        card.style.opacity = '1';
        card.style.transform = shownTransform;
        entrance.cancel();
        startCountdown();
      }).catch(function () {});
    } catch (error) {
      card.style.opacity = '1';
      startCountdown();
    }
  }

  function promptInstall() {
    if (!deferredPrompt) return;
    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    try {
      Promise.resolve(promptEvent.prompt()).then(function () { return promptEvent.userChoice; })
        .then(function (choice) {
          if (choice && choice.outcome === 'accepted') hidePermanentAccess();
          else if (!installed && !isStandalone()) showPermanentAccess();
        }).catch(function () { if (!installed && !isStandalone()) showPermanentAccess(); });
    } catch (error) { if (!installed && !isStandalone()) showPermanentAccess(); }
  }

  function onIntroInstallClick(event) {
    event.preventDefault();
    closeIntro('install');
    promptInstall();
  }

  function onPermanentInstallClick(event) {
    event.preventDefault();
    if (deferredPrompt) promptInstall();
    else if (permanentHint) permanentHint.textContent = getManualInstructions();
  }

  function handleInstalled() {
    installed = true;
    deferredPrompt = null;
    if (introTimer !== null) {
      window.clearTimeout(introTimer);
      introTimer = null;
    }
    introState = 'closed';
    removeIntro();
    hidePermanentAccess();
  }

  /* Listener harus terpasang sinkron di head sebelum browser memicu event. */
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    if (installed || isStandalone()) return;
    deferredPrompt = event;
    if (storageHasSeenIntro()) {
      introState = 'closed';
      showPermanentAccess();
    } else {
      createIntro(false);
    }
  });
  window.addEventListener('appinstalled', handleInstalled);

  function initializeFallback() {
    if (installed || isStandalone()) { handleInstalled(); return; }
    ensurePermanentElements();
    if (storageHasSeenIntro()) {
      introState = 'closed';
      showPermanentAccess();
    } else if (!deferredPrompt && (isIOS || !/(Chrome|Chromium|Edg\/)/.test(navigator.userAgent || ''))) {
      createIntro(true);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeFallback, { once: true });
  } else {
    initializeFallback();
  }

  try {
    displayModeQuery = window.matchMedia && window.matchMedia('(display-mode: standalone)');
    if (displayModeQuery) {
      var onDisplayModeChange = function (event) { if (event.matches) handleInstalled(); };
      if (displayModeQuery.addEventListener) displayModeQuery.addEventListener('change', onDisplayModeChange);
      else if (displayModeQuery.addListener) displayModeQuery.addListener(onDisplayModeChange);
    }
  } catch (error) {
    /* appinstalled tetap menjadi sinyal pemasangan utama. */
  }
})();
