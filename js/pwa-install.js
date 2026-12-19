/* Obrolan-apps PWA install controller. beforeinstallprompt listener is registered synchronously. */
(function () {
  'use strict';

  var deferredPrompt = null;
  var state = 'hidden';
  var installed = false;
  var loadDelayElapsed = false;
  var notification = null;
  var progressFill = null;
  var timerId = null;
  var deadline = 0;
  var progressAnimation = null;
  var entryAnimation = null;
  var exitAnimation = null;
  var pointer = null;
  var dragFrame = 0;
  var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var noticeKey = 'obrolan-apps:pwa-install-intro-seen:v1';

  function isStandalone() {
    try { if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true; } catch (error) {}
    return navigator.standalone === true;
  }

  function getIntroSeen() {
    try { return window.localStorage.getItem(noticeKey) === '1'; } catch (error) { return false; }
  }

  function markIntroSeen() {
    try { window.localStorage.setItem(noticeKey, '1'); } catch (error) { /* Storage dibatasi; state halaman tetap mencegah duplikasi. */ }
  }

  function updateInstallButtons() {
    var buttons = document.querySelectorAll('.pwa-settings-install');
    var hints = document.querySelectorAll('.pwa-install-help');
    var ready = !!deferredPrompt;
    var alreadyInstalled = installed || isStandalone();
    buttons.forEach(function (button) {
      button.disabled = alreadyInstalled;
      button.textContent = alreadyInstalled ? 'Terpasang' : 'Install';
      button.setAttribute('aria-label', alreadyInstalled ? 'Obrolan-apps sudah terpasang' : 'Install Obrolan-apps');
    });
    hints.forEach(function (hint) {
      if (alreadyInstalled) {
        hint.textContent = 'Aplikasi sudah terpasang di perangkat ini.';
        hint.removeAttribute('data-state');
      } else if (ios) {
        hint.textContent = 'Safari: tekan Bagikan, lalu Tambah ke Layar Utama.';
        hint.setAttribute('data-state', 'manual');
      } else if (!window.isSecureContext || !('serviceWorker' in navigator)) {
        hint.textContent = 'Install memerlukan HTTPS atau localhost serta dukungan service worker.';
        hint.setAttribute('data-state', 'manual');
      } else if (!ready) {
        hint.textContent = 'Jika Install belum tersedia, gunakan menu browser: Instal aplikasi atau Tambahkan ke layar utama.';
        hint.setAttribute('data-state', 'manual');
      } else {
        hint.textContent = 'Pasang aplikasi agar lebih mudah dibuka dari layar utama.';
        hint.removeAttribute('data-state');
      }
    });
  }

  function removeNotification() {
    if (!notification) return;
    notification.removeEventListener('pointerdown', onPointerDown);
    notification.removeEventListener('pointermove', onPointerMove);
    notification.removeEventListener('pointerup', onPointerUp);
    notification.removeEventListener('pointercancel', onPointerCancel);
    notification.remove();
    notification = null;
    progressFill = null;
  }

  function clearCountdown() {
    if (timerId !== null) { clearTimeout(timerId); timerId = null; }
    if (progressAnimation) { try { progressAnimation.cancel(); } catch (error) {} progressAnimation = null; }
  }

  function clearPointer() {
    if (dragFrame) { cancelAnimationFrame(dragFrame); dragFrame = 0; }
    if (pointer && notification) { try { notification.releasePointerCapture(pointer.id); } catch (error) {} }
    pointer = null;
  }

  function hideImmediately() {
    if (exitAnimation) { try { exitAnimation.cancel(); } catch (error) {} exitAnimation = null; }
    if (notification) { notification.hidden = true; notification.setAttribute('aria-hidden', 'true'); notification.setAttribute('inert', ''); notification.style.pointerEvents = 'none'; }
    removeNotification();
  }

  function closeNotification(reason, direction) {
    if (state === 'closed' || state === 'closing') return;
    state = 'closed';
    clearCountdown();
    clearPointer();
    if (entryAnimation) { try { entryAnimation.cancel(); } catch (error) {} entryAnimation = null; }
    if (!notification) return;
    var card = notification;
    card.style.pointerEvents = 'none';
    card.setAttribute('aria-hidden', 'true');
    card.setAttribute('inert', '');
    if (reason === 'timeout' || reason === 'appinstalled' || reducedMotion) { hideImmediately(); return; }
    var dx = direction && direction.x ? direction.x : 0;
    var dy = direction && direction.y ? direction.y : -24;
    var target = 'translate(calc(-50% + ' + dx + 'px), ' + dy + 'px) scale(.98)';
    if (reason === 'install') target = 'translate(-50%, -24px) scale(.98)';
    try {
      exitAnimation = card.animate([{ transform: card.style.transform || 'translate(-50%,0) scale(1)', opacity: 1 }, { transform: target, opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
      exitAnimation.finished.then(function () { if (notification === card) hideImmediately(); }).catch(function () { if (notification === card) hideImmediately(); });
    } catch (error) { hideImmediately(); }
  }

  function scheduleDeadline() {
    var remaining = deadline - performance.now();
    if (remaining <= 0) { closeNotification('timeout'); return; }
    timerId = window.setTimeout(scheduleDeadline, remaining);
  }

  function startCountdown() {
    if (state !== 'visible' || deadline !== 0 || timerId !== null) return;
    deadline = performance.now() + 2000;
    if (progressFill && progressFill.isConnected) {
      progressFill.style.transform = 'scaleX(1)';
      try {
        progressAnimation = progressFill.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 2000, easing: 'linear', fill: 'forwards' });
      } catch (error) {
        progressAnimation = null;
        progressFill.style.transition = 'transform 2000ms linear';
        requestAnimationFrame(function () { if (state === 'visible' && progressFill) progressFill.style.transform = 'scaleX(0)'; });
      }
    }
    scheduleDeadline();
  }

  function installFromPrompt(promptEvent, source) {
    if (!promptEvent || typeof promptEvent.prompt !== 'function') return false;
    deferredPrompt = null;
    updateInstallButtons();
    if (source === 'notification') closeNotification('install');
    try {
      Promise.resolve(promptEvent.prompt()).then(function () { return promptEvent.userChoice; }).then(function (choice) {
        if (choice && choice.outcome === 'accepted') updateInstallButtons();
      }).catch(function () { updateInstallButtons(); });
    } catch (error) { updateInstallButtons(); }
    return true;
  }

  function showManualHelp() {
    if (ios) {
      window.alert('Untuk memasang Obrolan-apps di Safari: tekan tombol Bagikan, lalu pilih Tambah ke Layar Utama.');
    } else if (!window.isSecureContext || !('serviceWorker' in navigator)) {
      window.alert('Instalasi memerlukan HTTPS atau localhost, manifest yang valid, dan service worker yang berhasil terdaftar.');
    } else {
      window.alert('Buka menu browser, lalu pilih “Instal aplikasi” atau “Tambahkan ke layar utama” jika tersedia.');
    }
  }

  function onSettingsInstall(event) {
    event.preventDefault();
    if (installed || isStandalone()) { updateInstallButtons(); return; }
    if (deferredPrompt) { installFromPrompt(deferredPrompt, 'settings'); return; }
    showManualHelp();
  }

  function onNotificationInstall(event) {
    event.preventDefault();
    if (state !== 'visible' || !deferredPrompt) return;
    installFromPrompt(deferredPrompt, 'notification');
  }

  function makeSvgIcon() {
    var wrap = document.createElement('span');
    wrap.className = 'pwa-notification-icon';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
    return wrap;
  }

  function createNotification(manual) {
    if (state !== 'hidden' || installed || isStandalone() || getIntroSeen()) return;
    if (!manual && !deferredPrompt) return;
    state = 'entering';
    var card = document.createElement('div');
    card.className = 'pwa-notification';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.setAttribute('aria-atomic', 'true');
    card.appendChild(makeSvgIcon());
    var text = document.createElement('span');
    text.className = 'pwa-notification-text';
    text.textContent = manual ? 'Bagikan, lalu Tambah ke Layar Utama' : 'Pasang aplikasi ini';
    card.appendChild(text);
    if (!manual) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'pwa-notification-install';
      button.textContent = 'Install';
      button.setAttribute('aria-label', 'Install Obrolan-apps');
      button.addEventListener('click', onNotificationInstall);
      card.appendChild(button);
    }
    var track = document.createElement('span');
    track.className = 'pwa-notification-progress';
    track.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('span');
    fill.className = 'pwa-notification-progress-fill';
    fill.style.transform = 'scaleX(1)';
    track.appendChild(fill);
    card.appendChild(track);
    card.addEventListener('pointerdown', onPointerDown);
    card.addEventListener('pointermove', onPointerMove);
    card.addEventListener('pointerup', onPointerUp);
    card.addEventListener('pointercancel', onPointerCancel);
    document.body.appendChild(card);
    notification = card;
    progressFill = fill;
    function entered() {
      if (state !== 'entering' || notification !== card) return;
      card.style.transform = 'translate(-50%,0) scale(1)';
      card.style.opacity = '1';
      card.style.willChange = '';
      if (entryAnimation) { try { entryAnimation.cancel(); } catch (error) {} entryAnimation = null; }
      state = 'visible';
      markIntroSeen();
      requestAnimationFrame(function () { if (state === 'visible' && notification === card) startCountdown(); });
    }
    if (reducedMotion) { card.style.transform = 'translate(-50%,0) scale(1)'; card.style.opacity = '1'; entered(); return; }
    try {
      card.style.willChange = 'transform,opacity';
      entryAnimation = card.animate([{ transform: 'translate(-50%,-120%) scale(.98)', opacity: 0 }, { transform: 'translate(-50%,0) scale(1)', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      entryAnimation.finished.then(entered).catch(function () { if (state === 'entering') entered(); });
    } catch (error) { card.style.transform = 'translate(-50%,0) scale(1)'; card.style.opacity = '1'; entered(); }
  }

  function onPointerDown(event) {
    if (state !== 'visible' || !notification || (event.target && event.target.closest('.pwa-notification-install'))) return;
    if (event.button !== undefined && event.button !== 0) return;
    pointer = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: 0, y: 0 };
    try { notification.setPointerCapture(event.pointerId); } catch (error) {}
    notification.style.transition = 'none';
    notification.style.willChange = 'transform,opacity';
  }

  function onPointerMove(event) {
    if (!pointer || event.pointerId !== pointer.id || !notification) return;
    pointer.x = event.clientX - pointer.startX;
    pointer.y = event.clientY - pointer.startY;
    if (dragFrame) return;
    dragFrame = requestAnimationFrame(function () {
      dragFrame = 0;
      if (!pointer || !notification || state !== 'visible') return;
      var dx = pointer.x, dy = pointer.y;
      var distance = Math.hypot(dx, dy);
      notification.style.transform = 'translate(calc(-50% + ' + dx + 'px),' + dy + 'px) scale(1)';
      notification.style.opacity = String(Math.max(.55, 1 - distance / 420));
    });
  }

  function finishPointer(event, cancelled) {
    if (!pointer || event.pointerId !== pointer.id || !notification) return;
    var current = pointer;
    pointer = null;
    if (dragFrame) { cancelAnimationFrame(dragFrame); dragFrame = 0; }
    var dx = current.x, dy = current.y;
    var distance = Math.hypot(dx, dy);
    var threshold = Math.min(60, Math.max(notification.offsetWidth, notification.offsetHeight) * .25);
    try { notification.releasePointerCapture(event.pointerId); } catch (error) {}
    if (!cancelled && distance >= threshold) {
      var direction = Math.abs(dx) >= Math.abs(dy)
        ? { x: dx > 0 ? window.innerWidth + 80 : -window.innerWidth - 80, y: dy }
        : { x: dx, y: dy > 0 ? window.innerHeight + 80 : -window.innerHeight - 80 };
      closeNotification('swipe', direction);
    } else {
      notification.style.transition = 'transform 360ms cubic-bezier(.22,1,.36,1),opacity 260ms ease';
      notification.style.transform = 'translate(-50%,0) scale(1)';
      notification.style.opacity = '1';
      notification.style.willChange = '';
    }
  }
  function onPointerUp(event) { finishPointer(event, false); }
  function onPointerCancel(event) { finishPointer(event, true); }

  document.addEventListener('click', function (event) {
    var button = event.target && event.target.closest('.pwa-settings-install');
    if (button) onSettingsInstall(event);
  });

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    if (installed || isStandalone()) return;
    deferredPrompt = event;
    updateInstallButtons();
    if (loadDelayElapsed && state === 'hidden') createNotification(false);
  });

  window.addEventListener('appinstalled', function () {
    installed = true;
    deferredPrompt = null;
    updateInstallButtons();
    closeNotification('appinstalled');
  });

  function afterLoad() {
    window.setTimeout(function () {
      loadDelayElapsed = true;
      if (!getIntroSeen() && !installed && !isStandalone()) {
        if (deferredPrompt) createNotification(false);
        else if (ios) createNotification(true);
      }
    }, 1000);
  }

  function initSettingsButtons() {
    updateInstallButtons();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initSettingsButtons, { once: true });
  else initSettingsButtons();
  if (document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, { once: true });
})();
