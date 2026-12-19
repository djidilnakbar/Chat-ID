/* obrolan-apps: install notification only. Listener dipasang sinkron di head. */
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
  var reducedMotion = false;
  var isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  try {
    reducedMotion = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (error) {
    reducedMotion = false;
  }

  function isStandalone() {
    try {
      if (window.matchMedia &&
        window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (error) {}
    return navigator.standalone === true;
  }

  function clearPointerTracking() {
    if (dragFrame) {
      cancelAnimationFrame(dragFrame);
      dragFrame = 0;
    }
    if (pointer && notification) {
      try { notification.releasePointerCapture(pointer.id); } catch (error) {}
    }
    pointer = null;
  }

  function removeNotification() {
    if (notification) {
      notification.removeEventListener('pointerdown', onPointerDown);
      notification.removeEventListener('pointermove', onPointerMove);
      notification.removeEventListener('pointerup', onPointerUp);
      notification.removeEventListener('pointercancel', onPointerCancel);
      var button = notification.querySelector('.pwa-notification-install');
      if (button) button.removeEventListener('click', onInstallClick);
      if (notification.parentNode) notification.remove();
    }
    notification = null;
    progressFill = null;
  }

  function clearCountdown() {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    if (progressAnimation) {
      try { progressAnimation.cancel(); } catch (error) {}
      progressAnimation = null;
    }
  }

  function hideImmediately() {
    if (exitAnimation) {
      try { exitAnimation.cancel(); } catch (error) {}
      exitAnimation = null;
    }
    if (notification) {
      notification.style.pointerEvents = 'none';
      notification.hidden = true;
      notification.setAttribute('aria-hidden', 'true');
      notification.setAttribute('inert', '');
    }
    removeNotification();
  }

  function closeNotification(reason, direction) {
    if (state === 'closed' || state === 'closing') {
      if (reason === 'appinstalled') {
        clearCountdown();
        clearPointerTracking();
        if (entryAnimation) {
          try { entryAnimation.cancel(); } catch (error) {}
          entryAnimation = null;
        }
        if (exitAnimation) {
          try { exitAnimation.cancel(); } catch (error) {}
          exitAnimation = null;
        }
        hideImmediately();
      }
      return;
    }
    state = 'closed';
    clearCountdown();
    clearPointerTracking();
    if (entryAnimation) {
      try { entryAnimation.cancel(); } catch (error) {}
      entryAnimation = null;
    }
    if (exitAnimation) {
      try { exitAnimation.cancel(); } catch (error) {}
      exitAnimation = null;
    }

    if (!notification) return;
    var card = notification;
    card.style.pointerEvents = 'none';
    card.setAttribute('aria-hidden', 'true');
    card.setAttribute('inert', '');

    if (reason === 'timeout' || reason === 'appinstalled' || reducedMotion) {
      hideImmediately();
      return;
    }

    var fromTransform = card.style.transform || 'translate(-50%, 0) scale(1)';
    var dx = direction && direction.x ? direction.x : 0;
    var dy = direction && direction.y ? direction.y : -24;
    var targetTransform = 'translate(calc(-50% + ' + dx + 'px), ' + dy + 'px) scale(.98)';
    if (reason === 'install') targetTransform = 'translate(-50%, -24px) scale(.98)';

    try {
      exitAnimation = card.animate([
        { transform: fromTransform, opacity: 1 },
        { transform: targetTransform, opacity: 0 }
      ], {
        duration: 300,
        easing: 'cubic-bezier(.4, 0, 1, 1)',
        fill: 'forwards'
      });
      exitAnimation.finished.then(function () {
        if (notification === card) hideImmediately();
      }).catch(function () {
        if (notification === card) hideImmediately();
      });
    } catch (error) {
      hideImmediately();
    }
  }

  function scheduleCountdownTick() {
    var remaining = deadline - performance.now();
    if (remaining <= 0) {
      closeNotification('timeout');
      return;
    }
    timerId = window.setTimeout(scheduleCountdownTick, remaining);
  }

  function startCountdown() {
    if (state !== 'visible' || deadline !== 0 || timerId !== null) return;
    deadline = performance.now() + 2000;

    if (progressFill) {
      progressFill.style.transform = 'scaleX(1)';
      try {
        progressAnimation = progressFill.animate(
          [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }],
          {
            duration: 2000,
            easing: 'linear',
            fill: 'forwards'
          }
        );
      } catch (error) {
        progressAnimation = null;
        progressFill.style.transition = 'transform 2000ms linear';
        requestAnimationFrame(function () {
          if (state === 'visible' && progressFill) {
            progressFill.style.transform = 'scaleX(0)';
          }
        });
      }
    }

    scheduleCountdownTick();
  }

  function onInstallClick(event) {
    event.preventDefault();
    if (state !== 'visible' || !deferredPrompt) return;

    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    closeNotification('install');

    try {
      var promptResult = promptEvent.prompt();
      Promise.resolve(promptResult).then(function () {
        return promptEvent.userChoice;
      }).catch(function () {
        /* Prompt bisa ditolak browser; kartu tetap tertutup sampai kunjungan berikutnya. */
      });
    } catch (error) {
      /* Tidak membuka ulang kartu bila API prompt gagal. */
    }
  }

  function createNotification(manualIOS) {
    if (state !== 'hidden' || installed || isStandalone()) return;
    if (!manualIOS && !deferredPrompt) return;

    state = 'entering';
    var card = document.createElement('div');
    card.className = 'pwa-notification';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.setAttribute('aria-atomic', 'true');

    var icon = document.createElement('span');
    icon.className = 'pwa-notification-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = manualIOS
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M12 16V3"/><path d="m7 8 5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';

    var label = document.createElement('span');
    label.className = 'pwa-notification-text';
    label.textContent = manualIOS
      ? 'Bagikan, lalu Tambah ke Layar Utama'
      : 'Pasang aplikasi ini';

    card.appendChild(icon);
    card.appendChild(label);

    if (!manualIOS) {
      var button = document.createElement('button');
      button.className = 'pwa-notification-install';
      button.type = 'button';
      button.textContent = 'Install';
      button.setAttribute('aria-label', 'Install obrolan-apps');
      button.addEventListener('click', onInstallClick);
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

    if (reducedMotion) {
      card.style.transform = 'translate(-50%, 0) scale(1)';
      card.style.opacity = '1';
      state = 'visible';
      requestAnimationFrame(function () {
        if (state === 'visible' && notification === card) startCountdown();
      });
      return;
    }

    try {
      card.style.willChange = 'transform, opacity';
      entryAnimation = card.animate([
        { transform: 'translate(-50%, -120%) scale(.98)', opacity: 0 },
        { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }
      ], {
        duration: 480,
        easing: 'cubic-bezier(.22, 1, .36, 1)',
        fill: 'forwards'
      });
      entryAnimation.finished.then(function () {
        if (state !== 'entering' || notification !== card) return;
        card.style.transform = 'translate(-50%, 0) scale(1)';
        card.style.opacity = '1';
        card.style.willChange = '';
        try { entryAnimation.cancel(); } catch (error) {}
        entryAnimation = null;
        state = 'visible';
        requestAnimationFrame(function () {
          if (state === 'visible' && notification === card) startCountdown();
        });
      }).catch(function () {});
    } catch (error) {
      card.style.transform = 'translate(-50%, 0) scale(1)';
      card.style.opacity = '1';
      card.style.willChange = '';
      state = 'visible';
      requestAnimationFrame(function () {
        if (state === 'visible' && notification === card) startCountdown();
      });
    }
  }

  function onPointerDown(event) {
    if (state !== 'visible' || !notification) return;
    if (event.target && event.target.closest('.pwa-notification-install')) return;
    if (event.button !== undefined && event.button !== 0) return;

    pointer = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: 0,
      y: 0,
      active: true
    };
    try { notification.setPointerCapture(event.pointerId); } catch (error) {}
    notification.style.transition = 'none';
    notification.style.willChange = 'transform, opacity';
  }

  function onPointerMove(event) {
    if (!pointer || !pointer.active || event.pointerId !== pointer.id || !notification) return;
    pointer.x = event.clientX - pointer.startX;
    pointer.y = event.clientY - pointer.startY;
    if (dragFrame) return;

    dragFrame = requestAnimationFrame(function () {
      dragFrame = 0;
      if (!pointer || !notification || state !== 'visible') return;
      var dx = pointer.x;
      var dy = pointer.y;
      var distance = Math.sqrt(dx * dx + dy * dy);
      var opacity = Math.max(.55, 1 - distance / 420);
      notification.style.transform = 'translate(calc(-50% + ' + dx + 'px), ' + dy + 'px) scale(1)';
      notification.style.opacity = String(opacity);
    });
  }

  function finishPointer(event, cancelled) {
    if (!pointer || event.pointerId !== pointer.id || !notification) return;
    var current = pointer;
    pointer = null;
    if (dragFrame) {
      cancelAnimationFrame(dragFrame);
      dragFrame = 0;
    }

    var dx = current.x;
    var dy = current.y;
    var distance = Math.sqrt(dx * dx + dy * dy);
    var threshold = Math.min(60, Math.max(notification.offsetWidth, notification.offsetHeight) * .25);
    var valid = !cancelled && distance >= threshold;

    try { notification.releasePointerCapture(event.pointerId); } catch (error) {}

    if (valid) {
      notification.style.transform = 'translate(calc(-50% + ' + dx + 'px), ' + dy + 'px) scale(1)';
      notification.style.opacity = String(Math.max(.55, 1 - distance / 420));
      var direction = Math.abs(dx) >= Math.abs(dy)
        ? { x: dx > 0 ? window.innerWidth + 80 : -window.innerWidth - 80, y: dy }
        : { x: dx, y: dy > 0 ? window.innerHeight + 80 : -window.innerHeight - 80 };
      closeNotification('swipe', direction);
      return;
    }

    notification.style.transition = 'transform 360ms cubic-bezier(.22, 1, .36, 1), opacity 260ms ease';
    notification.style.transform = 'translate(-50%, 0) scale(1)';
    notification.style.opacity = '1';
    notification.style.willChange = '';
  }

  function onPointerUp(event) {
    finishPointer(event, false);
  }

  function onPointerCancel(event) {
    finishPointer(event, true);
  }

  function attemptShow() {
    if (!loadDelayElapsed || state !== 'hidden' || installed || isStandalone()) return;
    if (deferredPrompt) {
      createNotification(false);
    } else if (isIOS) {
      createNotification(true);
    }
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    if (installed || isStandalone() || state === 'closed' || state === 'closing') return;
    deferredPrompt = event;
    attemptShow();
  });

  window.addEventListener('appinstalled', function () {
    installed = true;
    deferredPrompt = null;
    closeNotification('appinstalled');
  });

  function onLoad() {
    window.setTimeout(function () {
      loadDelayElapsed = true;
      attemptShow();
    }, 1000);
  }

  if (document.readyState === 'complete') onLoad();
  else window.addEventListener('load', onLoad, { once: true });
})();
