/* ================================================================
   HAUNTED HOSTEL — Google Login + Fastest Time Leaderboard
   Isolated from game.js. Safe if Firebase fails.
   ================================================================ */
(function () {
  'use strict';

  const firebaseConfig = {
    apiKey: "AIzaSyDwfDj1CWSyzX9iv_uIcrD6AdofpDCd-HY",
    authDomain: "horror-hostel-e2e65.firebaseapp.com",
    projectId: "horror-hostel-e2e65",
    storageBucket: "horror-hostel-e2e65.firebasestorage.app",
    messagingSenderId: "805857376131",
    appId: "1:805857376131:web:d67afe452cfe9b0eae28b6",
  };

  let auth, db, currentUser = null;
  try {
    if (window.firebase && !firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    auth = firebase.auth();
    db = firebase.firestore();
  } catch (e) {
    console.warn('Firebase init skipped:', e);
    auth = null; db = null;   // the run timer + pause button must still work offline
  }

  /* ---------- INJECT LIVE TIMER HUD SAFELY ---------- */
  let timerEl = null;
  try {
    timerEl = document.createElement('div');
    timerEl.id = 'liveTimerHUD';
    timerEl.textContent = '⏱️ 00:00';
    const bar = document.getElementById('topCenter');          // pause button lives next to the timer
    if (bar) bar.insertBefore(timerEl, bar.firstChild); else document.body.appendChild(timerEl);
  } catch (e) {}

  /* ---------- RUN TIMER (watches screens, pauses on pause/modal) ---------- */
  let runElapsed = 0;
  let lastTick = null;
  let runActive = false;
  let submittedThisRun = false;
  let lastWinTimeMs = null;

  function isGameRunning() {
    const game = document.getElementById('gameScreen');
    const pause = document.getElementById('pauseScreen');
    const win = document.getElementById('winScreen');
    const over = document.getElementById('overScreen');

    if (!game || !game.classList.contains('active')) return false;
    if (pause && pause.classList.contains('active')) return false;
    if (win && win.classList.contains('active')) return false;
    if (over && over.classList.contains('active')) return false;
    if (document.visibilityState !== 'visible') return false;

    // Pause timer if a note/keypad/elevator/journal/scare is open (.on class)
    const modals = ['noteView', 'keypad', 'elevatorPanel', 'journal', 'dayScreen'];
    for (const id of modals) {
      const el = document.getElementById(id);
      if (el && el.classList.contains('on')) return false;
    }
    return true;
  }

  function isInActiveGameplay() {
    const game = document.getElementById('gameScreen');
    return !!(game && game.classList.contains('active'));
  }

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  /* the game announces every fresh run (start / retry / restart): the timer ALWAYS restarts from 0 */
  function resetRunTimer() {
    runElapsed = 0; lastTick = null; runActive = false;
    submittedThisRun = false; lastWinTimeMs = null;
    removeWinTimeBox();
    if (timerEl) timerEl.textContent = '⏱️ 00:00';
  }
  window.addEventListener('hostel:newrun', resetRunTimer);
  window.__runTimeMs = () => runElapsed;        // the score card shows the same time as the on-screen timer

  setInterval(() => {
    const now = performance.now();
    const running = isGameRunning();

    // Toggle body class for HUD/auth visibility
    document.body.classList.toggle('in-game', isInActiveGameplay());

    if (running && !runActive) {
      // Fresh run started
      runActive = true;
      runElapsed = 0;
      submittedThisRun = false;
      lastWinTimeMs = null;
      lastTick = now;
      removeWinTimeBox();
      attachWinWatcher();
    } else if (running && runActive) {
      if (lastTick != null) runElapsed += now - lastTick;
      lastTick = now;
    } else if (!running && runActive && !isInActiveGameplay()) {
      runActive = false;                       // left the game (e.g. quit to menu): next run starts fresh
      lastTick = null;
    } else if (!running && runActive) {
      // If paused, don't reset; only stop ticking
      lastTick = null;
      const win = document.getElementById('winScreen');
      const over = document.getElementById('overScreen');
      if ((win && win.classList.contains('active')) || (over && over.classList.contains('active'))) {
        runActive = false;
      }
    }

    if (timerEl) {
      timerEl.textContent = `⏱️ ${formatTime(runElapsed)}`;
    }
  }, 100);

  /* ---------- WIN SCREEN WATCHER ---------- */
  let winObserver = null;
  function attachWinWatcher() {
    const winScreen = document.getElementById('winScreen');
    if (!winScreen || winObserver) return;

    winObserver = new MutationObserver(() => {
      if (winScreen.classList.contains('active') && !submittedThisRun) {
        submittedThisRun = true;
        lastWinTimeMs = Math.round(runElapsed);
        onPlayerWon(lastWinTimeMs);
      }
    });
    winObserver.observe(winScreen, { attributes: true, attributeFilter: ['class'] });
  }

  function removeWinTimeBox() {
    const old = document.getElementById('winTimeBox');
    if (old) old.remove();
  }

  /* nightmare runs go to their own collection so the winners stand out */
  function runIsNightmare() {
    try { return !!(window.__gameAPI && window.__gameAPI.difficulty === 'nightmare'); } catch (e) { return false; }
  }
  let runWasNightmare = false;
  const colFor = (nm) => (nm ? 'horror_leaderboard_nightmare' : 'horror_leaderboard');

  function onPlayerWon(timeMs) {
    removeWinTimeBox();
    runWasNightmare = runIsNightmare();
    const winContent = document.querySelector('#winScreen .menu-content') || document.getElementById('winScreen');
    if (!winContent) return;

    const box = document.createElement('div');
    box.id = 'winTimeBox';
    box.innerHTML = (runWasNightmare ? '<div class="nm-badge">💀 NIGHTMARE SURVIVOR</div><br/>' : '') + `⏱️ Escape Time: <span style="color:#fff;">${formatTime(timeMs)}</span>`;

    if (currentUser) {
      winContent.appendChild(box);
      submitScore(timeMs, box);
    } else {
      box.innerHTML += `<br/><button id="saveTimeBtn">🔐 Sign in to save time</button>`;
      winContent.appendChild(box);
      const btn = document.getElementById('saveTimeBtn');
      if (btn) {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          btn.textContent = 'Signing in...';
          try {
            await signInGoogle();
            // After login, submit if we have a pending time
            if (currentUser && lastWinTimeMs != null && !submittedThisRun) {
              submittedThisRun = true;
              await submitScore(lastWinTimeMs, box);
            }
          } catch (e) {
            btn.disabled = false;
            btn.textContent = '🔐 Sign in to save time';
          }
        });
      }
    }
  }

  async function submitScore(timeMs, boxEl) {
    if (!currentUser) return;
    try {
      const docRef = db.collection(colFor(runWasNightmare)).doc(currentUser.uid);
      const docSnap = await docRef.get();
      const payload = {
        uid: currentUser.uid,
        name: currentUser.displayName || 'Player',
        photo: currentUser.photoURL || '',
        timeMs: timeMs,
        mode: runWasNightmare ? 'nightmare' : 'classic',
        timeFormatted: formatTime(timeMs),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };

      let saved = false;
      if (!docSnap.exists) {
        await docRef.set(payload);
        saved = true;
      } else {
        const prev = docSnap.data();
        if (!prev.timeMs || timeMs < prev.timeMs) {
          await docRef.update(payload);
          saved = true;
        }
      }

      if (boxEl) {
        const note = document.createElement('div');
        note.style.cssText = 'margin-top:8px;font-size:13px;color:#5ffbc0;';
        note.textContent = saved ? '✅ Personal best saved to Leaderboard!' : 'ℹ️ Your previous best time is faster — kept on leaderboard.';
        boxEl.appendChild(note);
      }
    } catch (e) {
      console.warn('Score submit failed:', e);
      if (boxEl) {
        const note = document.createElement('div');
        note.style.cssText = 'margin-top:8px;font-size:12px;color:#ff8fb1;';
        note.textContent = 'Could not save score. Check Firestore rules.';
        boxEl.appendChild(note);
      }
    }
  }

  /* ---------- no Firebase (offline / blocked): leaderboard says so, rest of game unaffected ---------- */
  if (!auth) {
    const b = document.getElementById('leaderboardBtn');
    const m = document.getElementById('leaderboardModal');
    const l = document.getElementById('leaderboardList');
    const c = document.getElementById('closeLeaderboard');
    if (b && m && l) {
      b.addEventListener('click', () => { m.classList.add('active'); l.innerHTML = '<p style="color:#ff6b8a;">The leaderboard needs an internet connection.</p>'; });
      if (c) c.addEventListener('click', () => m.classList.remove('active'));
    }
    return;
  }

  /* ---------- GOOGLE AUTH ---------- */
  const loginBtn = document.getElementById('googleLoginBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const profileEl = document.getElementById('userProfile');
  const avatarEl = document.getElementById('userAvatar');
  const nameEl = document.getElementById('userName');

  async function signInGoogle() {
    // 1) Inside the Android APK: use native Google Sign-In plugin via Capacitor
    const nativeAuth =
      (window.Capacitor &&
        window.Capacitor.Plugins &&
        window.Capacitor.Plugins.FirebaseAuthentication) ||
      null;

    if (nativeAuth && typeof nativeAuth.signInWithGoogle === "function") {
      const res = await nativeAuth.signInWithGoogle();

      const idToken =
        (res && res.credential && res.credential.idToken) ||
        (res && res.idToken) ||
        null;

      if (!idToken && res && res.user) {
        updateAuthUI(res.user);
        return;
      }

      if (!idToken) throw new Error("Native Google Sign-In returned no idToken");

      const cred = firebase.auth.GoogleAuthProvider.credential(idToken);
      await auth.signInWithCredential(cred);
      return;
    }

    // 2) Web fallback (browser / desktop / Cloudflare): web Firebase login
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
      await auth.signInWithPopup(provider);
    } catch (e) {
      await auth.signInWithRedirect(provider);
    }
  }

  // Complete redirect login if returning
  auth.getRedirectResult().catch(() => {});

  function updateAuthUI(user) {
    currentUser = user || null;
    if (!loginBtn || !profileEl) return;
    if (user) {
      loginBtn.style.display = 'none';
      profileEl.style.display = 'flex';
      avatarEl.src = user.photoURL || '';
      nameEl.textContent = (user.displayName || 'Player').split(' ')[0];
    } else {
      loginBtn.style.display = 'block';
      profileEl.style.display = 'none';
    }
  }

  if (loginBtn) {
    loginBtn.addEventListener('click', async () => {
      try {
        await signInGoogle();
      } catch (e) {
        console.warn('Google login failed:', e);
        const errorMsg = (e && e.message) ? e.message : String(e);
        if (errorMsg.includes('canceled') || errorMsg.includes('Cancelled') || errorMsg.includes('12501')) {
          return; // User canceled sign-in prompt
        }
        alert('Google login failed: ' + errorMsg);
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      auth.signOut().catch(() => {});
    });
  }

  auth.onAuthStateChanged((user) => updateAuthUI(user));

  /* ---------- LEADERBOARD MODAL ---------- */
  const lbBtn = document.getElementById('leaderboardBtn');
  const lbModal = document.getElementById('leaderboardModal');
  const lbList = document.getElementById('leaderboardList');
  const lbClose = document.getElementById('closeLeaderboard');

  let lbBoard = 'normal';
  function openLeaderboard() {
    if (!lbModal || !lbList) return;
    lbModal.classList.add('active');
    lbList.innerHTML = 'Loading...';
    const nm = lbBoard === 'nightmare';
    document.querySelectorAll('.lb-tab').forEach((t) => t.classList.toggle('active', t.dataset.board === lbBoard));
    const ttl = document.getElementById('lbTitle'), sub = document.getElementById('lbSub');
    if (ttl) ttl.textContent = nm ? '💀 NIGHTMARE SURVIVORS' : '🏆 FASTEST ESCAPES';
    if (sub) sub.textContent = nm ? 'Top 10 who escaped the Nightmare (1 night, objects keep moving)' : 'Top 10 players who escaped in minimum time';

    db.collection(colFor(nm))
      .orderBy('timeMs', 'asc')
      .limit(10)
      .get()
      .then((snap) => {
        lbList.innerHTML = '';
        if (snap.empty) {
          lbList.innerHTML = '<p style="opacity:0.7;">No escape times yet. Be the first to escape!</p>';
          return;
        }
        let rank = 1;
        snap.forEach((doc) => {
          const d = doc.data();
          const isMe = currentUser && d.uid === currentUser.uid;
          const row = document.createElement('div');
          row.className = 'lb-row' + (isMe ? ' me' : '') + (nm ? ' nm' : '');
          row.innerHTML = `
            <div class="lb-left">
              <span class="lb-rank">${nm ? '💀' : ''}#${rank}</span>
              ${d.photo ? `<img class="lb-avatar" src="${d.photo}" alt="">` : ''}
              <span>${(d.name || 'Player').toUpperCase()}</span>
            </div>
            <div class="lb-time">${d.timeFormatted || formatTime(d.timeMs || 0)}</div>
          `;
          lbList.appendChild(row);
          rank++;
        });
      })
      .catch((err) => {
        console.warn('Leaderboard load failed:', err);
        lbList.innerHTML = '<p style="color:#ff6b8a;">Could not load leaderboard. Check Firestore rules & index.</p>';
      });
  }

  if (lbBtn) lbBtn.addEventListener('click', () => { lbBoard = 'normal'; openLeaderboard(); });
  document.querySelectorAll('.lb-tab').forEach((t) => t.addEventListener('click', () => { lbBoard = t.dataset.board; openLeaderboard(); }));
  if (lbClose) lbClose.addEventListener('click', () => lbModal.classList.remove('active'));
  if (lbModal) {
    lbModal.addEventListener('click', (e) => {
      if (e.target === lbModal) lbModal.classList.remove('active');
    });
  }
})();