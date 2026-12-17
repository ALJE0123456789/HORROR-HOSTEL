/* ================================================================
   HOSTEL HORRORS — mobile controls (Fixed Touch Look & Canvas Binding)
   ================================================================ */
(function () {
  'use strict';

  function waitForGame() {
    if (window.__gameAPI && window.__gameAPI.IS_TOUCH) {
      initMobile();
    } else if (window.__gameAPI && !window.__gameAPI.IS_TOUCH) {
      // Desktop: hide fullscreen button, do nothing else
      const fs = document.getElementById('fullscreenBtn');
      if (fs) fs.style.display = 'none';
    } else {
      setTimeout(waitForGame, 120);
    }
  }
  waitForGame();

  function initMobile() {
    const api = window.__gameAPI;
    const { camera, S } = api;
    const canvas = document.querySelector('#gameScreen canvas');

    /* ---------------- KEY DISPATCH HELPERS ---------------- */
    function fireKey(code, key) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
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

    /* ---------------- TOUCH LOOK (Bound directly to Canvas) ---------------- */
    const LOOK_SENS = 0.004; // Adjusted for mobile
    const MAX_PITCH = Math.PI / 2 - 0.06;
    let lookId = null, lastX = 0, lastY = 0;

    if (canvas) {
      canvas.addEventListener('touchstart', (e) => {
        // Only capture if game is running
        if (!S || !S.playing || S.paused || S.over) return;
        if (lookId !== null) return;

        for (const t of e.changedTouches) {
          lookId = t.identifier;
          lastX = t.clientX;
          lastY = t.clientY;
          break;
        }
        e.preventDefault(); // Stop scrolling/zooming
      }, { passive: false });

      canvas.addEventListener('touchmove', (e) => {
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
          
          e.preventDefault(); // Prevents the screen from bouncing
          break;
        }
      }, { passive: false });

      const endLook = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === lookId) { 
            lookId = null; 
            break; 
          }
        }
      };
      canvas.addEventListener('touchend', endLook);
      canvas.addEventListener('touchcancel', endLook);
    }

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
          const ang = Math.atan2(dy, dx);
          const up    = Math.sin(ang) < -0.42;
          const down  = Math.sin(ang) >  0.42;
          const left  = Math.cos(ang) < -0.42;
          const right = Math.cos(ang) >  0.42;
          setJoy(up, down, left, right);
        }
        break;
      }
    }, { passive: false });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          joyId = null;
          knob.style.transform = '';
          setJoy(false, false, false, false);
          break;
        }
      }
    };
    base.addEventListener('touchend', endJoy);
    base.addEventListener('touchcancel', endJoy);

    /* ---------------- ONE-SHOT BUTTONS ---------------- */
    const btnInteract = document.getElementById('btnInteract');
    const btnDrop     = document.getElementById('btnDrop');
    const btnTorch    = document.getElementById('btnTorch');

    function oneShot(btn, code, key) {
      if(!btn) return;
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fireKey(code, key);
        btn.classList.add('active');
        setTimeout(() => btn.classList.remove('active'), 140);
      }, { passive: false });
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        fireKey(code, key);
      });
    }
    oneShot(btnInteract, 'KeyE', 'e');
    oneShot(btnDrop,     'KeyG', 'g');
    oneShot(btnTorch,    'KeyF', 'f');

    /* ---------------- TOGGLE BUTTONS ---------------- */
    let sprintOn = false;
    const btnSprint = document.getElementById('btnSprint');
    function toggleSprint() {
      sprintOn = !sprintOn;
      btnSprint.classList.toggle('active', sprintOn);
      if (sprintOn) holdKey('ShiftLeft', 'Shift');
      else          releaseKey('ShiftLeft', 'Shift');
    }
    if(btnSprint) {
      btnSprint.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); toggleSprint(); }, { passive: false });
      btnSprint.addEventListener('click', (e) => { e.preventDefault(); toggleSprint(); });
    }

    let crouchOn = false;
    const btnCrouch = document.getElementById('btnCrouch');
    function toggleCrouch() {
      crouchOn = !crouchOn;
      btnCrouch.classList.toggle('active', crouchOn);
      if (crouchOn) holdKey('KeyC', 'c');
      else          releaseKey('KeyC', 'c');
    }
    if(btnCrouch) {
      btnCrouch.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); toggleCrouch(); }, { passive: false });
      btnCrouch.addEventListener('click', (e) => { e.preventDefault(); toggleCrouch(); });
    }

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
    if (fsBtn) {
      if (window.Capacitor) {
        fsBtn.style.display = 'none';
      }
      fsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen()
            .then(() => {
              if (screen.orientation && screen.orientation.lock) {
                screen.orientation.lock('landscape').catch(() => {});
              }
            })
            .catch(() => {});
        } else {
          document.exitFullscreen();
        }
      });
    }

    /* ---------------- SYNC STATE & CLEANUP ---------------- */
    let wasActive = false;
    setInterval(() => {
      const active = !!(S && S.playing && !S.paused && !S.over);
      if (active !== wasActive) {
        wasActive = active;
        document.body.classList.toggle('game-active', active);
        if (!active) releaseAllMobileKeys();
      }
    }, 250);

    function releaseAllMobileKeys() {
      if (sprintOn) { sprintOn = false; if(btnSprint) btnSprint.classList.remove('active'); releaseKey('ShiftLeft', 'Shift'); }
      if (crouchOn) { crouchOn = false; if(btnCrouch) btnCrouch.classList.remove('active'); releaseKey('KeyC', 'c'); }
      setJoy(false, false, false, false);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseAllMobileKeys();
    });
    window.addEventListener('blur', releaseAllMobileKeys);
    
    // Prevent double-tap zoom
    let lastTap = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTap < 300) e.preventDefault();
      lastTap = now;
    }, { passive: false });
    
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }
})();