/* ================================================================
   CUSTOM GHOST MEDIA — your own photo + voice for any of the 6 ghosts
   V4 (touch-safe)
   - One delegated click handler on #ghostGrid (no touchstart/preventDefault,
     so taps always become clicks on phones / Capacitor WebView)
   - No polling and no DOM re-writing loops
   - Photo is also used for the 3D ghost face + jumpscare (via game.js bridge)
   - Saved in IndexedDB so it survives restarts
   ================================================================ */
(function () {
  'use strict';

  const GHOST_NAMES = ['AADHIL', 'MUTHALIB', 'ADHYA', 'SHIFANA', 'ABHINANDA', 'AADHIL JUNISE'];
  const nmOf = (i) => (bridge && bridge.ghostDefs[i] && bridge.ghostDefs[i].name) || GHOST_NAMES[i];
  const DB_NAME = 'hostel_custom_media_db';
  const STORE = 'media';
  const MAX_AUDIO = 4 * 1024 * 1024;

  let bridge = null;
  let imageInput = null;
  let voiceInput = null;
  let activeIdx = null;
  let armed = null;          // reset button waiting for a 2nd tap

  /* ---------- IndexedDB ---------- */
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('no idb'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idb(mode, fn) {
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE, mode);
        const out = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : true);
        tx.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      });
    } catch (e) { return null; }
  }
  const idbSet = (k, v) => idb('readwrite', (s) => s.put(v, k));
  const idbDel = (k) => idb('readwrite', (s) => s.delete(k));
  const idbGet = (k) => idb('readonly', (s) => s.get(k));

  /* ---------- small helpers ---------- */
  let msgTimer = null;
  function say(text, good) {
    const el = document.getElementById('ghostMsg');
    if (!el) return;
    el.textContent = text;
    el.className = good === false ? 'bad' : 'ok';
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { el.textContent = ''; }, 3000);
  }

  function refreshGrid() {
    const sc = document.querySelector('.ghost-scroll');
    const top = sc ? sc.scrollTop : 0;
    if (bridge) bridge.refreshGhostGrid();
    if (sc) sc.scrollTop = top;
  }

  /* hidden (not display:none) inputs: some Android WebViews ignore display:none file inputs */
  function makeInput(accept, onChange) {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    i.tabIndex = -1;
    i.setAttribute('aria-hidden', 'true');
    i.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    i.addEventListener('change', onChange);
    document.body.appendChild(i);
    return i;
  }
  function ensureInputs() {
    if (!imageInput) imageInput = makeInput('image/*', onImageSelected);
    if (!voiceInput) voiceInput = makeInput('audio/*,.mp3,.wav,.ogg,.m4a,.aac', onVoiceSelected);
  }

  /* ---------- photo ---------- */
  function onImageSelected(e) {
    const file = e.target.files && e.target.files[0];
    const idx = activeIdx;
    if (!file || idx === null || !bridge) return;
    if (!/^image\//.test(file.type)) { say('That is not an image file', false); return; }
    const reader = new FileReader();
    reader.onerror = () => say('Could not read that photo', false);
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => say('Could not open that photo', false);
      img.onload = async () => {
        try {
          const max = 512;
          let w = img.width, h = img.height;
          if (w > max || h > max) { const k = Math.min(max / w, max / h); w = Math.round(w * k); h = Math.round(h * k); }
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          const keepAlpha = /png|webp|svg/.test(file.type);
          const url = keepAlpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88);
          await idbSet('img_' + idx, url);
          bridge.setGhostImage(idx, url);
          refreshGrid();
          say('✅ Photo saved for ' + nmOf(idx));
        } catch (err) {
          console.warn('Photo failed:', err);
          say('Photo failed', false);
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------- voice ---------- */
  function onVoiceSelected(e) {
    const file = e.target.files && e.target.files[0];
    const idx = activeIdx;
    if (!file || idx === null || !bridge) return;
    const ok = /^audio\//.test(file.type) || /\.(mp3|wav|ogg|m4a|aac|webm)$/i.test(file.name);
    if (!ok) { say('That is not an audio file', false); return; }
    if (file.size > MAX_AUDIO) { say('Audio is over 4 MB — pick a shorter clip', false); return; }
    const reader = new FileReader();
    reader.onerror = () => say('Could not read that audio', false);
    reader.onload = async (ev) => {
      await idbSet('voice_' + idx, ev.target.result);
      bridge.setGhostVoice(idx, ev.target.result);
      refreshGrid();
      say('✅ Voice saved for ' + nmOf(idx));
    };
    reader.readAsDataURL(file);
  }

  /* ---------- reset (tap twice) ---------- */
  async function resetMedia(idx) {
    await idbDel('img_' + idx);
    await idbDel('voice_' + idx);
    if (bridge) {
      bridge.setGhostImage(idx, bridge.ghostDefs[idx].defaultImg);
      bridge.setGhostVoice(idx, '');
    }
    refreshGrid();
    say('↺ ' + nmOf(idx) + ' is back to normal');
  }

  /* ---------- one delegated handler for every card button ---------- */
  function onGridClick(e) {
    const btn = e.target.closest('.btn-set-img, .btn-set-voice, .btn-reset-media');
    if (!btn || !bridge) return;
    const card = btn.closest('.ghost-card');
    if (!card) return;
    e.preventDefault();
    e.stopPropagation();
    const idx = Number(card.dataset.idx);
    if (Number.isNaN(idx)) return;

    if (btn.classList.contains('btn-reset-media')) {
      if (armed === btn) { armed = null; resetMedia(idx); return; }
      armed = btn;
      const old = btn.textContent;
      btn.textContent = 'Reset?';
      setTimeout(() => { if (armed === btn) { armed = null; btn.textContent = old; } }, 2500);
      return;
    }
    ensureInputs();
    activeIdx = idx;
    if (btn.classList.contains('btn-set-img')) { imageInput.value = ''; imageInput.click(); }
    else { voiceInput.value = ''; voiceInput.click(); }
  }

  /* ---------- restore saved media ---------- */
  async function loadSaved() {
    for (let i = 0; i < GHOST_NAMES.length; i++) {
      const img = await idbGet('img_' + i);
      if (typeof img === 'string') bridge.setGhostImage(i, img);
      const voice = await idbGet('voice_' + i);
      if (typeof voice === 'string') bridge.setGhostVoice(i, voice);
    }
    refreshGrid();
  }

  function init(b) {
    if (!b) return;
    bridge = b;
    const grid = document.getElementById('ghostGrid');
    if (grid) grid.addEventListener('click', onGridClick);
    ensureInputs();
    loadSaved();
  }

  let tries = 0;
  const iv = setInterval(() => {
    tries++;
    if (window.__HOSTEL_BRIDGE) { clearInterval(iv); init(window.__HOSTEL_BRIDGE); }
    else if (tries > 100) clearInterval(iv);
  }, 50);
})();
