/* ================================================================
   CUSTOM GHOST MEDIA — FREE FOR ALL 6 GHOSTS (CRASH-FREE V3)
   - No MutationObserver loop
   - Fixes AADHIL JUNISE getting AADHIL's image
   - Persists custom image/voice in IndexedDB
   ================================================================ */
(function () {
  'use strict';

  const DEFAULT_IMGS = [
    'assets/aadhil.png',
    'assets/muthalib.png',
    'assets/adhya.png',
    'assets/shifana.png',
    'assets/abhinanda.png',
    'assets/aadhiljunise.png'
  ];

  const GHOST_NAMES = [
    'AADHIL', 'MUTHALIB', 'ADHYA', 'SHIFANA', 'ABHINANDA', 'AADHIL JUNISE'
  ];

  const DB_NAME = 'hostel_custom_media_db';
  const STORE = 'media';

  const customMedia = { images: {}, voices: {} };
  const defaultImgs = {};
  const defaultVoices = {};
  let activeEditIdx = null;
  let bridge = null;
  let imageInput = null;
  let voiceInput = null;
  let isEnhancing = false;

  /* ---------- IndexedDB ---------- */
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject('no idb');
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbSet(key, val) {
    try {
      const db = await openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (e) { return false; }
  }

  async function idbGet(key) {
    try {
      const db = await openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (e) { return null; }
  }

  async function idbDel(key) {
    try {
      const db = await openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (e) { return false; }
  }

  /* ---------- Inputs ---------- */
  function ensureInputs() {
    if (!imageInput) {
      imageInput = document.createElement('input');
      imageInput.type = 'file';
      imageInput.accept = 'image/*';
      imageInput.style.display = 'none';
      document.body.appendChild(imageInput);
      imageInput.addEventListener('change', onImageSelected);
    }
    if (!voiceInput) {
      voiceInput = document.createElement('input');
      voiceInput.type = 'file';
      voiceInput.accept = 'audio/*';
      voiceInput.style.display = 'none';
      document.body.appendChild(voiceInput);
      voiceInput.addEventListener('change', onVoiceSelected);
    }
  }

  function pickImage(idx) {
    activeEditIdx = idx;
    ensureInputs();
    imageInput.value = '';
    imageInput.click();
  }

  function pickVoice(idx) {
    activeEditIdx = idx;
    ensureInputs();
    voiceInput.value = '';
    voiceInput.click();
  }

  async function resetMedia(idx) {
    const name = GHOST_NAMES[idx] || `Ghost ${idx}`;
    if (!confirm(`Reset custom image & voice for ${name}?`)) return;

    delete customMedia.images[idx];
    delete customMedia.voices[idx];

    await idbDel('img_' + idx);
    await idbDel('voice_' + idx);

    if (bridge) {
      const dImg = defaultImgs[idx] || DEFAULT_IMGS[idx];
      bridge.setGhostImage(idx, dImg);
      if (defaultVoices[idx]) bridge.setGhostVoice(idx, defaultVoices[idx]);
    }
    enhanceAllCards();
  }

  function flashButton(btn, text) {
    if (!btn) return;
    const old = btn.dataset.oldText || btn.textContent;
    btn.dataset.oldText = old;
    btn.textContent = text;
    btn.disabled = true;
    setTimeout(() => {
      btn.textContent = old;
      btn.disabled = false;
    }, 1100);
  }

  /* ---------- Image upload ---------- */
  async function onImageSelected(e) {
    const file = e.target.files && e.target.files[0];
    if (!file || activeEditIdx === null) return;
    if (!file.type.startsWith('image/')) return;

    const idx = activeEditIdx;
    const card = findCardByIndex(idx);
    const imgBtn = card ? card.querySelector('.btn-set-img') : null;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        try {
          const maxSize = 512;
          let w = img.width, h = img.height;
          if (w > maxSize || h > maxSize) {
            const ratio = Math.min(maxSize / w, maxSize / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);

          const preserveAlpha =
            file.type === 'image/png' ||
            file.type === 'image/webp' ||
            file.type === 'image/svg+xml';
          const dataUrl = preserveAlpha
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', 0.85);

          customMedia.images[idx] = dataUrl;
          await idbSet('img_' + idx, dataUrl);

          if (bridge) bridge.setGhostImage(idx, dataUrl);

          enhanceAllCards();
          if (imgBtn) flashButton(imgBtn, '✅ Saved');
        } catch (err) {
          console.warn('Image failed:', err);
          if (imgBtn) flashButton(imgBtn, '❌');
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------- Voice upload ---------- */
  async function onVoiceSelected(e) {
    const file = e.target.files && e.target.files[0];
    if (!file || activeEditIdx === null) return;
    const okAudio =
      file.type.startsWith('audio/') ||
      /\.(mp3|wav|ogg|m4a|aac|webm)$/i.test(file.name);
    if (!okAudio) return;

    if (file.size > 4 * 1024 * 1024) {
      alert('Audio is larger than 4MB. Pick a shorter clip.');
      return;
    }

    const idx = activeEditIdx;
    const card = findCardByIndex(idx);
    const voiceBtn = card ? card.querySelector('.btn-set-voice') : null;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result;
      customMedia.voices[idx] = dataUrl;
      await idbSet('voice_' + idx, dataUrl);

      if (bridge) bridge.setGhostVoice(idx, dataUrl);

      enhanceAllCards();
      if (voiceBtn) flashButton(voiceBtn, '✅ Saved');
    };
    reader.readAsDataURL(file);
  }

  /* ---------- Resolve index (fixed for AADHIL JUNISE) ---------- */
  function resolveGhostIdx(card, position) {
    const ds = card.dataset || {};
    const raw = ds.idx ?? ds.index ?? ds.i ?? ds.ghost;
    if (raw !== undefined && !Number.isNaN(Number(raw))) {
      const n = Number(raw);
      if (n >= 0 && n <= 5) return n;
    }

    const nameEl = card.querySelector('.name, .ghost-name, .ghost-title');
    const txt = ((nameEl ? nameEl.textContent : '') || card.textContent || '')
      .toUpperCase().replace(/\s+/g, '');

    // Exact match first
    for (let i = 0; i < GHOST_NAMES.length; i++) {
      if (txt === GHOST_NAMES[i].replace(/\s+/g, '')) return i;
    }

    // Longest match first (AADHIL JUNISE before AADHIL)
    const order = [5, 4, 3, 2, 1, 0];
    for (const i of order) {
      const norm = GHOST_NAMES[i].replace(/\s+/g, '');
      if (txt.includes(norm)) return i;
    }

    const imgEl = card.querySelector('img');
    if (imgEl && imgEl.src) {
      const src = imgEl.src.toLowerCase();
      for (const i of order) {
        const key = DEFAULT_IMGS[i].split('/').pop().replace('.png', '').toLowerCase();
        if (src.includes(key)) return i;
      }
    }

    return position;
  }

  function findCardByIndex(idx) {
    const cards = Array.from(document.querySelectorAll('.ghost-card'));
    return cards.find((c, pos) => resolveGhostIdx(c, pos) === idx) || null;
  }

  /* ---------- Enhance cards (no infinite loop) ---------- */
  function enhanceAllCards() {
    if (isEnhancing) return;
    isEnhancing = true;
    try {
      const oldModal = document.getElementById('ghostUnlockModal');
      if (oldModal && oldModal.style.display !== 'none') {
        oldModal.style.display = 'none';
      }

      const cards = Array.from(document.querySelectorAll('.ghost-card'));
      if (!cards.length) return;

      cards.forEach((card, pos) => {
        const idx = resolveGhostIdx(card, pos);

        if (card.classList.contains('locked')) card.classList.remove('locked');
        const oldBadge = card.querySelector('.ghost-lock-badge');
        if (oldBadge) oldBadge.remove();

        const hasImg = !!customMedia.images[idx];
        const hasVoice = !!customMedia.voices[idx];
        const hasCustom = hasImg || hasVoice;

        let btns = card.querySelector('.custom-btns');
        if (!btns) {
          btns = document.createElement('div');
          btns.className = 'custom-btns';
          btns.innerHTML = `
            <button type="button" class="mini-btn btn-set-img" title="Custom photo">📷 Photo</button>
            <button type="button" class="mini-btn btn-set-voice" title="Custom voice">🎤 Voice</button>
            <button type="button" class="mini-btn btn-reset-media hidden" title="Reset media">↺</button>
          `;

          const stop = (e) => {
            e.preventDefault();
            e.stopPropagation();
          };

          const imgBtn = btns.querySelector('.btn-set-img');
          const voiceBtn = btns.querySelector('.btn-set-voice');
          const resetBtn = btns.querySelector('.btn-reset-media');

          [imgBtn, voiceBtn, resetBtn].forEach((b) => {
            b.addEventListener('pointerdown', stop);
            b.addEventListener('touchstart', stop, { passive: false });
          });

          imgBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            pickImage(idx);
          });

          voiceBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            pickVoice(idx);
          });

          resetBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            resetMedia(idx);
          });

          const previewBtn = card.querySelector('.voice-btn');
          if (previewBtn) card.insertBefore(btns, previewBtn);
          else card.appendChild(btns);
        }

        const resetBtn = btns.querySelector('.btn-reset-media');
        if (resetBtn) {
          const shouldHide = !hasCustom;
          if (resetBtn.classList.contains('hidden') !== shouldHide) {
            resetBtn.classList.toggle('hidden', shouldHide);
          }
        }

        const imgEl = card.querySelector('img');
        if (imgEl) {
          const fallback = defaultImgs[idx] || DEFAULT_IMGS[idx];
          const desired = customMedia.images[idx] ? customMedia.images[idx] : fallback;
          if (imgEl.getAttribute('src') !== desired) {
            imgEl.setAttribute('src', desired);
          }
        }

        const desiredDot = hasCustom ? `${hasImg ? '📷' : ''}${hasVoice ? '🎤' : ''}` : '';
        let dot = card.querySelector('.media-dot');
        if (desiredDot) {
          if (!dot) {
            dot = document.createElement('div');
            dot.className = 'media-dot';
            card.appendChild(dot);
          }
          if (dot.textContent !== desiredDot) dot.textContent = desiredDot;
        } else if (dot) {
          dot.remove();
        }
      });
    } finally {
      isEnhancing = false;
    }
  }

  async function loadSavedMedia() {
    for (let i = 0; i < 6; i++) {
      const img = await idbGet('img_' + i);
      if (img) {
        customMedia.images[i] = img;
        if (bridge) bridge.setGhostImage(i, img);
      }
      const voice = await idbGet('voice_' + i);
      if (voice) {
        customMedia.voices[i] = voice;
        if (bridge) bridge.setGhostVoice(i, voice);
      }
    }
  }

  /* ---------- Lightweight watcher (no DOM mutation loop) ---------- */
  function startWatchers() {
    setInterval(() => {
      const sel = document.getElementById('ghostSelect');
      if (sel && sel.classList.contains('active')) {
        enhanceAllCards();
      }
    }, 400);

    // Also enhance right when play/back/win buttons are clicked
    ['playBtn', 'ghostBack', 'winAgain'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => {
          setTimeout(enhanceAllCards, 100);
          setTimeout(enhanceAllCards, 300);
        });
      }
    });
  }

  function waitForBridge(cb) {
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      if (window.__HOSTEL_BRIDGE) {
        clearInterval(iv);
        cb(window.__HOSTEL_BRIDGE);
      } else if (tries > 200) {
        clearInterval(iv);
        cb(null);
      }
    }, 50);
  }

  function init(b) {
    bridge = b;

    if (bridge && bridge.ghostDefs) {
      for (let i = 0; i < 6; i++) {
        if (bridge.ghostDefs[i]) {
          defaultImgs[i] = bridge.ghostDefs[i].img || DEFAULT_IMGS[i];
          defaultVoices[i] = bridge.ghostDefs[i].voice || '';
        } else {
          defaultImgs[i] = DEFAULT_IMGS[i];
        }
      }
    } else {
      for (let i = 0; i < 6; i++) defaultImgs[i] = DEFAULT_IMGS[i];
    }

    const hint = document.querySelector('.ghost-unlock-hint');
    if (hint) {
      hint.textContent = '🎨 Free: Tap 📷 Photo or 🎤 Voice on ANY ghost to use your friends\' pictures & voice clips!';
    }

    ensureInputs();
    loadSavedMedia().then(() => enhanceAllCards());
    enhanceAllCards();
    startWatchers();
  }

  waitForBridge(init);
})();