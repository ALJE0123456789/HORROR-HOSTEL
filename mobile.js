/* ================================================================
   HOSTEL HORRORS — mobile controls
   Works by dispatching real KeyboardEvents on window, so the game
   receives them exactly as if a keyboard was pressed.
   ================================================================ */
(function () {
  'use strict';

  // ---- Wait for game.js to expose its API ----
  function waitForGame() {
    if (window.__gameAPI && window.__gameAPI.IS_TOUCH) {
      initMobile();
    } else if (window.__gameAPI && !window.__gameAPI.IS_TOUCH) {
      // desktop — nothing to do
    } else {
      setTimeout(waitForGame, 120);
    }
  }
  waitForGame();

  function initMobile() {
    const api = window.__gameAPI;
    const { camera, S } = api;

    /* ---------------- KEY DISPATCH HELPERS ---------------- */
    function fireKey(code, key) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
      // small delay so JustDown-style checks register
      setTimeout(() => {
        window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true }));
      }, 60);
    }

    function holdKey(code, key) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
    }

    function releaseKey(code, key) {
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true }));
    }

    /* ---------------- TOUCH LOOK ---------------- */
    const LOOK_SENS = 0.0038;
    const MAX_PITCH = Math.PI / 2 - 0.06;
    let lookId = null, lastX = 0, lastY = 0;

    function isUIElement(x, y) {
      const el = document.elementFromPoint(x, y);
      if (!el) return false;
      if (el.closest('#mobileControls')) return true;
      if (el.closest('#fullscreenBtn')) return true;
      if (el.closest('#hudTopLeft')) return true;
      if (el.closest('#hudTopRight')) return true;
      if (el.closest('.screen')) return true;
      return false;
    }

    document.addEventListener('touchstart', (e) => {
      if (lookId !== null) return;
      for (const t of e.changedTouches) {
        if (isUIElement(t.clientX, t.clientY)) continue;
        lookId = t.identifier;
        lastX = t.clientX;
        lastY = t.clientY;
        break;
      }
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (lookId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== lookId) continue;
        const dx = t.clientX - lastX;
        const dy = t.clientY - lastY;
        lastX = t.clientX;
        lastY = t.clientY;

        camera.rotation.y -= dx * LOOK_SENS;
        camera.rotation.x -= dy * LOOK_SENS;
        camera.rotation.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, camera.rotation.x));
        e.preventDefault();
        break;
      }
    }, { passive: false });

    function endLook(e) {
      for (const t of e.changedTouches) {
        if (t.identifier === lookId) { lookId = null; break; }
      }
    }
    document.addEventListener('touchend', endLook);
    document.addEventListener('touchcancel', endLook);

    /* ---------------- JOYSTICK ---------------- */
    const base = document.getElementById('joystickBase');
    const knob = document.getElementById('joystickKnob');
    const MAX_DIST = 52;
    const DEAD = 14;
    let joyId = null;
    let cx = 0, cy = 0;
    const joyState = { w: false, s: false, a: false, d: false };

    function setJoy(w, s, a, d) {
      if (w !== joyState.w) { w ? holdKey('KeyW', 'w') : releaseKey('KeyW', 'w'); joyState.w = w; }
      if (s !== joyState.s) { s ? holdKey('KeyS', 's') : releaseKey('KeyS', 's'); joyState.s = s; }
      if (a !== joyState.a) { a ? holdKey('KeyA', 'a') : releaseKey('KeyA', 'a'); joyState.a = a; }
      if (d !== joyState.d) { d ? holdKey('KeyD', 'd') : releaseKey('KeyD', 'd'); joyState.d = d; }
    }

    base.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const t = e.changedTouches[0];
      joyId = t.identifier;
      const rect = base.getBoundingClientRect();
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
    }, { passive: false });

    base.addEventListener('touchmove', (e) => {
      e.preventDefault();
      e.stopPropagation();
      for (const t of e.changedTouches) {
        if (t.identifier !== joyId) continue;
        let dx = t.clientX - cx;
        let dy = t.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > MAX_DIST) {
          dx = (dx / dist) * MAX_DIST;
          dy = (dy / dist) * MAX_DIST;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;

        if (dist < DEAD) {
          setJoy(false, false, false, false);
        } else {
          // 8-directional split
          const ang = Math.atan2(dy, dx);   // 0 = right, -π/2 = up
          const up    = Math.sin(ang) < -0.42;
          const down  = Math.sin(ang) >  0.42;
          const left  = Math.cos(ang) < -0.42;
          const right = Math.cos(ang) >  0.42;
          setJoy(up, down, left, right);
        }
        break;
      }
    }, { passive: false });

    function endJoy(e) {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          joyId = null;
          knob.style.transform = '';
          setJoy(false, false, false, false);
          break;
        }
      }
    }
    base.addEventListener('touchend', endJoy);
    base.addEventListener('touchcancel', endJoy);

    /* ---------------- ONE-SHOT BUTTONS ---------------- */
    const btnInteract = document.getElementById('btnInteract');
    const btnDrop     = document.getElementById('btnDrop');
    const btnTorch    = document.getElementById('btnTorch');

    function oneShot(btn, code, key) {
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fireKey(code, key);
        btn.classList.add('active');
        setTimeout(() => btn.classList.remove('active'), 140);
      }, { passive: false });
      // Also allow mouse click for hybrid devices
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        fireKey(code, key);
      });
    }
    oneShot(btnInteract, 'KeyE', 'e');
    oneShot(btnDrop,     'KeyG', 'g');
    oneShot(btnTorch,    'KeyF', 'f');

    /* ---------------- TOGGLE BUTTONS ---------------- */
    // Sprint
    let sprintOn = false;
    const btnSprint = document.getElementById('btnSprint');
    function toggleSprint() {
      sprintOn = !sprintOn;
      btnSprint.classList.toggle('active', sprintOn);
      if (sprintOn) holdKey('ShiftLeft', 'Shift');
      else          releaseKey('ShiftLeft', 'Shift');
    }
    btnSprint.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); toggleSprint(); }, { passive: false });
    btnSprint.addEventListener('click', (e) => { e.preventDefault(); toggleSprint(); });

    // Crouch
    let crouchOn = false;
    const btnCrouch = document.getElementById('btnCrouch');
    function toggleCrouch() {
      crouchOn = !crouchOn;
      btnCrouch.classList.toggle('active', crouchOn);
      if (crouchOn) holdKey('KeyC', 'c');
      else          releaseKey('KeyC', 'c');
    }
    btnCrouch.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); toggleCrouch(); }, { passive: false });
    btnCrouch.addEventListener('click', (e) => { e.preventDefault(); toggleCrouch(); });

    /* ---------------- CHECKLIST via OBJECTIVE BOX ---------------- */
    const hudTopLeft = document.getElementById('hudTopLeft');
    if (hudTopLeft) {
      hudTopLeft.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fireKey('Tab', 'Tab');
      }, { passive: false });
      hudTopLeft.addEventListener('click', () => fireKey('Tab', 'Tab'));
    }

    /* ---------------- FULLSCREEN ---------------- */
    const fsBtn = document.getElementById('fullscreenBtn');
    fsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen()
          .then(() => {
            // Try to lock landscape after fullscreen (works on Android Chrome)
            if (screen.orientation && screen.orientation.lock) {
              screen.orientation.lock('landscape').catch(() => {});
            }
          })
          .catch(() => {});
      } else {
        document.exitFullscreen();
      }
    });

    /* ---------------- KEEP GAME-ACTIVE CLASS IN SYNC ---------------- */
    let wasActive = false;
    function syncActiveState() {
      const active = !!(S && S.playing && !S.paused && !S.over);
      if (active !== wasActive) {
        wasActive = active;
        document.body.classList.toggle('game-active', active);
        if (!active) releaseAllMobileKeys();
      }
    }
    setInterval(syncActiveState, 250);
    syncActiveState();

    /* ---------------- CLEANUP ---------------- */
    function releaseAllMobileKeys() {
      if (sprintOn) { sprintOn = false; btnSprint.classList.remove('active'); releaseKey('ShiftLeft', 'Shift'); }
      if (crouchOn) { crouchOn = false; btnCrouch.classList.remove('active'); releaseKey('KeyC', 'c'); }
      setJoy(false, false, false, false);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseAllMobileKeys();
    });
    window.addEventListener('blur', releaseAllMobileKeys);
    window.addEventListener('orientationchange', () => {
      setTimeout(() => {
        // Cancel any in-progress look when phone rotates
        lookId = null;
        releaseAllMobileKeys();
      }, 150);
    });

    /* ---------------- PREVENT ZOOM / DOUBLE-TAP ---------------- */
    let lastTap = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTap < 300) e.preventDefault();
      lastTap = now;
    }, { passive: false });

    document.addEventListener('contextmenu', (e) => e.preventDefault());

    console.log('📱 Mobile controls ready.');
  }
})();