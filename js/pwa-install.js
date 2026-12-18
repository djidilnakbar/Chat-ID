/* ===== Tombol "Install Aplikasi" (PWA) =====
   Dimuat di <head> agar event beforeinstallprompt tidak terlewat; tampilan baru disentuh setelah DOM siap.
   Kartu sebaris ada di tab Chat (#pwaCardWrap), tombol ringkas ada di header tab Chat (#pwaHeadBtn). */
(function () {
  'use strict';

  var DISMISS_KEY = 'pwa_install_dismissed';

  var deferredPrompt = null;   /* event beforeinstallprompt yang disimpan */
  var installed = false;       /* sudah terinstal (appinstalled) */
  var forceOpen = false;       /* iPhone: kartu dibuka lagi lewat tombol header */
  var busy = false;            /* dialog install sedang terbuka */
  var els = null;

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var dismissed = store.get(DISMISS_KEY) === '1';

  function isStandalone() {
    try {
      if (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: minimal-ui)').matches)) return true;
    } catch (e) {}
    return window.navigator.standalone === true;
  }

  function isIos() {
    var ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  /* 'prompt' = Chrome/Edge siap memasang, 'ios' = petunjuk manual, 'none' = jangan tampilkan apa pun */
  function mode() {
    if (installed || isStandalone()) return 'none';
    if (deferredPrompt) return 'prompt';
    if (isIos()) return 'ios';
    return 'none';
  }

  function announce(text) {
    if (!els || !els.live) return;
    els.live.textContent = '';
    window.setTimeout(function () { els.live.textContent = text; }, 50);
  }

  function render() {
    if (!els) return;
    var m = mode();
    var cardOpen = m !== 'none' && (!dismissed || (m === 'ios' && forceOpen));
    var headShow = m !== 'none' && !cardOpen;

    els.card.setAttribute('data-mode', m === 'none' ? 'prompt' : m);
    els.iosSteps.hidden = m !== 'ios';
    els.sub.hidden = m === 'ios';
    els.install.hidden = m !== 'prompt';
    els.install.disabled = busy;

    if (cardOpen) {
      els.wrap.hidden = false;
      els.wrap.removeAttribute('inert');
      /* dua frame: transisi tinggi baru berjalan setelah elemen tampil */
      window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { if (mode() !== 'none') els.wrap.classList.toggle('is-open', cardOpen); }); });
    } else {
      els.wrap.classList.remove('is-open');
      els.wrap.setAttribute('inert', '');
      if (m === 'none') els.wrap.hidden = true;
    }
    els.head.hidden = !headShow;
  }

  function dismiss() {
    dismissed = true;
    forceOpen = false;
    store.set(DISMISS_KEY, '1');
    render();
  }

  function install() {
    var ev = deferredPrompt;
    if (!ev || busy) return;
    busy = true;
    render();
    var done = function (accepted) {
      busy = false;
      deferredPrompt = null;   /* event hanya bisa dipakai sekali */
      if (!accepted) { dismissed = true; store.set(DISMISS_KEY, '1'); }
      render();
    };
    try {
      Promise.resolve(ev.prompt()).then(function () { return ev.userChoice; }).then(function (choice) {
        done(!!(choice && choice.outcome === 'accepted'));
      }).catch(function () { done(false); });
    } catch (e) { done(false); }
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    render();
  });

  window.addEventListener('appinstalled', function () {
    installed = true;
    deferredPrompt = null;
    busy = false;
    render();
    announce('Aplikasi berhasil dipasang.');
  });

  function onReady() {
    els = {
      wrap: document.getElementById('pwaCardWrap'),
      card: document.getElementById('pwaCard'),
      sub: document.getElementById('pwaSub'),
      iosSteps: document.getElementById('pwaIosSteps'),
      install: document.getElementById('pwaInstallBtn'),
      later: document.getElementById('pwaLaterBtn'),
      head: document.getElementById('pwaHeadBtn'),
      live: document.getElementById('pwaLive')
    };
    for (var k in els) { if (!els[k]) { els = null; return; } }   /* markup tidak lengkap: jangan melakukan apa pun */

    els.install.addEventListener('click', install);
    els.later.addEventListener('click', dismiss);
    els.head.addEventListener('click', function () {
      if (mode() === 'prompt') install();
      else if (mode() === 'ios') { forceOpen = true; render(); }
    });

    /* sudah berjalan sebagai aplikasi: sembunyikan total, dan ikuti perubahan mode tampilan */
    try {
      var mq = window.matchMedia('(display-mode: standalone)');
      var onChange = function () { render(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    } catch (e) {}

    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();
})();
