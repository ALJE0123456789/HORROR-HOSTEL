/* ================================================================
   SUPPORT CREATOR — Temporary Web Support Modal
   - Completely isolated from game.js
   - Auto-hides inside Capacitor/Cordova native app builds
   - To remove later: delete this file + #supportBtn + #supportModal
   ================================================================ */
(function () {
  'use strict';

  // ⚠️ EDIT THESE VALUES WITH YOUR REAL DETAILS ⚠️
  const CONFIG = {
    upiId: 'aadhiljunise134689@oksbi',                 
    payeeName: 'Aadhil Junise',             
    supportLink1: 'https://buymeacoffee.com/aadhiljunise', 
    supportLink1Text: '☕ Buy Me a Coffee',
    supportLink2: 'https://aadhil-junise-portfolio.vercel.app/',    
    supportLink2Text: '🌐 My Portfolio / Contact'
  };

  // Auto-disable inside native app wrapper (so it never appears in Play Store build)
  const isNativeApp =
    typeof window !== 'undefined' &&
    (window.Capacitor || window.cordova || window.navigator.standalone);
  if (isNativeApp) {
    const btn = document.getElementById('supportBtn');
    if (btn) btn.style.display = 'none';
    return;
  }

  const supportBtn = document.getElementById('supportBtn');
  const modal = document.getElementById('supportModal');
  const closeBtn = document.getElementById('closeSupport');
  const copyBtn = document.getElementById('copyUpiBtn');
  const upiText = document.getElementById('upiIdText');
  const openUpiBtn = document.getElementById('openUpiBtn');
  const link1 = document.getElementById('supportLink1');
  const link2 = document.getElementById('supportLink2');

  if (!supportBtn || !modal) return;

  if (upiText) upiText.textContent = CONFIG.upiId;
  if (link1) {
    link1.href = CONFIG.supportLink1;
    link1.textContent = CONFIG.supportLink1Text;
  }
  if (link2) {
    link2.href = CONFIG.supportLink2;
    link2.textContent = CONFIG.supportLink2Text;
  }

  function openModal() {
    modal.classList.add('active');
  }
  function closeModal() {
    modal.classList.remove('active');
  }

  supportBtn.addEventListener('click', openModal);
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  if (copyBtn && upiText) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(CONFIG.upiId);
        copyBtn.textContent = 'COPIED!';
        setTimeout(() => (copyBtn.textContent = 'COPY'), 1600);
      } catch (e) {
        // fallback copy
        const ta = document.createElement('textarea');
        ta.value = CONFIG.upiId;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (err) {}
        ta.remove();
        copyBtn.textContent = 'COPIED!';
        setTimeout(() => (copyBtn.textContent = 'COPY'), 1600);
      }
    });
  }

  // Deep link to UPI apps (works on Android/iOS India)
  if (openUpiBtn) {
    openUpiBtn.addEventListener('click', () => {
      const params = new URLSearchParams({
        pa: CONFIG.upiId,
        pn: CONFIG.payeeName,
        cu: 'INR',
        tn: 'Support Hostel Horrors'
      });
      const upiUrl = `upi://pay?${params.toString()}`;
      window.location.href = upiUrl;
    });
  }
})();