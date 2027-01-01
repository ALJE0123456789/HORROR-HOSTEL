/*
 * Horror Hostel - 3D Jumpscare Game
 * Copyright (c) 2027 Aadhil Junise / ALJE Studios. All rights reserved.
 */

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ================================================================
   HOSTEL HORRORS — 3 AM
   Sections:
     1. Config & ghost definitions     5. Items & puzzles
     2. State & helpers                6. Ghosts (3D model + AI)
     3. Audio                          7. Player & interaction
     4. World (house, stairs, yard)    8. UI, game flow, boot
   ================================================================ */

/* ================================================================
   1. CONFIG
   ================================================================ */
const FH = 3.6;                 // floor-to-floor height
const NF = 4;                   // ground + 3 floors
const HX = 14, HZ = 10;         // house half size
const SLAB = 0.2;               // floor slab thickness
const WH = FH - SLAB;           // wall height
const EYE_H = 1.62;
const CROUCH_H = 1.0;
const PLAYER_R = 0.3;
const WALK_SPD = 3.8, RUN_SPD = 6.0, CROUCH_SPD = 1.8;

// Stairwell (two flights + landing, stacked on every floor)
const ST = { x0: -2, x1: 2, zf: -4.25, zl: -7.85, zb: -10 };
const HALF = FH / 2;
// Elevator shaft at the east end of the corridor
const EL = { x: 11.4, hz: 1.5, cx: 12.7 };
// Compound around the house
const YARD = { x0: -21, x1: 21, z0: -14, z1: 27 };

const DIFFICULTY = {
  easy:   { label: 'EASY',   days: 7, wander: 1.1, chase: 2.7, view: 9,  angle: 0.85, lose: 4, hear: 0.7, wifi: 5 },
  normal: { label: 'NORMAL', days: 5, wander: 1.4, chase: 3.3, view: 12, angle: 0.95, lose: 6, hear: 1.0, wifi: 8 },
  hard:   { label: 'HARD',   days: 3, wander: 1.8, chase: 4.3, view: 16, angle: 1.1,  lose: 9, hear: 1.35, wifi: 10 },
  nightmare: { label: 'NIGHTMARE', days: 1, wander: 2.1, chase: 4.7, view: 19, angle: 1.2, lose: 11, hear: 1.6, wifi: 14, minGhosts: 4, wait: 4 },
};

/* face = [centre x, centre y, width, height] as fractions of the photo, then tilt in degrees.
   If you replace a photo, adjust these numbers so the box covers only the face. */
/* ---- device + saved settings ---- */
const IS_TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
const SETTINGS = { music: 1, sfx: 1, look: 1, gfx: IS_TOUCH ? 'med' : 'high' };
const GFX_RATIO = { low: 0.75, med: 1, high: 1.5 };
function loadSettings() {
  try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem('hh_settings') || '{}')); } catch (e) { /* private mode */ }
  if (!GFX_RATIO[SETTINGS.gfx]) SETTINGS.gfx = IS_TOUCH ? 'med' : 'high';
}
function saveSettings() { try { localStorage.setItem('hh_settings', JSON.stringify(SETTINGS)); } catch (e) { /* ignore */ } }
function buzz(p) { if (IS_TOUCH && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* ignore */ } } }

const GHOST_DEFS = [
  { name: 'AADHIL', color: '#ff3355', img: 'assets/aadhil.png', voice: 'assets/aadhil_voice.mp3',
    face: [0.430, 0.450, 0.143, 0.165, 0],
    look: { shirt: '#c9ced6', pants: '#17171c', hair: '#181310', style: 'short', sleeves: 'rolled', extra: 'backpack' },
    lines: ['Attendance! Where is your attendance?', 'Bro... one minute. Give me your charger.'] },
  { name: 'MUTHALIB', color: '#33ffaa', img: 'assets/muthalib.png', voice: 'assets/muthalib_voice.mp3',
    face: [0.499, 0.522, 0.457, 0.419, 7],
    look: { shirt: '#18254a', pants: '#1d1d24', hair: '#0b1028', style: 'headphones', sleeves: 'long' },
    lines: ["WHAT? I can't hear you, headphones on!", 'Join the match bro, we need one more player!'] },
  { name: 'ADHYA', color: '#aa66ff', img: 'assets/adhya.png', voice: 'assets/adhya_voice.mp3',
    face: [0.491, 0.240, 0.157, 0.233, -4],
    look: { shirt: '#8db3dc', pants: '#23232b', hair: '#1f1311', style: 'curlyMid', sleeves: 'rolled', extra: 'handphone' },
    lines: ['Did you finish the assignment? SEND IT.', "Why are you awake at 3 AM? Go study!"] },
  { name: 'SHIFANA', color: '#ffaa22', img: 'assets/shifana.png', voice: 'assets/shifana_voice.mp3',
    face: [0.469, 0.556, 0.174, 0.148, 0],
    look: { shirt: '#e9e5de', pants: '#2a2a31', hair: '#c4937a', style: 'hijab', sleeves: 'long', extra: 'selfie', stripes: true },
    lines: ['Wait wait! One selfie with your scared face!', 'Smile! This is going on my status.'] },
  { name: 'ABHINANDA', color: '#ff44cc', img: 'assets/abhinanda.png', voice: 'assets/abhinanda_voice.mp3',
    face: [0.642, 0.491, 0.171, 0.159, 24],
    look: { shirt: '#10505a', pants: '#15151b', hair: '#160a0d', style: 'curlyLong', sleeves: 'long', extra: 'pearls' },
    lines: ['Hehe... I SAW you hiding.', 'You ate my Maggi, didn\'t you?'] },
  { name: 'AADHIL JUNISE', color: '#4488ff', img: 'assets/aadhiljunise.png', voice: 'assets/aadhiljunise_voice.mp3',
    face: [0.418, 0.286, 0.156, 0.192, 0],
    look: { shirt: '#2f86de', pants: '#1a2238', hair: '#0e0c10', style: 'quiff', sleeves: 'long', extra: 'blazer' },
    lines: ['Style check... you FAILED.', "Cool guys don't knock. They BOO."] },
];

/* ================================================================
   2. STATE & HELPERS
   ================================================================ */
let renderer, scene, camera, controls, clock;
let flashLight, scareLight, hemiLight, ambientLight;
let lightPool = [];
let difficulty = 'normal';
const isNightmare = () => difficulty === 'nightmare';
GHOST_DEFS.forEach((d) => { d.defaultImg = d.img; d.defaultVoice = d.voice; d.custom = false; d.customVoice = false; });
let selectedGhostIndices = [0, 1, 2];

const S = {
  playing: false, paused: false, over: false, modal: null,
  day: 1, feet: 0, camY: EYE_H, floor: 0, crouch: false, flashOn: true,
  held: null, hiding: null, scare: null, cutscene: 0, time: 0,
  flags: {}, code: '0000', focus: null, stepDist: 0, expectUnlock: false, wifiT: 0, caught: {}, lastCatcher: -1,
};

let keys = {};
let world = null;
let floorGroups = [], extGroup = null;
let colliders = [];
let interactables = [];
let hideSpots = [];
let doors = [];
let lamps = [];
let rooms = [];
let items = {};
let ghosts = [];
let updaters = [];          // per-frame world animations
let timers = [];            // game-time timers (pause-safe)

const $ = (id) => document.getElementById(id);
const screens = {
  main: $('mainMenu'), howTo: $('howToScreen'), select: $('ghostSelect'),
  game: $('gameScreen'), win: $('winScreen'), over: $('overScreen'),
};

function showScreen(name) {
  Object.values(screens).forEach((s) => s && s.classList.remove('active'));
  if (screens[name]) screens[name].classList.add('active');
  document.body.classList.toggle('in-game', name === 'game');
}

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const floorOfFeet = (feet) => clamp(Math.floor((feet + 1.2) / FH), 0, NF - 1);
const floorName = (k) => (k === 0 ? 'GROUND FLOOR' : `FLOOR ${k}`);

function after(sec, fn) { timers.push({ t: sec, fn }); }
function updateTimers(dt) {
  for (let i = timers.length - 1; i >= 0; i--) {
    const tm = timers[i];
    if (!tm) continue;
    tm.t -= dt;
    if (tm.t <= 0) { timers.splice(i, 1); tm.fn(); }
  }
}

function toast(msg, sec = 2.8) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('on'), sec * 1000);
}

/* ================================================================
   3. AUDIO  (everything is synthesised; your voice mp3s are used if present)
   ================================================================ */
let audioCtx = null, audioMaster = null, noiseBuf = null;
let chaseGain = null, genGain = null, genNodes = [];

function initAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  audioMaster = audioCtx.createGain();
  audioMaster.gain.value = 0.7 * SETTINGS.sfx;
  audioMaster.connect(audioCtx.destination);

  noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // low drone
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  g.gain.linearRampToValueAtTime(0.035, audioCtx.currentTime + 4);
  const flt = audioCtx.createBiquadFilter();
  flt.type = 'lowpass'; flt.frequency.value = 220;
  [40, 40.6, 60.2].forEach((f) => {
    const o = audioCtx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = f;
    o.connect(flt); o.start();
  });
  flt.connect(g); g.connect(audioMaster);

  // chase music (silent until a ghost is after you)
  chaseGain = audioCtx.createGain();
  chaseGain.gain.value = 0;
  const pulse = audioCtx.createGain();
  pulse.gain.value = 0.5;
  const lfo = audioCtx.createOscillator();
  lfo.type = 'square'; lfo.frequency.value = 5.5;
  const lfoAmp = audioCtx.createGain();
  lfoAmp.gain.value = 0.5;
  lfo.connect(lfoAmp); lfoAmp.connect(pulse.gain); lfo.start();
  [110, 116.5, 233].forEach((f) => {
    const o = audioCtx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = f;
    o.connect(pulse); o.start();
  });
  const cf = audioCtx.createBiquadFilter();
  cf.type = 'lowpass'; cf.frequency.value = 900;
  pulse.connect(cf); cf.connect(chaseGain); chaseGain.connect(audioMaster);
}

function tone(freq, dur, type = 'sine', vol = 0.2, delay = 0, slideTo = null) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const o = audioCtx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(audioMaster);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, vol, freq, type = 'lowpass', delay = 0) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  const f = audioCtx.createBiquadFilter();
  f.type = type; f.frequency.value = freq;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(Math.max(vol, 0.0002), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(audioMaster);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}

const sfx = {
  step: (v) => noise(0.09, v, 380),
  door: (v = 0.14) => { tone(190, 0.55, 'sawtooth', v * 0.5, 0, 90); noise(0.12, v, 300, 'lowpass', 0.45); },
  locked: () => { noise(0.07, 0.35, 900, 'bandpass'); noise(0.07, 0.35, 900, 'bandpass', 0.14); },
  pickup: () => { tone(880, 0.25, 'triangle', 0.2); tone(1320, 0.3, 'triangle', 0.2, 0.09); },
  drop: () => { noise(0.2, 0.5, 260); tone(90, 0.2, 'sine', 0.3); },
  hammer: () => { for (let i = 0; i < 3; i++) { noise(0.12, 0.6, 1100, 'bandpass', i * 0.3); tone(130, 0.14, 'square', 0.2, i * 0.3); } noise(0.6, 0.5, 700, 'lowpass', 0.9); },
  unlock: () => { tone(1500, 0.06, 'square', 0.12); tone(750, 0.1, 'square', 0.12, 0.09); },
  // kicked can / bucket / ball (pitch 0 = dull ball thump)
  clang: (p = 1) => {
    if (p <= 0) { tone(120, 0.14, 'sine', 0.3, 0, 70); noise(0.06, 0.3, 500); return; }
    noise(0.07, 0.45, 2600, 'bandpass'); tone(1900 * p, 0.12, 'triangle', 0.16, 0, 1100 * p); tone(1250 * p, 0.2, 'triangle', 0.1, 0.05, 700 * p); tone(2600 * p, 0.08, 'square', 0.05, 0.02);
  },
  // nightmare selected: glass-shattering crack + deep boom
  crack: () => {
    noise(0.05, 0.9, 3500, 'highpass'); noise(0.09, 0.8, 1800, 'bandpass', 0.07);
    noise(0.05, 0.7, 4500, 'highpass', 0.16); noise(0.12, 0.6, 2200, 'bandpass', 0.24); noise(0.07, 0.5, 5000, 'highpass', 0.37);
    tone(55, 0.9, 'sine', 0.38, 0, 28); noise(0.9, 0.25, 160, 'lowpass', 0.05); tone(130, 0.5, 'sawtooth', 0.06, 0.1, 40);
  },
  snap: () => { noise(0.15, 0.7, 2500, 'highpass'); tone(2000, 0.1, 'square', 0.15, 0, 300); },
  beep: (f = 900) => tone(f, 0.08, 'square', 0.1),
  wrong: () => { tone(160, 0.35, 'square', 0.18); },
  ding: () => { tone(1046, 0.7, 'sine', 0.22); tone(784, 0.9, 'sine', 0.18, 0.22); },
  motor: (d) => { tone(75, d, 'sawtooth', 0.07); noise(d, 0.08, 180); },
  ring: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 1318 : 1568, 0.16, 'triangle', 0.2, i * 0.17); },
  heartbeat: (v) => { tone(62, 0.14, 'sine', v); tone(52, 0.16, 'sine', v * 0.8, 0.18); },
  growl: (v) => { tone(rand(70, 110), 0.8, 'sawtooth', v, 0, 45); noise(0.8, v * 0.4, 350); },
  fart: () => {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.7);
    const lfo = audioCtx.createOscillator();
    lfo.frequency.value = 22;
    const lg = audioCtx.createGain(); lg.gain.value = 30;
    lfo.connect(lg); lg.connect(osc.frequency);
    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 700;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    osc.connect(lp); lp.connect(g); g.connect(audioMaster);
    osc.start(t); osc.stop(t + 0.9);
    lfo.start(t); lfo.stop(t + 0.9);
  },
  scream: () => {
    if (!audioCtx) return;
    tone(520, 1.1, 'sawtooth', 0.45, 0, 55);
    tone(540, 1.1, 'square', 0.25, 0, 70);
    tone(1700, 0.9, 'sawtooth', 0.22, 0, 380); tone(2300, 0.7, 'square', 0.1, 0.05, 600); tone(48, 1.4, 'sine', 0.5, 0, 24); noise(0.25, 0.9, 900, 'lowpass');
    noise(1.0, 0.45, 1800, 'bandpass');
  },
  win: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.22, i * 0.16)),
};

const activeVoices = new Set();
function playVoice(idx, vol, fallback) {
  const def = GHOST_DEFS[idx];
  try {
    const a = new Audio(def.voice);
    a.volume = clamp(vol * SETTINGS.sfx, 0, 1);
    a.playbackRate = 0.85;
    activeVoices.add(a);
    a.onended = () => activeVoices.delete(a);
    a.play().catch(() => { activeVoices.delete(a); if (fallback) fallback(); });
  } catch (e) { if (fallback) fallback(); }
}
function stopVoices() { activeVoices.forEach((a) => a.pause()); activeVoices.clear(); }
function applyVolumes() { if (audioMaster) audioMaster.gain.value = 0.7 * SETTINGS.sfx; }

/* ---------- background music: assets/background.mp3 (ducks while a ghost chases you) ---------- */
let bgMusic = null, bgmVol = 0, bgmWanted = false;
function startBGM() {
  bgmWanted = true;
  try {
    if (!bgMusic) {
      bgMusic = new Audio('assets/background.mp3');
      bgMusic.loop = true;
      bgMusic.preload = 'auto';
      bgMusic.addEventListener('error', () => { bgmWanted = false; });
    }
    try { bgMusic.currentTime = 0; } catch (e) { /* not loaded yet */ }
    bgmVol = 0.45 * SETTINGS.music;
    bgMusic.volume = clamp(bgmVol, 0, 1);
    const p = bgMusic.play();
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* no music file: game still works */ }
}
function stopBGM() {
  bgmWanted = false;
  if (!bgMusic) return;
  bgMusic.pause();
  try { bgMusic.currentTime = 0; } catch (e) { /* ignore */ }
}
function pauseBGM() { if (bgMusic) bgMusic.pause(); }
function resumeBGM() {
  if (!bgMusic || !bgmWanted) return;
  const p = bgMusic.play();
  if (p && p.catch) p.catch(() => {});
}
function updateBGM(dt, chasing) {
  if (!bgMusic || !bgmWanted) return;
  const target = (chasing ? 0.12 : 0.45) * SETTINGS.music;
  bgmVol += (target - bgmVol) * Math.min(1, dt * 3);
  bgMusic.volume = clamp(bgmVol, 0, 1);
}

function startGeneratorSound() {
  if (!audioCtx || genGain) return;
  genGain = audioCtx.createGain();
  genGain.gain.value = 0.05;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 300;
  [48, 51, 96].forEach((f) => {
    const o = audioCtx.createOscillator();
    o.type = 'square'; o.frequency.value = f;
    o.connect(lp); o.start(); genNodes.push(o);
  });
  lp.connect(genGain); genGain.connect(audioMaster);
}
function stopGeneratorSound() {
  genNodes.forEach((o) => o.stop());
  genNodes = [];
  if (genGain) genGain.disconnect();
  genGain = null;
}

/* ================================================================
   4. WORLD — textures, materials, geometry helpers
   ================================================================ */
const MATS = {};
let GLOW_TEX;
const batches = new Map();

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function speckle(x, w, h, n, alpha, size = 3) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 0.6})`;
    x.fillRect(Math.random() * w, Math.random() * h, Math.random() * size + 1, Math.random() * size + 1);
  }
}

function plasterTex(base) {
  return canvasTex(256, 256, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, 256, 256);
    speckle(x, 256, 256, 2600, 0.09);
    for (let i = 0; i < 7; i++) {            // damp stains
      const px = rand(30, 226), py = rand(30, 226), r = rand(12, 30);
      const g = x.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, 'rgba(30,20,10,0.22)'); g.addColorStop(1, 'rgba(30,20,10,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
  });
}

const handFont = (sz) => `italic bold ${sz}px "Segoe Print","Comic Sans MS","Bradley Hand",cursive`;
const rjit = (a, b) => a + Math.random() * (b - a);

/* painted hostel wall: 8 m x 3.6 m, two-tone with oil-paint dado, skirting, damp, cracks, peeling, switchboards, marker scribbles.
   v = 0 is the floor, so the dado is at the same height on every floor. */
function hostelWallTex(base, dado, scribbles) {
  return canvasTex(1024, 512, (x, W, H) => {
    const m = H / FH, pm = W / 8;
    const dadoTop = H - 1.15 * m;
    x.fillStyle = base; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 280; i++) {                                   // roller streaks
      x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${rjit(0.012, 0.035)})`;
      x.fillRect(rjit(0, W), 0, rjit(3, 16), dadoTop);
    }
    speckle(x, W, dadoTop, 7500, 0.07, 2.5);
    for (let i = 0; i < 16; i++) {                                    // damp stains (ceiling edge + low)
      const px = rjit(0, W), py = Math.random() < 0.65 ? rjit(0, 70) : rjit(dadoTop - 120, dadoTop), r = rjit(26, 80);
      const g = x.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, 'rgba(40,28,14,0.26)'); g.addColorStop(1, 'rgba(40,28,14,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    for (let i = 0; i < 26; i++) {                                    // rain/damp drips
      const px = rjit(0, W), len = rjit(50, 210), g = x.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, 'rgba(50,34,16,0.20)'); g.addColorStop(1, 'rgba(50,34,16,0)');
      x.fillStyle = g; x.fillRect(px, 0, rjit(2, 7), len);
    }
    for (let i = 0; i < 7; i++) {                                     // peeling paint patches
      const cx = rjit(40, W - 40), cy = rjit(40, dadoTop - 40), r = rjit(14, 34);
      x.beginPath();
      for (let a = 0; a < 9; a++) { const ang = a / 9 * 6.283, rr = r * rjit(0.6, 1.2); x[a ? 'lineTo' : 'moveTo'](cx + Math.cos(ang) * rr * 1.4, cy + Math.sin(ang) * rr); }
      x.closePath(); x.fillStyle = 'rgba(120,112,90,0.55)'; x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1.5; x.stroke();
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(cx - r, cy + r * 0.5, r * 2.2, 3);
    }
    x.lineCap = 'round';
    for (let i = 0; i < 5; i++) {                                     // cracks
      let cx = rjit(30, W - 30), cy = rjit(10, dadoTop - 100);
      x.strokeStyle = 'rgba(22,15,10,0.6)'; x.lineWidth = rjit(1, 2.2); x.beginPath(); x.moveTo(cx, cy);
      for (let s = 0; s < 12; s++) { cx += rjit(-14, 14); cy += rjit(8, 22); x.lineTo(cx, cy); if (Math.random() < 0.2) { x.moveTo(cx, cy); } }
      x.stroke();
    }
    // switch board + socket (every wall repeat), scorch mark above it
    const sx = pm * rjit(0.5, 1.2), sy = H - 1.3 * m;
    const sg = x.createRadialGradient(sx + 18, sy - 40, 3, sx + 18, sy - 40, 60); sg.addColorStop(0, 'rgba(0,0,0,0.28)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = sg; x.fillRect(sx - 50, sy - 110, 130, 130);
    x.fillStyle = '#d9d2b8'; x.fillRect(sx, sy - 30, 38, 62); x.strokeStyle = '#6d6650'; x.lineWidth = 2; x.strokeRect(sx, sy - 30, 38, 62);
    x.fillStyle = '#8b856f'; x.fillRect(sx + 9, sy - 21, 8, 13); x.fillRect(sx + 22, sy - 21, 8, 13);
    x.fillStyle = '#2a2722'; x.beginPath(); x.arc(sx + 19, sy + 16, 7, 0, 7); x.fill(); x.fillRect(sx + 12, sy + 13, 3, 6); x.fillRect(sx + 23, sy + 13, 3, 6);
    x.strokeStyle = 'rgba(15,12,10,0.8)'; x.lineWidth = 3; x.beginPath(); x.moveTo(sx + 19, sy - 30); x.bezierCurveTo(sx + 40, sy - 90, sx - 10, sy - 130, sx + 30, sy - 190); x.stroke();   // loose wire
    // pencil tally marks
    let tx = pm * rjit(2.3, 3.2); const ty = H - rjit(1.5, 1.9) * m;
    x.strokeStyle = 'rgba(40,40,52,0.75)'; x.lineWidth = 2;
    for (let g = 0; g < 3; g++) { for (let t = 0; t < 4; t++) { x.beginPath(); x.moveTo(tx + t * 6, ty); x.lineTo(tx + t * 6 + 1, ty + 26); x.stroke(); }
      x.beginPath(); x.moveTo(tx - 4, ty + 20); x.lineTo(tx + 26, ty + 6); x.stroke(); tx += 40; }
    // sticker
    const kx = pm * rjit(4.4, 5.2), ky = H - rjit(1.6, 2.2) * m;
    x.fillStyle = pick(['#d94a6a', '#e3b73b', '#4aa3d9', '#58b36b']); x.beginPath(); x.arc(kx, ky, 17, 0, 7); x.fill();
    x.fillStyle = '#222'; x.fillRect(kx - 7, ky - 5, 4, 4); x.fillRect(kx + 3, ky - 5, 4, 4); x.beginPath(); x.arc(kx, ky + 3, 7, 0.1, 3.0); x.lineWidth = 2; x.strokeStyle = '#222'; x.stroke();
    // taped paper notes
    for (let i = 0; i < 2; i++) {
      const px = pm * (5.7 + i * 1.1) + rjit(-8, 8), py = H - rjit(1.5, 2.1) * m;
      x.save(); x.translate(px, py); x.rotate(rjit(-0.08, 0.08));
      x.fillStyle = '#e1dccb'; x.fillRect(-20, -26, 40, 52); x.fillStyle = 'rgba(200,190,150,0.7)'; x.fillRect(-9, -31, 18, 8);
      x.fillStyle = 'rgba(40,40,60,0.55)'; for (let l = 0; l < 7; l++) x.fillRect(-15, -17 + l * 6, rjit(18, 30), 2);
      x.restore();
    }
    // marker scribbles
    x.fillStyle = 'rgba(20,24,48,0.78)';
    scribbles.forEach((t, i) => { x.save(); x.translate(40 + i * 500 + rjit(0, 40), H - rjit(2.2, 2.7) * m); x.rotate(rjit(-0.05, 0.05)); x.font = handFont(24); x.fillText(t, 0, 0); x.restore(); });
    // ---- oil-paint dado ----
    x.fillStyle = dado; x.fillRect(0, dadoTop, W, H - dadoTop);
    const dg = x.createLinearGradient(0, dadoTop, 0, H);
    dg.addColorStop(0, 'rgba(255,255,255,0.10)'); dg.addColorStop(0.5, 'rgba(255,255,255,0)'); dg.addColorStop(1, 'rgba(0,0,0,0.25)');
    x.fillStyle = dg; x.fillRect(0, dadoTop, W, H - dadoTop);
    for (let i = 0; i < 130; i++) { x.fillStyle = `rgba(255,255,255,${rjit(0.015, 0.05)})`; x.fillRect(rjit(0, W), dadoTop, rjit(2, 7), H - dadoTop); }
    for (let i = 0; i < 1100; i++) {                                  // chipped paint showing plaster
      x.fillStyle = Math.random() < 0.6 ? '#8d8670' : 'rgba(0,0,0,0.3)';
      const yy = Math.random() < 0.6 ? rjit(dadoTop, dadoTop + 90) : rjit(dadoTop, H);
      x.fillRect(rjit(0, W), yy, rjit(1, 5), rjit(1, 4));
    }
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${rjit(0.08, 0.2)})`; x.fillRect(rjit(0, W), rjit(H - 0.5 * m, H - 0.14 * m), rjit(10, 48), rjit(2, 5)); }  // scuffs
    x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(0, dadoTop - 5, W, 2);          // dado trim
    x.fillStyle = '#c9c0a3'; x.fillRect(0, dadoTop - 3, W, 5);
    x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0, dadoTop + 2, W, 4);
    x.fillStyle = '#17120e'; x.fillRect(0, H - 0.13 * m, W, 0.13 * m);                 // skirting
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(0, H - 0.13 * m, W, 2);
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, 0, W, 0.1 * m);                     // cornice shadow
    x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(0, 0.1 * m, W, 2);
  });
}

function terrazzoTex() {
  return canvasTex(512, 512, (x) => {
    x.fillStyle = '#58544f'; x.fillRect(0, 0, 512, 512);
    speckle(x, 512, 512, 4000, 0.1, 2);
    const cols = ['#8c867c', '#aaa398', '#3b3835', '#7a5a4a', '#6a6f73', '#c9c2b3', '#9a8f7a'];
    for (let i = 0; i < 1500; i++) {
      x.fillStyle = pick(cols); x.beginPath();
      const cx = rjit(0, 512), cy = rjit(0, 512), r = rjit(1.5, 6);
      for (let a = 0; a < 5; a++) { const ang = a / 5 * 6.283 + rjit(0, 1), rr = r * rjit(0.6, 1.2); x[a ? 'lineTo' : 'moveTo'](cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr); }
      x.closePath(); x.fill();
    }
    for (let i = 0; i < 9; i++) {                                    // dirt / mop marks
      const px = rjit(0, 512), py = rjit(0, 512), r = rjit(40, 110), g = x.createRadialGradient(px, py, 4, px, py, r);
      g.addColorStop(0, 'rgba(25,18,10,0.25)'); g.addColorStop(1, 'rgba(25,18,10,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    for (const p of [0, 256, 512]) {                                 // brass divider strips every metre
      x.fillStyle = '#a88a3c'; x.fillRect(p - 2, 0, 4, 512); x.fillRect(0, p - 2, 512, 4);
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(p + 2, 0, 2, 512); x.fillRect(0, p + 2, 512, 2);
    }
    x.strokeStyle = 'rgba(15,12,10,0.6)'; x.lineWidth = 1.5;         // hairline cracks
    for (let i = 0; i < 3; i++) { let cx = rjit(20, 490), cy = rjit(20, 490); x.beginPath(); x.moveTo(cx, cy); for (let s = 0; s < 9; s++) { cx += rjit(-14, 14); cy += rjit(-14, 14); x.lineTo(cx, cy); } x.stroke(); }
  });
}

function brickTex() {
  return canvasTex(512, 512, (x) => {
    x.fillStyle = '#6a5e55'; x.fillRect(0, 0, 512, 512);              // mortar
    for (let r = 0; r < 16; r++) for (let c = -1; c < 9; c++) {
      const ox = c * 64 + (r % 2 ? 32 : 0);
      x.fillStyle = `hsl(${rjit(6, 20)},${rjit(28, 46)}%,${rjit(22, 34)}%)`;
      x.fillRect(ox + 2, r * 32 + 2, 60, 28);
      x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(ox + 2, r * 32 + 2, 60, 3);
    }
    speckle(x, 512, 512, 2600, 0.14, 2.5);
    for (let i = 0; i < 12; i++) {                                    // soot / damp streaks
      const px = rjit(0, 512), len = rjit(80, 300), g = x.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, 'rgba(15,12,10,0.28)'); g.addColorStop(1, 'rgba(15,12,10,0)'); x.fillStyle = g; x.fillRect(px, rjit(0, 200), rjit(6, 22), len);
    }
  });
}

function ceilTex() {
  return canvasTex(256, 256, (x) => {
    x.fillStyle = '#3d3b46'; x.fillRect(0, 0, 256, 256);
    speckle(x, 256, 256, 1600, 0.08, 2);
    for (let i = 0; i < 4; i++) {                                     // water-damage rings
      const px = rjit(30, 226), py = rjit(30, 226), r = rjit(22, 52), g = x.createRadialGradient(px, py, r * 0.5, px, py, r);
      g.addColorStop(0, 'rgba(70,50,20,0.0)'); g.addColorStop(0.85, 'rgba(70,50,20,0.28)'); g.addColorStop(1, 'rgba(70,50,20,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2; x.strokeRect(0, 0, 256, 256);
  });
}

function makeGlowTex() {
  return canvasTex(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }, false);
}

/* Surface relief: a normal map and a roughness map are generated from the colour texture itself
   (bright = raised, dark = cracks / mortar / grain), so walls, floors and wood catch the torch light with real depth. */
function reliefFrom(tex, strength = 2.2, roughFn = null) {
  const src = tex.image, w = src.width, h = src.height;
  const ctx = src.getContext('2d'), d = ctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  const nc = document.createElement('canvas'), rc = document.createElement('canvas');
  nc.width = rc.width = w; nc.height = rc.height = h;
  const nctx = nc.getContext('2d'), rctx = rc.getContext('2d');
  const nd = nctx.createImageData(w, h), rd = rctx.createImageData(w, h);
  const L = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (L(x + 1, y) - L(x - 1, y)) * strength, dy = (L(x, y + 1) - L(x, y - 1)) * strength;
    const inv = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    nd.data[i] = (-dx * inv * 0.5 + 0.5) * 255; nd.data[i + 1] = (dy * inv * 0.5 + 0.5) * 255; nd.data[i + 2] = (inv * 0.5 + 0.5) * 255; nd.data[i + 3] = 255;
    const r = roughFn ? roughFn(x, y, lum[y * w + x], w, h) : 0.62 + (1 - lum[y * w + x]) * 0.38;
    rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = Math.max(0, Math.min(1, r)) * 255; rd.data[i + 3] = 255;
  }
  nctx.putImageData(nd, 0, 0); rctx.putImageData(rd, 0, 0);
  const mk = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = tex.wrapS; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; return t; };
  return { normalMap: mk(nc), roughnessMap: mk(rc) };
}
function pbr(tex, strength = 2.2, roughFn = null, scale = 1) {
  const r = reliefFrom(tex, strength, roughFn);
  return std({ map: tex, normalMap: r.normalMap, roughnessMap: r.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(scale, scale) });
}

function std(opts) { return new THREE.MeshStandardMaterial({ roughness: 0.9, ...opts }); }
function glowMat(color, intensity = 1.5) {
  return std({ color, emissive: color, emissiveIntensity: intensity });
}

function initMaterials() {
  GLOW_TEX = makeGlowTex();
  const wallRough = (x, y, l, w, h) => (y > h * (1 - 1.15 / FH) ? 0.42 + (1 - l) * 0.25 : 0.88 + (1 - l) * 0.12);
  const wallPbr = (base, dado, notes) => pbr(hostelWallTex(base, dado, notes), 3.2, wallRough, 0.9);
  MATS.wall0 = wallPbr('#707a69', '#2f4a3d', ['MESS FOOD = 0 STARS', 'Room 7 owes Rs 200']);
  MATS.wall1 = wallPbr('#827460', '#5a2a2c', ['WIFI PASS: ask warden', 'DAY 142 of exams']);
  MATS.wall2 = wallPbr('#66738a', '#263a57', ['sleep > attendance', 'who took my charger??']);
  MATS.wall3 = wallPbr('#74607c', '#3a2a4a', ['LIGHTS OUT 10:30', 'do not trust the lift']);
  MATS.ext = pbr(brickTex(), 4.5, (x, y, l) => 0.8 + (1 - l) * 0.2, 1.1);
  MATS.tile = pbr(terrazzoTex(), 2.6, (x, y, l) => 0.32 + (1 - l) * 0.35, 0.8);   // polished terrazzo: shiny, brass strips catch light
  const woodTex = (base, line) => canvasTex(256, 256, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = line;
    for (let i = 0; i < 70; i++) {
      x.lineWidth = rand(1, 3); x.beginPath();
      const py = rand(0, 256); x.moveTo(0, py);
      x.bezierCurveTo(80, py + rand(-7, 7), 170, py + rand(-7, 7), 256, py);
      x.stroke();
    }
    speckle(x, 256, 256, 500, 0.12);
  });
  MATS.wood = pbr(woodTex('#7a5534', 'rgba(40,20,8,0.45)'), 3.4, (x, y, l) => 0.55 + (1 - l) * 0.4, 1);
  MATS.darkwood = pbr(woodTex('#4a3020', 'rgba(15,8,3,0.5)'), 3.4, (x, y, l) => 0.55 + (1 - l) * 0.4, 1);
  MATS.door = pbr(woodTex('#6a4428', 'rgba(25,12,5,0.5)'), 3.4, (x, y, l) => 0.55 + (1 - l) * 0.4, 1);
  MATS.stair = pbr(woodTex('#5e4029', 'rgba(20,10,4,0.5)'), 3.4, (x, y, l) => 0.55 + (1 - l) * 0.4, 1);
  MATS.plank = pbr(woodTex('#9a7246', 'rgba(60,35,12,0.5)'), 3.4, (x, y, l) => 0.55 + (1 - l) * 0.4, 1);
  MATS.ceil = pbr(ceilTex(), 1.6, null, 0.6);
  MATS.roof = std({ color: 0x241f26 });
  MATS.nosing = std({ color: 0xc9a227, emissive: 0x3a2d05 });
  MATS.metal = std({ color: 0x59616d, roughness: 0.45, metalness: 0.6 });
  MATS.iron = std({ color: 0x23262d, roughness: 0.5, metalness: 0.7 });
  MATS.rust = std({ color: 0x6d4128, roughness: 0.75, metalness: 0.4 });
  MATS.white = std({ color: 0xcfd2d6, roughness: 0.55 });
  MATS.black = std({ color: 0x0c0c10, roughness: 0.6 });
  MATS.red = std({ color: 0x9c2222 });
  MATS.blue = std({ color: 0x24509e });
  MATS.greenp = std({ color: 0x2e6b46 });
  MATS.yellow = std({ color: 0xc99a1e });
  MATS.sheet = std({ color: 0x8d9aab });
  MATS.pillow = std({ color: 0xd8d5cc });
  MATS.blanket = std({ color: 0x6b2b3a });
  MATS.cloth = std({ color: 0x3e4a63 });
  MATS.crate = pbr(woodTex('#8a6a3c', 'rgba(50,30,10,0.55)'), 3.4, (x, y, l) => 0.55 + (1 - l) * 0.4, 1);
  MATS.grass = pbr(canvasTex(256, 256, (x) => {
    x.fillStyle = '#1e2b1b'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4200; i++) {
      x.fillStyle = `hsl(${rand(80, 125)},${rand(25, 45)}%,${rand(10, 24)}%)`;
      x.fillRect(Math.random() * 256, Math.random() * 256, 2, rand(2, 6));
    }
  }), 2.5, (x, y, l) => 0.95, 0.8);
  MATS.path = pbr(canvasTex(256, 256, (x) => {
    x.fillStyle = '#3d3a36'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      x.fillStyle = `hsl(30,8%,${rand(24, 40)}%)`;
      x.beginPath(); x.ellipse(rand(0, 256), rand(0, 256), rand(8, 22), rand(6, 16), rand(0, 3), 0, 7); x.fill();
    }
    speckle(x, 256, 256, 1500, 0.15);
  }), 3.5, null, 1);
  MATS.brick = MATS.ext;
  MATS.leaves = std({ color: 0x14261a });
  MATS.trunk = std({ color: 0x34251a });
  MATS.stone = std({ color: 0x565a60 });
  MATS.glass = std({ color: 0x0b1530, emissive: 0x1a2c55, emissiveIntensity: 0.9, roughness: 0.2 });
  MATS.bulb = glowMat(0xffe2a8, 2.2);
  MATS.screen = std({ map: canvasTex(128, 96, (x) => {
    for (let i = 0; i < 2000; i++) { const v = rand(30, 220) | 0; x.fillStyle = `rgb(${v},${v},${v + 20})`; x.fillRect(rand(0, 128), rand(0, 96), 3, 2); }
  }), emissive: 0x8899bb, emissiveIntensity: 0.7 });
}

/* walls: 8 m wide texture, floor at v = 0, 3.6 m tall -> dado/skirting at the same height on every floor */
function wallUV(geo, base) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    // sign by facing direction so painted text never appears mirrored
    const nx = n.getX(i), nz = n.getZ(i);
    const u = nx > 0.5 ? -p.getZ(i) : nx < -0.5 ? p.getZ(i) : nz < -0.5 ? -p.getX(i) : p.getX(i);
    const v = Math.abs(n.getY(i)) > 0.5 ? (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getZ(i)) : p.getY(i) - base;
    uv.setXY(i, u / 8, v / FH);
  }
}

/* world-space UVs so textures never stretch */
function worldUV(geo, scale) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    let u, v;
    if (Math.abs(n.getX(i)) > 0.5) { u = p.getZ(i); v = p.getY(i); }
    else if (Math.abs(n.getY(i)) > 0.5) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u / scale, v / scale);
  }
}

function batch(floor, matKey, geo) {
  const k = floor + '|' + matKey;
  if (!batches.has(k)) batches.set(k, []);
  batches.get(k).push(geo);
}

function flushBatches() {
  batches.forEach((list, k) => {
    const [floor, matKey] = k.split('|');
    const merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, MATS[matKey]);
    mesh.userData.static = true;
    (Number(floor) < 0 ? extGroup : floorGroups[Number(floor)]).add(mesh);
  });
  batches.clear();
}

const groupFor = (floor) => (floor < 0 ? extGroup : floorGroups[floor]);

function addCollider(x0, x1, y0, y1, z0, z1, extra) {
  const c = { minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1, ...extra };
  colliders.push(c);
  return c;
}

/* static box: centre x, BOTTOM y, centre z */
function addBox(x, y, z, w, h, d, matKey, o = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (o.rx) geo.rotateX(o.rx);
  if (o.rz) geo.rotateZ(o.rz);
  geo.translate(x, y + h / 2, z);
  if (/^wall[0-3]$/.test(matKey)) wallUV(geo, (o.floor ?? 0) * FH); else worldUV(geo, o.uv || 2);
  batch(o.floor ?? 0, matKey, geo);
  if (o.collide) addCollider(x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, { sight: !!o.sight });
}

function addCyl(x, y, z, rTop, rBot, h, matKey, floor, seg = 10) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  geo.translate(x, y + h / 2, z);
  batch(floor, matKey, geo);
}

function addPlane(x, y, z, w, d, matKey, floor, up = true, uvScale = 2) {
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
  geo.translate(x, y, z);
  worldUV(geo, uvScale);
  batch(floor, matKey, geo);
}

/* loose (movable) mesh */
function boxMesh(w, h, d, mat, x = 0, y = 0, z = 0, parent = null) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
function cylMesh(rt, rb, h, mat, x = 0, y = 0, z = 0, parent = null, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
function ballMesh(r, mat, x = 0, y = 0, z = 0, parent = null, seg = 14) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
function hitBox(w, h, d, x, y, z, floor) {
  const m = boxMesh(w, h, d, MATS.black, x, y, z, groupFor(floor));
  m.visible = false;
  return m;
}
function addInteract(mesh, prompt, use, o = {}) {
  const it = { mesh, prompt, use, pri: o.pri || 0, ignore: o.ignore || null };
  interactables.push(it);
  return it;
}
function addLamp(x, y, z, floor, o = {}) {
  const lamp = { x, y, z, color: o.color || 0xffcf8a, power: o.power || 6, dist: o.dist || 9, flicker: !!o.flicker };
  lamps.push(lamp);
  if (!o.noBulb) {
    const g = new THREE.SphereGeometry(0.09, 8, 6);
    g.translate(x, y + 0.12, z);
    batch(floor, 'bulb', g);
  }
  return lamp;
}

function textPlane(text, w, h, x, y, z, rotY, floor, bg = '#d9cfb6', fg = '#231b14') {
  const tex = canvasTex(512, Math.round(512 * h / w), (c, cw, ch) => {
    c.fillStyle = bg; c.fillRect(0, 0, cw, ch);
    c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(6, 6, cw - 12, ch - 12);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    let size = ch * 0.55;
    do { c.font = `bold ${size}px sans-serif`; size -= 2; } while (c.measureText(text).width > cw - 40 && size > 10);
    c.fillText(text, cw / 2, ch / 2);
  }, false);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  groupFor(floor).add(m);
  return m;
}

/* walls running along X (at fixed z) or along Z (at fixed x), with door openings */
function wallRun(axis, fixed, from, to, y, openings, matKey, floor, t = 0.24, h = WH) {
  const seg = (a, b, yy, hh, collide) => {
    if (b - a < 0.01 || hh < 0.01) return;
    const c = (a + b) / 2, len = b - a;
    const o = { floor, collide, sight: collide };
    if (axis === 'x') addBox(c, yy, fixed, len, hh, t, matKey, o);
    else addBox(fixed, yy, c, t, hh, len, matKey, o);
  };
  let cur = from;
  [...openings].sort((a, b) => a.c - b.c).forEach((op) => {
    const a = op.c - op.w / 2, b = op.c + op.w / 2, oh = op.h ?? 2.4;
    seg(cur, a, y, h, true);
    seg(a, b, y + oh, h - oh, false);
    cur = b;
  });
  seg(cur, to, y, h, true);
}

/* ---------------- ROOM PLAN ---------------- */
const ROOM_X = { A: [-14, -8, -11], B: [-8, -2, -5], C: [2, 8, 5], D: [8, 14, 10],
                 E: [-14, -8, -11], F: [-8, -2, -5], G: [2, 8, 5], H: [8, 14, 10] };
const ROOM_PLAN = [
  // ground
  { A: ['KITCHEN', 'mess'], B: ['STORE ROOM', 'store', 'redkey'], C: ['TV ROOM', 'tv'], D: ['GUARD ROOM', 'guard'],
    E: ['LAUNDRY', 'laundry'], F: ['ROOM 001', 'bed'], G: ['ROOM 002', 'bed'], H: ['TOILET', 'bath'] },
  { A: ['ROOM 101', 'bed'], B: ['ROOM 102', 'bed'], C: ["WARDEN'S OFFICE", 'office', 'idcard'], D: ['ROOM 103', 'bed'],
    E: ['ROOM 104', 'bed'], F: ['ROOM 105', 'bed'], G: ['STUDY HALL', 'study'], H: ['BATHROOM 1', 'bath'] },
  { A: ['ROOM 201', 'bed'], B: ['ROOM 202', 'bed'], C: ['ROOM 203', 'bed'], D: ['ROOM 204', 'bed'],
    E: ['SPORTS ROOM', 'sports', 'planks'], F: ['YOUR ROOM', 'mine'], G: ['ROOM 206', 'bed'], H: ['BATHROOM 2', 'bath'] },
  { A: ['LIBRARY', 'library', 'bluekey'], B: ['ROOM 302', 'bed'], C: ['ROOM 303', 'bed'], D: ['BOX ROOM', 'box'],
    E: ['MUSIC ROOM', 'music'], F: ['ROOM 305', 'bed'], G: ['ROOM 306', 'bed'], H: ['LAB', 'lab'] },
];

const FACE_ROT = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };

/* local-space furniture builder: +z of the piece is its front */
function piece(cx, y, cz, face, floor) {
  const a = FACE_ROT[face], ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a));
  const swap = face === 'e' || face === 'w';
  const pos = (lx, lz) => ({ x: cx + lx * ca + lz * sa, z: cz - lx * sa + lz * ca });
  return {
    pos,
    box(lx, ly, lz, w, h, d, mat) {
      const p = pos(lx, lz);
      addBox(p.x, y + ly, p.z, swap ? d : w, h, swap ? w : d, mat, { floor, uv: 1.2 });
    },
    cyl(lx, ly, lz, rt, rb, h, mat) {
      const p = pos(lx, lz);
      addCyl(p.x, y + ly, p.z, rt, rb, h, mat, floor);
    },
    col(w, d, h, lx = 0, lz = 0) {
      const p = pos(lx, lz), ww = swap ? d : w, dd = swap ? w : d;
      addCollider(p.x - ww / 2, p.x + ww / 2, y, y + h, p.z - dd / 2, p.z + dd / 2, { sight: false });
    },
  };
}

/* ---------------- FURNITURE ---------------- */
function spot(room, x, y, z) { room.spots.push(new THREE.Vector3(x, y, z)); }

function fBed(room, cx, cz, face, side) {
  const y = room.floor * FH;
  const p = piece(cx, y, cz, face, room.floor);
  for (const lx of [-0.5, 0.5]) for (const lz of [-1.0, 1.0]) p.box(lx, 0, lz, 0.09, 0.42, 0.09, 'darkwood');
  p.box(0, 0.42, 0, 1.1, 0.09, 2.1, 'darkwood');
  p.box(0, 0.5, 0.01, 1.02, 0.14, 2.0, 'sheet');
  p.box(0, 0.64, -0.7, 0.7, 0.09, 0.38, 'pillow');
  p.box(0, 0.64, 0.35, 1.05, 0.035, 1.25, 'blanket');
  p.box(0, 0, -1.08, 1.12, 1.0, 0.07, 'darkwood');
  p.col(1.1, 2.1, 0.68);
  const top = p.pos(0, 0.25);
  spot(room, top.x, y + 0.68, top.z);
  const hb = hitBox(face === 'e' || face === 'w' ? 2.1 : 1.1, 0.5, face === 'e' || face === 'w' ? 1.1 : 2.1, cx, y + 0.42, cz, room.floor);
  addHideSpot({ type: 'bed', label: 'under the bed', floor: room.floor, x: cx, z: cz, y: y + 0.24,
    exit: new THREE.Vector3(cx + side * 0.95, y, cz + 0.3), look: new THREE.Vector3(cx + side * 4, y + 0.24, cz) }, hb);
}

function fWardrobe(room, cx, cz, face) {
  const y = room.floor * FH;
  const p = piece(cx, y, cz, face, room.floor);
  p.box(0, 0, 0, 1.1, 2.15, 0.62, 'darkwood');
  p.box(0, 0.08, 0.32, 0.03, 1.98, 0.02, 'black');
  p.box(-0.12, 1.05, 0.33, 0.04, 0.18, 0.03, 'yellow');
  p.box(0.12, 1.05, 0.33, 0.04, 0.18, 0.03, 'yellow');
  p.box(0, 2.15, 0, 1.18, 0.08, 0.68, 'wood');
  p.col(1.1, 0.62, 2.15);
  const front = p.pos(0, 0.95), far = p.pos(0, 4);
  const hbp = p.pos(0, 0.05);
  const hb = hitBox(face === 'e' || face === 'w' ? 0.74 : 1.14, 2.1, face === 'e' || face === 'w' ? 1.14 : 0.74, hbp.x, y + 1.05, hbp.z, room.floor);
  addHideSpot({ type: 'locker', label: 'in the cupboard', floor: room.floor, x: cx, z: cz, y: y + 1.5,
    exit: new THREE.Vector3(front.x, y, front.z), look: new THREE.Vector3(far.x, y + 1.4, far.z) }, hb);
}

function fLocker(floor, cx, cz, face) {
  const y = floor * FH;
  const p = piece(cx, y, cz, face, floor);
  p.box(0, 0, 0, 0.9, 2.05, 0.55, 'metal');
  for (let i = 0; i < 4; i++) p.box(0, 1.6 + i * 0.07, 0.285, 0.5, 0.02, 0.01, 'black');
  p.box(0.3, 1.0, 0.29, 0.05, 0.2, 0.03, 'yellow');
  p.col(0.9, 0.55, 2.05);
  const front = p.pos(0, 0.8), far = p.pos(0, 4);
  const hb = hitBox(face === 'e' || face === 'w' ? 0.66 : 0.94, 2.0, face === 'e' || face === 'w' ? 0.94 : 0.66, cx, y + 1.0, cz, floor);
  addHideSpot({ type: 'locker', label: 'in the locker', floor, x: cx, z: cz, y: y + 1.5,
    exit: new THREE.Vector3(front.x, y, front.z), look: new THREE.Vector3(far.x, y + 1.4, far.z) }, hb);
}

function addHideSpot(h, hb) {
  hideSpots.push(h);
  addInteract(hb, () => `Press <b>E</b> to hide ${h.label}`, () => enterHide(h));
}

function fTable(room, cx, cz, face, w = 1.3, d = 0.75) {
  const y = room.floor * FH;
  const p = piece(cx, y, cz, face, room.floor);
  p.box(0, 0.74, 0, w, 0.07, d, 'wood');
  for (const lx of [-w / 2 + 0.07, w / 2 - 0.07]) for (const lz of [-d / 2 + 0.07, d / 2 - 0.07]) p.box(lx, 0, lz, 0.07, 0.74, 0.07, 'darkwood');
  p.col(w, d, 0.81);
  const a = p.pos(w * 0.2, 0);
  spot(room, a.x, y + 0.81, a.z);
}

function fChair(room, cx, cz, face) {
  const p = piece(cx, room.floor * FH, cz, face, room.floor);
  p.box(0, 0.44, 0, 0.46, 0.06, 0.46, 'wood');
  for (const lx of [-0.19, 0.19]) for (const lz of [-0.19, 0.19]) p.box(lx, 0, lz, 0.05, 0.44, 0.05, 'darkwood');
  p.box(0, 0.5, -0.21, 0.46, 0.5, 0.05, 'wood');
  p.col(0.46, 0.46, 0.55);
}

function fShelf(room, cx, cz, face, books = true) {
  const y = room.floor * FH;
  const p = piece(cx, y, cz, face, room.floor);
  p.box(0, 0, -0.21, 1.7, 2.1, 0.04, 'darkwood');
  p.box(-0.84, 0, 0, 0.05, 2.1, 0.45, 'darkwood');
  p.box(0.84, 0, 0, 0.05, 2.1, 0.45, 'darkwood');
  const cols = ['red', 'blue', 'greenp', 'yellow', 'white', 'cloth'];
  for (const by of [0.08, 0.66, 1.3, 1.95]) {
    p.box(0, by, 0, 1.7, 0.05, 0.45, 'wood');
    if (by > 1.9) continue;
    let bx = -0.78;
    while (bx < 0.74) {
      const bw = rand(0.06, 0.13);
      const gap = by === 0.66 && Math.abs(bx + bw / 2) < 0.36;       // room for an item
      if (!gap && Math.random() < 0.7) {
        if (books) p.box(bx + bw / 2, by + 0.05, -0.02, bw * 0.85, rand(0.3, 0.46), 0.3, pick(cols));
        else p.box(bx + bw / 2, by + 0.05, -0.02, bw * 1.3, rand(0.14, 0.34), 0.26, pick(['crate', 'metal', 'rust', 'white']));
      }
      bx += bw + 0.01;
    }
  }
  p.col(1.7, 0.45, 2.1);
  const s = p.pos(0, 0.08);
  spot(room, s.x, y + 0.71, s.z);
}

function fCrate(room, cx, cz, s = 0.7, stack = false) {
  const y = room.floor * FH;
  addBox(cx, y, cz, s, s, s, 'crate', { floor: room.floor, uv: 0.8 });
  if (stack) addBox(cx + 0.05, y + s, cz - 0.04, s * 0.7, s * 0.7, s * 0.7, 'crate', { floor: room.floor, uv: 0.6 });
  addCollider(cx - s / 2, cx + s / 2, y, y + s * (stack ? 1.7 : 1), cz - s / 2, cz + s / 2, { sight: false });
  if (!stack) spot(room, cx, y + s, cz);
}

/* ---------------- ROOMS ---------------- */
function furnish(r) {
  const n = r.side === 'n';
  const X = (u) => r.x0 + u;                 // across the room
  const Z = (v) => (n ? -HZ + v : HZ - v);   // from back wall toward the door
  const toDoor = n ? 's' : 'n';
  const y = r.floor * FH, f = r.floor;

  switch (r.type) {
    case 'bed':
    case 'mine': {
      fBed(r, X(0.8), Z(1.5), toDoor, 1);
      fBed(r, X(5.2), Z(1.5), toDoor, -1);
      fTable(r, X(3), Z(0.62), toDoor);
      fChair(r, X(3), Z(1.35), n ? 'n' : 's');
      fWardrobe(r, X(0.48), Z(4.4), 'e');
      if (r.type === 'bed') spot(r, X(5.3), y + 0.015, Z(4.6));
      break;
    }
    case 'mess': {
      fTable(r, X(3), Z(3.6), toDoor, 3.0, 1.0);
      const p = piece(X(3), y, Z(3.6), toDoor, f);
      p.box(0, 0.42, 0.85, 2.8, 0.07, 0.3, 'wood'); p.box(0, 0.42, -0.85, 2.8, 0.07, 0.3, 'wood');
      for (const lx of [-1.2, 1.2]) { p.box(lx, 0, 0.85, 0.08, 0.42, 0.26, 'darkwood'); p.box(lx, 0, -0.85, 0.08, 0.42, 0.26, 'darkwood'); }
      addBox(X(1.3), y, Z(0.6), 2.0, 0.9, 0.8, 'metal', { floor: f, collide: true });
      for (let i = 0; i < 3; i++) addCyl(X(0.7 + i * 0.6), y + 0.9, Z(0.6), 0.18, 0.18, 0.03, 'black', f, 14);
      addCyl(X(0.7), y + 0.93, Z(0.6), 0.2, 0.17, 0.26, 'rust', f, 14);
      addBox(X(5.3), y, Z(0.65), 0.9, 1.9, 0.8, 'white', { floor: f, collide: true });
      fWardrobe(r, X(5.5), Z(4.6), 'w');
      spot(r, X(1.9), y + 0.9, Z(0.6));
      break;
    }
    case 'store': {
      fShelf(r, X(3), Z(0.4), toDoor, false);
      fShelf(r, X(0.4), Z(2.6), 'e', false);
      fShelf(r, X(5.6), Z(2.6), 'w', false);
      fCrate(r, X(0.7), Z(0.7), 0.8, true);
      fCrate(r, X(5.2), Z(0.8), 0.8);
      fCrate(r, X(3.2), Z(3.2), 0.7);
      fCrate(r, X(5.3), Z(5.2), 0.75, true);
      break;
    }
    case 'box': {
      fCrate(r, X(1.0), Z(1.0), 1.0, true);
      fCrate(r, X(2.4), Z(0.8), 0.8);
      fCrate(r, X(5.0), Z(1.1), 0.9, true);
      fCrate(r, X(4.8), Z(3.4), 0.7);
      fCrate(r, X(1.2), Z(3.0), 0.75);
      fWardrobe(r, X(0.48), Z(5.2), 'e');
      fShelf(r, X(5.6), Z(5.4), 'w', false);
      break;
    }
    case 'tv': {
      const p = piece(X(3), y, Z(4.2), n ? 'n' : 's', f);   // sofa faces the back wall
      p.box(0, 0, 0, 2.4, 0.45, 0.9, 'cloth'); p.box(0, 0.45, -0.34, 2.4, 0.55, 0.22, 'cloth');
      p.box(-1.12, 0.45, 0.05, 0.2, 0.25, 0.8, 'cloth'); p.box(1.12, 0.45, 0.05, 0.2, 0.25, 0.8, 'cloth');
      p.col(2.4, 0.9, 0.7);
      spot(r, X(3.5), y + 0.45, Z(4.15));
      fTable(r, X(3), Z(0.6), toDoor, 1.8, 0.6);
      addBox(X(2.8), y + 0.81, Z(0.45), 1.2, 0.72, 0.12, 'black', { floor: f });
      addBox(X(2.8), y + 0.85, Z(0.45) + (n ? 0.065 : -0.065), 1.08, 0.62, 0.015, 'screen', { floor: f, uv: 1.1 });
      addLamp(X(2.8), y + 1.3, Z(1.0), f, { color: 0x7f9bff, power: 3, flicker: true, noBulb: true });
      fWardrobe(r, X(5.5), Z(2.2), 'w');
      break;
    }
    case 'guard': {
      fTable(r, X(3), Z(1.6), toDoor, 1.6, 0.8);
      fChair(r, X(3), Z(0.8), toDoor);
      fBed(r, X(5.2), Z(1.5), toDoor, -1);
      fWardrobe(r, X(0.48), Z(1.6), 'e');
      fWardrobe(r, X(0.48), Z(3.2), 'e');
      spot(r, X(5.4), y + 0.015, Z(5.0));
      break;
    }
    case 'laundry': {
      for (let i = 0; i < 4; i++) {
        const wx = X(0.75 + i * 1.0);
        addBox(wx, y, Z(0.6), 0.85, 0.95, 0.75, 'white', { floor: f, collide: true });
        const g = new THREE.TorusGeometry(0.22, 0.04, 8, 20);
        g.translate(wx, y + 0.5, Z(0.6) + (n ? 0.39 : -0.39));
        batch(f, 'metal', g);
      }
      spot(r, X(1.75), y + 0.95, Z(0.65));
      fTable(r, X(3), Z(3.4), toDoor, 2.0, 0.8);
      fCrate(r, X(5.3), Z(1.3), 0.7);
      fWardrobe(r, X(0.48), Z(4.4), 'e');
      break;
    }
    case 'bath': {
      for (let i = 0; i < 3; i++) {
        const vz = Z(1.2 + i * 1.3);
        addBox(X(0.35), y + 0.75, vz, 0.45, 0.16, 0.6, 'white', { floor: f });
        addCyl(X(0.3), y, vz, 0.07, 0.1, 0.75, 'white', f);
        addBox(X(0.14), y + 1.25, vz, 0.03, 0.8, 0.55, 'glass', { floor: f });
        addCollider(X(0.12), X(0.58), y, y + 0.95, vz - 0.3, vz + 0.3, { sight: false });
      }
      addBox(X(4.6), y, Z(0.7), 2.2, 0.55, 0.95, 'white', { floor: f, collide: true });
      addBox(X(4.6), y + 0.551, Z(0.7), 1.9, 0.005, 0.7, 'glass', { floor: f });
      spot(r, X(3.9), y + 0.556, Z(0.95));
      for (const v of [2.3, 3.6]) {
        addBox(X(4.95), y + 0.15, Z(v), 1.8, 1.9, 0.07, 'greenp', { floor: f, collide: true });
      }
      addBox(X(5.5), y, Z(2.95), 0.4, 0.45, 0.5, 'white', { floor: f, collide: true });
      fWardrobe(r, X(5.5), Z(5.0), 'w');
      spot(r, X(0.4), y + 0.91, Z(2.5));
      break;
    }
    case 'office': {
      fTable(r, X(2.6), Z(2.4), toDoor, 2.0, 0.9);
      fChair(r, X(2.6), Z(1.45), toDoor);
      fShelf(r, X(2.2), Z(0.4), toDoor);
      fShelf(r, X(0.4), Z(3.4), 'e');
      fWardrobe(r, X(5.5), Z(3.6), 'w');
      buildSafe(r, X(4.9), Z(0.6), toDoor);
      break;
    }
    case 'study': {
      for (const u of [1.4, 4.6]) for (const v of [1.6, 3.9]) {
        fTable(r, X(u), Z(v), toDoor, 1.3, 0.7);
        fChair(r, X(u), Z(v + 0.75), n ? 'n' : 's');
      }
      addBox(X(3), y + 1.0, Z(0.14), 2.6, 1.3, 0.05, 'black', { floor: f });
      textPlane('EXAM TOMORROW. GOOD LUCK.', 2.3, 0.4, X(3), y + 1.8, Z(0.18), n ? 0 : Math.PI, f, '#0c0c10', '#e8e8e8');
      fWardrobe(r, X(5.5), Z(5.4), 'w');
      break;
    }
    case 'sports': {
      fShelf(r, X(3), Z(0.4), toDoor, false);
      addBox(X(1.2), y, Z(2.6), 1.8, 0.14, 1.0, 'blue', { floor: f });
      addBox(X(1.2), y + 0.14, Z(2.6), 1.8, 0.14, 1.0, 'red', { floor: f });
      spot(r, X(1.2), y + 0.28, Z(2.6));
      for (let i = 0; i < 4; i++) {
        const g = new THREE.SphereGeometry(0.17, 12, 8);
        g.translate(X(rand(4.2, 5.4)), y + 0.17, Z(rand(1.0, 3.0)));
        batch(f, pick(['yellow', 'white', 'rust']), g);
      }
      fTable(r, X(4.8), Z(4.2), toDoor, 1.2, 0.7);
      fWardrobe(r, X(0.48), Z(5.0), 'e');
      break;
    }
    case 'library': {
      fShelf(r, X(1.2), Z(0.4), toDoor);
      fShelf(r, X(4.8), Z(0.4), toDoor);
      fShelf(r, X(1.3), Z(2.4), toDoor);
      fShelf(r, X(4.7), Z(2.4), toDoor);
      fShelf(r, X(0.4), Z(4.6), 'e');
      fTable(r, X(3.6), Z(4.4), toDoor, 1.6, 0.9);
      fChair(r, X(3.6), Z(5.3), n ? 'n' : 's');
      break;
    }
    case 'music': {
      for (const [u, v, rr, h] of [[2.6, 1.3, 0.34, 0.55], [3.3, 1.2, 0.2, 0.85], [1.9, 1.1, 0.22, 0.75]]) {
        addCyl(X(u), y, Z(v), rr, rr, h, 'red', f, 18);
        addCyl(X(u), y + h, Z(v), rr * 1.03, rr * 1.03, 0.04, 'white', f, 18);
        addCollider(X(u) - rr, X(u) + rr, y, y + h, Z(v) - rr, Z(v) + rr, { sight: false });
      }
      addCyl(X(1.4), y, Z(1.7), 0.02, 0.02, 1.1, 'metal', f);
      addCyl(X(1.4), y + 1.1, Z(1.7), 0.3, 0.3, 0.015, 'yellow', f, 20);
      addBox(X(5.3), y, Z(0.7), 0.8, 1.2, 0.6, 'black', { floor: f, collide: true });
      spot(r, X(5.3), y + 1.2, Z(0.7));
      fTable(r, X(1.2), Z(4.0), toDoor, 1.4, 0.7);
      fWardrobe(r, X(5.5), Z(4.0), 'w');
      break;
    }
    case 'lab': {
      fTable(r, X(2.0), Z(1.6), toDoor, 2.2, 0.9);
      fTable(r, X(2.0), Z(4.0), toDoor, 2.2, 0.9);
      const liquids = ['greenp', 'red', 'blue', 'yellow'];
      for (let i = 0; i < 6; i++) {
        const u = 1.1 + (i % 3) * 0.3, v = i < 3 ? 1.6 : 4.0;
        addCyl(X(u), y + 0.81, Z(v), 0.035, 0.09, 0.18, liquids[i % 4], f);
        addCyl(X(u), y + 0.99, Z(v), 0.03, 0.03, 0.09, 'glass', f);
      }
      fShelf(r, X(5.6), Z(2.0), 'w', false);
      fWardrobe(r, X(5.5), Z(4.8), 'w');
      break;
    }
    default: break;
  }
  addLamp(X(3), y + 3.05, Z(4.2), f, { power: r.type === 'mine' ? 7 : 4.2, flicker: Math.random() < 0.25, color: pick([0xffcf8a, 0xffe0b0, 0xa8c4ff]) });
}

/* ---------------- HOSTEL DECOR ---------------- */
const fans = [];
const POSTERS = [];

function paperTex(w, h, draw) { return canvasTex(w, h, draw, false); }
function planeOn(tex, w, h, x, y, z, rotY, floor, glow = 0.3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow }));
  m.position.set(x, y, z); m.rotation.y = rotY;
  groupFor(floor).add(m);
  return m;
}

function posterTex(kind) {
  return paperTex(256, 384, (c, w, h) => {
    const sky = (a, b) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h); };
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (kind === 0) {                 // cricket
      sky('#1c4a8c', '#2e7d32'); c.fillStyle = '#e8dfc0'; for (let i = 0; i < 3; i++) c.fillRect(96 + i * 30, 170, 8, 120);
      c.fillRect(92, 165, 70, 6); c.fillStyle = '#c62828'; c.beginPath(); c.arc(190, 120, 18, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 34px sans-serif'; c.fillText('CRICKET', w / 2, 50); c.fillText('FEVER', w / 2, 88);
      c.font = 'bold 18px sans-serif'; c.fillText('HOSTEL CUP', w / 2, 340);
    } else if (kind === 1) {          // periodic table
      c.fillStyle = '#f3efe0'; c.fillRect(0, 0, w, h);
      const pal = ['#e57373', '#ffb74d', '#fff176', '#81c784', '#64b5f6', '#ba68c8'];
      for (let r = 0; r < 7; r++) for (let q = 0; q < 12; q++) { if (r < 3 && q > 1 && q < 10) continue; c.fillStyle = pal[(r + q * 2) % 6]; c.fillRect(14 + q * 19, 80 + r * 30, 17, 26); }
      c.fillStyle = '#222'; c.font = 'bold 26px sans-serif'; c.fillText('ELEMENTS', w / 2, 40); c.font = '15px sans-serif'; c.fillText('(nobody understands)', w / 2, 300);
    } else if (kind === 2) {          // timetable
      c.fillStyle = '#fbf6e2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#444'; c.lineWidth = 2;
      for (let r = 0; r <= 8; r++) { c.beginPath(); c.moveTo(14, 70 + r * 36); c.lineTo(242, 70 + r * 36); c.stroke(); }
      for (let q = 0; q <= 5; q++) { c.beginPath(); c.moveTo(14 + q * 45.6, 70); c.lineTo(14 + q * 45.6, 358); c.stroke(); }
      c.fillStyle = 'rgba(200,60,60,0.5)'; for (let i = 0; i < 9; i++) c.fillRect(16 + rand(0, 4) * 45.6, 72 + rand(1, 7) * 36, 42, 32);
      c.fillStyle = '#222'; c.font = 'bold 28px sans-serif'; c.fillText('TIME TABLE', w / 2, 36);
    } else if (kind === 3) {          // motivation
      sky('#ff9a3c', '#3a1c5a'); c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(128, 210, 52, 0, 7); c.fill();
      c.fillStyle = '#1a1030'; c.fillRect(0, 262, w, 122);
      c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.fillText('WAKE UP!', w / 2, 48); c.font = 'bold 15px sans-serif';
      c.fillText('ATTENDANCE 75%', w / 2, 316); c.fillText('is not a suggestion', w / 2, 340);
    } else if (kind === 4) {          // mess menu
      c.fillStyle = '#fdf1c7'; c.fillRect(0, 0, w, h); c.fillStyle = '#b3261e'; c.fillRect(0, 0, w, 62);
      c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.fillText('MESS MENU', w / 2, 32);
      c.fillStyle = '#222'; c.font = 'bold 17px sans-serif'; c.textAlign = 'left';
      ['MON  dal + sadness', 'TUE  rice + dal', 'WED  dal + rice', 'THU  mystery curry', 'FRI  rice + rice', 'SAT  dal (fancy)', 'SUN  BIRYANI*'].forEach((t, i) => c.fillText(t, 18, 96 + i * 36));
      c.font = '12px sans-serif'; c.fillText('*rice. with hope.', 18, 372);
    } else {                          // lofi moon + cat
      sky('#0d1b3d', '#31205a'); c.fillStyle = '#f4efd0'; c.beginPath(); c.arc(150, 120, 46, 0, 7); c.fill();
      c.fillStyle = '#0d1b3d'; c.beginPath(); c.arc(168, 108, 42, 0, 7); c.fill();
      c.fillStyle = '#05060f'; c.fillRect(70, 280, 120, 90); c.beginPath(); c.arc(130, 268, 34, 0, 7); c.fill();
      c.beginPath(); c.moveTo(100, 246); c.lineTo(106, 214); c.lineTo(122, 240); c.fill(); c.beginPath(); c.moveTo(160, 246); c.lineTo(154, 214); c.lineTo(138, 240); c.fill();
      c.fillStyle = '#ffe14d'; c.fillRect(114, 262, 8, 8); c.fillRect(138, 262, 8, 8);
      c.fillStyle = '#fff'; c.font = 'bold 26px sans-serif'; c.textAlign = 'center'; c.fillText('LOFI NIGHTS', w / 2, 40);
    }
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 6; c.strokeRect(0, 0, w, h);
  });
}
function addPoster(x, y, z, rotY, floor, kind) {
  POSTERS[kind] = POSTERS[kind] || posterTex(kind);
  planeOn(POSTERS[kind], 0.62, 0.93, x, y, z, rotY, floor, 0.22);
}

const BOARD_TITLES = ['MESS TIMINGS', 'LIGHTS OUT 10:30', 'WARDEN NOTICE', 'LOST: 1 SOCK', 'NO LOUD MUSIC', 'EXAM TIME TABLE', 'FEES DUE ON 5TH', 'WIFI DOWN AGAIN', 'ROOM INSPECTION', 'HOSTEL RULES'];
function noticeBoard(x, y, z, rotY, floor) {
  const tex = paperTex(512, 384, (c, w, h) => {
    c.fillStyle = '#5a3a1f'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#a67c4a'; c.fillRect(14, 14, w - 28, h - 28);
    for (let i = 0; i < 2600; i++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(60,35,15,0.3)' : 'rgba(255,220,160,0.25)'; c.fillRect(rjit(14, w - 14), rjit(14, h - 14), 2, 2); }
    const titles = BOARD_TITLES.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < 7; i++) {
      const pw = rjit(96, 128), ph = rjit(84, 112), px = 26 + (i % 4) * 118 + rjit(-6, 6), py = 28 + Math.floor(i / 4) * 170 + rjit(-8, 8);
      c.save(); c.translate(px + pw / 2, py + ph / 2); c.rotate(rjit(-0.07, 0.07));
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-pw / 2 + 3, -ph / 2 + 3, pw, ph);
      c.fillStyle = pick(['#f2eedd', '#f8f3c2', '#dff0f7', '#f7dcdc', '#e4f2d8']); c.fillRect(-pw / 2, -ph / 2, pw, ph);
      c.fillStyle = '#b3261e'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText(titles[i], 0, -ph / 2 + 16);
      c.fillStyle = 'rgba(30,30,40,0.6)'; for (let l = 0; l < 6; l++) c.fillRect(-pw / 2 + 8, -ph / 2 + 28 + l * 9, rjit(pw * 0.4, pw - 20), 3);
      c.fillStyle = '#d32f2f'; c.beginPath(); c.arc(0, -ph / 2 + 4, 5, 0, 7); c.fill();
      c.restore();
    }
  });
  planeOn(tex, 1.45, 1.09, x, y, z, rotY, floor, 0.3);
}

function fireExtinguisher(x, y, z, rotY, floor) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; groupFor(floor).add(g);
  boxMesh(0.3, 0.42, 0.03, MATS.white, 0, 1.45, -0.02, g);
  cylMesh(0.085, 0.085, 0.46, MATS.red, 0, 1.0, 0.05, g, 14);
  cylMesh(0.05, 0.085, 0.08, MATS.red, 0, 1.27, 0.05, g, 14);
  cylMesh(0.025, 0.025, 0.07, MATS.black, 0, 1.33, 0.05, g, 8);
  boxMesh(0.1, 0.03, 0.03, MATS.black, 0.05, 1.33, 0.05, g);
  boxMesh(0.16, 0.05, 0.03, MATS.iron, 0, 1.15, 0.02, g);
  const tex = paperTex(128, 64, (c, w, h) => { c.fillStyle = '#b3261e'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FIRE', w / 2, h / 2 + 2); });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), std({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
  s.position.set(0, 1.78, -0.003); g.add(s);
}

function ceilingFan(x, ceilY, z, floor, speed) {
  const g = new THREE.Group(); g.position.set(x, ceilY, z); groupFor(floor).add(g);
  cylMesh(0.014, 0.014, 0.32, MATS.iron, 0, -0.16, 0, g, 6);
  cylMesh(0.1, 0.1, 0.09, MATS.iron, 0, -0.35, 0, g, 12);
  const blades = new THREE.Group(); blades.position.y = -0.38; g.add(blades);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094, arm = new THREE.Group(); arm.rotation.y = a; blades.add(arm);
    boxMesh(0.62, 0.012, 0.12, MATS.white, 0.42, 0, 0, arm);
    boxMesh(0.12, 0.02, 0.05, MATS.iron, 0.1, 0, 0, arm);
  }
  fans.push({ blades, speed, wob: Math.random() * 6 });
}

function decorRoom(r) {
  const y = r.floor * FH, n = r.side === 'n';
  const Z = (v) => (n ? -HZ + v : HZ - v);
  const cx = (r.x0 + r.x1) / 2;
  ceilingFan(cx, y + WH, Z(3.2), r.floor, Math.random() < 0.45 ? 0 : rjit(1.5, 4.5));
  if (r.type === 'bed' || r.type === 'mine') {
    const wx0 = r.x0 + (r.x0 <= -HX ? 0.2 : 0.14), wx1 = r.x1 - (r.x1 >= HX ? 0.2 : 0.14);
    const kinds = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
    addPoster(wx0, y + 1.75, Z(3.2), Math.PI / 2, r.floor, kinds[0]);
    addPoster(wx1, y + 1.75, Z(3.2), -Math.PI / 2, r.floor, kinds[1]);
  }
}

function decorCorridor(k) {
  const y = k * FH;
  noticeBoard(-8, y + 1.75, -1.86, 0, k);
  noticeBoard(8, y + 1.75, 1.86, Math.PI, k);
  fireExtinguisher(-2.6, y, -1.88, 0, k);
  fireExtinguisher(2.6, y, 1.88, Math.PI, k);
  for (const x of [-6, 0, 6]) ceilingFan(x, y + WH, 0, k, Math.random() < 0.5 ? 0 : rjit(1.5, 4));
}

/* ---------------- DOORS ---------------- */
const LOCK_INFO = {
  redkey: { name: 'RED KEY', color: 0xe23b3b },
  bluekey: { name: 'BLUE KEY', color: 0x3b6fe2 },
  idcard: { name: 'ID CARD', color: 0xe8d44d },
  mainkey: { name: 'MAIN DOOR KEY', color: 0xffb627 },
};

function makeDoor(o) {
  const pivot = new THREE.Group();
  pivot.position.set(o.x - o.w / 2, o.y, o.z);
  groupFor(o.floor).add(pivot);
  const panel = boxMesh(o.w - 0.02, o.h - 0.02, 0.09, MATS.door, o.w / 2, o.h / 2, 0, pivot);
  for (const s of [-1, 1]) {
    ballMesh(0.05, MATS.yellow, o.w - 0.16, 1.05, s * 0.09, pivot);
    boxMesh(o.w - 0.4, 0.75, 0.02, MATS.darkwood, o.w / 2, 1.75, s * 0.05, pivot);
    boxMesh(o.w - 0.4, 0.75, 0.02, MATS.darkwood, o.w / 2, 0.55, s * 0.05, pivot);
  }
  const door = { ...o, pivot, amt: 0, open: false, lockMeshes: [], planksGroup: null };
  if (o.lock) {
    const m = glowMat(LOCK_INFO[o.lock].color, 0.7);
    for (const s of [-1, 1]) door.lockMeshes.push(boxMesh(0.14, 0.18, 0.04, m, o.w - 0.16, 1.28, s * 0.07, pivot));
  }
  if (o.planks) {
    const g = new THREE.Group();
    g.position.set(o.x, o.y, o.z + o.plankSide * 0.19);
    [[0.6, 0.12], [1.25, -0.16], [1.85, 0.09]].forEach(([h, tilt]) => {
      const b = boxMesh(o.w + 0.45, 0.2, 0.06, MATS.plank, 0, h, 0, g);
      b.rotation.z = tilt * (1.4 / o.w);
      for (const sx of [-1, 1]) ballMesh(0.028, MATS.iron, sx * (o.w / 2 + 0.1), h + sx * Math.tan(b.rotation.z) * (o.w / 2 + 0.1), o.plankSide * 0.045, g, 8);
    });
    groupFor(o.floor).add(g);
    door.planksGroup = g;
  }
  door.col = addCollider(o.x - o.w / 2, o.x + o.w / 2, o.y, o.y + o.h, o.z - 0.1, o.z + 0.1, { door, sight: true });
  doors.push(door);
  addInteract(panel, () => doorPrompt(door), () => useDoor(door), { ignore: door.col });
  if (door.planksGroup) {
    const hb = hitBox(o.w, 2.1, 0.14, o.x, o.y + 1.2, o.z + o.plankSide * 0.22, o.floor);
    addInteract(hb, () => (door.planks ? doorPrompt(door) : null), () => useDoor(door), { pri: 1, ignore: door.col });
  }
  return door;
}

/* ---------------- HOUSE ---------------- */
function buildHouse() {
  rooms = [];
  for (let k = 0; k < NF; k++) {
    const y = k * FH, wall = 'wall' + k;

    // floor and ceiling (upper floors have the stairwell opening)
    const regions = k === 0 ? [[-HX, HX, -HZ, HZ]]
      : [[-HX, HX, ST.zf, HZ], [-HX, ST.x0, -HZ, ST.zf], [ST.x1, HX, -HZ, ST.zf]];
    for (const [x0, x1, z0, z1] of regions) {
      addPlane((x0 + x1) / 2, y + 0.012, (z0 + z1) / 2, x1 - x0, z1 - z0, 'tile', k);
      if (k > 0) addPlane((x0 + x1) / 2, y - SLAB, (z0 + z1) / 2, x1 - x0, z1 - z0, 'ceil', k - 1, false);
    }
    if (k > 0) addBox(0, y - SLAB, ST.zf + 0.06, 4, SLAB, 0.12, 'stair', { floor: k });
    if (k > 0) {
      // the stairwell opening leaves a 20 cm slit in the walls at every floor level: fill it with wall
      const wm = 'stair';
      addBox(0, y - SLAB, -HZ + 0.08, 4.24, SLAB, 0.16, wm, { floor: k - 1 });
      for (const sx of [-2, 2]) addBox(sx, y - SLAB, (-HZ + ST.zf) / 2, 0.24, SLAB, ST.zf + HZ, wm, { floor: k - 1 });
    }

    // exterior walls: plaster inside, brick outside
    const front = k === 0 ? [{ c: 0, w: 2.2, h: 2.5 }] : [];
    wallRun('x', -HZ + 0.08, -HX, HX, y, [], wall, k, 0.16);
    wallRun('x', HZ - 0.08, -HX, HX, y, front, wall, k, 0.16);
    wallRun('z', -HX + 0.08, -HZ, HZ, y, [], wall, k, 0.16);
    wallRun('z', HX - 0.08, -HZ, HZ, y, [], wall, k, 0.16);
    wallRun('x', -HZ - 0.08, -HX - 0.16, HX + 0.16, y, [], 'ext', -1, 0.16, FH);
    wallRun('x', HZ + 0.08, -HX - 0.16, HX + 0.16, y, front, 'ext', -1, 0.16, FH);
    wallRun('z', -HX - 0.08, -HZ, HZ, y, [], 'ext', -1, 0.16, FH);
    wallRun('z', HX + 0.08, -HZ, HZ, y, [], 'ext', -1, 0.16, FH);

    // corridor walls with room doors
    const nOps = ['A', 'B', 'C', 'D'].map((id) => ({ c: ROOM_X[id][2], w: 1.4 }));
    nOps.push({ c: 0, w: 4, h: WH });
    const sOps = ['E', 'F', 'G', 'H'].map((id) => ({ c: ROOM_X[id][2], w: 1.4 }));
    sOps.push({ c: 0, w: 3.76, h: WH });
    wallRun('x', -2, -HX, HX, y, nOps, wall, k);
    wallRun('x', 2, -HX, HX, y, sOps, wall, k);
    for (const x of [-8, -2, 2, 8]) {
      wallRun('z', x, -HZ, -2, y, [], wall, k);
      wallRun('z', x, 2, HZ, y, [], wall, k);
    }

    // windows
    for (const x of [-11, -5, 5, 11]) for (const s of [-1, 1]) {
      for (const off of [-0.17, 0.17]) {
        const z = s * HZ + off;
        addBox(x, y + 1.35, z, 1.3, 1.0, 0.02, 'glass', { floor: Math.abs(z) > HZ ? -1 : k });
        const fl = Math.abs(z) > HZ ? -1 : k;
        addBox(x, y + 1.35, z, 0.05, 1.0, 0.04, 'darkwood', { floor: fl });
        addBox(x, y + 1.83, z, 1.3, 0.05, 0.04, 'darkwood', { floor: fl });
        addBox(x, y + 1.3, z, 1.45, 0.06, 0.07, 'darkwood', { floor: fl });
      }
    }

    // rooms
    for (const id of Object.keys(ROOM_PLAN[k])) {
      const [name, type, lock] = ROOM_PLAN[k][id];
      const [x0, x1, doorX] = ROOM_X[id];
      const side = 'ABCD'.includes(id) ? 'n' : 's';
      const room = { id: k + id, name, type, floor: k, x0, x1, side, doorX, spots: [] };
      rooms.push(room);
      furnish(room);
      decorRoom(room);
      const dz = side === 'n' ? -2 : 2;
      const planks = lock === 'planks';
      room.door = makeDoor({ x: doorX, z: dz, y, floor: k, w: 1.4, h: 2.4, swing: side === 'n' ? 1 : -1,
        lock: planks ? null : lock || null, planks, plankSide: side === 'n' ? 1 : -1, name });
      textPlane(name, 1.2, 0.3, doorX, y + 2.75, dz + (side === 'n' ? 0.13 : -0.13), side === 'n' ? 0 : Math.PI, k);
    }

    // corridor dressing
    decorCorridor(k);
    fLocker(k, -8, 1.6, 'n');
    fLocker(k, 7.95, -1.6, 's');
    fLocker(k, -13.45, -1.3, 'e');
    for (const x of [-10, -2.5, 6]) addLamp(x, y + 3.1, 0, k, { power: 5.5, flicker: x === 6 && k % 2 === 1 });
    textPlane(floorName(k), 1.8, 0.4, -HX + 0.19, y + 2.4, 0.4, Math.PI / 2, k, '#1c1a24', '#ffd166');

    // middle lounge (entrance hall on the ground floor)
    if (k > 0) {
      const lounge = { floor: k, spots: [] };
      fWardrobe(lounge, -1.55, 7.4, 'e');
      addBox(0.9, y, 9.45, 1.7, 0.45, 0.55, 'wood', { floor: k, collide: true });
      addCyl(1.6, y, 4.0, 0.22, 0.16, 0.4, 'rust', k);
      addCyl(1.6, y + 0.4, 4.0, 0.02, 0.28, 0.5, 'leaves', k);
      addCollider(1.35, 1.85, y, y + 0.9, 3.75, 4.25, { sight: false });
    }
    addLamp(0, y + 3.1, 6, k, { power: 4.5 });
  }

  // ceiling of the top floor and the roof
  addPlane(0, NF * FH - SLAB, 0, 2 * HX, 2 * HZ, 'ceil', NF - 1, false);
  addBox(0, NF * FH - SLAB + 0.02, 0, 2 * HX + 0.9, 0.24, 2 * HZ + 0.9, 'roof', { floor: -1 });
  for (const s of [-1, 1]) {
    addBox(0, NF * FH + 0.06, s * (HZ + 0.3), 2 * HX + 0.9, 0.6, 0.2, 'ext', { floor: -1 });
    addBox(s * (HX + 0.3), NF * FH + 0.06, 0, 0.2, 0.6, 2 * HZ + 0.9, 'ext', { floor: -1 });
  }

  buildStairs();
  buildElevator();
  buildEntrance();
}

function buildStairs() {
  const steps = 10, run = (ST.zf - ST.zl) / steps, rise = HALF / steps;
  for (let k = 0; k < NF - 1; k++) {
    const y = k * FH;
    for (let i = 0; i < steps; i++) {
      // flight A (left): climbs from the front to the landing
      const topA = y + (i + 1) * rise, zA = ST.zf - (i + 0.5) * run;
      addBox(-1.02, topA - 0.24, zA, 1.88, 0.24, run + 0.01, 'stair', { floor: k, uv: 1 });
      addBox(-1.02, topA - 0.025, zA + run / 2 - 0.025, 1.88, 0.03, 0.05, 'nosing', { floor: k });
      // flight B (right): climbs from the landing back to the front, one floor up
      const topB = y + HALF + (i + 1) * rise, zB = ST.zl + (i + 0.5) * run;
      addBox(1.02, topB - 0.24, zB, 1.88, 0.24, run + 0.01, 'stair', { floor: k, uv: 1 });
      addBox(1.02, topB - 0.025, zB - run / 2 + 0.025, 1.88, 0.03, 0.05, 'nosing', { floor: k });
    }
    addBox(0, y + HALF - SLAB, (ST.zb + ST.zl) / 2 + 0.05, 3.76, SLAB, ST.zl - ST.zb - 0.1, 'stair', { floor: k });
    addLamp(0, y + HALF + 2.3, -9.3, k, { power: 5, flicker: k === 1 });
  }
  // centre wall between the two flights
  for (let k = 0; k < NF; k++) {
    addBox(0, k * FH, (ST.zl + ST.zf) / 2, 0.16, k === NF - 1 ? WH : FH, ST.zf - ST.zl, 'wall' + k, { floor: k, collide: true, sight: true });
    addLamp(0, k * FH + 3.05, -3.2, k, { power: 4 });
  }
  // closed cupboard under the stairs on the ground floor
  addBox(1, 0, ST.zf - 0.07, 1.86, 2.6, 0.12, 'darkwood', { floor: 0, collide: true, sight: true });
  textPlane('NO ENTRY', 0.9, 0.24, 1, 1.7, ST.zf, 0, 0, '#3a1212', '#ffd9d9');
  // safety rail on the top floor (no stairs going further up)
  const ty = (NF - 1) * FH;
  for (let i = 0; i <= 5; i++) addBox(-1.88 + i * 0.36, ty, ST.zf, 0.06, 1.05, 0.06, 'iron', { floor: NF - 1 });
  addBox(-1, ty + 1.02, ST.zf, 1.92, 0.08, 0.1, 'darkwood', { floor: NF - 1 });
  addCollider(-2, 0, ty, ty + 1.1, ST.zf - 0.08, ST.zf + 0.08, { sight: false });
}

/* ---------------- ELEVATOR ---------------- */
let elev = null;

function buildElevator() {
  const tex = canvasTex(128, 64, () => {}, false);
  elev = { floor: 0, target: 0, state: 'idle', t: 0, amt: [0, 0, 0, 0], want: false, idleT: 0, doors: [], tex, lamp: null, cabin: new THREE.Group() };
  const indMat = new THREE.MeshBasicMaterial({ map: tex });

  for (let k = 0; k < NF; k++) {
    const y = k * FH, wall = 'wall' + k;
    wallRun('z', EL.x, -2, 2, y, [{ c: 0, w: 1.8, h: 2.5 }], wall, k, 0.16);
    wallRun('x', -EL.hz, EL.x, HX, y, [], wall, k, 0.12);
    wallRun('x', EL.hz, EL.x, HX, y, [], wall, k, 0.12);
    addBox(EL.x - 0.1, y, -0.94, 0.05, 2.56, 0.1, 'iron', { floor: k });
    addBox(EL.x - 0.1, y, 0.94, 0.05, 2.56, 0.1, 'iron', { floor: k });
    addBox(EL.x - 0.1, y + 2.5, 0, 0.05, 0.1, 1.98, 'iron', { floor: k });

    const left = boxMesh(0.06, 2.5, 0.92, MATS.metal, EL.x, y + 1.25, -0.45, floorGroups[k]);
    const right = boxMesh(0.06, 2.5, 0.92, MATS.metal, EL.x, y + 1.25, 0.45, floorGroups[k]);
    boxMesh(0.07, 2.5, 0.015, MATS.black, 0, 0, 0.455, left);
    boxMesh(0.07, 2.5, 0.015, MATS.black, 0, 0, -0.455, right);
    elev.doors.push({ left, right });
    addCollider(EL.x - 0.08, EL.x + 0.08, y, y + 2.5, -0.9, 0.9, { lift: k, sight: true });

    const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.32), indMat);
    ind.position.set(EL.x - 0.09, y + 2.85, 0); ind.rotation.y = -Math.PI / 2;
    floorGroups[k].add(ind);

    addBox(EL.x - 0.11, y + 1.05, 1.3, 0.06, 0.42, 0.26, 'iron', { floor: k });
    const btn = ballMesh(0.055, glowMat(0xff8c2a, 1.6), EL.x - 0.15, y + 1.25, 1.3, floorGroups[k]);
    const hb = hitBox(0.24, 0.55, 0.45, EL.x - 0.16, y + 1.25, 1.3, k);
    hb.userData.btn = btn;
    addInteract(hb, () => (S.flags.fuse ? 'Press <b>E</b> to call the elevator' : 'Elevator has <b>NO POWER</b> — the fuse is missing'),
      () => callElevator(k), { pri: 1 });
  }

  // the cabin (moves between floors)
  const c = elev.cabin;
  const cw = HX - EL.x - 0.3;
  boxMesh(cw, 0.03, 2.7, MATS.iron, EL.cx, 0.02, 0, c);
  boxMesh(0.05, 2.7, 2.7, MATS.metal, HX - 0.2, 1.35, 0, c);
  boxMesh(cw, 2.7, 0.05, MATS.metal, EL.cx, 1.35, -1.38, c);
  boxMesh(cw, 2.7, 0.05, MATS.metal, EL.cx, 1.35, 1.38, c);
  boxMesh(cw, 0.05, 2.7, MATS.iron, EL.cx, 2.7, 0, c);
  boxMesh(0.9, 0.03, 0.9, MATS.bulb, EL.cx, 2.66, 0, c);
  boxMesh(0.04, 0.05, 2.5, MATS.yellow, HX - 0.25, 1.0, 0, c);
  boxMesh(0.56, 0.9, 0.04, MATS.black, 12.2, 1.35, 1.34, c);
  ['3', '2', '1', 'G'].forEach((label, i) => {
    const bt = canvasTex(64, 64, (x) => {
      x.fillStyle = '#ffd166'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill();
      x.fillStyle = '#111'; x.font = 'bold 38px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(label, 32, 34);
    }, false);
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), new THREE.MeshBasicMaterial({ map: bt, transparent: true }));
    b.position.set(12.2, 1.67 - i * 0.21, 1.31); b.rotation.y = Math.PI;
    c.add(b);
  });
  extGroup.add(c);
  const hb = boxMesh(0.66, 1.0, 0.12, MATS.black, 12.2, 1.35, 1.28, c);
  hb.visible = false;
  addInteract(hb, () => (inCabin() ? 'Press <b>E</b> to choose a floor' : null), () => openElevatorPanel(), { pri: 1 });
  elev.lamp = addLamp(EL.cx, 2.4, 0, -1, { power: 4, dist: 5, noBulb: true });
  drawIndicator();
}

function drawIndicator(txt) {
  const c = elev.tex.image.getContext('2d');
  c.fillStyle = '#05070c'; c.fillRect(0, 0, 128, 64);
  c.fillStyle = '#ff9a3c'; c.font = 'bold 44px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(txt || (S.flags.fuse ? (elev.floor === 0 ? 'G' : String(elev.floor)) : '--'), 64, 34);
  elev.tex.needsUpdate = true;
}

function inCabin() {
  return camera.position.x > EL.x + 0.12 && Math.abs(camera.position.z) < EL.hz && floorOfFeet(S.feet) === elev.floor && !S.hiding;
}
function inLiftDoorway(k) {
  return Math.abs(camera.position.x - EL.x) < 0.45 && Math.abs(camera.position.z) < 1.2 && floorOfFeet(S.feet) === k;
}

function callElevator(k) {
  if (!S.flags.fuse) { sfx.locked(); toast('⚡ No power! Find the FUSE and fix the fuse box near the front door.'); return; }
  sfx.beep(700);
  goElevator(k);
}

function goElevator(k) {
  if (elev.state !== 'idle') { toast('The elevator is busy...'); return; }
  elev.target = k;
  if (k === elev.floor) { elev.want = true; elev.idleT = 0; sfx.ding(); return; }
  elev.want = false;
  elev.state = 'closing';
  makeNoise(new THREE.Vector3(EL.x - 0.6, elev.floor * FH, 0), 8);
}

function updateElevator(dt) {
  const k = elev.floor;
  if (elev.state === 'closing') {
    if (inLiftDoorway(k)) { elev.state = 'idle'; elev.want = true; elev.idleT = 0; }
    else if (elev.amt[k] <= 0) {
      elev.state = 'moving';
      elev.t = 1.3 * Math.abs(elev.target - k);
      elev.total = elev.t;
      elev.from = k;
      sfx.motor(elev.t);
      // random jumpscare while the player rides the lift
      elev.scareAt = inCabin() && Math.random() < (LIFT_SCARE_CHANCE[difficulty] || 0.25) ? 0.35 : null;
      probeJumpscares();
    }
  } else if (elev.state === 'moving') {
    if (elev.scareAt != null && inCabin() && !LS.active && 1 - elev.t / elev.total >= elev.scareAt) { elev.scareAt = null; startLiftScare(); }
    if (!LS.active) elev.t -= dt;      // the lift 'stalls' during the scare
    const prog = clamp(1 - elev.t / elev.total, 0, 1);
    const at = Math.round(elev.from + (elev.target - elev.from) * prog);
    if (at !== elev.shown) { elev.shown = at; drawIndicator(at === 0 ? 'G' : String(at)); }
    if (inCabin()) camera.position.x += Math.sin(S.time * 40) * 0.0012;
    if (elev.t <= 0) {
      const riding = inCabin();
      elev.floor = elev.target;
      elev.cabin.position.y = elev.floor * FH;
      elev.lamp.y = elev.floor * FH + 2.4;
      if (riding) { S.feet = elev.floor * FH; S.camY = S.feet + eyeHeight(); }
      elev.state = 'idle'; elev.want = true; elev.idleT = 0;
      drawIndicator();
      sfx.ding();
      makeNoise(new THREE.Vector3(EL.x - 0.6, elev.floor * FH, 0), 9);
      if (riding) toast(`🛗 ${floorName(elev.floor)}`);
    }
  } else if (elev.want) {
    // close by itself when nobody is using it
    const busy = inLiftDoorway(elev.floor) || inCabin() ||
      Math.hypot(camera.position.x - EL.x, camera.position.z) < 2.6;
    elev.idleT = busy ? 0 : elev.idleT + dt;
    if (elev.idleT > 5) elev.want = false;
  }
  for (let i = 0; i < NF; i++) {
    const open = elev.state === 'idle' && elev.want && i === elev.floor;
    elev.amt[i] = clamp(elev.amt[i] + (open ? dt : -dt) * 1.5, 0, 1);
    elev.doors[i].left.position.z = -0.45 - elev.amt[i] * 0.88;
    elev.doors[i].right.position.z = 0.45 + elev.amt[i] * 0.88;
  }
}

/* ---------------- LIFT JUMPSCARES ----------------
   Sometimes, mid-ride, the cabin lights die and a hostel-themed thing lunges at the camera.
   Audio: put jumpscare_1.mp3 ... jumpscare_10.mp3 into the assets folder; one is picked at random.
   No file found -> a synthesized scream is used instead. */
const LS = { active: false, t: 0, obj: null, built: null, fired: false, shake: 0 };
const LIFT_SCARE_CHANCE = { easy: 0.15, normal: 0.25, hard: 0.3, nightmare: 0.5 };
let liftMul = 1;
const JS_AUDIO = [];
let jsProbed = false, jsLast = -1;

function probeJumpscares() {
  if (jsProbed) return;
  jsProbed = true;
  for (let i = 1; i <= 10; i++) {
    const a = new Audio(`assets/jumpscare_${i}.mp3`);
    a.preload = 'auto';
    a.addEventListener('canplaythrough', () => { if (!JS_AUDIO.includes(a)) JS_AUDIO.push(a); }, { once: true });
    a.addEventListener('error', () => { /* file not added by the user: ignore */ }, { once: true });
    try { a.load(); } catch (e) { /* ignore */ }
  }
}
function playJumpscareAudio() {
  const vol = Math.min(1, (SETTINGS.sfx ?? 1) * 1);
  if (JS_AUDIO.length && vol > 0) {
    let i = Math.floor(Math.random() * JS_AUDIO.length);
    if (JS_AUDIO.length > 1 && i === jsLast) i = (i + 1) % JS_AUDIO.length;
    jsLast = i;
    const a = JS_AUDIO[i];
    try { a.currentTime = 0; a.volume = vol; const p = a.play(); if (p && p.catch) p.catch(() => sfx.scream()); } catch (e) { sfx.scream(); }
  } else sfx.scream();
}

/* ---- painted, creepy faces (canvas) ---- */
function scaryFaceTex(kind) {
  return canvasTex(512, 512, (c, w, h) => {
    const skin = kind === 'girl' ? ['#cfcabf', '#6d6a63'] : ['#bdb6a8', '#55514b'];
    const g = c.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h / 2, w * 0.62);
    g.addColorStop(0, skin[0]); g.addColorStop(1, skin[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
    speckle(c, w, h, 6000, 0.14, 3);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(80,45,85,0.5)'; c.lineWidth = 1.6;                       // veins
    for (let i = 0; i < 34; i++) { let x = rjit(50, 460), y = rjit(40, 470); c.beginPath(); c.moveTo(x, y); for (let s = 0; s < 7; s++) { x += rjit(-24, 24); y += rjit(-8, 28); c.lineTo(x, y); } c.stroke(); }
    c.strokeStyle = 'rgba(25,15,15,0.55)'; c.lineWidth = 1.2;                       // cracked skin
    for (let i = 0; i < 12; i++) { let x = rjit(60, 450), y = rjit(60, 450); c.beginPath(); c.moveTo(x, y); for (let s = 0; s < 5; s++) { x += rjit(-16, 16); y += rjit(4, 18); c.lineTo(x, y); } c.stroke(); }
    for (const sx of [-1, 1]) {
      const ex = w / 2 + sx * 96, ey = h * 0.39;
      const rg = c.createRadialGradient(ex, ey, 4, ex, ey, 100);                    // sunken, bruised sockets
      rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.5, 'rgba(8,0,6,0.96)'); rg.addColorStop(1, 'rgba(40,10,40,0)');
      c.fillStyle = rg; c.beginPath(); c.ellipse(ex, ey, 78, 96, sx * 0.18, 0, 7); c.fill();
      if (kind === 'girl') {                                                       // tiny pinprick glints in endless black
        c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.arc(ex - sx * 4, ey - 6, 3.5, 0, 7); c.fill();
      } else {                                                                     // rolled-back white eyes with red veins
        c.fillStyle = '#e9e5da'; c.beginPath(); c.ellipse(ex, ey + 4, 44, 30, sx * 0.1, 0, 7); c.fill();
        c.strokeStyle = 'rgba(170,20,20,0.8)'; c.lineWidth = 1.5;
        for (let i = 0; i < 14; i++) { const a = rjit(0, 6.28); c.beginPath(); c.moveTo(ex + Math.cos(a) * 42, ey + 4 + Math.sin(a) * 28); c.lineTo(ex + Math.cos(a) * rjit(10, 28), ey + 4 + Math.sin(a) * rjit(6, 18)); c.stroke(); }
        c.fillStyle = '#050000'; c.beginPath(); c.arc(ex, ey - 6, 4, 0, 7); c.fill();
      }
      for (let i = 0; i < 3; i++) {                                                // blood tears
        const bx = ex + rjit(-26, 26), len = rjit(120, 300), bg = c.createLinearGradient(0, ey + 30, 0, ey + 30 + len);
        bg.addColorStop(0, 'rgba(130,0,0,0.9)'); bg.addColorStop(1, 'rgba(110,0,0,0)'); c.fillStyle = bg; c.fillRect(bx, ey + 30, rjit(3, 7), len);
      }
    }
    c.fillStyle = 'rgba(20,5,8,0.85)';                                              // nostril slits
    c.beginPath(); c.ellipse(w / 2 - 17, h * 0.58, 7, 15, 0.3, 0, 7); c.fill(); c.beginPath(); c.ellipse(w / 2 + 17, h * 0.58, 7, 15, -0.3, 0, 7); c.fill();
    const my = h * 0.77;
    if (kind === 'girl') {                                                          // silent screaming, mouth dragged open
      const mg = c.createRadialGradient(w / 2, my, 6, w / 2, my, 120); mg.addColorStop(0, '#000'); mg.addColorStop(0.7, '#12000a'); mg.addColorStop(1, 'rgba(40,0,10,0)');
      c.fillStyle = mg; c.beginPath(); c.ellipse(w / 2, my, 58, 108, 0, 0, 7); c.fill();
      c.fillStyle = '#c9c0a0';
      for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(w / 2 + i * 15 - 7, my - 100 + Math.abs(i) * 4); c.lineTo(w / 2 + i * 15 + 7, my - 100 + Math.abs(i) * 4); c.lineTo(w / 2 + i * 15, my - 72); c.fill(); }
    } else {                                                                        // grin from ear to ear
      c.fillStyle = '#000'; c.beginPath(); c.moveTo(60, my - 40); c.quadraticCurveTo(w / 2, my + 130, 452, my - 40); c.quadraticCurveTo(w / 2, my + 30, 60, my - 40); c.fill();
      c.fillStyle = '#d6cfae';
      for (let i = 0; i < 17; i++) { const t = i / 16, x = 60 + t * 392, y = (1 - t) * (1 - t) * (my - 40) + 2 * t * (1 - t) * (my + 130) + t * t * (my - 40) * 0.0 + t * t * (my - 40) - 0; c.beginPath(); c.moveTo(x - 9, y - 6); c.lineTo(x + 9, y - 6); c.lineTo(x, y + 26); c.fill(); }
    }
    const v = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.72); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.9)');
    c.fillStyle = v; c.fillRect(0, 0, w, h);
  }, false);
}
function fabricTex(kind) {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = kind === 'sheet' ? '#cfc9b6' : '#b9b3a2'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(0,0,0,0.07)'; c.lineWidth = 1;
    for (let i = 0; i < w; i += 3) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
    for (let i = 0; i < 14; i++) { const x = rjit(0, w), y = rjit(0, h), r = rjit(14, 50), gg = c.createRadialGradient(x, y, 2, x, y, r); gg.addColorStop(0, 'rgba(110,80,30,0.38)'); gg.addColorStop(1, 'rgba(110,80,30,0)'); c.fillStyle = gg; c.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 10; i++) { const x = rjit(0, w), gg = c.createLinearGradient(0, h * 0.5, 0, h); gg.addColorStop(0, 'rgba(100,0,0,0)'); gg.addColorStop(1, 'rgba(110,0,0,0.75)'); c.fillStyle = gg; c.fillRect(x, h * 0.5, rjit(2, 6), h * 0.5); }
    c.fillStyle = 'rgba(120,0,0,0.65)';                                              // bloody hand print
    const hx = rjit(60, 190), hy = rjit(60, 160); c.beginPath(); c.ellipse(hx, hy, 18, 22, 0, 0, 7); c.fill();
    for (let f = 0; f < 5; f++) { c.save(); c.translate(hx, hy); c.rotate(-0.9 + f * 0.45); c.fillRect(-3, -48, 6, 30); c.restore(); }
  });
}

function buildScareObjects() {
  const out = [];
  const skin = std({ color: 0x6a685f, roughness: 0.55, emissive: 0x0a0a09 });
  const black = std({ color: 0x050405, roughness: 0.3, metalness: 0.15 });
  const mkHair = (sign) => [0.55, 0.8, 1.05, 1.3].map((l) => { const g = new THREE.CylinderGeometry(0.0065, 0.0025, l, 4); g.translate(0, sign * l / 2, 0); return g; });
  const hairGeos = mkHair(-1), hairGeosUp = mkHair(1);
  const addHair = (grp, headY, n, minL, maxL, frontOpen, up = false) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = 0.15;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z < -0.05 && Math.abs(x) < 0.07 && Math.random() < 0.9) continue;           // keep a gap so the face shows
      if (frontOpen && z < -0.05 && x > 0.02 && Math.random() < 0.8) continue;        // half the face stays covered, half is open
      const m = new THREE.Mesh((up ? hairGeosUp : hairGeos)[Math.min(3, Math.floor(rjit(minL, maxL) * 3.99))], black);
      m.position.set(x, headY + 0.1 + Math.random() * 0.05, z);
      m.rotation.set(Math.sin(a) * rjit(0.05, 0.25) * -1, 0, Math.cos(a) * rjit(0.05, 0.25));
      m.userData = { ph: Math.random() * 6, amp: rjit(0.02, 0.07) };
      grp.add(m); (grp.userData.hair = grp.userData.hair || []).push(m);
    }
  };
  const addHand = (arm, len, mat) => {
    boxMesh(0.07, 0.05, 0.09, mat, 0, len + 0.02, 0, arm);
    for (let f = -2; f <= 2; f++) { const fg = cylMesh(0.007, 0.004, 0.17, mat, f * 0.017, len + 0.12, 0, arm, 5); fg.rotation.z = -f * 0.08; fg.rotation.x = rjit(-0.25, 0.25); }
  };
  const addArm = (grp, sx, y, len, ang, mat) => {
    const piv = new THREE.Group(); piv.position.set(sx * 0.24, y, 0); piv.rotation.set(ang, 0, sx * 0.15); grp.add(piv);
    cylMesh(0.032, 0.024, len, mat, 0, len / 2, 0, piv, 8); addHand(piv, len, mat);
    return piv;
  };

  // 1. long-haired girl in a stained nightgown (hostel bathroom ghost)
  const makeGirl = (inv) => { const g = new THREE.Group(), faceMat = std({ map: scaryFaceTex('girl'), color: 0xb5b5b5, roughness: 0.6, emissive: 0x0c0c0c });
    cylMesh(0.13, 0.36, 1.3, std({ map: fabricTex('gown'), color: 0xb0aca0, roughness: 1, side: THREE.DoubleSide }), 0, 0.72, 0, g, 18);
    cylMesh(0.05, 0.06, 0.12, skin, 0, 1.4, 0, g, 8);
    const head = ballMesh(0.172, skin, 0, 1.55, 0, g, 18); head.scale.set(0.86, 1.15, 0.95);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.176, 32, 24, Math.PI * 1.5 - 0.62, 1.24, Math.PI * 0.16, Math.PI * 0.7), faceMat);
    face.position.set(0, 1.55, 0); face.scale.set(0.86, 1.15, 0.95); g.add(face);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.183, 20, 14, Math.PI * 1.5 + 0.7, Math.PI * 2 - 1.4, 0, Math.PI * 0.62), black); hairCap.position.set(0, 1.55, 0); hairCap.scale.set(0.86, 1.15, 0.95); g.add(hairCap);
    addHair(g, 1.55 - 0.1, 95, 0.4, 1.0, true, inv);
    const a1 = addArm(g, -1, 1.28, 0.85, -1.85, skin), a2 = addArm(g, 1, 1.28, 0.85, -1.7, skin);
    g.userData.anim = (t) => {
      (g.userData.hair || []).forEach((m) => { m.rotation.z += Math.sin(t * 3 + m.userData.ph) * m.userData.amp * 0.02; m.rotation.x += Math.cos(t * 2.4 + m.userData.ph) * m.userData.amp * 0.02; });
      a1.rotation.x = -1.85 + Math.sin(t * 9) * 0.08; a2.rotation.x = -1.7 + Math.sin(t * 8 + 1) * 0.08; head.rotation.z = face.rotation.z = Math.sin(t * 7) * 0.05;
    };
    return g; };
  out.push({ g: makeGirl(false), name: 'girl', d: 0.72, y: 0, scale: 1, jitter: 0.012 });

  // 2. bedsheet ghost: a lathe of cloth, rippled and torn, with dark hollow eyes
  { const g = new THREE.Group();
    const prof = [[0.001, 1.78], [0.12, 1.76], [0.19, 1.68], [0.21, 1.56], [0.17, 1.44], [0.24, 1.3], [0.36, 0.95], [0.5, 0.5], [0.6, 0.12], [0.62, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.LatheGeometry(prof, 48);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ang = Math.atan2(z, x), f = 1 + 0.07 * Math.sin(ang * 6 + y * 4) + (y < 0.35 ? 0.09 * Math.sin(ang * 11) * (0.35 - y) * 4 : 0);
      p.setXYZ(i, x * f, y + (y < 0.1 ? 0.07 * Math.sin(ang * 9) : 0), z * f);
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, std({ map: fabricTex('sheet'), color: 0xb8b4a6, roughness: 1, side: THREE.DoubleSide, emissive: 0x0e0d0b })));
    const hole = std({ color: 0x000000, roughness: 1 }), glow = std({ color: 0xff3a1a, emissive: 0xff2200, emissiveIntensity: 3 });
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CircleGeometry(0.045, 14), hole); e.scale.set(0.9, 1.7, 1); e.position.set(sx * 0.075, 1.6, -0.208); e.rotation.y = Math.PI; g.add(e);
      const pu = new THREE.Mesh(new THREE.CircleGeometry(0.008, 8), glow); pu.position.set(sx * 0.075, 1.595, -0.211); pu.rotation.y = Math.PI; g.add(pu);
    }
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), hole); m.scale.set(0.9, 2.3, 1); m.position.set(0, 1.47, -0.205); m.rotation.y = Math.PI; g.add(m);
    const sheetSleeve = std({ map: fabricTex('sheet'), color: 0xb8b4a6, roughness: 1 });
    const a1 = addArm(g, -1, 1.3, 0.8, -1.9, sheetSleeve), a2 = addArm(g, 1, 1.3, 0.8, -1.75, sheetSleeve);
    g.userData.anim = (t) => { g.rotation.z = Math.sin(t * 5) * 0.03; a1.rotation.x = -1.9 + Math.sin(t * 7) * 0.1; a2.rotation.x = -1.75 + Math.sin(t * 6.3 + 2) * 0.1; };
    out.push({ g, name: 'sheet', d: 0.78, y: 0, scale: 1, jitter: 0.01 }); }

  // 3. the girl again, but hanging UPSIDE DOWN from the ceiling, hair dangling, dropping into your face
  { const W = new THREE.Group(), inner = makeGirl(true); inner.rotation.z = Math.PI; W.add(inner); W.userData.anim = (t) => { inner.userData.anim(t); W.rotation.z = Math.sin(t * 4) * 0.04; };
    out.push({ g: W, name: 'hanger', d: 0.8, y: 3.1, scale: 1, jitter: 0.012, drop: 1.4 }); }

  // 4. possessed student: tilted head, white eyes, ear-to-ear grin, impossibly long arms
  { const g = new THREE.Group(), faceMat = std({ map: scaryFaceTex('student'), color: 0xb5b5b5, roughness: 0.6, emissive: 0x0c0c0c });
    const hood = std({ color: 0x1b2030, roughness: 1 });
    const torso = boxMesh(0.5, 0.7, 0.26, hood, 0, 1.05, 0, g);
    boxMesh(0.62, 0.18, 0.3, hood, 0, 1.38, 0, g);
    const headG = new THREE.Group(); headG.position.set(0, 1.55, 0); g.add(headG);
    const head = ballMesh(0.175, skin, 0, 0.05, 0, headG, 18); head.scale.set(0.88, 1.12, 0.95);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.179, 32, 24, Math.PI * 1.5 - 0.65, 1.3, Math.PI * 0.14, Math.PI * 0.72), faceMat); face.position.set(0, 0.05, 0); face.scale.set(0.88, 1.12, 0.95); headG.add(face);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.186, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), black); cap.position.set(0, 0.06, 0); cap.scale.set(0.88, 1.12, 0.95); cap.rotation.y = 0; headG.add(cap);
    addHair(headG, -0.02, 50, 0.05, 0.4, false);
    const armL = addArm(g, -1, 1.4, 1.15, -0.4, skin), armR = addArm(g, 1, 1.4, 1.15, -0.55, skin);
    g.userData.anim = (t) => {
      if (Math.random() < 0.1) { headG.rotation.z = rjit(-0.6, 0.6); headG.rotation.x = rjit(-0.2, 0.25); headG.rotation.y = rjit(-0.2, 0.2); }
      armL.rotation.x = -0.4 + Math.sin(t * 6) * 0.25; armR.rotation.x = -0.55 + Math.sin(t * 5.2 + 1) * 0.25; torso.rotation.z = Math.sin(t * 30) * 0.01;
    };
    out.push({ g, name: 'student', d: 0.74, y: 0, scale: 1, jitter: 0.02 }); }

  out.forEach((o) => { o.g.visible = false; scene.add(o.g); });
  return out;
}

const scareFx = () => document.getElementById('fxStatic');
function placeScare(o, d, k) {
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
  const floorY = camera.position.y - EYE_H;
  o.g.position.copy(camera.position).addScaledVector(dir, d);
  o.g.position.y = floorY + o.y + (o.drop ? (1 - k) * o.drop : 0);   // the hanging girl drops down at your face
  o.g.position.x += (Math.random() - 0.5) * o.jitter * 2 * k; o.g.position.y += (Math.random() - 0.5) * o.jitter * 2 * k;
  o.g.lookAt(camera.position.x, o.g.position.y, camera.position.z); o.g.rotateY(Math.PI);   // models face -z
  o.g.scale.setScalar(o.scale);
}

function startLiftScare() {
  if (!LS.built) LS.built = buildScareObjects();
  const o = pick(LS.built);
  LS.built.forEach((b) => (b.g.visible = false));
  LS.obj = o;
  Object.assign(LS, { active: true, t: 0, fired: false, stage: 0 });
  liftMul = 0.03;
  sfx.snap();
}
function endLiftScare() {
  LS.active = false;
  if (LS.obj) LS.obj.g.visible = false;
  liftMul = 1;
  if (typeof scareLight !== 'undefined' && scareLight) { scareLight.intensity = 0; scareLight.color.set(0xff4040); }
  if (camera && camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); }
  if (renderer) renderer.domElement.style.filter = '';
  const fx = scareFx(); if (fx) fx.classList.remove('on');
}
/* choreography: lights die -> it is far away in a flash -> darkness -> closer -> darkness -> LUNGE + scream */
function updateLiftScare(dt) {
  if (!LS.active) return;
  LS.t += dt;
  const t = LS.t, o = LS.obj, vis = (on) => { o.g.visible = on; };
  const glitch = () => (Math.random() < 0.4 ? 0.5 : 0.05);
  if (t < 0.5) { liftMul = Math.random() < 0.3 ? 0.2 : 0.03; vis(false); }
  else if (t < 0.72) { liftMul = glitch(); vis(true); placeScare(o, 3.3, 0); scareLight.color.set(0xcfe0ff); scareLight.intensity = 0.5; if (LS.stage < 1) { LS.stage = 1; sfx.growl(0.18); } }
  else if (t < 1.15) { liftMul = 0.02; vis(false); scareLight.intensity = 0; }
  else if (t < 1.4) { liftMul = glitch(); vis(true); placeScare(o, 1.9, 0.4); scareLight.color.set(0xcfe0ff); scareLight.intensity = 0.6; if (LS.stage < 2) { LS.stage = 2; sfx.heartbeat(0.5); buzz(60); } }
  else if (t < 1.8) { liftMul = 0.02; vis(false); scareLight.intensity = 0; }
  else if (t < 2.9) {
    if (!LS.fired) {
      LS.fired = true; playJumpscareAudio(); buzz([220, 60, 160]);
      const f = $('nmFlash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 140);
      const fx = scareFx(); if (fx) fx.classList.add('on');
      scareLight.color.set(0xffc8c8);
    }
    const k = Math.min(1, (t - 1.8) / 0.16), d = 2.0 + (o.d - 2.0) * (1 - Math.pow(1 - k, 4));
    vis(true); liftMul = Math.random() < 0.55 ? 0.35 : 0.05; scareLight.intensity = 0.5 + Math.random() * 0.3;
    placeScare(o, d, 1);
    const shake = (1 - Math.min(1, (t - 1.8) / 1.1)) * 0.03; camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake;
    camera.fov = 75 + 30 * (1 - Math.min(1, (t - 1.8) / 0.5)) ; camera.updateProjectionMatrix();     // FOV punch
    renderer.domElement.style.filter = Math.random() < 0.5 ? 'contrast(1.5) saturate(0.25) brightness(1.15)' : 'contrast(1.2) saturate(0.5)';
  } else { vis(false); liftMul = 0.02; scareLight.intensity = 0; if (camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); } renderer.domElement.style.filter = ''; const fx = scareFx(); if (fx) fx.classList.remove('on'); }
  if (o.g.visible && o.g.userData.anim) o.g.userData.anim(t * 1.0);
  if (t > 3.5) endLiftScare();
}

/* ---------------- ENTRANCE HALL ---------------- */
function buildEntrance() {
  const front = makeDoor({ x: 0, z: HZ, y: 0, floor: 0, w: 2.2, h: 2.5, swing: -1, lock: 'mainkey', planks: true, plankSide: -1, name: 'FRONT DOOR' });
  S.frontDoor = front;
  textPlane('MAIN DOOR', 1.3, 0.32, 0, 2.85, HZ - 0.18, Math.PI, 0, '#3a1212', '#ffd9d9');
  textPlane('LOOPERZZ HOSTEL', 5.5, 0.85, 0, 3.3, HZ + 0.18, 0, -1, '#1a1020', '#ff6b9a');
  addBox(0, 0, HZ + 0.7, 3.2, 0.012, 1.3, 'stone', { floor: -1 });

  // fuse box
  addBox(-1.84, 1.0, 6.4, 0.14, 0.85, 0.65, 'metal', { floor: 0 });
  addBox(-1.76, 1.12, 6.4, 0.02, 0.6, 0.45, 'black', { floor: 0 });
  textPlane('⚡ LIFT FUSE', 0.62, 0.18, -1.74, 2.0, 6.4, Math.PI / 2, 0, '#e8c21c', '#111111');
  const led = ballMesh(0.04, glowMat(0xff2222, 2), -1.73, 1.78, 6.62, floorGroups[0]);
  const fuseIn = cylMesh(0.045, 0.045, 0.24, glowMat(0x66ffee, 1.5), -1.72, 1.42, 6.4, floorGroups[0]);
  fuseIn.visible = false;
  const hb = hitBox(0.34, 0.9, 0.72, -1.76, 1.45, 6.4, 0);
  addInteract(hb, () => {
    if (S.flags.fuse) return 'Fuse box — elevator power is <b>ON</b>';
    return S.held === 'fuse' ? 'Press <b>E</b> to insert the fuse' : 'Fuse box — a <b>FUSE</b> is missing';
  }, () => {
    if (S.flags.fuse) return;
    if (S.held !== 'fuse') { sfx.locked(); toast('You need the FUSE.'); return; }
    consumeHeld();
    S.flags.fuse = true;
    fuseIn.visible = true;
    led.material.color.set(0x22ff66); led.material.emissive.set(0x22ff66);
    drawIndicator();
    sfx.unlock(); sfx.ding();
    toast('⚡ Power restored! The elevator works now.');
    refreshObjective();
  });

  // shoe rack
  addBox(1.62, 0, 5.2, 0.45, 0.7, 1.6, 'darkwood', { floor: 0, collide: true });
  for (let i = 0; i < 5; i++) addBox(1.62, 0.7, 4.6 + i * 0.3, 0.3, 0.09, 0.14, pick(['black', 'blue', 'red']), { floor: 0 });
}

/* ---------------- NOTES ---------------- */
function addNote(x, y, z, rotY, floor, title, body) {
  const tex = canvasTex(128, 160, (c) => {
    c.fillStyle = '#e9e1c6'; c.fillRect(0, 0, 128, 160);
    c.strokeStyle = '#5a4a36'; c.lineWidth = 3;
    for (let i = 28; i < 145; i += 15) { c.beginPath(); c.moveTo(14, i); c.lineTo(14 + rand(70, 100), i + rand(-2, 2)); c.stroke(); }
  }, false);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.4), std({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 }));
  m.position.set(x, y, z); m.rotation.y = rotY; m.rotation.z = rand(-0.08, 0.08);
  groupFor(floor).add(m);
  addInteract(m, () => 'Press <b>E</b> to read the note', () => openNote(title, typeof body === 'function' ? body() : body), { pri: 1 });
}

function buildNotes() {
  addNote(-6.6, 2 * FH + 1.55, 2.13, 0, 2, 'A note stuck to your door',
    'Wake up. It is 3 AM and your "friends" are not alive anymore.\n\nThe MAIN DOOR is boarded up and locked. The GATE has a chain, a padlock and no power.\n\nPress TAB any time to see your checklist. You can carry only ONE thing at a time. Press G to drop it (it makes noise!).');
  addNote(-1.87, 1.55, 7.5, Math.PI / 2, 0, 'Maintenance',
    'Lift is dead again. Warden removed the FUSE and hid it somewhere upstairs.\n\nUse the stairs till then.');
  addNote(-12.6, 1.55, -2.13, Math.PI, 0, 'Kitchen rule',
    'The ghosts will do ANYTHING for BIRYANI. Drop it somewhere far and run the other way.\n\nThey also lose their minds over free Wi-Fi.');
  addNote(9.0, 1.55, -2.13 + 0.26, 0, 0, "Watchman's diary",
    'Gate key: I keep it outside — shed, well, bench or inside the old auto.\n\nPetrol is locked in the STORE ROOM. Generator is near the gate.\n\nThe bolt cutter went to the LIBRARY with some student. Idiot.');
  addNote(3.7, FH + 1.55, -1.87, 0, 1, 'Warden',
    'Office opens with a student ID CARD. Swipe and enter.\n\nI keep forgetting the safe code so I sent it to your PHONE. Charge it in your own room. — Warden');
  addNote(-12.6, 3 * FH + 1.55, -1.87, 0, 3, 'Librarian',
    'Library locked till further notice. The BLUE KEY is with a student on the upper floors.');
  addNote(-12.6, 2 * FH + 1.55, 1.87, Math.PI, 2, 'Sports captain',
    'Boarded the sports room. Too many balls rolling at night by themselves.\n\nI left the RED KEY (store room) inside. Bring a HAMMER.');
}

/* ---------------- YARD, GATE, GENERATOR ---------------- */
let gate = null, gen = null;
const yardSpots = [];

function buildYard() {
  yardSpots.length = 0;
  const W = YARD.x1 - YARD.x0, D = YARD.z1 - YARD.z0;
  addPlane(0, -0.02, (YARD.z0 + YARD.z1) / 2, W + 30, D + 30, 'grass', -1, true, 4);
  addPlane(0, 0.004, (HZ + YARD.z1) / 2 + 0.4, 3.2, YARD.z1 - HZ - 0.8, 'path', -1);
  addPlane(0, 0.006, YARD.z1 + 3.5, 60, 5, 'path', -1);       // the road outside

  // compound wall with spikes
  const cw = (x, z, w, d) => addBox(x, 0, z, w, 3.0, d, 'brick', { floor: -1, collide: true, sight: true });
  cw(YARD.x0, (YARD.z0 + YARD.z1) / 2, 0.4, D + 0.4);
  cw(YARD.x1, (YARD.z0 + YARD.z1) / 2, 0.4, D + 0.4);
  cw(0, YARD.z0, W, 0.4);
  cw((YARD.x0 - 2.7) / 2, YARD.z1, -2.7 - YARD.x0, 0.4);
  cw((YARD.x1 + 2.7) / 2, YARD.z1, YARD.x1 - 2.7, 0.4);
  const spike = (x, z) => { const g = new THREE.ConeGeometry(0.06, 0.34, 5); g.translate(x, 3.17, z); batch(-1, 'iron', g); };
  for (let x = YARD.x0; x <= YARD.x1; x += 0.55) { spike(x, YARD.z0); if (Math.abs(x) > 3) spike(x, YARD.z1); }
  for (let z = YARD.z0; z <= YARD.z1; z += 0.55) { spike(YARD.x0, z); spike(YARD.x1, z); }
  for (const s of [-1, 1]) {
    addBox(s * 2.75, 0, YARD.z1, 0.55, 3.5, 0.55, 'stone', { floor: -1, collide: true });
    addLamp(s * 2.75, 3.7, YARD.z1, -1, { power: 5, dist: 10 });
  }

  buildGate();
  buildGenerator();

  // shed
  const sx = -16, sz = 19;
  addBox(sx - 2, 0, sz, 0.18, 2.6, 4, 'darkwood', { floor: -1, collide: true, sight: true });
  addBox(sx, 0, sz - 2, 4.18, 2.6, 0.18, 'darkwood', { floor: -1, collide: true, sight: true });
  addBox(sx, 0, sz + 2, 4.18, 2.6, 0.18, 'darkwood', { floor: -1, collide: true, sight: true });
  addBox(sx, 2.6, sz, 4.7, 0.16, 4.7, 'rust', { floor: -1 });
  addBox(sx - 1.4, 0.8, sz, 0.8, 0.08, 2.4, 'wood', { floor: -1 });
  addBox(sx - 1.4, 0, sz - 1.1, 0.7, 0.8, 0.08, 'darkwood', { floor: -1 });
  addBox(sx - 1.4, 0, sz + 1.1, 0.7, 0.8, 0.08, 'darkwood', { floor: -1 });
  addCollider(sx - 1.85, sx - 1.0, 0, 0.9, sz - 1.2, sz + 1.2, { sight: false });
  addBox(sx + 0.3, 0, sz - 1.4, 0.7, 0.7, 0.7, 'crate', { floor: -1, collide: true });
  addLamp(sx, 2.35, sz, -1, { power: 4, flicker: true });
  textPlane('SHED', 1.1, 0.3, sx + 2.36, 2.68, sz, Math.PI / 2, -1);
  yardSpots.push({ name: 'shed', p: new THREE.Vector3(sx - 1.2, 0.88, sz + 0.5) });

  // well
  const wx = 13, wz = 18;
  const ring = new THREE.CylinderGeometry(0.95, 1.0, 0.85, 20, 1, true);
  ring.translate(wx, 0.425, wz); batch(-1, 'stone', ring);
  const rim = new THREE.TorusGeometry(0.93, 0.1, 8, 24);
  rim.rotateX(Math.PI / 2); rim.translate(wx, 0.86, wz); batch(-1, 'stone', rim);
  addCyl(wx, 0.01, wz, 0.9, 0.9, 0.02, 'black', -1, 24);
  addBox(wx - 1.0, 0, wz, 0.12, 2.3, 0.12, 'darkwood', { floor: -1 });
  addBox(wx + 1.0, 0, wz, 0.12, 2.3, 0.12, 'darkwood', { floor: -1 });
  addBox(wx, 2.25, wz, 2.3, 0.1, 0.12, 'darkwood', { floor: -1 });
  addCollider(wx - 1.05, wx + 1.05, 0, 1.0, wz - 1.05, wz + 1.05, { sight: false });
  yardSpots.push({ name: 'well', p: new THREE.Vector3(wx, 0.96, wz - 0.93) });

  // broken auto-rickshaw
  const ax = -10, az = 16;
  addBox(ax, 0.35, az, 1.5, 0.25, 2.4, 'black', { floor: -1 });
  addBox(ax, 0.6, az - 0.75, 1.5, 0.75, 0.7, 'yellow', { floor: -1 });
  addBox(ax, 0.6, az + 0.95, 0.9, 0.7, 0.45, 'yellow', { floor: -1 });
  addBox(ax, 0.6, az - 0.25, 1.3, 0.16, 0.5, 'red', { floor: -1 });
  addBox(ax, 1.9, az, 1.6, 0.1, 2.3, 'yellow', { floor: -1 });
  for (const px of [-0.72, 0.72]) for (const pz of [-1.05, 0.7]) addBox(ax + px, 0.6, az + pz, 0.07, 1.3, 0.07, 'black', { floor: -1 });
  for (const [px, pz] of [[-0.75, -0.75], [0.75, -0.75], [0, 1.15]]) {
    const w = new THREE.CylinderGeometry(0.3, 0.3, 0.18, 16);
    w.rotateZ(Math.PI / 2); w.translate(ax + px, 0.3, az + pz); batch(-1, 'black', w);
  }
  addCollider(ax - 0.85, ax + 0.85, 0, 2.0, az - 1.2, az + 1.3, { sight: false });
  yardSpots.push({ name: 'auto', p: new THREE.Vector3(ax + 0.4, 0.76, az - 0.25) });

  // bench
  const bx = 14, bz = 3;
  addBox(bx, 0.45, bz, 0.55, 0.09, 2.0, 'wood', { floor: -1 });
  addBox(bx + 0.26, 0.55, bz, 0.07, 0.55, 2.0, 'wood', { floor: -1 });
  addBox(bx, 0, bz - 0.85, 0.45, 0.45, 0.1, 'iron', { floor: -1 });
  addBox(bx, 0, bz + 0.85, 0.45, 0.45, 0.1, 'iron', { floor: -1 });
  addCollider(bx - 0.3, bx + 0.32, 0, 0.62, bz - 1.0, bz + 1.0, { sight: false });
  yardSpots.push({ name: 'bench', p: new THREE.Vector3(bx - 0.05, 0.54, bz + 0.4) });

  // trees
  const trees = [[-18, -11], [-10, -12], [-2, -12.3], [7, -11.6], [17, -11], [-18, -2], [-19, 8], [18, -3], [17.5, 9],
    [-18, 25], [-9, 24], [-13, 11.5], [8, 14], [18, 24], [17, 15], [-5.5, 19], [6, 25.3]];
  for (const [x, z] of trees) {
    const h = rand(2.4, 3.4);
    addCyl(x, 0, z, 0.14, 0.24, h, 'trunk', -1, 8);
    for (let i = 0; i < 3; i++) {
      const g = new THREE.ConeGeometry(1.5 - i * 0.35, 1.5, 8);
      g.translate(x, h + i * 0.75, z); batch(-1, 'leaves', g);
    }
    addCollider(x - 0.25, x + 0.25, 0, 2.5, z - 0.25, z + 0.25, { sight: false });
  }
  for (const [x, z] of [[-3, 14], [3, 21]]) {
    addCyl(x, 0, z, 0.07, 0.09, 3.2, 'iron', -1);
    addLamp(x, 3.25, z, -1, { power: 7, dist: 11, flicker: x < 0 });
    addCollider(x - 0.1, x + 0.1, 0, 3, z - 0.1, z + 0.1, { sight: false });
  }

  buildSky();
}

function buildSky() {
  const pts = [];
  for (let i = 0; i < 700; i++) {
    const a = rand(0, Math.PI * 2), e = rand(0.08, 1.4), R = 110;
    pts.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  extGroup.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfc8ff, size: 1.4, sizeAttenuation: false, fog: false })));
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0xdfe6ff, fog: false, depthWrite: false }));
  moon.position.set(30, 48, 75); moon.scale.set(20, 20, 1);
  extGroup.add(moon);
  const core = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 14), new THREE.MeshBasicMaterial({ color: 0xf1f3ff, fog: false }));
  core.position.copy(moon.position);
  extGroup.add(core);
}

function buildGate() {
  const z = YARD.z1;
  const left = new THREE.Group(), right = new THREE.Group();
  left.position.set(-2.48, 0, z); right.position.set(2.48, 0, z);
  for (const [grp, s] of [[left, 1], [right, -1]]) {
    for (let i = 0; i <= 10; i++) {
      cylMesh(0.035, 0.035, 2.85, MATS.iron, s * (0.08 + i * 0.234), 1.5, 0, grp, 6);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), MATS.iron);
      tip.position.set(s * (0.08 + i * 0.234), 3.02, 0); grp.add(tip);
    }
    for (const h of [0.3, 1.55, 2.6]) boxMesh(2.46, 0.1, 0.09, MATS.iron, s * 1.24, h, 0, grp);
    extGroup.add(grp);
  }
  const col = addCollider(-2.5, 2.5, 0, 3, z - 0.12, z + 0.12, { sight: false, gate: true });
  gate = { left, right, col, open: false, amt: 0 };

  // chain
  const chain = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.024, 6, 14), MATS.metal);
    link.position.set((i - 6) * 0.13, 1.7 - Math.cos((i - 6) / 6 * Math.PI / 2) * 0.17, -0.11);
    link.rotation.x = i % 2 ? Math.PI / 2 : 0;
    chain.position.z = z;
    chain.add(link);
  }
  extGroup.add(chain);
  const chainHb = hitBox(1.7, 0.5, 0.3, 0, 1.6, z - 0.2, -1);
  addInteract(chainHb, () => (S.flags.chain ? null : S.held === 'cutter' ? 'Press <b>E</b> to cut the chain' : 'Heavy chain — you need a <b>BOLT CUTTER</b>'), () => {
    if (S.held !== 'cutter') { sfx.locked(); toast('You need a BOLT CUTTER.'); return; }
    consumeHeld(); S.flags.chain = true; chain.visible = false; sfx.snap();
    makeNoise(new THREE.Vector3(0, 0, z - 1), 16);
    toast('⛓️ Chain cut!'); refreshObjective();
  }, { pri: 1 });

  // padlock
  const lock = new THREE.Group();
  boxMesh(0.3, 0.26, 0.12, MATS.yellow, 0, 0, 0, lock);
  const sh = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 16, Math.PI), MATS.metal);
  sh.position.y = 0.13; lock.add(sh);
  boxMesh(0.04, 0.09, 0.01, MATS.black, 0, -0.01, -0.065, lock);
  lock.position.set(0, 0.95, z - 0.14);
  extGroup.add(lock);
  const lockHb = hitBox(0.55, 0.55, 0.3, 0, 0.95, z - 0.2, -1);
  addInteract(lockHb, () => (S.flags.padlock ? null : S.held === 'gatekey' ? 'Press <b>E</b> to unlock the padlock' : 'Padlock — you need the <b>GATE KEY</b>'), () => {
    if (S.held !== 'gatekey') { sfx.locked(); toast('You need the GATE KEY.'); return; }
    consumeHeld(); S.flags.padlock = true; lock.visible = false; sfx.unlock();
    toast('🔓 Padlock opened!'); refreshObjective();
  }, { pri: 1 });

  // electric lock box + lamp
  addBox(2.75, 1.2, z - 0.34, 0.34, 0.5, 0.12, 'metal', { floor: -1 });
  gate.lamp = ballMesh(0.08, glowMat(0xff2222, 2.5), 2.75, 1.85, z - 0.34, extGroup);
  textPlane('ELECTRIC LOCK', 0.8, 0.18, 2.75, 2.1, z - 0.29, Math.PI, -1, '#e8c21c', '#111111');

  const hb = hitBox(4.9, 2.9, 0.1, 0, 1.45, z, -1);
  addInteract(hb, () => (gate.open ? null : 'Press <b>E</b> to open the GATE'), tryOpenGate);
}

function tryOpenGate() {
  if (gate.open) return;
  const need = [];
  if (!S.flags.chain) need.push('cut the chain');
  if (!S.flags.padlock) need.push('unlock the padlock');
  if (!S.flags.generator) need.push('power the electric lock');
  if (need.length) { sfx.locked(); toast('The gate will not move. You still need to: ' + need.join(', ') + '.'); return; }
  gate.open = true;
  gate.col.off = true;
  sfx.door(0.4); sfx.motor(2.5);
  toast('🚪 THE GATE IS OPEN. RUN!!!', 4);
  refreshObjective();
}

function buildGenerator() {
  const x = 8, z = 23;
  addBox(x, 0, z, 1.5, 0.12, 0.9, 'iron', { floor: -1 });
  addBox(x - 0.25, 0.12, z, 0.85, 0.6, 0.7, 'red', { floor: -1 });
  addBox(x + 0.45, 0.12, z, 0.5, 0.45, 0.6, 'iron', { floor: -1 });
  addBox(x - 0.25, 0.72, z, 0.6, 0.2, 0.55, 'black', { floor: -1 });
  addCyl(x - 0.4, 0.92, z, 0.09, 0.09, 0.07, 'yellow', -1);
  addCyl(x + 0.55, 0.57, z + 0.15, 0.05, 0.05, 0.55, 'rust', -1);
  addCollider(x - 0.8, x + 0.8, 0, 1.0, z - 0.5, z + 0.5, { sight: false });
  addBox((x + 2.9) / 2, 0.01, z, x - 2.9, 0.04, 0.06, 'black', { floor: -1 });
  addBox(2.9, 0.01, (z + YARD.z1) / 2, 0.06, 0.04, YARD.z1 - z, 'black', { floor: -1 });
  textPlane('GENERATOR', 1.0, 0.24, x, 1.5, z, Math.PI, -1);
  const lamp = ballMesh(0.05, glowMat(0xff2222, 2), x + 0.45, 0.66, z - 0.25, extGroup);
  const handle = boxMesh(0.04, 0.05, 0.18, MATS.yellow, x + 0.73, 0.45, z, extGroup);
  gen = { x, z, lamp, handle };
  const hb = hitBox(1.6, 1.15, 1.0, x, 0.55, z, -1);
  addInteract(hb, () => {
    if (S.flags.generator) return 'Generator is running';
    if (S.flags.petrol) return 'Press <b>E</b> to pull the starter cord';
    return S.held === 'petrol' ? 'Press <b>E</b> to pour the petrol' : 'Generator — empty. It needs <b>PETROL</b>';
  }, () => {
    if (S.flags.generator) return;
    if (!S.flags.petrol) {
      if (S.held !== 'petrol') { sfx.locked(); toast('The tank is empty. Find the PETROL CAN.'); return; }
      consumeHeld(); S.flags.petrol = true;
      noise(1.6, 0.25, 700, 'bandpass');
      toast('⛽ Tank filled. Now start it (it will be LOUD).'); refreshObjective(); return;
    }
    S.flags.generator = true;
    startGeneratorSound();
    lamp.material.color.set(0x22ff66); lamp.material.emissive.set(0x22ff66);
    gate.lamp.material.color.set(0x22ff66); gate.lamp.material.emissive.set(0x22ff66);
    makeNoise(new THREE.Vector3(x, 0, z - 1.5), 45);
    toast('🔊 Generator started! Everyone heard that...', 3.5);
    refreshObjective();
  });
}

/* ================================================================
   5. ITEMS & PUZZLES
   ================================================================ */
function keyModel(color) {
  const g = new THREE.Group();
  const m = std({ color, emissive: color, emissiveIntensity: 0.45, metalness: 0.6, roughness: 0.35 });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 10, 22), m);
  bow.rotation.x = Math.PI / 2; bow.position.x = -0.13; g.add(bow);
  const shaft = cylMesh(0.018, 0.018, 0.23, m, 0.055, 0, 0, g);
  shaft.rotation.z = Math.PI / 2;
  boxMesh(0.028, 0.025, 0.07, m, 0.155, 0, 0.04, g);
  boxMesh(0.028, 0.025, 0.05, m, 0.105, 0, 0.032, g);
  return g;
}

const ITEM_DEFS = {
  fuse: { name: 'FUSE', color: 0x66ffee, build() {
    const g = new THREE.Group();
    const glass = std({ color: 0xbfefff, emissive: 0x33ccbb, emissiveIntensity: 0.6, transparent: true, opacity: 0.6 });
    const body = cylMesh(0.05, 0.05, 0.2, glass, 0, 0, 0, g); body.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) { const c = cylMesh(0.058, 0.058, 0.055, MATS.metal, s * 0.115, 0, 0, g); c.rotation.z = Math.PI / 2; }
    boxMesh(0.18, 0.008, 0.008, glowMat(0xffaa33, 2), 0, 0, 0, g);
    return g;
  } },
  hammer: { name: 'HAMMER', color: 0xffaa55, build() {
    const g = new THREE.Group();
    const h = cylMesh(0.025, 0.03, 0.4, MATS.wood, 0, 0, 0, g); h.rotation.z = Math.PI / 2;
    boxMesh(0.09, 0.09, 0.2, MATS.metal, 0.21, 0, 0.02, g);
    boxMesh(0.07, 0.06, 0.06, MATS.iron, 0.21, 0, -0.11, g);
    boxMesh(0.14, 0.066, 0.066, MATS.red, -0.14, 0, 0, g);
    return g;
  } },
  phone: { name: 'PHONE', color: 0x88aaff, build() {
    const g = new THREE.Group();
    boxMesh(0.16, 0.025, 0.31, MATS.black, 0, 0, 0, g);
    boxMesh(0.14, 0.004, 0.27, glowMat(0x2a3f88, 0.9), 0, 0.015, 0, g);
    boxMesh(0.04, 0.008, 0.01, MATS.metal, 0, 0.018, -0.12, g);
    return g;
  } },
  charger: { name: 'CHARGER', color: 0xffffff, build() {
    const g = new THREE.Group();
    boxMesh(0.11, 0.07, 0.11, MATS.white, -0.12, 0, 0, g);
    boxMesh(0.015, 0.012, 0.012, MATS.metal, -0.185, 0, -0.025, g);
    boxMesh(0.015, 0.012, 0.012, MATS.metal, -0.185, 0, 0.025, g);
    const curve = new THREE.CatmullRomCurve3([[-0.07, 0, 0], [0.02, -0.02, 0.1], [0.11, -0.025, -0.08], [0.02, -0.025, -0.11], [0.0, -0.02, 0.02], [0.17, -0.02, 0.09]].map((p) => new THREE.Vector3(...p)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.009, 6), MATS.white));
    boxMesh(0.05, 0.02, 0.025, MATS.metal, 0.19, -0.02, 0.095, g);
    return g;
  } },
  idcard: { name: 'ID CARD', color: 0xffd166, build() {
    const g = new THREE.Group();
    const tex = canvasTex(256, 160, (x) => {
      x.fillStyle = '#f2efe4'; x.fillRect(0, 0, 256, 160);
      x.fillStyle = '#8a1c3c'; x.fillRect(0, 0, 256, 38);
      x.fillStyle = '#fff'; x.font = 'bold 22px sans-serif'; x.textAlign = 'center'; x.fillText('LOOPERZZ HOSTEL', 128, 27);
      x.fillStyle = '#9aa4b8'; x.fillRect(16, 52, 70, 90);
      x.fillStyle = '#5a6478'; x.beginPath(); x.arc(51, 80, 17, 0, 7); x.fill(); x.fillRect(27, 104, 48, 38);
      x.fillStyle = '#222'; x.textAlign = 'left'; x.font = 'bold 24px sans-serif'; x.fillText('STUDENT', 102, 82);
      x.font = '18px sans-serif'; x.fillText('Room 206-F', 102, 110); x.fillText('Valid: forever', 102, 134);
    }, false);
    const face = std({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 });
    boxMesh(0.3, 0.014, 0.19, MATS.white, 0, 0, 0, g);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.182), face);
    top.rotation.x = -Math.PI / 2; top.position.y = 0.009; g.add(top);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 20), MATS.blue);
    loop.rotation.x = Math.PI / 2; loop.position.z = -0.16; g.add(loop);
    return g;
  } },
  bluekey: { name: 'BLUE KEY', color: 0x3b82ff, build: () => keyModel(0x2f6fe0) },
  redkey: { name: 'RED KEY', color: 0xff4444, build: () => keyModel(0xd82c2c) },
  mainkey: { name: 'MAIN DOOR KEY', color: 0xffc43d, build: () => { const k = keyModel(0xf2b01e); k.scale.setScalar(1.15); return k; } },
  gatekey: { name: 'GATE KEY', color: 0xff9955, build: () => { const k = keyModel(0xa9683c); k.scale.setScalar(1.35); return k; } },
  cutter: { name: 'BOLT CUTTER', color: 0xff6666, build() {
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const arm = new THREE.Group(); arm.rotation.y = s * 0.13;
      const h = cylMesh(0.018, 0.018, 0.42, MATS.iron, -0.14, 0, 0, arm); h.rotation.z = Math.PI / 2;
      const grip = cylMesh(0.03, 0.03, 0.17, MATS.red, -0.3, 0, 0, arm); grip.rotation.z = Math.PI / 2;
      g.add(arm);
      const jaw = boxMesh(0.15, 0.035, 0.035, MATS.metal, 0.14, 0, s * 0.032, g);
      jaw.rotation.y = s * 0.22;
    }
    cylMesh(0.035, 0.035, 0.06, MATS.metal, 0.07, 0, 0, g);
    return g;
  } },
  petrol: { name: 'PETROL CAN', color: 0xff5533, build() {
    const g = new THREE.Group();
    boxMesh(0.28, 0.34, 0.15, MATS.red, 0, 0.02, 0, g);
    for (const x of [-0.07, 0.07]) boxMesh(0.03, 0.06, 0.04, MATS.red, x, 0.22, 0, g);
    boxMesh(0.17, 0.03, 0.04, MATS.red, 0, 0.26, 0, g);
    const sp = cylMesh(0.022, 0.03, 0.13, MATS.yellow, 0.13, 0.24, 0, g); sp.rotation.z = -0.7;
    for (const s of [-1, 1]) for (const r of [-0.7, 0.7]) { const x = boxMesh(0.3, 0.022, 0.004, MATS.darkwood, 0, 0.02, s * 0.078, g); x.rotation.z = r; }
    return g;
  } },
  router: { name: 'WI-FI ROUTER', color: 0x33ffcc, build() {
    const g = new THREE.Group();
    boxMesh(0.34, 0.07, 0.22, MATS.white, 0, 0, 0, g);
    for (const x of [-0.13, 0, 0.13]) cylMesh(0.012, 0.016, 0.24, MATS.black, x, 0.15, -0.1, g, 6);
    for (let i = 0; i < 4; i++) boxMesh(0.018, 0.018, 0.004, glowMat(0x22ff66, 2), -0.09 + i * 0.06, 0, 0.112, g);
    return g;
  } },
  biryani: { name: 'BIRYANI', color: 0xffaa33, build() {
    const g = new THREE.Group();
    cylMesh(0.2, 0.14, 0.04, MATS.white, 0, 0, 0, g, 24);
    const rice = ballMesh(0.15, std({ color: 0xe9a52c, emissive: 0x6a3c00, emissiveIntensity: 0.5 }), 0, 0.02, 0, g);
    rice.scale.set(1, 0.55, 1);
    const meat = ballMesh(0.055, std({ color: 0x8a3a14, emissive: 0x2a0d00 }), -0.04, 0.09, 0.02, g); meat.scale.set(1.3, 0.8, 1);
    cylMesh(0.008, 0.01, 0.07, MATS.pillow, -0.12, 0.1, 0.03, g, 6).rotation.z = 1.2;
    ballMesh(0.042, MATS.pillow, 0.07, 0.085, -0.02, g);
    ballMesh(0.022, std({ color: 0xffc928, emissive: 0x664400 }), 0.075, 0.11, 0.0, g);
    for (let i = 0; i < 40; i++) {
      const a = rand(0, 7), r = rand(0, 0.135);
      boxMesh(0.028, 0.008, 0.007, pick([MATS.yellow, MATS.pillow, MATS.greenp, MATS.rust]), Math.cos(a) * r, 0.02 + 0.082 * Math.sqrt(1 - (r / 0.15) ** 2), Math.sin(a) * r, g).rotation.y = a;
    }
    return g;
  } },
};

/* rooms each item may appear in (floor number + room letter) — every choice keeps the game solvable */
const ITEM_SPAWNS = {
  hammer: ['0A', '0E', '1E', '0F'],
  fuse: ['2A', '2D', '3G', '0C'],
  phone: ['1A', '3B', '0G', '3E'],
  charger: ['1G', '2G', '3H', '1D'],
  idcard: ['3D', '2H', '0H', '1F'],
  bluekey: ['3C', '3F', '2C', '1H'],
  redkey: ['2E'],
  cutter: ['3A'],
  petrol: ['0B'],
  router: ['0C', '1B', '2B'],
  biryani: ['0A'],
};
/* how far the model's origin sits above the surface it rests on */
const REST = { petrol: 0.155, router: 0.037, biryani: 0.022, hammer: 0.048, fuse: 0.06, charger: 0.036, cutter: 0.032, gatekey: 0.032, mainkey: 0.027 };
const restOf = (id) => REST[id] || 0.024;

let safe = null;

function createItem(id) {
  const def = ITEM_DEFS[id];
  const group = def.build();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: def.color, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(0.75, 0.75, 1);
  group.add(halo);
  const hit = ballMesh(0.27, MATS.black, 0, 0.03, 0, group, 8);
  hit.visible = false;
  const item = { id, def, group, state: 'used', floor: 0, lureAt: 0 };
  items[id] = item;
  addInteract(hit, () => (item.state === 'world' ? `Press <b>E</b> to ${S.held ? 'swap for' : 'pick up'} the <b>${def.name}</b>${wifiNote(item)}` : null), () => pickUp(item), { pri: 2 });
  return item;
}

/* Wi-Fi progress text shown on the router once it has been put down */
function wifiNote(item) {
  if (item.id !== 'router' || !item.moved) return '';
  if (S.flags.wifi) return ' — 📶 connected';
  return ` — 📶 connecting ${Math.min(99, Math.floor(S.wifiT / DIFFICULTY[difficulty].wifi * 100))}%`;
}

function floorForPos(v) {
  if (Math.abs(v.x) > HX || Math.abs(v.z) > HZ) return -1;
  return floorOfFeet(v.y);
}

function placeItem(item, pos) {
  item.floor = floorForPos(pos);
  item.group.position.copy(pos);
  item.group.rotation.y = rand(0, Math.PI * 2);
  groupFor(item.floor).add(item.group);
  item.state = 'world';
}

function spawnItems() {
  const used = [];
  for (const [id, list] of Object.entries(ITEM_SPAWNS)) {
    const item = createItem(id);
    let chosen = null;
    for (const rid of [...list].sort(() => Math.random() - 0.5)) {
      const room = rooms.find((r) => r.id === rid);
      const free = room.spots.filter((s) => !used.some((u) => u.distanceTo(s) < 0.45));
      if (free.length) { chosen = pick(free); break; }
    }
    used.push(chosen);
    item.roomId = rooms.find((r) => r.spots.includes(chosen))?.id;
    placeItem(item, chosen.clone().setY(chosen.y + restOf(id)));
  }
  const gk = createItem('gatekey');
  const gp = pick(yardSpots).p;
  placeItem(gk, gp.clone().setY(gp.y + restOf('gatekey')));
  const mk = createItem('mainkey');
  mk.group.position.copy(safe.inside);
  mk.floor = safe.floor;
  floorGroups[safe.floor].add(mk.group);
  mk.state = 'safe';
}

/* ---------------- HOLDING ---------------- */
let heldHolder = null;

/* Soft-lock guard: the items that OPEN locked things must never sit inside a locked or boarded room. */
function ensureSolvablePlacement() {
  const roomOf = (rid) => rooms.find((r) => r.id === rid);
  const locked = (r) => !r || !r.door || r.door.lock || r.door.planks;
  const usable = () => rooms.filter((r) => !locked(r) && r.spots.length);
  const taken = Object.values(items).filter((i) => i.state === 'world').map((i) => i.group.position);
  for (const id of ['hammer', 'fuse', 'phone', 'charger', 'idcard', 'bluekey', 'router']) {
    const it = items[id];
    if (!it || it.state !== 'world' || !locked(roomOf(it.roomId))) continue;
    const pool = usable().sort(() => Math.random() - 0.5);
    for (const r of pool) {
      const spot = r.spots.find((s) => !taken.some((t) => t.distanceTo(s) < 0.45));
      if (spot) { it.roomId = r.id; placeItem(it, spot.clone().setY(spot.y + restOf(id))); break; }
    }
  }
}

function setHeld(id) {
  S.held = id;
  heldHolder.clear();
  if (id) {
    const m = ITEM_DEFS[id].build();
    m.rotation.set(0.55, -0.7, 0.12);
    heldHolder.add(m);
  }
  $('heldItem').innerHTML = id ? `✋ ${ITEM_DEFS[id].name} <small>[G] drop</small>` : '✋ Empty hands';
}

function pickUp(item) {
  if (item.state !== 'world') return;
  buzz(25);
  const spotPos = item.group.position.clone();
  item.group.removeFromParent();
  if (S.held) placeItem(items[S.held], spotPos.clone().setY(spotPos.y - restOf(item.id) + restOf(S.held)));
  item.state = 'held';
  item.moved = true;
  setHeld(item.id);
  sfx.pickup();
  toast(`Picked up: ${item.def.name}`);
}

function consumeHeld() {
  if (!S.held) return;
  items[S.held].state = 'used';
  setHeld(null);
}

/* ---------------- PHYSICS ----------------
   1. dropped items really fall: arc out of your hand, tumble, hit the floor, bounce and settle (thud on first impact)
   2. loose props (cans, bottles, buckets, a football) lie around the corridors: walk/run into them and they get
      kicked, tumble, roll with friction, bounce off walls and make NOISE that ghosts hear. Sneak (crouch) to push them silently. */
const fallers = [];
let props = [];
const PH = { lx: 0, lz: 0, lf: 0, init: false, noiseAt: 0 };

function startFall(item, start, end) {
  const g = item.group;
  const i = fallers.findIndex((f) => f.item === item);
  if (i >= 0) fallers.splice(i, 1);
  const base = g.rotation.clone();
  g.position.copy(start);
  fallers.push({ item, g, start: start.clone(), end: end.clone(), vy: 0.8, t: 0, t0: Math.sqrt(2 * Math.max(0.05, start.y - end.y) / 9.8) + 0.05, bounces: 0, y: start.y,
    base, tx: (Math.random() - 0.5) * 5, tz: (Math.random() - 0.5) * 5 });
}
function updateFallers(dt) {
  for (let i = fallers.length - 1; i >= 0; i--) {
    const f = fallers[i];
    if (f.item.state !== 'world') { fallers.splice(i, 1); continue; }      // picked up mid-air
    f.t += dt;
    const s = Math.min(1, f.t / f.t0), g = f.g;
    f.vy -= 9.8 * dt; f.y += f.vy * dt;
    g.position.x = f.start.x + (f.end.x - f.start.x) * s;
    g.position.z = f.start.z + (f.end.z - f.start.z) * s;
    let landed = false;
    if (f.y <= f.end.y) {
      f.y = f.end.y;
      if (f.bounces === 0) { sfx.drop(); buzz(25); }
      if (Math.abs(f.vy) > 1.1 && f.bounces < 2) { f.vy = -f.vy * 0.3; f.bounces++; if (f.bounces === 1) f.start.copy(f.end).setY(f.end.y); }
      else landed = true;
    }
    g.position.y = f.y;
    const k = f.bounces ? 0 : 1 - s;
    g.rotation.x = f.base.x + f.tx * k; g.rotation.z = f.base.z + f.tz * k;
    if (landed) { g.position.copy(f.end); g.rotation.copy(f.base); fallers.splice(i, 1); }
  }
}

const PROP_TYPES = {
  can:    { r: 0.045, lie: 0.04, mass: 0.7, noise: 10 },
  bottle: { r: 0.045, lie: 0.04, mass: 0.7, noise: 9 },
  bucket: { r: 0.17, lie: 0.15, mass: 1.5, noise: 13 },
  ball:   { r: 0.12, lie: 0.12, mass: 0.5, noise: 6 },
};
function buildProp(type) {
  const g = new THREE.Group();
  if (type === 'can') {
    const col = pick([0xb3261e, 0x1d6fd1, 0xe0b020, 0x2e8b57]);
    cylMesh(0.04, 0.04, 0.12, std({ color: col, metalness: 0.7, roughness: 0.3 }), 0, 0.06, 0, g, 12);
    cylMesh(0.036, 0.036, 0.012, MATS.metal, 0, 0.126, 0, g, 12);
  } else if (type === 'bottle') {
    cylMesh(0.034, 0.034, 0.2, std({ color: 0x7fc4a8, transparent: true, opacity: 0.7, roughness: 0.1 }), 0, 0.1, 0, g, 12);
    cylMesh(0.014, 0.02, 0.06, std({ color: 0x7fc4a8, transparent: true, opacity: 0.7, roughness: 0.1 }), 0, 0.23, 0, g, 10);
    cylMesh(0.017, 0.017, 0.02, MATS.red, 0, 0.27, 0, g, 10);
  } else if (type === 'bucket') {
    const col = pick([MATS.blue, MATS.red, MATS.yellow]);
    cylMesh(0.17, 0.12, 0.28, col, 0, 0.14, 0, g, 18);
    cylMesh(0.18, 0.18, 0.025, col, 0, 0.285, 0, g, 18);
    boxMesh(0.34, 0.012, 0.012, MATS.iron, 0, 0.33, 0, g);
  } else {
    ballMesh(0.12, MATS.white, 0, 0.12, 0, g, 16);
    for (const a of [0, 2.1, 4.2]) { const p = ballMesh(0.045, MATS.black, Math.cos(a) * 0.1, 0.12 + (a ? 0 : 0.08), Math.sin(a) * 0.1, g, 8); p.scale.set(1, 0.55, 1); }
  }
  return g;
}
function spawnProps() {
  props = [];
  for (let k = 0; k < NF; k++) {
    const n = 3 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const type = pick(['can', 'can', 'bottle', 'bucket', 'ball']);
      const x = Math.random() < 0.5 ? rand(-12.2, -4.4) : rand(4.4, 9.8), z = (Math.random() < 0.5 ? -1 : 1) * rand(0.7, 1.35);
      const g = buildProp(type);
      groupFor(k).add(g);
      g.position.set(x, k * FH + 0.012, z);
      g.rotation.y = Math.random() * 6.28;
      props.push({ g, type, ...PROP_TYPES[type], x, z, y: k * FH + 0.012, vx: 0, vz: 0, lying: false, spin: new THREE.Vector3(), q: new THREE.Quaternion() });
    }
  }
}
function propBlocked(x, z, y, r) {
  for (const c of colliders) {
    if (c.maxY <= y + 0.06 || c.minY >= y + 0.3) continue;
    if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ && colliderOn(c)) return true;
  }
  return false;
}
function updateProps2(dt) {
  if (!dt) return;
  const px = camera.position.x, pz = camera.position.z;
  const pspeed = PH.init ? Math.hypot(px - PH.lx, pz - PH.lz) / dt : 0;
  PH.lx = px; PH.lz = pz; PH.init = true;
  const sneaking = S.crouch;
  for (const p of props) {
    // --- kicked by the player ---
    const dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz);
    if (d < p.r + PLAYER_R + 0.06 && Math.abs(p.y - S.feet) < 1.1 && pspeed > 0.5 && d > 1e-3) {
      const kick = Math.min(5.8, (1.2 + pspeed * 0.95) / p.mass) * (sneaking ? 0.45 : 1);
      const along = p.vx * dx / d + p.vz * dz / d;
      if (along < kick) { p.vx = dx / d * kick + (Math.random() - 0.5) * 0.5; p.vz = dz / d * kick + (Math.random() - 0.5) * 0.5; }
      if (kick > 2.2 && S.time - PH.noiseAt > 0.35 && !sneaking) {
        PH.noiseAt = S.time;
        sfx.clang(p.type === 'bucket' ? 0.6 : p.type === 'ball' ? 0.0 : 1);
        makeNoise(new THREE.Vector3(p.x, p.y, p.z), p.noise);
      }
    }
    const sp = Math.hypot(p.vx, p.vz);
    if (sp < 0.04) { p.vx = p.vz = 0; if (!p.lying && sp === 0 && p.settle) { /* handled below */ } }
    if (sp >= 0.04) {
      let nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
      let hit = false;
      if (propBlocked(nx, p.z, p.y, p.r)) { p.vx *= -0.35; nx = p.x; hit = true; }
      if (propBlocked(nx, nz, p.y, p.r)) { p.vz *= -0.35; nz = p.z; hit = true; }
      if (hit && sp > 1.6 && S.time - PH.noiseAt > 0.3) { PH.noiseAt = S.time; sfx.clang(p.type === 'bucket' ? 0.6 : 0.8); makeNoise(new THREE.Vector3(p.x, p.y, p.z), p.noise * 0.7); }
      p.x = nx; p.z = nz;
      const gy = groundAt(p.x, p.z, p.y) + 0.012;
      p.y += (gy - p.y) * Math.min(1, dt * 14);
      // roll / tumble around the axis perpendicular to the motion
      const ang = Math.hypot(p.vx, p.vz) * dt / Math.max(0.05, p.r) * (p.type === 'ball' ? 1 : 0.55);
      const axis = new THREE.Vector3(p.vz, 0, -p.vx).normalize();
      p.g.rotateOnWorldAxis(axis, ang);
      const fr = p.type === 'ball' ? 0.8 : 2.6;
      p.vx *= Math.exp(-fr * dt); p.vz *= Math.exp(-fr * dt);
      p.lying = true; p.rested = false;
      p.g.position.set(p.x, p.y + (p.type === 'ball' ? 0 : p.lie - 0.012 * 0), p.z);
      p.settle = 0;
    } else if (p.lying && p.type !== 'ball' && !p.rested) {
      // came to rest: lie down on its side, resting on the floor (no floating buckets)
      p.rested = true;
      p.g.quaternion.setFromEuler(new THREE.Euler(0, Math.random() * 6.28, (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2, 'YXZ'));
      p.g.position.set(p.x, p.y + p.lie, p.z);
    }
  }
}

function dropHeld(silent) {
  if (!S.held) return;
  const item = items[S.held];
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
  const feet = S.feet;
  let x = camera.position.x + dir.x * 0.7, z = camera.position.z + dir.z * 0.7;
  if (segBlocked(camera.position.x, feet + 1.2, camera.position.z, x, feet + 1.2, z) || collides(x, z, feet)) {
    x = camera.position.x; z = camera.position.z;
  }
  const y = groundAt(x, z, feet) + restOf(item.id) + 0.012;
  placeItem(item, new THREE.Vector3(x, y, z));
  setHeld(null);
  if (silent) return;
  // visual: the item is tossed from your hand and falls / bounces onto the floor (sound plays on impact)
  startFall(item, new THREE.Vector3(camera.position.x + dir.x * 0.35, camera.position.y - 0.42, camera.position.z + dir.z * 0.35), new THREE.Vector3(x, y, z));
  const where = new THREE.Vector3(x, feet, z);
  if ((item.id === 'router' || item.id === 'biryani') && S.time >= item.lureAt) {
    item.lureAt = S.time + 60;
    lureGhosts(where, item);
    toast(item.id === 'biryani' ? '🍛 The smell of biryani fills the hostel...' : '📶 "FREE WI-FI" is now broadcasting...');
  } else makeNoise(where, 11);
  if (item.id === 'router' && !S.flags.wifi) toast('📶 Router is ON — connecting your phone to the Wi-Fi. Leave it down until it connects!', 4.5);
}

/* ---------------- DOORS ---------------- */
const DOOR_FLAGS = { "WARDEN'S OFFICE": 'warden', 'STORE ROOM': 'store', LIBRARY: 'library', 'SPORTS ROOM': 'sports' };

function doorPrompt(d) {
  if (d.planks) return S.held === 'hammer' ? 'Press <b>E</b> to smash the planks' : 'Boarded up — you need a <b>HAMMER</b>';
  if (d.lock) {
    const L = LOCK_INFO[d.lock];
    if (S.held !== d.lock) return `Locked — needs the <b>${L.name}</b>`;
    return d.lock === 'idcard' ? 'Press <b>E</b> to swipe the ID card' : `Press <b>E</b> to unlock with the <b>${L.name}</b>`;
  }
  return d.open ? 'Press <b>E</b> to close the door' : 'Press <b>E</b> to open the door';
}

function doorwayOccupied(d) {
  const near = (x, z, y) => Math.abs(x - d.x) < d.w / 2 + 0.3 && Math.abs(z - d.z) < 0.5 && Math.abs(y - d.y) < 1.5;
  return near(camera.position.x, camera.position.z, S.feet) || ghosts.some((g) => near(g.pos.x, g.pos.z, g.pos.y));
}

function useDoor(d) {
  const at = new THREE.Vector3(d.x, d.y, d.z);
  if (d.planks) {
    if (S.held !== 'hammer') { sfx.locked(); toast('You need a HAMMER.'); return; }
    d.planks = false; d.fall = 0.001;
    sfx.hammer(); makeNoise(at, 24);
    if (d === S.frontDoor) S.flags.frontPlanks = true; else S.flags[DOOR_FLAGS[d.name]] = true;
    toast('🔨 The planks are gone!');
    refreshObjective();
    return;
  }
  if (d.lock) {
    if (S.held !== d.lock) { sfx.locked(); toast(`Locked. You need the ${LOCK_INFO[d.lock].name}.`); return; }
    d.lock = null;
    d.lockMeshes.forEach((m) => (m.visible = false));
    consumeHeld();
    sfx.unlock(); sfx.door(); d.open = true;
    if (d === S.frontDoor) { S.flags.frontLock = true; toast('🔓 The main door is open. Now... the GATE.'); }
    else { if (DOOR_FLAGS[d.name]) S.flags[DOOR_FLAGS[d.name]] = true; toast(`🔓 ${d.name} unlocked!`); }
    refreshObjective();
    return;
  }
  if (d.open && doorwayOccupied(d)) return;
  d.open = !d.open;
  sfx.door(); makeNoise(at, 5);
}

function updateDoors(dt) {
  for (const d of doors) {
    d.amt = clamp(d.amt + (d.open ? dt : -dt) * 2.4, 0, 1);
    d.pivot.rotation.y = d.swing * d.amt * 1.65;
    if (d.fall > 0 && d.fall < 1) {
      d.fall = Math.min(1, d.fall + dt * 1.8);
      d.planksGroup.position.y = d.y - d.fall * d.fall * 0.9;
      d.planksGroup.children.forEach((c, i) => { c.rotation.x += dt * (i % 2 ? 3 : -3) * (c.geometry.type === 'BoxGeometry' ? 1 : 0); });
      if (d.fall >= 1) d.planksGroup.visible = false;
    }
  }
}

/* ---------------- SAFE ---------------- */
function buildSafe(room, x, z, face) {
  const y = room.floor * FH;
  const p = piece(x, y, z, face, room.floor);
  p.box(0, 0, 0, 0.85, 0.55, 0.65, 'darkwood');
  p.box(0, 0.55, 0, 0.8, 0.05, 0.6, 'iron');
  p.box(0, 1.2, 0, 0.8, 0.05, 0.6, 'iron');
  p.box(0, 0.55, -0.28, 0.8, 0.7, 0.04, 'iron');
  p.box(-0.38, 0.55, 0, 0.04, 0.7, 0.6, 'iron');
  p.box(0.38, 0.55, 0, 0.04, 0.7, 0.6, 'iron');
  p.col(0.85, 0.65, 1.26);
  const hinge = p.pos(-0.38, 0.31);
  const pivot = new THREE.Group();
  pivot.position.set(hinge.x, y + 0.9, hinge.z);
  pivot.rotation.y = FACE_ROT[face];
  boxMesh(0.76, 0.62, 0.05, MATS.metal, 0.38, 0, 0, pivot);
  boxMesh(0.16, 0.22, 0.02, MATS.black, 0.56, 0.04, 0.035, pivot);
  boxMesh(0.12, 0.05, 0.022, glowMat(0x33ff88, 1.2), 0.56, 0.11, 0.035, pivot);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 8, 18), MATS.iron);
  wheel.position.set(0.28, 0, 0.055); pivot.add(wheel);
  floorGroups[room.floor].add(pivot);
  const inside = p.pos(0, 0.06);
  safe = { open: false, amt: 0, pivot, face, floor: room.floor, inside: new THREE.Vector3(inside.x, y + 0.68, inside.z) };
  const hbp = p.pos(0, 0.34);
  const side = face === 'e' || face === 'w';
  const hb = hitBox(side ? 0.08 : 0.8, 0.7, side ? 0.8 : 0.08, hbp.x, y + 0.9, hbp.z, room.floor);
  addInteract(hb, () => (safe.open ? null : 'Press <b>E</b> to enter the safe code'), () => openKeypad(), { pri: 1 });
}

function openSafe() {
  safe.open = true;
  S.flags.safeOpen = true;
  items.mainkey.state = 'world';
  sfx.unlock(); sfx.door(0.25);
  toast('🔓 The safe is open!');
  refreshObjective();
}

/* ---------------- PHONE CHARGING TABLE (your room) ---------------- */
let station = null;

function buildStation() {
  const y = 2 * FH;
  addBox(-4.52, y + 1.1, HZ - 0.19, 0.24, 0.16, 0.04, 'white', { floor: 2 });
  const plug = ITEM_DEFS.charger.build();
  plug.position.set(-4.52, y + 0.87, HZ - 0.42); plug.rotation.y = Math.PI / 2; plug.visible = false;
  const phone = ITEM_DEFS.phone.build();
  phone.position.set(-4.62, y + 0.86, HZ - 0.72); phone.visible = false;
  floorGroups[2].add(plug, phone);
  station = { plug, phone, t: 0 };
  textPlane('CHARGING POINT', 0.6, 0.14, -4.0, y + 1.15, HZ - 0.18, Math.PI, 2, '#1c1a24', '#88ffcc');
  const hb = hitBox(0.75, 0.5, 0.6, -4.55, y + 1.05, HZ - 0.45, 2);
  addInteract(hb, () => {
    const F = S.flags;
    if (F.charged && !F.wifi) return `📵 Phone is charged but has <b>NO SIGNAL</b> — put the <b>WI-FI ROUTER</b> down somewhere${items.router && items.router.moved ? ` (connecting ${Math.min(99, Math.floor(S.wifiT / DIFFICULTY[difficulty].wifi * 100))}%)` : ''}`;
    if (F.charged) return 'Press <b>E</b> to check your phone';
    if (F.phoneOn) return `Charging... ${Math.floor(station.t / 25 * 100)}%`;
    if (F.charger) return S.held === 'phone' ? 'Press <b>E</b> to put the phone on charge' : 'Charger is plugged in — bring your <b>PHONE</b>';
    return S.held === 'charger' ? 'Press <b>E</b> to plug in the charger' : 'Charging point — needs <b>CHARGER</b> first, then <b>PHONE</b>';
  }, () => {
    const F = S.flags;
    if (F.charged && !F.wifi) { sfx.locked(); toast('📵 No signal. The OTP message needs Wi-Fi — find the router!'); }
    else if (F.charged) {
      F.codeRead = true; sfx.beep(1200); refreshObjective();
      openNote('📱 1 new message — WARDEN', `The safe code is  ${S.code}\n\nDo NOT share it with anyone. Especially not with your dead friends.`);
    } else if (!F.charger && S.held === 'charger') {
      consumeHeld(); F.charger = true; station.plug.visible = true; sfx.unlock(); refreshObjective();
    } else if (F.charger && !F.phoneOn && S.held === 'phone') {
      consumeHeld(); F.phoneOn = true; station.phone.visible = true; sfx.beep(600); refreshObjective();
      toast('🔋 Phone is charging. It takes a little while...');
    } else if (!F.phoneOn) { sfx.locked(); }
  });
}

/* ---------------- OBJECTIVES ---------------- */
const TASKS = [
  ['fuse', 'Fix the lift: put the FUSE in the fuse box (ground floor, beside the main door)'],
  ['charger', 'Plug the CHARGER in at the charging point (Your Room, floor 2)'],
  ['phoneOn', 'Put your PHONE on charge'],
  ['wifi', 'Find the WI-FI ROUTER and put it down so your phone can connect (ghosts will come to it!)'],
  ['codeRead', 'Check the message on your phone for the safe code'],
  ['warden', "Open the Warden's Office with the ID CARD (floor 1)"],
  ['safeOpen', 'Open the safe and take the MAIN DOOR KEY'],
  ['sports', 'Smash into the Sports Room with the HAMMER (floor 2) — RED KEY inside'],
  ['store', 'Open the Store Room with the RED KEY (ground floor) — PETROL inside'],
  ['library', 'Open the Library with the BLUE KEY (floor 3) — BOLT CUTTER inside'],
  ['frontPlanks', 'Smash the planks on the MAIN DOOR with the HAMMER'],
  ['frontLock', 'Unlock the MAIN DOOR'],
  ['generator', 'Fill the generator with PETROL and start it (yard, near the gate)'],
  ['chain', 'Cut the gate chain with the BOLT CUTTER'],
  ['padlock', 'Unlock the gate with the GATE KEY (hidden somewhere in the yard)'],
  ['escape', 'OPEN THE GATE AND ESCAPE!'],
];

function refreshObjective() {
  const next = TASKS.find(([f]) => !S.flags[f]);
  $('objective').textContent = next ? next[1] : '';
  $('taskList').innerHTML = TASKS.map(([f, text]) => `<li class="${S.flags[f] ? 'done' : ''}">${text}</li>`).join('');
  $('journalInfo').textContent = S.flags.codeRead ? `Safe code: ${S.code}` : 'Safe code: unknown';
}

/* ---------------- WORLD ANIMATION ---------------- */
function updateProps(dt) {
  updateFallers(dt);
  updateProps2(dt);
  for (const f of fans) if (f.speed) { f.blades.rotation.y += f.speed * dt; f.blades.rotation.z = Math.sin(S.time * 3 + f.wob) * 0.012; }
  for (const it of Object.values(items)) {
    if (it.state === 'world') it.group.children[it.group.children.length - 2].material.opacity = 0.22 + Math.sin(S.time * 3 + it.group.position.x) * 0.1;
  }
  if (S.flags.phoneOn && !S.flags.charged) {
    station.t += dt;
    if (station.t >= 25) {
      S.flags.charged = true; sfx.ring();
      toast(S.flags.wifi ? '📱 Your phone buzzed! (Your Room, floor 2)' : '📱 Phone is charged, but there is NO SIGNAL. Find the WI-FI ROUTER!', 4.5);
    }
  }
  const rt = items.router;
  if (!S.flags.wifi && rt && rt.state === 'world' && rt.moved) {
    S.wifiT += dt;
    if (S.wifiT >= DIFFICULTY[difficulty].wifi) {
      S.flags.wifi = true; sfx.beep(1100); refreshObjective();
      toast(S.flags.charged ? '📱 Wi-Fi connected — the OTP message arrived! (Your Room, floor 2)' : '📶 Wi-Fi connected! Now charge your phone.', 4.5);
      if (S.flags.charged) sfx.ring();
    }
  }
  if (safe.open && safe.amt < 1) {
    safe.amt = Math.min(1, safe.amt + dt);
    safe.pivot.rotation.y = FACE_ROT[safe.face] - safe.amt * 1.9;
  }
  if (gate.open && gate.amt < 1) {
    gate.amt = Math.min(1, gate.amt + dt * 0.55);
    gate.left.rotation.y = -gate.amt * 1.75;
    gate.right.rotation.y = gate.amt * 1.75;
  }
  if (S.flags.generator) {
    gen.handle.position.y = 0.45 + Math.sin(S.time * 45) * 0.012;
    if (genGain) {
      const d = Math.hypot(camera.position.x - gen.x, camera.position.z - gen.z) + Math.abs(S.feet) * 1.5;
      genGain.gain.value = 0.16 / (1 + d * 0.18);
    }
  }
}

/* ================================================================
   6. GHOSTS — 3D characters with your friends' faces
   ================================================================ */
const faceData = [];
/* where on the face crop to sample skin colour (avoids phone / hair) */
const SKIN_AT = { MUTHALIB: [[0.3, 0.6], [0.72, 0.6], [0.5, 0.48]], SHIFANA: [[0.36, 0.13], [0.5, 0.1], [0.64, 0.13]] };

/* guess where the face is in a photo the player uploaded (full-body cut-out, half body, portrait or close-up) */
function guessFaceBox(img) {
  const w = img.width, h = img.height;
  const c = document.createElement('canvas');
  c.width = 64; c.height = Math.max(8, Math.round(64 * h / w));
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, c.width, c.height);
  let l = 0, r = c.width - 1, t = 0, b = c.height - 1;
  try {
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let hasAlpha = false, L = c.width, R = 0, T = c.height, B = 0;
    for (let yy = 0; yy < c.height; yy++) for (let xx = 0; xx < c.width; xx++) {
      const a = d[(yy * c.width + xx) * 4 + 3];
      if (a < 250) hasAlpha = true;
      if (a > 40) { L = Math.min(L, xx); R = Math.max(R, xx); T = Math.min(T, yy); B = Math.max(B, yy); }
    }
    if (hasAlpha && R > L && B > T) { l = L; r = R; t = T; b = B; }
  } catch (e) { /* keep whole image */ }
  const sx = w / c.width, sy = h / c.height;
  const bx = l * sx, bw = (r - l + 1) * sx, by = t * sy, bh = (b - t + 1) * sy;
  const sa = bh / bw;
  const [fhK, cyK] = sa <= 1.1 ? [0.8, 0.46] : sa <= 1.45 ? [0.5, 0.38] : sa <= 1.9 ? [0.28, 0.2] : [0.14, 0.09];
  const fhPx = fhK * bh, fwPx = Math.min(fhPx * 0.8, bw);
  return [(bx + bw / 2) / w, (by + cyK * bh) / h, fwPx / w, fhPx / h, 0];
}

function makeFace(img, def, box = def.face, custom = false) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const x = c.getContext('2d');
  if (img) {
    const [fx, fy, fw, fh, tilt] = box;
    x.save();
    x.translate(128, 160);
    x.scale(256 / (fw * img.width), 320 / (fh * img.height));
    x.rotate(-tilt * Math.PI / 180);
    x.translate(-fx * img.width, -fy * img.height);
    x.drawImage(img, 0, 0);
    x.restore();
  } else {                                   // photo missing: cartoon ghost face
    x.fillStyle = '#d9d9ea'; x.fillRect(0, 0, 256, 320);
    x.fillStyle = '#0a0a12';
    for (const ex of [80, 176]) { x.beginPath(); x.ellipse(ex, 125, 24, 34, 0, 0, 7); x.fill(); }
    x.beginPath(); x.ellipse(128, 235, 34, 48, 0, 0, 7); x.fill();
    x.fillStyle = def.color;
    for (const ex of [80, 176]) { x.beginPath(); x.arc(ex, 128, 9, 0, 7); x.fill(); }
  }
  let skin = 'rgb(160,110,88)';
  try {
    const sum = [0, 0, 0]; let n = 0;
    for (const [u, v] of (!custom && SKIN_AT[def.defaultName || def.name]) || [[0.28, 0.62], [0.72, 0.62], [0.5, 0.45]]) {
      const d = x.getImageData(u * 256 - 6, v * 320 - 6, 12, 12).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; n++; }
    }
    if (n) skin = `rgb(${sum.map((s) => Math.round(s / n)).join(',')})`;
  } catch (e) { /* opened from file:// — keep default colour */ }
  // soft oval edge so the photo melts into the 3D head
  x.globalCompositeOperation = 'destination-in';
  x.translate(128, 160); x.scale(1, 1.25);
  const g = x.createRadialGradient(0, 0, 92, 0, 0, 126);
  g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(-128, -128, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, skin };
}

function loadFaces() {
  return Promise.all(GHOST_DEFS.map((def, i) => new Promise((resolve) => {
    const img = new Image();
    const url = def.img;
    img.onload = () => { if (url === def.img) faceData[i] = makeFace(img, def, def.custom ? guessFaceBox(img) : def.face, def.custom); resolve(); };
    img.onerror = () => { faceData[i] = makeFace(null, def); resolve(); };
    img.src = def.img;
  })));
}

/* called by custom-ghosts.js when the player picks their own photo (or resets it) */
function setCustomFace(idx, url) {
  const def = GHOST_DEFS[idx];
  if (!def || !url) return;
  def.custom = url !== def.defaultImg;
  def.img = url;
  const img = new Image();
  img.onload = () => { faceData[idx] = makeFace(img, def, def.custom ? guessFaceBox(img) : def.face, def.custom); };
  img.src = url;
}

/* a sphere with only the triangles keep(x,y,z) accepts — used for hair and hijab */
function shell(rx, ry, rz, keep, mat) {
  const g = new THREE.SphereGeometry(1, 40, 30);
  const p = g.attributes.position, idx = g.index.array, out = [];
  for (let t = 0; t < idx.length; t += 3) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) { x += p.getX(idx[t + k]) / 3; y += p.getY(idx[t + k]) / 3; z += p.getZ(idx[t + k]) / 3; }
    if (keep(x, y, z)) out.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  g.setIndex(out);
  g.scale(rx, ry, rz);
  return new THREE.Mesh(g, mat);
}

function buildCharacter(idx) {
  const def = GHOST_DEFS[idx], L = def.look, face = faceData[idx];
  const mk = (color) => {
    const m = std({ color, emissive: color, emissiveIntensity: 0.16, roughness: 0.85 });
    return m;
  };
  const tint = new THREE.Color(0xd2ccd2);
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(face.skin).multiply(tint), toneMapped: false });
  const skin = mk(new THREE.Color(face.skin));
  let shirt = mk(new THREE.Color(L.shirt));
  if (L.stripes) {
    const t = canvasTex(128, 128, (x) => {
      x.fillStyle = L.shirt; x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#9d968e';
      for (let i = 0; i < 128; i += 8) x.fillRect(i, 0, 2, 128);
    });
    t.repeat.set(2, 1);
    shirt = std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.16 });
  }
  const pants = mk(new THREE.Color(L.pants));
  const hair = mk(new THREE.Color(L.hair));
  hair.side = THREE.DoubleSide;
  const shoe = mk(new THREE.Color('#101015'));
  const white = mk(new THREE.Color('#e8e8ee'));

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const legs = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.11, 0.84, 0);
    cylMesh(0.092, 0.07, 0.78, pants, 0, -0.39, 0, g);
    boxMesh(0.14, 0.09, 0.27, shoe, 0, -0.795, 0.05, g);
    body.add(g);
    return g;
  });
  boxMesh(0.36, 0.15, 0.22, pants, 0, 0.86, 0, body);
  boxMesh(0.38, 0.045, 0.235, shoe, 0, 0.93, 0, body);
  const torso = cylMesh(0.232, 0.19, 0.46, shirt, 0, 1.14, 0, body, 18);
  torso.scale.z = 0.66;
  const shoulders = ballMesh(0.25, shirt, 0, 1.355, 0, body, 20);
  shoulders.scale.set(1.08, 0.34, 0.63);
  cylMesh(0.06, 0.068, 0.14, skin, 0, 1.45, 0, body);

  const rolled = L.sleeves === 'rolled';
  const arms = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.295, 1.34, 0);
    g.rotation.z = s * 0.09;
    cylMesh(0.068, 0.055, 0.31, shirt, 0, -0.14, 0, g);
    const fore = new THREE.Group();
    fore.position.y = -0.29;
    g.add(fore);
    cylMesh(0.052, 0.04, 0.27, rolled ? skin : shirt, 0, -0.13, 0, fore);
    if (rolled) cylMesh(0.062, 0.062, 0.07, shirt, 0, -0.02, 0, fore);
    const hand = ballMesh(0.055, skin, 0, -0.31, 0, fore);
    hand.scale.set(0.85, 1.2, 0.6);
    body.add(g);
    g.userData.fore = fore;
    return g;
  });

  // ---- head: skin ball + the real face wrapped on the front ----
  const rx = 0.182, ry = 0.228, rz = 0.175;
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  body.add(head);
  const skull = ballMesh(1, headMat, 0, 0, 0, head, 32);
  skull.scale.set(rx, ry, rz);
  const fg = new THREE.PlaneGeometry(2 * rx * 0.97, 2 * ry * 0.98, 36, 44);
  const fp = fg.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), y = fp.getY(i);
    const d = Math.max(0, 1 - (x / rx) ** 2 - (y / ry) ** 2);
    const nose = 0.024 * Math.exp(-((x / 0.028) ** 2 + ((y + 0.025) / 0.048) ** 2));
    fp.setZ(i, rz * Math.sqrt(d) + 0.006 + nose);
  }
  const faceMesh = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: face.tex, color: tint, transparent: true, alphaTest: 0.02, toneMapped: false }));
  head.add(faceMesh);
  if (L.style !== 'hijab') for (const s of [-1, 1]) {
    const ear = ballMesh(1, headMat, s * rx * 0.99, -0.01, -0.01, head, 10);
    ear.scale.set(0.028, 0.048, 0.03);
  }

  const shortHair = (x, y, z) => y > -0.25 && !(z > 0.2 && y < 0.67) && !(Math.abs(x) > 0.72 && y < 0.18 && z > -0.35);
  if (L.style === 'short' || L.style === 'quiff' || L.style === 'headphones') {
    head.add(shell(rx * 1.08, ry * 1.08, rz * 1.09, shortHair, hair));
    if (L.style === 'quiff') for (let i = -2; i <= 2; i++) {
      const q = ballMesh(1, hair, i * 0.05, ry * 0.95 - Math.abs(i) * 0.012, rz * 0.45, head, 12);
      q.scale.set(0.055, 0.05 - Math.abs(i) * 0.006, 0.08);
    }
  }
  if (L.style === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(rx * 1.2, 0.024, 10, 36, Math.PI), mk(new THREE.Color('#10142a')));
    band.scale.y = 1.25; band.position.set(0, 0.02, -0.015); head.add(band);
    for (const s of [-1, 1]) {
      const cup = cylMesh(0.092, 0.092, 0.075, mk(new THREE.Color('#1a2040')), s * (rx + 0.035), -0.005, -0.015, head, 20);
      cup.rotation.z = Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 8, 20), glowMat(0x33ffaa, 1.3));
      ring.rotation.y = Math.PI / 2; ring.position.set(s * (rx + 0.075), -0.005, -0.015); head.add(ring);
    }
  }
  if (L.style === 'curlyMid' || L.style === 'curlyLong') {
    head.add(shell(rx * 1.08, ry * 1.08, rz * 1.09, (x, y, z) => y > -0.55 && !(z > 0.18 && y < 0.67 && Math.abs(x) < 0.93) && !(z > 0.55 && y < 0.67), hair));
    const low = L.style === 'curlyLong' ? -0.36 : -0.24;
    for (let a = 1.45; a <= 4.85; a += 0.28) {
      for (let y = 0.07; y >= low; y -= 0.07) {
        const spread = 1.08 + (0.07 - y) * 0.55;
        ballMesh(rand(0.042, 0.062), hair, Math.sin(a) * rx * spread + rand(-0.012, 0.012), y + rand(-0.02, 0.02), Math.cos(a) * rz * spread, head, 8);
      }
    }
  }
  if (L.style === 'hijab') {
    head.add(shell(rx * 1.13, ry * 1.13, rz * 1.16, (x, y, z) => y > -0.93 && !(z > 0.12 && (x / 0.78) ** 2 + ((y + 0.1) / 0.86) ** 2 < 1), hair));
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.3, 0.27, 28, 1, true), hair);
    drape.position.set(0, 1.39, 0); drape.scale.z = 0.75; body.add(drape);
    const tail = boxMesh(0.14, 0.52, 0.03, hair, -0.09, 1.09, 0.172, body);
    tail.rotation.z = -0.07;
  }

  // ---- outfit details ----
  if (L.extra === 'backpack') {
    const bag = mk(new THREE.Color('#1c2d5a'));
    boxMesh(0.34, 0.44, 0.17, bag, 0, 1.14, -0.235, body);
    boxMesh(0.05, 0.48, 0.02, shoe, -0.15, 1.17, 0.163, body);
    for (let i = 0; i < 4; i++) ballMesh(0.011, white, 0.0, 1.32 - i * 0.1, 0.155, body, 8);
    cylMesh(0.047, 0.047, 0.04, shoe, 0, -0.23, 0, arms[1].userData.fore);
  }
  if (L.extra === 'handphone') {
    boxMesh(0.09, 0.17, 0.022, shoe, 0.0, -0.37, 0.045, arms[0].userData.fore);
    boxMesh(0.075, 0.145, 0.004, glowMat(0x3377ff, 1.6), 0.0, -0.37, 0.059, arms[0].userData.fore);
    for (const s of [-1, 1]) { const c = boxMesh(0.09, 0.05, 0.015, shirt, s * 0.055, 1.385, 0.14, body); c.rotation.z = s * -0.5; }
  }
  if (L.extra === 'selfie') {
    const bag = mk(new THREE.Color('#14182a'));
    boxMesh(0.04, 0.55, 0.02, bag, -0.2, 1.12, 0.165, body);
    boxMesh(0.1, 0.3, 0.14, bag, -0.29, 0.92, 0.02, body);
    const phone = new THREE.Group();
    phone.position.set(0.075, -0.08, rz + 0.075);
    head.add(phone);
    boxMesh(0.35, 0.21, 0.032, new THREE.MeshBasicMaterial({ color: 0xbfc99a }), 0, 0, 0, phone);
    for (let i = 0; i < 3; i++) {
      const lens = cylMesh(0.018, 0.018, 0.012, shoe, -0.135 + i * 0.043, 0.055, 0.02, phone, 14);
      lens.rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 4; i++) {
      const fin = cylMesh(0.017, 0.017, 0.1, skin, 0.15, 0.06 - i * 0.042, 0.028, phone, 8);
      fin.rotation.z = Math.PI / 2;
    }
  }
  if (L.extra === 'pearls') {
    const pearl = glowMat(0xf4efe6, 0.45);
    for (let i = 0; i <= 10; i++) {
      const a = -1.25 + i * 0.25;
      ballMesh(0.015, pearl, Math.sin(a) * 0.17, 1.375 - Math.cos(a) * 0.105, 0.162 - Math.abs(Math.sin(a)) * 0.02, body, 8);
    }
    const frill = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 28, Math.PI), shirt);
    frill.rotation.z = Math.PI; frill.position.set(0, 1.36, 0.135); body.add(frill);
  }
  if (L.extra === 'blazer') {
    const inner = new THREE.Shape();
    inner.moveTo(-0.085, 1.39); inner.lineTo(0.085, 1.39); inner.lineTo(0, 1.1); inner.closePath();
    const v = new THREE.Mesh(new THREE.ShapeGeometry(inner), white);
    v.position.z = 0.164; body.add(v);
    const lapel = mk(new THREE.Color('#1f65b0'));
    for (const s of [-1, 1]) { const l = boxMesh(0.045, 0.32, 0.015, lapel, s * 0.058, 1.245, 0.17, body); l.rotation.z = s * -0.29; }
    boxMesh(0.07, 0.035, 0.012, white, 0.125, 1.21, 0.157, body);
    ballMesh(0.016, shoe, 0, 1.06, 0.142, body, 8);
    cylMesh(0.047, 0.047, 0.04, shoe, 0, -0.23, 0, arms[1].userData.fore);
  }

  // ---- ghostly aura + name tag ----
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: def.color, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false }));
  aura.position.set(0, 1.15, -0.12);
  aura.scale.set(1.5, 2.3, 1);
  root.add(aura);
  const tagTex = canvasTex(256, 64, (x) => {
    x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText(def.name, 128, 32);
    x.fillStyle = def.color; x.fillText(def.name, 128, 32);
  }, false);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthWrite: false }));
  tag.position.set(0, 2.08, 0);
  tag.scale.set(0.9, 0.225, 1);
  root.add(tag);

  return { root, body, head, arms, legs, aura, tag, selfie: L.extra === 'selfie' };
}

function poseCharacter(g, moving, chasing) {
  const c = g.model, t = S.time + g.phase;
  const swing = Math.sin(g.walk) * 0.55 * moving;
  c.legs[0].rotation.x = swing;
  c.legs[1].rotation.x = -swing;
  c.arms.forEach((a, i) => {
    const s = i ? 1 : -1;
    if (c.selfie && i === 1) {                       // Shifana never puts the phone down
      a.rotation.set(-1.25, 0, -0.15); a.userData.fore.rotation.x = -1.7;
    } else if (chasing) {                            // zombie reach
      a.rotation.set(-1.4 + Math.sin(t * 9 + i * 2) * 0.16, 0, s * 0.05); a.userData.fore.rotation.x = -0.25;
    } else {
      a.rotation.set(-s * swing * 0.65, 0, s * 0.1); a.userData.fore.rotation.x = -0.15;
    }
  });
  c.head.rotation.z = chasing ? Math.sin(t * 7) * 0.17 : Math.sin(t * 1.3) * 0.08 + (Math.sin(t * 0.37) > 0.96 ? 0.35 : 0);
  c.body.position.y = Math.abs(Math.cos(g.walk)) * 0.035 * moving + Math.sin(t * 2) * 0.012;
  c.body.rotation.x = chasing ? 0.09 : 0;
}

/* ---------------- NAVIGATION GRID + A* ---------------- */
const CELL = 0.5;
const NX = Math.round((YARD.x1 - YARD.x0) / CELL), NZ = Math.round((YARD.z1 - YARD.z0) / CELL);
let navGrid = [], navDoor = [];

const cellX = (i) => YARD.x0 + ((i % NX) + 0.5) * CELL;
const cellZ = (i) => YARD.z0 + (Math.floor(i / NX) + 0.5) * CELL;
const cellAt = (x, z) => clamp(Math.floor((z - YARD.z0) / CELL), 0, NZ - 1) * NX + clamp(Math.floor((x - YARD.x0) / CELL), 0, NX - 1);

function buildNav() {
  navGrid = []; navDoor = [];
  const R = 0.25;
  for (let k = 0; k < NF; k++) {
    const grid = new Uint8Array(NX * NZ), dref = new Array(NX * NZ).fill(null);
    for (let i = 0; i < NX * NZ; i++) {
      const x = cellX(i), z = cellZ(i);
      if (k > 0 && (Math.abs(x) > HX - 0.2 || Math.abs(z) > HZ - 0.2)) grid[i] = 1;
      else if (Math.abs(x) < 2.1 && z < ST.zf + 0.15 && z > -HZ) grid[i] = 1;          // stairs use stair links
      else if (x > EL.x - 0.2 && x < HX && Math.abs(z) < EL.hz + 0.2) grid[i] = 1;    // ghosts don't ride lifts
    }
    for (const c of colliders) {
      if (c.lift !== undefined || c.gate) continue;
      if (c.maxY <= k * FH + 0.25 || c.minY >= k * FH + 1.5) continue;
      const a = cellAt(c.minX - R, c.minZ - R), b = cellAt(c.maxX + R, c.maxZ + R);
      for (let iz = Math.floor(a / NX); iz <= Math.floor(b / NX); iz++) {
        for (let ix = a % NX; ix <= b % NX; ix++) {
          const i = iz * NX + ix, x = cellX(i), z = cellZ(i);
          if (x < c.minX - R || x > c.maxX + R || z < c.minZ - R || z > c.maxZ + R) continue;
          if (c.door) dref[i] = c.door; else grid[i] = 1;
        }
      }
    }
    navGrid.push(grid); navDoor.push(dref);
  }
}

function passable(k, i) {
  if (navGrid[k][i]) return false;
  const d = navDoor[k][i];
  return !d || d.open || (!d.lock && !d.planks);
}

function nearestFree(k, x, z) {
  const s = cellAt(x, z);
  if (passable(k, s)) return s;
  const sx = s % NX, sz = Math.floor(s / NX), y = k * FH + 1.2;
  let best = -1, bd = 1e9;
  for (let r = 1; r <= 7; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const ix = sx + dx, iz = sz + dz;
      if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue;
      const i = iz * NX + ix;
      if (!passable(k, i)) continue;
      let d = Math.hypot(cellX(i) - x, cellZ(i) - z);
      if (segBlocked(x, y, z, cellX(i), y, cellZ(i))) d += 10;       // prefer same side of a wall
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0 && bd < r * CELL) break;
  }
  return best;
}

const gScore = new Float32Array(NX * NZ), came = new Int32Array(NX * NZ), closed = new Uint8Array(NX * NZ);

function lineFree(k, ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15);
  for (let j = 1; j <= n; j++) if (!passable(k, cellAt(ax + (bx - ax) * j / n, az + (bz - az) * j / n))) return false;
  return true;
}

function findPath(k, sx, sz, tx, tz) {
  const start = nearestFree(k, sx, sz), goal = nearestFree(k, tx, tz);
  if (start < 0 || goal < 0) return [];
  gScore.fill(1e9); closed.fill(0); came.fill(-1);
  const heap = [];
  const push = (i, f) => {
    let n = heap.length;
    heap.push([f, i]);
    while (n > 0) { const p = (n - 1) >> 1; if (heap[p][0] <= f) break; heap[n] = heap[p]; n = p; }
    heap[n] = [f, i];
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let n = 0;
      for (;;) {
        let c = 2 * n + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[n] = heap[c]; n = c;
      }
      heap[n] = last;
    }
    return top[1];
  };
  const gx = goal % NX, gz = Math.floor(goal / NX);
  gScore[start] = 0; push(start, 0);
  let found = false;
  while (heap.length) {
    const i = pop();
    if (i === goal) { found = true; break; }
    if (closed[i]) continue;
    closed[i] = 1;
    const ix = i % NX, iz = Math.floor(i / NX);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const jx = ix + dx, jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ) continue;
      const j = jz * NX + jx;
      if (closed[j] || !passable(k, j)) continue;
      if (dx && dz && (!passable(k, iz * NX + jx) || !passable(k, jz * NX + ix))) continue;
      const g = gScore[i] + (dx && dz ? 1.414 : 1) + (navDoor[k][j] && !navDoor[k][j].open ? 2 : 0);
      if (g < gScore[j]) {
        gScore[j] = g; came[j] = i;
        const hx = Math.abs(jx - gx), hz = Math.abs(jz - gz);
        push(j, g + Math.max(hx, hz) + 0.414 * Math.min(hx, hz));
      }
    }
  }
  if (!found) return [];
  const cells = [];
  for (let i = goal; i >= 0; i = came[i]) cells.push({ x: cellX(i), z: cellZ(i) });
  cells.reverse();
  // straighten the path
  const out = [];
  let ax = sx, az = sz, j = 0;
  while (j < cells.length) {
    let far = j;
    for (let m = cells.length - 1; m > j; m--) if (lineFree(k, ax, az, cells[m].x, cells[m].z)) { far = m; break; }
    out.push(cells[far]);
    ax = cells[far].x; az = cells[far].z;
    j = far + 1;
  }
  return out;
}

/* ---------------- GHOST BRAIN ---------------- */
// corridor spawn points on every floor (floor, x, z); each ghost picks a random free one far from the player, every day
const SPAWNS = [];
for (let k = 0; k < NF; k++) for (const x of [-11, -6.5, 6, 9.2]) SPAWNS.push([k, x, 0]);

function stairPoints(k) {
  const a = k * FH, m = a + HALF, t = a + FH;
  return [[-1, a, ST.zf + 0.6], [-1, a, ST.zf], [-1, m, ST.zl], [-0.75, m, -8.9], [0.75, m, -8.9], [1, m, ST.zl], [1, t, ST.zf], [1, t, ST.zf + 0.6]]
    .map((p) => new THREE.Vector3(...p));
}

function spawnGhosts() {
  const list = selectedGhostIndices.slice();
  const need = DIFFICULTY[difficulty].minGhosts || 0;
  // nightmare: the hostel always has at least 4 ghosts, extra ones are picked at random (your selection is not changed)
  while (list.length < need && list.length < GHOST_DEFS.length) {
    const left = GHOST_DEFS.map((d, i) => i).filter((i) => !list.includes(i));
    list.push(pick(left));
  }
  spawnTaken = [];
  ghosts = list.map((idx, n) => {
    const model = buildCharacter(idx);
    world.add(model.root);
    const g = {
      idx, def: GHOST_DEFS[idx], model, pos: new THREE.Vector3(), target: new THREE.Vector3(), last: new THREE.Vector3(),
      heading: 0, walk: 0, phase: rand(0, 6), voiceCd: 0, spawn: n,
    };
    resetGhost(g, DIFFICULTY[difficulty].wait || 9);
    return g;
  });
}

let spawnTaken = [];
function resetAllGhosts(wait) { spawnTaken = []; ghosts.forEach((g) => resetGhost(g, wait)); }
function resetGhost(g, wait) {
  const px = camera.position.x, pz = camera.position.z, pf = Math.round(S.feet / FH);
  const free = SPAWNS.filter(([k, x, z]) => !spawnTaken.some(([tk, tx]) => tk === k && Math.abs(tx - x) < 3) && (k !== pf || Math.hypot(px - x, pz - z) > 14));
  const [k, x, z] = pick(free.length ? free : SPAWNS);
  spawnTaken.push([k, x]);
  g.pos.set(x, k * FH, z);
  Object.assign(g, { state: 'wander', path: [], stair: null, lose: 0, knows: null, wait, repath: 0, searchT: 0, pause: 0, lure: null, heading: x < 0 ? Math.PI / 2 : -Math.PI / 2 });
  g.target.copy(g.pos);
  syncGhost(g);
}

function syncGhost(g) {
  g.model.root.position.copy(g.pos);
  g.model.root.rotation.y = g.heading;
}

function newDestination(g) {
  const r = Math.random();
  const k = r < 0.4 ? S.floor : r < 0.75 ? floorOfFeet(g.pos.y) : Math.floor(rand(0, NF));
  const yardOpen = S.frontDoor.open;
  const playerOut = camera.position.z > HZ + 0.5;
  if (k === 0 && yardOpen && Math.random() < (playerOut ? 0.75 : 0.25)) {
    g.target.set(rand(-15, 15), 0, rand(12, 25));
  } else if (Math.random() < 0.55) {
    const list = rooms.filter((rm) => rm.floor === k && !rm.door.lock && !rm.door.planks);
    const rm = pick(list);
    g.target.set(rm.x0 + 3 + rand(-1, 1), k * FH, rm.side === 'n' ? rand(-6.5, -4) : rand(4, 6.5));
  } else {
    g.target.set(rand(-12, 9), k * FH, rand(-1, 1));
  }
  g.repath = 0;
}

function canSee(g) {
  if (S.hiding || g.wait > 0) return false;
  const cfg = DIFFICULTY[difficulty];
  if (Math.abs(g.pos.y - S.feet) > 2) return false;
  const dx = camera.position.x - g.pos.x, dz = camera.position.z - g.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > cfg.view * (S.crouch ? 0.6 : 1) * (S.flashOn ? 1.15 : 0.75)) return false;
  if (dist > (S.crouch ? 1.4 : 2.2)) {
    let diff = Math.atan2(dx, dz) - g.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > cfg.angle) return false;
  }
  return !segBlocked(g.pos.x, g.pos.y + 1.55, g.pos.z, camera.position.x, S.feet + (S.crouch ? 0.9 : 1.5), camera.position.z);
}

function makeNoise(pos, radius) {
  const cfg = DIFFICULTY[difficulty];
  for (const g of ghosts) {
    if (g.state === 'chase' || g.state === 'lure' || g.state === 'eat') continue;
    const d = Math.hypot(pos.x - g.pos.x, pos.z - g.pos.z) + Math.abs(pos.y - g.pos.y) * 1.6;
    if (d < radius * cfg.hear) { g.state = 'investigate'; g.target.copy(pos); g.repath = 0; g.pause = 0; }
  }
}

function lureGhosts(pos, item) {
  for (const g of ghosts) {
    g.state = 'lure'; g.lure = item; g.target.copy(pos); g.repath = 0; g.knows = null; g.lose = 0;
  }
}

function moveGhost(g, goal, speed, dt) {
  const before = g.pos.clone();
  let arrived = false;
  if (g.stair) {
    const p = g.stair.pts[g.stair.i];
    const d = g.pos.distanceTo(p), step = speed * 0.85 * dt;
    if (d <= step) { g.pos.copy(p); if (++g.stair.i >= g.stair.pts.length) { g.stair = null; g.repath = 0; } }
    else g.pos.addScaledVector(p.clone().sub(g.pos).normalize(), step);
    arrived = goal.z < ST.zf && g.pos.distanceTo(goal) < 0.6;
  } else {
    const k = floorOfFeet(g.pos.y);
    let gk = floorOfFeet(goal.y);
    // goal is part-way up the stairs: walk the whole flight to get to it
    if (Math.abs(goal.x) < 2 && goal.z < ST.zf && goal.y > 0.2) {
      const low = Math.min(NF - 2, Math.floor(goal.y / FH));
      const between = goal.y - low * FH;
      if (between > 0.2 && between < FH - 0.2) gk = k <= low ? low + 1 : low;
    }
    let tx = goal.x, tz = goal.z;
    if (k !== gk) {
      const up = gk > k;
      tx = up ? -1 : 1; tz = ST.zf + 0.6;
      if (Math.hypot(g.pos.x - tx, g.pos.z - tz) < 0.35) {
        const pts = stairPoints(up ? k : k - 1);
        g.stair = { pts: up ? pts : pts.reverse(), i: 0 };
      }
    }
    if (!g.stair) {
      g.repath -= dt;
      if (g.repath <= 0) {
        g.path = findPath(k, g.pos.x, g.pos.z, tx, tz);
        g.repath = g.state === 'chase' ? 0.35 : 1.5;
      }
      let step = speed * dt;
      while (step > 0 && g.path.length) {
        const w = g.path[0];
        const dx = w.x - g.pos.x, dz = w.z - g.pos.z, d = Math.hypot(dx, dz);
        if (d <= step) { g.pos.x = w.x; g.pos.z = w.z; step -= d; g.path.shift(); }
        else { g.pos.x += dx / d * step; g.pos.z += dz / d * step; step = 0; }
      }
      g.pos.y += (k * FH - g.pos.y) * Math.min(1, dt * 10);
      arrived = k === gk && !g.path.length;
    }
  }
  const mx = g.pos.x - before.x, mz = g.pos.z - before.z;
  if (Math.hypot(mx, mz) > 0.002) {
    const want = Math.atan2(mx, mz);
    g.heading += Math.atan2(Math.sin(want - g.heading), Math.cos(want - g.heading)) * Math.min(1, dt * 10);
    // open doors on the way
    if (!g.stair) {
      const d = navDoor[floorOfFeet(g.pos.y)][cellAt(g.pos.x + Math.sin(want) * 0.6, g.pos.z + Math.cos(want) * 0.6)];
      if (d && !d.open && !d.lock && !d.planks) {
        d.open = true;
        const far = Math.hypot(d.x - camera.position.x, d.z - camera.position.z) + Math.abs(d.y - S.feet) * 2;
        sfx.door(0.2 / (1 + far * 0.15));
      }
    }
    g.walk += before.distanceTo(g.pos) * 4.2;
  }
  return arrived;
}

function updateGhost(g, dt) {
  const cfg = DIFFICULTY[difficulty];
  g.voiceCd -= dt;
  if (g.wait > 0) { g.wait -= dt; poseCharacter(g, 0, false); syncGhost(g); return; }

  const dist = Math.hypot(camera.position.x - g.pos.x, camera.position.z - g.pos.z);
  const dy = Math.abs(S.feet - g.pos.y);
  const distracted = g.state === 'lure' || g.state === 'eat';
  const sees = (!distracted || (dist < 1.6 && dy < 1.2)) && canSee(g);

  if (sees) {
    if (g.state !== 'chase') {
      g.state = 'chase'; g.repath = 0;
      if (g.voiceCd <= 0) { g.voiceCd = 14; playVoice(g.idx, 0.9 / (1 + dist * 0.15), () => sfx.growl(0.22)); toast(`${g.def.name} SAW YOU! RUN!`, 2); }
    }
    g.lose = 0;
  }

  const before = g.pos.clone();
  let speed = cfg.wander;

  switch (g.state) {
    case 'chase': {
      speed = cfg.chase;
      if (!sees) g.lose += dt;
      if (sees || g.lose < 1.2) g.last.set(camera.position.x, S.feet, camera.position.z);
      if (g.knows) {
        if (S.hiding !== g.knows) g.knows = null;
        else {
          g.last.copy(g.knows.exit); g.lose = Math.min(g.lose, 1.5);
          if (Math.hypot(g.knows.exit.x - g.pos.x, g.knows.exit.z - g.pos.z) < 0.9 && Math.abs(g.knows.exit.y - g.pos.y) < 1) { onCaught(g); return; }
        }
      }
      const there = moveGhost(g, g.last, speed, dt);
      if (g.lose > cfg.lose || (there && !sees && g.lose > 2)) { g.state = 'search'; g.searchT = 3.5; }
      break;
    }
    case 'investigate':
      speed = cfg.wander * 1.6;
      if (moveGhost(g, g.target, speed, dt)) { g.state = 'search'; g.searchT = 3.5; }
      break;
    case 'search':
      g.searchT -= dt;
      g.heading += Math.sin(S.time * 2 + g.phase) * dt * 2.4;
      if (g.searchT <= 0) { g.state = 'wander'; newDestination(g); }
      break;
    case 'lure':
      speed = cfg.chase * 0.85;
      if (moveGhost(g, g.target, speed, dt)) { g.state = 'eat'; g.searchT = 16; }
      break;
    case 'eat':
      g.searchT -= dt;
      g.heading = Math.atan2(g.target.x - g.pos.x, g.target.z - g.pos.z);
      if (g.searchT <= 0) {
        if (g.lure && g.lure.id === 'biryani' && g.lure.state === 'world' && g.lure.group.position.distanceTo(g.lure.home) > 0.2) {   // eaten! a new plate appears in the kitchen
          g.lure.group.removeFromParent();
          placeItem(g.lure, g.lure.home.clone());
          toast('🍛 The biryani is finished. More in the kitchen...');
        }
        g.state = 'wander'; newDestination(g);
      }
      break;
    default:
      if (g.pause > 0) { g.pause -= dt; if (g.pause <= 0) newDestination(g); }
      else if (moveGhost(g, g.target, speed, dt)) g.pause = rand(0.3, 1.8);
  }

  const moved = Math.hypot(g.pos.x - before.x, g.pos.z - before.z) > 0.001 ? 1 : 0;
  poseCharacter(g, moved, g.state === 'chase');
  g.model.aura.material.color.set(g.state === 'chase' ? 0xff1111 : g.def.color);
  g.model.aura.material.opacity = g.state === 'chase' ? 0.32 : 0.17;
  syncGhost(g);

  if (!S.hiding && !S.scare && dist < (distracted ? 0.6 : 0.85) && dy < 1.1 &&
      !segBlocked(g.pos.x, g.pos.y + 1.2, g.pos.z, camera.position.x, S.feet + 1.2, camera.position.z)) onCaught(g);
}

/* ---------------- JUMPSCARE ---------------- */
function onCaught(g) {
  if (S.scare || S.over) return;
  S.caught[g.idx] = (S.caught[g.idx] || 0) + 1;      // 'most catched ghost' counter for the score card
  S.lastCatcher = g.idx;
  buzz([180, 60, 320]);
  if (S.modal) closeModal();
  if (S.hiding) exitHide();
  const dx = g.pos.x - camera.position.x, dz = g.pos.z - camera.position.z;
  const d = Math.hypot(dx, dz);
  const yaw = d > 0.05 ? Math.atan2(-dx, -dz) : camera.rotation.y;
  camera.rotation.set(0, yaw, 0, 'YXZ');
  dropHeld(true);
  S.scare = { g, t: 0, shown: false, yaw, d0: clamp(d, 0.55, 0.9) };
  flashLight.intensity = 0;
  scareLight.intensity = 2.4;
  g.model.tag.visible = false;
  $('toast').classList.remove('on');
  sfx.scream();
  playVoice(g.idx, 1, null);
}

function updateScare(dt) {
  const sc = S.scare, g = sc.g;
  sc.t += dt;
  if (sc.t < 1.15) {
    const fx = -Math.sin(sc.yaw), fz = -Math.cos(sc.yaw);
    const d = sc.d0 + (0.5 - sc.d0) * Math.min(1, sc.t / 0.3);
    const k = 0.03;
    g.model.root.position.set(camera.position.x + fx * d + rand(-k, k), S.camY - 1.66 + rand(-k, k), camera.position.z + fz * d);
    g.model.root.rotation.y = sc.yaw;
    g.walk += dt * 20;
    poseCharacter(g, 0, true);
    camera.rotation.set(rand(-0.025, 0.025), sc.yaw + rand(-0.025, 0.025), rand(-0.04, 0.04), 'YXZ');
  } else if (!sc.shown) {
    sc.shown = true;
    $('scareImg').src = g.def.img;
    $('scareName').textContent = g.def.name;
    $('scareLine').textContent = `"${pick(g.def.lines)}"`;
    $('scareLayer').classList.add('on');
  } else if (sc.t > 3.1) {
    $('scareLayer').classList.remove('on');
    S.scare = null;
    scareLight.intensity = 0;
    g.model.tag.visible = true;
    camera.rotation.set(0, sc.yaw, 0, 'YXZ');
    nextDay();
  }
}

/* ================================================================
   7. PLAYER & INTERACTION
   ================================================================ */
const eyeHeight = () => (S.crouch ? CROUCH_H : EYE_H);

function colliderOn(c) {
  if (c.off) return false;
  if (c.door) return c.door.amt < 0.5;
  if (c.lift !== undefined) return elev.amt[c.lift] < 0.7;
  return true;
}

/* is there a wall or closed door between two points? */
function segBlocked(ax, ay, az, bx, by, bz, ignore) {
  const o = [ax, ay, az], d = [bx - ax, by - ay, bz - az];
  for (const c of colliders) {
    if (!c.sight || c === ignore || !colliderOn(c)) continue;
    const lo = [c.minX, c.minY, c.minZ], hi = [c.maxX, c.maxY, c.maxZ];
    let t0 = 0, t1 = 1, i = 0;
    for (; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) break; continue; }
      let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
      if (a > b) { const s = a; a = b; b = s; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) break;
    }
    if (i === 3) return true;
  }
  return false;
}

function collides(x, z, feet) {
  const bottom = feet + 0.28, top = feet + (S.crouch ? 1.15 : 1.7);
  for (const c of colliders) {
    if (c.maxY <= bottom || c.minY >= top) continue;
    if (x + PLAYER_R > c.minX && x - PLAYER_R < c.maxX && z + PLAYER_R > c.minZ && z - PLAYER_R < c.maxZ && colliderOn(c)) return true;
  }
  return false;
}

/* height of the walkable surface under (x,z) that you can step onto from 'feet' */
function groundAt(x, z, feet) {
  let best = 0;
  if (Math.abs(x) >= HX || Math.abs(z) >= HZ) return best;
  const test = (h) => { if (h <= feet + 0.55 && h > best) best = h; };
  if (x > ST.x0 && x < ST.x1 && z < ST.zf) {
    const run = ST.zf - ST.zl;
    for (let k = 0; k < NF - 1; k++) {
      const y = k * FH;
      if (z <= ST.zl) test(y + HALF);
      else if (x < 0) test(y + Math.min(HALF, (ST.zf - z) / run * HALF + 0.09));
      else test(y + HALF + Math.min(HALF, (z - ST.zl) / run * HALF + 0.09));
    }
  } else {
    for (let k = 1; k < NF; k++) test(k * FH);
  }
  return best;
}

function updatePlayer(dt) {
  if (S.hiding) return;
  let fwd = 0, side = 0;
  if (!S.modal) {
    if (keys.KeyW || keys.ArrowUp) fwd += 1;
    if (keys.KeyS || keys.ArrowDown) fwd -= 1;
    if (keys.KeyD || keys.ArrowRight) side += 1;
    if (keys.KeyA || keys.ArrowLeft) side -= 1;
  }
  const running = (keys.ShiftLeft || keys.ShiftRight) && !S.crouch;
  if (fwd || side) {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
    let mx = dir.x * fwd - dir.z * side, mz = dir.z * fwd + dir.x * side;
    const len = Math.hypot(mx, mz) || 1;
    const spd = S.crouch ? CROUCH_SPD : running ? RUN_SPD : WALK_SPD;
    const total = spd * dt, n = Math.ceil(total / 0.1);
    mx = mx / len * total / n; mz = mz / len * total / n;
    const p = camera.position;
    const ox = p.x, oz = p.z;
    for (let i = 0; i < n; i++) {
      const stuck = collides(p.x, p.z, S.feet);
      if (stuck || !collides(p.x + mx, p.z, S.feet)) p.x += mx;
      if (stuck || !collides(p.x, p.z + mz, S.feet)) p.z += mz;
      const g = groundAt(p.x, p.z, S.feet);
      if (g > S.feet) S.feet = g;
    }
    const moved = Math.hypot(p.x - ox, p.z - oz);
    S.stepDist += moved;
    if (S.stepDist > (running ? 1.25 : 0.9)) {
      S.stepDist = 0;
      if (!S.crouch) {
        sfx.step(running ? 0.3 : 0.13);
        makeNoise(new THREE.Vector3(p.x, S.feet, p.z), running ? 9 : 2.8);
      }
    }
  }
  const g = groundAt(camera.position.x, camera.position.z, S.feet);
  S.feet = g >= S.feet ? g : Math.max(g, S.feet - 8 * dt);
  S.camY += (S.feet + eyeHeight() - S.camY) * Math.min(1, dt * 16);
  camera.position.y = S.camY;
  S.floor = floorOfFeet(S.feet);
  if (gate.open && camera.position.z > YARD.z1 + 0.9) winGame();
}

function enterHide(h) {
  if (Math.abs(h.floor * FH - S.feet) > 1.5) return;      // safety: can only hide on your own floor

  for (const g of ghosts) {
    if (g.state !== 'chase' || g.lose > 0.3 || !canSee(g)) continue;
    const d = Math.hypot(camera.position.x - g.pos.x, camera.position.z - g.pos.z);
    if (difficulty === 'hard' || difficulty === 'nightmare' || (difficulty === 'normal' && d < 5)) g.knows = h;
  }
  S.hiding = h;
  S.feet = h.floor * FH; S.floor = h.floor;
  camera.position.set(h.x, h.y, h.z);
  camera.lookAt(h.look);
  $('hideOverlay').className = 'on ' + h.type;
  sfx.door(0.1);
}

function exitHide() {
  const h = S.hiding;
  if (!h) return;
  S.hiding = null;
  S.feet = h.exit.y;
  S.camY = S.feet + eyeHeight();
  camera.position.set(h.exit.x, S.camY, h.exit.z);
  $('hideOverlay').className = '';
  ghosts.forEach((g) => (g.knows = null));
}

const raycaster = new THREE.Raycaster();
const _fv = new THREE.Vector3();
const center = new THREE.Vector2(0, 0);

function findFocus() {
  if (S.hiding || S.scare) return null;
  camera.updateMatrixWorld();
  raycaster.setFromCamera(center, camera);
  raycaster.far = 2.6;
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  let best = null, bestScore = 1e9;
  for (const it of interactables) {
    it.mesh.getWorldPosition(_fv);
    if (_fv.y < S.feet - 1.0 || _fv.y > S.feet + 2.5) continue;   // never reach through the floor / ceiling slab (beds on the floor above!)
    const hit = raycaster.intersectObject(it.mesh, false)[0];
    if (!hit) continue;
    const score = hit.distance - it.pri * 10;
    if (score >= bestScore) continue;
    const text = it.prompt();
    if (!text) continue;
    const t = Math.max(0, hit.distance - 0.12);
    if (segBlocked(o.x, o.y, o.z, o.x + d.x * t, o.y + d.y * t, o.z + d.z * t, it.ignore)) continue;
    best = { it, text }; bestScore = score;
  }
  return best;
}

function updatePrompt() {
  S.focus = findFocus();
  let text = S.scare || S.modal ? null : S.hiding ? 'Press <b>E</b> to come out' : S.focus ? S.focus.text : inCabin() ? 'Press <b>E</b> to choose a floor' : null;
  if (text && IS_TOUCH) text = text.replace(/Press <b>E<\/b>/g, 'Tap <b>✋</b>');
  const p = $('prompt');
  if (text && p.innerHTML !== text) p.innerHTML = text;
  p.classList.toggle('on', !!text);
  $('crosshair').classList.toggle('hot', !!S.focus);
}

function interact() {
  if (S.hiding) { exitHide(); return; }
  S.focus = findFocus();
  if (S.focus) S.focus.it.use();
  else if (inCabin()) openElevatorPanel();
}

/* ================================================================
   8. UI, GAME FLOW, BOOT
   ================================================================ */
function lockPointer() {
  if (!renderer || controls.isLocked) return;
  if (IS_TOUCH) { controls.isLocked = true; return; }   // phones have no pointer lock: touch-look is handled by mobile.js
  try {
    const r = renderer.domElement.requestPointerLock();
    if (r && r.catch) r.catch(() => {});
  } catch (e) { /* the "click to look" hint stays up */ }
}
function unlockPointer() {
  if (IS_TOUCH) { controls.isLocked = false; return; }
  if (controls.isLocked) { S.expectUnlock = true; document.exitPointerLock(); }
}

function openModal(name) {
  S.modal = name;
  keys = {};
  $(name).classList.add('on');
  unlockPointer();
}
function closeModal(keepUnlocked) {
  if (!S.modal) return;
  $(S.modal).classList.remove('on');
  S.modal = null;
  if (!keepUnlocked) lockPointer();
}

function openNote(title, body) {
  $('noteTitle').textContent = title;
  $('noteBody').textContent = body;
  openModal('noteView');
  sfx.step(0.2);
}

function openElevatorPanel() {
  if (!S.flags.fuse) { sfx.locked(); toast('⚡ No power! The lift needs a FUSE.'); return; }
  document.querySelectorAll('#elevatorPanel [data-floor]').forEach((b) => b.classList.toggle('current', Number(b.dataset.floor) === elev.floor));
  openModal('elevatorPanel');
}
function chooseFloor(k) {
  closeModal();
  sfx.beep(1000);
  if (inCabin()) camera.position.x = Math.max(camera.position.x, 12.1);
  if (k === elev.floor) { toast(`You are already on ${floorName(k)}.`); return; }
  goElevator(k);
}

let kpInput = '';
function openKeypad() { kpInput = ''; drawKeypad(); openModal('keypad'); }
function drawKeypad() { $('kpDisplay').textContent = (kpInput + '____').slice(0, 4).split('').join(' '); }
function pressKey(k) {
  if (S.modal !== 'keypad') return;
  if (k === 'C') { kpInput = ''; sfx.beep(500); }
  else if (k === 'OK') {
    if (kpInput === S.code) { closeModal(); openSafe(); return; }
    sfx.wrong(); kpInput = '';
    makeNoise(new THREE.Vector3(camera.position.x, S.feet, camera.position.z), 7);
    toast('Wrong code!');
  } else if (kpInput.length < 4) { kpInput += k; sfx.beep(700 + Number(k) * 70); }
  drawKeypad();
}

function setPaused(p) {
  if (!S.playing || S.over) return;
  S.paused = p;
  keys = {};
  $('pauseScreen').classList.toggle('active', p);
  document.body.classList.toggle('is-paused', p);
  if (p) { unlockPointer(); stopVoices(); pauseBGM(); if (audioCtx) audioCtx.suspend(); }
  else { if (audioCtx) audioCtx.resume(); lockPointer(); resumeBGM(); }
}

function showDay(title, sub) {
  $('dayTitle').textContent = title;
  $('daySub').textContent = sub;
  $('dayScreen').classList.add('on');
  S.cutscene = 2.6;
}

function respawnPlayer() {
  S.feet = 2 * FH; S.floor = 2; S.camY = S.feet + EYE_H;
  S.hiding = null; S.crouch = false;
  camera.position.set(-5, S.camY, 6);
  camera.rotation.set(0, 0, 0, 'YXZ');
  flashLight.intensity = S.flashOn ? 24 : 0;
}

function nextDay() {
  const cfg = DIFFICULTY[difficulty];
  S.day++;
  if (S.day > cfg.days) { loseGame(); return; }
  respawnPlayer();
  resetAllGhosts(7);
  elev.want = false;
  const left = cfg.days - S.day;
  showDay(`DAY ${S.day}`, left === 0 ? 'LAST DAY. Do not get caught.' : `You woke up in your room again. ${left + 1} days left.`);
  $('dayInfo').textContent = `DAY ${S.day} / ${cfg.days}`;
}

function endGame() {
  S.over = true;
  document.body.classList.add('is-over');
  if (S.modal) closeModal();
  unlockPointer();
  stopVoices();
  stopGeneratorSound();
  if (chaseGain) chaseGain.gain.value = 0;
  $('scareLayer').classList.remove('on');
  $('dayScreen').classList.remove('on');
}
function loseGame() {
  captureRun('lose');
  endGame();
  stopBGM();
  showScreen('over');
  playGameOverVideo();
}

/* ---------------- GAME OVER VIDEO (assets/gameover_hostel.mp4) ----------------
   The video itself ends on the 'GAME OVER' card, so the TRY AGAIN / MAIN MENU buttons simply appear
   when it finishes (or when the player taps SKIP). If the file is missing the buttons show at once. */
const endBlob = {};
/* download the videos into memory while you play, so they start INSTANTLY (no buffering, no black player / play button) */
function preloadEndVideo(id, file) {
  const v = $(id);
  if (!v || endBlob[id]) return;
  endBlob[id] = 'pending';
  fetch(file).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('no video')))).then((b) => {
    const u = URL.createObjectURL(b);
    endBlob[id] = u; v.src = u; try { v.load(); } catch (e) { /* ignore */ }
  }).catch(() => { endBlob[id] = null; });
}
function prepareGameOverVideo() {
  preloadEndVideo('overVideo', 'assets/gameover_hostel.mp4');
  preloadEndVideo('winVideo', 'assets/win.mp4');
}
function runEndVideo(v, cb) {
  v.onended = cb.done; v.onerror = cb.missing;
  try { v.pause(); v.currentTime = 0; } catch (e) { /* ignore */ }
  v.volume = clamp(SETTINGS.sfx > 0 ? Math.max(0.6, SETTINGS.sfx) : 0, 0, 1);
  v.muted = SETTINGS.sfx <= 0;
  cb.playing();
  const p = v.play();
  if (p && p.catch) p.catch(() => {
    v.muted = true;                                  // the browser blocked sound: play silently, tap to unmute
    v.play().then(cb.nosound).catch(cb.done);
  });
}
function resetGameOverVideo() {
  for (const [vid, scr] of [['overVideo', 'overScreen'], ['winVideo', 'winVideoWrap']]) {
    const v = $(vid), s = $(scr);
    if (v) { v.style.display = ''; try { v.pause(); v.currentTime = 0; } catch (e) { /* ignore */ } }
    if (s) s.classList.remove('go-done', 'go-nosound', 'go-playing', 'done');
  }
  document.body.classList.remove('go-video');
}
function playGameOverVideo() {
  const v = $('overVideo'), scr = $('overScreen');
  if (!v || !scr) return;
  resetGameOverVideo();
  const done = () => { scr.classList.remove('go-playing', 'go-nosound'); scr.classList.add('go-done'); };
  document.body.classList.add('go-video');
  runEndVideo(v, {
    done,
    missing: () => { v.style.display = 'none'; done(); },     // no video file: show the text card instead
    playing: () => scr.classList.add('go-playing'),
    nosound: () => scr.classList.add('go-nosound'),
  });
}
function skipGameOverVideo() {
  const v = $('overVideo'), scr = $('overScreen');
  if (!v || !scr || scr.classList.contains('go-done')) return;
  try { if (v.duration && isFinite(v.duration)) v.currentTime = Math.max(0, v.duration - 1); v.play().catch(() => {}); } catch (e) { /* ignore */ }
  scr.classList.remove('go-playing', 'go-nosound'); scr.classList.add('go-done');
}
/* win video plays full screen first, then the normal YOU ESCAPED menu (stats, leaderboard, buttons) shows */
function playWinVideo() {
  const v = $('winVideo'), wrap = $('winVideoWrap');
  if (!v || !wrap) { sfx.win(); return; }
  resetGameOverVideo();
  const done = () => { wrap.classList.remove('go-playing', 'go-nosound'); wrap.classList.add('done'); document.body.classList.remove('go-video'); };
  document.body.classList.add('go-video');
  runEndVideo(v, {
    done,
    missing: () => { sfx.win(); done(); },
    playing: () => wrap.classList.add('go-playing'),
    nosound: () => wrap.classList.add('go-nosound'),
  });
}
function winGame() {
  if (S.over) return;
  captureRun('win');
  endGame();
  S.flags.escape = true;
  const secs = LAST_RUN.time;     // same value as the on-screen timer
  const m = String(Math.floor(secs / 60)).padStart(2, '0'), s = String(Math.floor(secs % 60)).padStart(2, '0');
  $('winStats').textContent = `Escaped on day ${S.day} in ${m}:${s} — difficulty ${DIFFICULTY[difficulty].label}`;
  showScreen('win');
  playWinVideo();
}

/* ---------------- WORLD (RE)BUILD ---------------- */
function buildWorld() {
  if (world) {
    world.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    scene.remove(world);
  }
  colliders = []; interactables = []; hideSpots = []; doors = []; lamps = []; items = {}; ghosts = []; timers = []; props = []; fallers.length = 0; PH.init = false;
  batches.clear();
  world = new THREE.Group();
  extGroup = new THREE.Group();
  floorGroups = Array.from({ length: NF }, () => new THREE.Group());
  world.add(extGroup, ...floorGroups);
  scene.add(world);

  buildHouse();
  buildYard();
  buildNotes();
  buildStation();
  spawnItems();
  spawnProps();
  ensureSolvablePlacement();
  items.biryani.home = items.biryani.group.position.clone();
  flushBatches();
  buildNav();
}

function startGame() {
  window.dispatchEvent(new Event('hostel:newrun'));      // the run timer (firebase-leaderboard.js) restarts from 0
  initAudio();
  resetGameOverVideo();
  stopGeneratorSound();
  stopVoices();
  Object.assign(S, {
    paused: false, over: false, modal: null, day: 1, crouch: false, flashOn: true, held: null, hiding: null,
    scare: null, cutscene: 0, time: 0, flags: {}, focus: null, stepDist: 0, wifiT: 0, caught: {}, lastCatcher: -1,
    code: Array.from({ length: 4 }, () => Math.floor(rand(1, 10))).join(''),
  });
  keys = {};
  document.body.classList.remove('is-paused', 'is-over');
  ['noteView', 'keypad', 'elevatorPanel', 'journal', 'scareLayer', 'dayScreen'].forEach((id) => $(id).classList.remove('on'));
  $('pauseScreen').classList.remove('active');
  $('hideOverlay').className = '';
  scareLight.intensity = 0;

  endLiftScare();
  probeJumpscares();
  prepareGameOverVideo();
  buildWorld();
  respawnPlayer();
  spawnGhosts();
  setHeld(null);
  refreshObjective();
  resetNightmare();
  const cfg = DIFFICULTY[difficulty];
  $('dayInfo').textContent = `DAY 1 / ${cfg.days}`;
  S.playing = true;
  showScreen('game');
  showDay(isNightmare() ? '💀 NIGHTMARE' : 'DAY 1', isNightmare() ? 'ONE night. Objects keep moving. The lights will die. Do NOT get caught.' : 'It is 3 AM. Get out of the hostel. Read the note on your door.');
  clock.getDelta();
  lockPointer();
  startBGM();
  requestWake();
}

let wakeLock = null;
async function requestWake() {
  try { if (IS_TOUCH && navigator.wakeLock && S.playing && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { /* not supported */ }
}

function quitToMenu() {
  S.playing = false; S.paused = false; S.over = false;
  document.body.classList.remove('is-paused', 'is-over');
  stopBGM();
  resetGameOverVideo();
  unlockPointer();
  stopVoices();
  stopGeneratorSound();
  if (chaseGain) chaseGain.gain.value = 0;
  if (audioCtx) audioCtx.resume();
  $('pauseScreen').classList.remove('active');
  showScreen('main');
}

/* ---------------- PER-FRAME ---------------- */
let lightClock = 0, beatClock = 0, scareClock = 30, creakClock = 12;

function updateLights(dt) {
  lightClock -= dt;
  if (lightClock <= 0) {
    lightClock = 0.2;
    const p = camera.position;
    const near = lamps
      .map((l) => ({ l, s: Math.hypot(l.x - p.x, l.z - p.z) + Math.abs(l.y - p.y - 1) * 5 }))
      .sort((a, b) => a.s - b.s);
    lightPool.forEach((pl, i) => {
      const l = near[i] && near[i].l;
      pl.userData.lamp = l;
      if (!l) { pl.intensity = 0; return; }
      pl.position.set(l.x, l.y, l.z);
      pl.color.set(l.color);
      pl.distance = l.dist;
    });
  }
  for (const pl of lightPool) {
    const l = pl.userData.lamp;
    if (!l) continue;
    pl.position.y = l.y;
    pl.intensity = (l.flicker && Math.sin(S.time * 17 + l.x) * Math.sin(S.time * 5.3 + l.z) > 0.55 ? l.power * 0.15 : l.power) * lightMul * liftMul;
  }
}

/* the torch dims itself up close so faces don't turn into white blobs */
function updateTorch(dt) {
  if (S.scare || !S.flashOn) { flashLight.intensity = 0; return; }
  if (LS.active && LS.obj && LS.obj.g.visible) { flashLight.intensity = 1.1; return; }   // scare: only a weak cold glow, so the thing stays half in shadow
  const d = new THREE.Vector3();
  camera.getWorldDirection(d);
  const o = camera.position;
  let dist = 4;
  const O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
  for (const c of colliders) {
    if (!colliderOn(c)) continue;
    const lo = [c.minX, c.minY, c.minZ], hi = [c.maxX, c.maxY, c.maxZ];
    let t0 = 0, t1 = dist, i = 0;
    for (; i < 3; i++) {
      if (Math.abs(D[i]) < 1e-9) { if (O[i] < lo[i] || O[i] > hi[i]) break; continue; }
      let a = (lo[i] - O[i]) / D[i], b = (hi[i] - O[i]) / D[i];
      if (a > b) { const s = a; a = b; b = s; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) break;
    }
    if (i === 3 && t0 > 0) dist = t0;
  }
  if (d.y < -0.05) dist = Math.min(dist, (S.feet - o.y) / d.y);
  for (const g of ghosts) {
    const vx = g.pos.x - o.x, vy = g.pos.y + 1.4 - o.y, vz = g.pos.z - o.z;
    const t = vx * d.x + vy * d.y + vz * d.z;
    if (t > 0 && t < dist && Math.hypot(vx - d.x * t, vy - d.y * t, vz - d.z * t) < 0.8) dist = t;
  }
  const want = 22 * clamp(Math.pow(dist / 3.5, 1.35), 0.08, 1);
  flashLight.intensity += (want - flashLight.intensity) * Math.min(1, dt * 9);
}

function updateVisibility(dt) {
  const p = camera.position;
  const outside = Math.abs(p.x) > HX + 0.1 || Math.abs(p.z) > HZ + 0.1;
  floorGroups.forEach((g, k) => (g.visible = outside || Math.abs(k - S.floor) <= 1));
  ghosts.forEach((g) => (g.model.root.visible = (S.scare && S.scare.g === g) || outside || Math.abs(floorOfFeet(g.pos.y) - S.floor) <= 1));
  const fog = outside ? 0.022 : 0.04;
  const ease = Math.min(1, dt * 3);
  scene.fog.density += (fog - scene.fog.density) * ease;
  hemiLight.intensity += ((outside ? 3.2 : 0.55) - hemiLight.intensity) * ease;    // moonlit yard
  ambientLight.intensity += ((outside ? 3.4 : 1.1) - ambientLight.intensity) * ease;
}

function updateTension(dt) {
  let near = 99, chased = false;
  for (const g of ghosts) {
    near = Math.min(near, Math.hypot(g.pos.x - camera.position.x, g.pos.z - camera.position.z) + Math.abs(g.pos.y - S.feet) * 2);
    if (g.state === 'chase') chased = true;
  }
  $('danger').style.opacity = S.scare ? 0 : chased ? 0.85 : clamp((7 - near) / 7, 0, 0.6);
  beatClock -= dt;
  if (near < 10 && beatClock <= 0 && !S.scare) {
    sfx.heartbeat(clamp(0.6 - near * 0.05, 0.08, 0.5));
    beatClock = clamp(near / 9, 0.38, 1.1);
  }
  if (chaseGain && audioCtx) chaseGain.gain.setTargetAtTime(chased && !S.scare ? 0.07 : 0, audioCtx.currentTime, 0.4);

  // the classic "something behind you..."
  scareClock -= dt;
  if (scareClock <= 0) {
    scareClock = rand(35, 60);
    if (Math.random() < 0.5 && !S.hiding) { sfx.fart(); toast('💨 Something behind you...'); }
  }
  creakClock -= dt;
  if (creakClock <= 0) { creakClock = rand(9, 20); tone(rand(150, 320), rand(0.3, 0.9), 'sawtooth', 0.025, 0, rand(80, 140)); }
}

/* ---------------- NIGHTMARE MODE ----------------
   • objects that you have not touched yet jump to new hiding places every 30 s (5 s warning)
   • random power cuts, at least 4 ghosts, faster / sharper ghosts, they always find your hiding place, slow Wi-Fi */
const NM = { shuffleT: 30, warned: false, blackoutT: 55, blackout: 0, flick: 0, count: 0 };
let lightMul = 1;

function resetNightmare() {
  Object.assign(NM, { shuffleT: 30, warned: false, blackoutT: rand(45, 70), blackout: 0, flick: 0, count: 0 });
  lightMul = 1;
  $('nmHud').classList.toggle('on', isNightmare());
  document.body.classList.toggle('nightmare', isNightmare());
}

function reshuffleItems() {
  const p = camera.position;
  const taken = Object.values(items).filter((i) => i.state === 'world').map((i) => i.group.position.clone());
  const awayFromPlayer = (s) => !(Math.abs(s.y - (S.feet + 1)) < 2.6 && Math.hypot(s.x - p.x, s.z - p.z) < 5);
  let moved = 0;
  const relocate = (id, cands) => {
    const it = items[id];
    const here = it.group.position;
    const free = cands.filter((c) => c.s.distanceTo(here) > 0.6 && !taken.some((t) => t.distanceTo(c.s) < 0.45) && awayFromPlayer(c.s));
    if (!free.length) return;
    const c = pick(free);
    const i = taken.findIndex((t) => t.distanceTo(here) < 0.05);
    if (i >= 0) taken.splice(i, 1);
    placeItem(it, c.s.clone().setY(c.s.y + restOf(id)));
    it.roomId = c.room;
    taken.push(it.group.position.clone());
    moved++;
  };
  for (const [id, list] of Object.entries(ITEM_SPAWNS)) {
    const it = items[id];
    if (!it || it.state !== 'world' || it.moved || id === 'biryani') continue;
    const cands = [];
    for (const rid of list) { const r = rooms.find((q) => q.id === rid); if (r) r.spots.forEach((s) => cands.push({ s, room: rid })); }
    relocate(id, cands);
  }
  const gk = items.gatekey;
  if (gk && gk.state === 'world' && !gk.moved) relocate('gatekey', yardSpots.map((y) => ({ s: y.p, room: null })));
  ensureSolvablePlacement();
  return moved;
}

function updateNightmare(dt) {
  if (!isNightmare() || S.over) return;
  // --- object shuffle ---
  NM.shuffleT -= dt;
  if (NM.shuffleT <= 5 && !NM.warned) {
    NM.warned = true;
    toast('👁 The hostel is shifting... things are about to MOVE', 3.5);
    sfx.growl(0.12); buzz([60, 40, 60]);
  }
  if (NM.shuffleT <= 0) {
    NM.shuffleT = 30; NM.warned = false; NM.count++;
    const n = reshuffleItems();
    sfx.snap(); sfx.drop(); buzz(120);
    $('nmFlash').classList.add('on'); setTimeout(() => $('nmFlash').classList.remove('on'), 260);
    toast(n ? `🔀 ${n} object${n > 1 ? 's' : ''} moved somewhere else!` : '🔀 The hostel shifted...', 2.6);
  }
  const t = Math.max(0, Math.ceil(NM.shuffleT));
  const hud = $('nmHud');
  hud.textContent = `🔀 OBJECTS MOVE IN ${t}s`;
  hud.classList.toggle('warn', NM.shuffleT <= 5);
  // --- power cuts ---
  if (NM.blackout > 0) {
    NM.blackout -= dt; NM.flick -= dt;
    if (NM.flick <= 0) { NM.flick = rand(0.05, 0.5); lightMul = Math.random() < 0.18 ? 0.55 : 0.04; }
    if (NM.blackout <= 0) { lightMul = 1; toast('💡 Power is back...', 2); sfx.beep(500); }
  } else {
    NM.blackoutT -= dt;
    if (NM.blackoutT <= 1.2) lightMul = Math.random() < 0.5 ? 0.1 : 1;   // flicker just before
    if (NM.blackoutT <= 0) {
      NM.blackout = rand(5, 8); NM.blackoutT = rand(45, 80); NM.flick = 0;
      toast('💡 POWER CUT! Use your torch!', 2.6); sfx.growl(0.1); sfx.snap(); buzz([80, 60, 80]);
    }
  }
}

function update(dt) {
  S.time += dt;
  updateTimers(dt);
  if (S.cutscene > 0) {
    S.cutscene -= dt;
    if (S.cutscene <= 0) $('dayScreen').classList.remove('on');
  }
  updateDoors(dt);
  updateElevator(dt);
  updateLiftScare(dt);
  updateProps(dt);
  if (S.cutscene <= 0) updateNightmare(dt);
  if (S.scare) updateScare(dt);
  else if (S.cutscene <= 0) {
    if (!LS.active) updatePlayer(dt);
    for (const g of ghosts) { if (S.scare || S.over) break; updateGhost(g, dt); }
  }
  if (S.over) return;
  updateLights(dt);
  updateVisibility(dt);
  updateTorch(dt);
  updatePrompt();
  updateTension(dt);
  heldHolder.visible = !S.hiding && !S.scare;
  heldHolder.position.y = -0.22 + Math.sin(S.stepDist * 6) * 0.008;
  $('floorInfo').textContent = camera.position.z > HZ + 0.2 ? 'OUTSIDE' : floorName(S.floor);
  $('lockHint').classList.toggle('on', !IS_TOUCH && !controls.isLocked && !S.modal && !S.scare);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!S.playing) return;
  if (!S.paused && !S.over) {
    update(dt);
    updateBGM(dt, ghosts.some((g) => g.state === 'chase'));
  }
  renderer.render(scene, camera);
}

/* ---------------- INIT ---------------- */
function initThree() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, GFX_RATIO[SETTINGS.gfx]));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  $('gameScreen').prepend(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04050a);
  scene.fog = new THREE.FogExp2(0x04050a, 0.04);
  camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 250);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  controls = new PointerLockControls(camera, renderer.domElement);

  flashLight = new THREE.SpotLight(0xffe4bd, 24, 30, Math.PI / 6, 0.55, 1.15);
  flashLight.position.set(0.1, -0.1, 0);
  const aim = new THREE.Object3D();
  aim.position.set(0, 0, -1);
  flashLight.target = aim;
  scareLight = new THREE.PointLight(0xff4040, 0, 4, 2);
  scareLight.position.set(0, -0.35, -0.1);
  heldHolder = new THREE.Group();
  heldHolder.position.set(0.27, -0.22, -0.52);
  heldHolder.scale.setScalar(0.72);
  camera.add(flashLight, aim, scareLight, heldHolder);

  ambientLight = new THREE.AmbientLight(0x585878, 1.25);
  hemiLight = new THREE.HemisphereLight(0x6677aa, 0x14100c, 0.55);
  const moon = new THREE.DirectionalLight(0x8899cc, 0.35);
  moon.position.set(20, 40, 30);
  scene.add(ambientLight, hemiLight, moon);
  for (let i = 0; i < 8; i++) {
    const l = new THREE.PointLight(0xffcf8a, 0, 9, 1.6);
    scene.add(l);
    lightPool.push(l);
  }
  clock = new THREE.Clock();
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  addEventListener('orientationchange', () => setTimeout(() => dispatchEvent(new Event('resize')), 300));
}
function applyGraphics() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, GFX_RATIO[SETTINGS.gfx]));
  renderer.setSize(innerWidth, innerHeight);
}

function initInput() {
  addEventListener('keydown', (e) => {
    if (!S.playing || S.over) return;
    if (e.code === 'Tab') { e.preventDefault(); if (!S.paused) $('journal').classList.toggle('on'); return; }
    if (S.modal) {
      if (e.code === 'Escape') { closeModal(); return; }
      if (S.modal === 'elevatorPanel') {
        const m = e.code.match(/^(?:Digit|Numpad)([0-3])$/);
        if (e.code === 'KeyG') chooseFloor(0);
        else if (m) chooseFloor(Number(m[1]));
        else if (e.code === 'KeyE') closeModal();
      } else if (S.modal === 'keypad') {
        if (/^[0-9]$/.test(e.key)) pressKey(e.key);
        else if (e.code === 'Backspace') { kpInput = kpInput.slice(0, -1); drawKeypad(); }
        else if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); pressKey('OK'); }
        else if (e.code === 'KeyE') closeModal();
      } else if (e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); closeModal(); }
      return;
    }
    if (e.code === 'Escape') { if (!S.paused) setPaused(true); return; }
    if (e.code === 'KeyP') { setPaused(!S.paused); return; }
    if (S.paused) return;
    keys[e.code] = true;
    if (e.repeat || S.scare || S.cutscene > 0) return;
    if (e.code === 'KeyE') interact();
    else if ((e.code === 'KeyG' || e.code === 'KeyQ') && !S.hiding) dropHeld(false);
    else if (e.code === 'KeyF') { S.flashOn = !S.flashOn; flashLight.intensity = S.flashOn ? 24 : 0; sfx.beep(S.flashOn ? 1100 : 500); }
    else if (e.code === 'KeyC' && !S.hiding) S.crouch = !S.crouch;
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { keys = {}; });
  renderer.domElement.addEventListener('mousedown', (e) => {
    if (!S.playing || S.paused || S.over || S.modal) return;
    if (!controls.isLocked) lockPointer();
    else if (e.button === 0 && !S.scare && S.cutscene <= 0) interact();
  });
  // pause button (top bar), checklist button (phones), tap the checklist to close it
  const pb = $('pauseBtn');
  if (pb) pb.onclick = () => {
    if (!S.playing || S.over || S.paused) return;
    if (S.modal) closeModal(true);
    setPaused(true);
  };
  const jb = $('journalBtn');
  if (jb) jb.onclick = () => { if (S.playing && !S.over && !S.paused) $('journal').classList.toggle('on'); };
  $('journal').addEventListener('click', () => $('journal').classList.remove('on'));
  // leaving the app / switching tab pauses the game
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (S.playing && !S.over && !S.paused) setPaused(true); }
    else requestWake();
  });
  controls.addEventListener('unlock', () => {
    if (S.expectUnlock) { S.expectUnlock = false; return; }
    if (S.playing && !S.over && !S.modal && !S.paused) setPaused(true);
  });
}

/* ---- custom ghost names (✏️ pen): saved on the device ---- */
const NAME_KEY = 'hostel_ghost_names';
let namesLoaded = false;
function loadGhostNames() {
  if (namesLoaded) return;
  namesLoaded = true;
  GHOST_DEFS.forEach((d) => { d.defaultName = d.name; });
  try {
    const saved = JSON.parse(localStorage.getItem(NAME_KEY) || '{}');
    GHOST_DEFS.forEach((d, i) => { if (saved[i]) { d.name = String(saved[i]).slice(0, 14); d.customName = true; } });
  } catch (e) { /* no storage */ }
}
function setGhostName(i, raw) {
  const d = GHOST_DEFS[i];
  const v = String(raw || '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 14);
  d.name = v || d.defaultName;
  d.customName = d.name !== d.defaultName;
  try {
    const saved = JSON.parse(localStorage.getItem(NAME_KEY) || '{}');
    if (d.customName) saved[i] = d.name; else delete saved[i];
    localStorage.setItem(NAME_KEY, JSON.stringify(saved));
  } catch (e) { /* ignore */ }
}

function buildGhostSelection() {
  loadGhostNames();
  const grid = $('ghostGrid');
  grid.innerHTML = '';
  GHOST_DEFS.forEach((def, i) => {
    const card = document.createElement('div');
    card.className = 'ghost-card' + (selectedGhostIndices.includes(i) ? ' selected' : '');
    card.dataset.idx = i;
    const img = document.createElement('img');
    img.src = def.img; img.alt = def.name;
    img.onerror = () => { img.style.visibility = 'hidden'; };
    const name = document.createElement('div');
    name.className = 'name';
    const nameText = document.createElement('span'); nameText.className = 'name-text'; nameText.textContent = def.name;
    const pen = document.createElement('button');
    pen.type = 'button'; pen.className = 'name-pen'; pen.setAttribute('aria-label', 'Edit name'); pen.textContent = '✏️';
    pen.onclick = (e) => {
      e.stopPropagation();
      openRenameModal(i);
    };
    name.append(nameText, pen);
    const actions = document.createElement('div');
    actions.className = 'card-actions';
    actions.innerHTML =
      '<button type="button" class="mini-btn btn-set-img" aria-label="Set photo">📷<span>Photo</span></button>' +
      '<button type="button" class="mini-btn btn-set-voice" aria-label="Set voice">🎤<span>Voice</span></button>' +
      '<button type="button" class="mini-btn voice-btn" aria-label="Preview voice">🔊<span>Preview</span></button>';
    actions.querySelector('.voice-btn').onclick = (e) => {
      e.stopPropagation(); initAudio(); stopVoices(); playVoice(i, 0.85, () => sfx.scream());
    };
    const ck = document.createElement('div');
    ck.className = 'checkmark'; ck.textContent = '✓';
    card.append(img, name, actions, ck);
    if (def.custom || def.customVoice) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'media-dot btn-reset-media';
      dot.setAttribute('aria-label', 'Reset custom photo and voice');
      dot.textContent = `${def.custom ? '📷' : ''}${def.customVoice ? '🎤' : ''} ↺`;
      card.appendChild(dot);
    }
    card.onclick = (e) => {
      if (e.target.closest('.mini-btn, .media-dot, .name-pen, .name-input')) return;
      const pos = selectedGhostIndices.indexOf(i);
      if (pos >= 0) {
        if (selectedGhostIndices.length <= 1) { $('selectedCount').textContent = 'You need at least 1 ghost!'; return; }
        selectedGhostIndices.splice(pos, 1);
      } else selectedGhostIndices.push(i);
      card.classList.toggle('selected', pos < 0);
      $('selectedCount').textContent = `Selected: ${selectedGhostIndices.length}`;
    };
    grid.appendChild(card);
  });
  $('selectedCount').textContent = `Selected: ${selectedGhostIndices.length}`;
}

function initSettings() {
  const bind = (id, key, scale, after) => {
    const el = $(id);
    if (!el) return;
    el.value = Math.round(SETTINGS[key] * scale);
    el.oninput = () => { SETTINGS[key] = el.value / scale; saveSettings(); if (after) after(); };
  };
  bind('setMusic', 'music', 100, () => { if (bgMusic) bgMusic.volume = clamp(0.45 * SETTINGS.music, 0, 1); bgmVol = 0.45 * SETTINGS.music; });
  bind('setSfx', 'sfx', 100, applyVolumes);
  bind('setLook', 'look', 100);
  const gb = $('setGfx');
  const names = { low: 'LOW', med: 'MEDIUM', high: 'HIGH' };
  const paint = () => { if (gb) gb.textContent = `🖼️ Graphics: ${names[SETTINGS.gfx]}`; };
  if (gb) gb.onclick = () => {
    const order = ['low', 'med', 'high'];
    SETTINGS.gfx = order[(order.indexOf(SETTINGS.gfx) + 1) % 3];
    saveSettings(); paint(); applyGraphics();
  };
  paint();

  // one settings window for both menus: it borrows the pause menu's controls while open
  const modal = $('settingsModal'), panel = document.querySelector('#pauseScreen .settings');
  if (!modal || !panel) return;
  const home = panel.parentNode;
  const open = () => { initAudio(); $('settingsSlot').appendChild(panel); modal.classList.add('on'); };
  const close = () => { home.appendChild(panel); modal.classList.remove('on'); };
  ['settingsBtn', 'pauseSettingsBtn'].forEach((id) => { const b = $(id); if (b) b.onclick = open; });
  const back = $('closeSettingsBtn'); if (back) back.onclick = close;
  modal.onclick = (e) => { if (e.target === modal) close(); };
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && modal.classList.contains('on')) close(); });
}

/* ---- NIGHTMARE selected: the menu background cracks open (SVG cracks drawn at random each time) ---- */
function setNightmareBackdrop(on, animate) {
  const scr = $('ghostSelect'), svg = $('nmCracks');
  if (!scr || !svg) return;
  scr.classList.toggle('nm-select', on);
  if (!on) { svg.innerHTML = ''; return; }
  if (!animate && svg.childNodes.length) return;
  const W = Math.max(320, window.innerWidth), H = Math.max(240, window.innerHeight), NS = 'http://www.w3.org/2000/svg';
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = '';
  const R = (a, b) => a + Math.random() * (b - a);
  const paths = [];
  function crack(x, y, ang, len, depth, delay) {
    let d = `M${x.toFixed(1)} ${y.toFixed(1)}`, cx = x, cy = y, a = ang;
    const segs = Math.floor(len / 26) + 2;
    for (let i = 0; i < segs; i++) {
      a += R(-0.38, 0.38);
      const step = R(18, 46);
      cx += Math.cos(a) * step; cy += Math.sin(a) * step;
      d += ` L${cx.toFixed(1)} ${cy.toFixed(1)}`;
      if (depth < 2 && Math.random() < 0.2) crack(cx, cy, a + (Math.random() < 0.5 ? -1 : 1) * R(0.5, 1.0), len * R(0.25, 0.45), depth + 1, delay + i * 0.045);
    }
    paths.push({ d, w: Math.max(0.8, 3.4 - depth * 1.1), delay });
  }
  const ox = W * R(0.3, 0.7), oy = H * R(0.22, 0.55), n = 6 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) crack(ox, oy, (i / n) * 6.283 + R(-0.3, 0.3), Math.max(W, H) * R(0.22, 0.5), 0, 0);
  const gGlow = document.createElementNS(NS, 'g'), gCore = document.createElementNS(NS, 'g');
  gGlow.setAttribute('class', 'nm-glowg'); svg.appendChild(gGlow); svg.appendChild(gCore);
  for (const [i, p] of paths.entries()) {
    for (const [cls, w] of [['glow', p.w + 4], ['core', p.w + 0.8]]) {
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', p.d); el.setAttribute('class', 'nm-crack ' + cls); el.setAttribute('stroke-width', w.toFixed(1));
      (cls === 'glow' ? gGlow : gCore).appendChild(el);
      const L = el.getTotalLength ? el.getTotalLength() : 600;
      el.style.strokeDasharray = L; el.style.strokeDashoffset = animate ? L : 0;
      if (animate) { el.style.animation = `nmCrackGrow ${0.35 + L / 1400}s ${p.delay.toFixed(2)}s cubic-bezier(.1,.7,.3,1) forwards`; }
    }
  }
  const hit = document.createElementNS(NS, 'circle');                      // impact point
  hit.setAttribute('cx', ox); hit.setAttribute('cy', oy); hit.setAttribute('r', 7); hit.setAttribute('class', 'nm-hit');
  svg.appendChild(hit);
}

function initMenus() {
  const toSelect = () => { S.playing = false; buildGhostSelection(); showScreen('select'); };
  $('playBtn').onclick = () => { initAudio(); toSelect(); };
  $('howToBtn').onclick = () => showScreen('howTo');
  $('howToBack').onclick = () => showScreen('main');
  $('ghostBack').onclick = () => showScreen('main');
  $('ghostStart').onclick = () => { stopVoices(); startGame(); };
  $('resumeBtn').onclick = () => setPaused(false);
  $('restartBtn').onclick = () => startGame();
  $('quitBtn').onclick = quitToMenu;
  $('winAgain').onclick = () => { stopBGM(); toSelect(); };
  $('overAgain').onclick = () => startGame();
  $('winMenu').onclick = quitToMenu;
  $('overMenu').onclick = quitToMenu;
  $('overSkip').onclick = (e) => { e.stopPropagation(); skipGameOverVideo(); };
  $('winSkip').onclick = (e) => { e.stopPropagation(); const v = $('winVideo'); try { v.pause(); } catch (err) { /* ignore */ } $('winVideoWrap').classList.add('done'); document.body.classList.remove('go-video'); };
  const unm = (vid, wrapId) => () => { const v = $(vid); if (v.muted) { v.muted = false; $(wrapId).classList.remove('go-nosound'); } };
  $('winVideo').onclick = unm('winVideo', 'winVideoWrap');
  $('overVideo').onclick = () => { const v = $('overVideo'); if (v.muted && $('overScreen').classList.contains('go-nosound')) { v.muted = false; $('overScreen').classList.remove('go-nosound'); } };
  initSettings();
  document.querySelectorAll('.diff-btn').forEach((b) => {
    b.onclick = () => {
      const was = difficulty;
      difficulty = b.dataset.diff;
      document.querySelectorAll('.diff-btn').forEach((o) => o.classList.toggle('active', o === b));
      if (difficulty === 'nightmare' && was !== 'nightmare') { initAudio(); sfx.crack(); buzz([80, 40, 140]); }
      setNightmareBackdrop(difficulty === 'nightmare', was !== 'nightmare');
    };
  });
  document.querySelectorAll('#elevatorPanel [data-floor]').forEach((b) => (b.onclick = () => chooseFloor(Number(b.dataset.floor))));
  document.querySelectorAll('#keypad [data-key]').forEach((b) => (b.onclick = () => pressKey(b.dataset.key)));
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => closeModal()));
}

/* ---------------- ENDING SCORE CARD (shareable image) ---------------- */
let LAST_RUN = null;
const CARD_TITLES = ['MOST TRAUMATIZED BY', 'HAUNTED FOREVER BY', 'EMOTIONALLY DAMAGED BY', 'MOST CHASED BY', 'NIGHTMARES COURTESY OF'];
function captureRun(result) {
  loadGhostNames();
  let best = -1, bestN = 0;
  for (const [k, n] of Object.entries(S.caught || {})) if (n > bestN || (n === bestN && Number(k) === S.lastCatcher)) { best = Number(k); bestN = n; }
  const total = Object.values(S.caught || {}).reduce((a, b) => a + b, 0);
  const sel = selectedGhostIndices.length ? pick(selectedGhostIndices) : 0;
  LAST_RUN = { result, time: window.__runTimeMs && window.__runTimeMs() > 0 ? window.__runTimeMs() / 1000 : S.time, day: S.day, days: DIFFICULTY[difficulty].days, mode: DIFFICULTY[difficulty].label, nightmare: isNightmare(),
    ghost: bestN > 0 ? best : sel, count: bestN, total, title: pick(CARD_TITLES) };
}
function cardPlayerName() {
  try { const u = window.firebase && firebase.auth && firebase.auth().currentUser; if (u && u.displayName) return u.displayName.split(' ')[0].toUpperCase().slice(0, 16); } catch (e) { /* ignore */ }
  let n = '';
  try { n = localStorage.getItem('hostel_player_name') || ''; } catch (e) { /* ignore */ }
  return n;
}
function loadCardImg(src) {
  return new Promise((res) => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}
function wrapText(c, text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
async function renderScoreCard(playerName) {
  const R = LAST_RUN; if (!R) return null;
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), def = GHOST_DEFS[R.ghost], col = def.color || '#ff3355';
  const win = R.result === 'win', accent = R.nightmare ? '#ff2a3d' : win ? '#46e08a' : '#ff5b6b';
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, R.nightmare ? '#2a0409' : '#1a0a22'); bg.addColorStop(1, '#050208');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, 560, 40, W / 2, 560, 620); glow.addColorStop(0, col + '55'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  if (R.nightmare) {                                        // cracks
    c.strokeStyle = 'rgba(255,40,60,0.55)'; c.lineWidth = 3;
    for (let k = 0; k < 7; k++) { let x = Math.random() * W, y = Math.random() < 0.5 ? 0 : H, a = y ? -1.57 : 1.57; c.beginPath(); c.moveTo(x, y); for (let s = 0; s < 9; s++) { a += (Math.random() - 0.5) * 0.9; x += Math.cos(a) * 46; y += Math.sin(a) * 46; c.lineTo(x, y); } c.stroke(); }
  }
  c.strokeStyle = accent; c.lineWidth = 6; c.strokeRect(28, 28, W - 56, H - 56); c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 2; c.strokeRect(46, 46, W - 92, H - 92);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#fff'; c.font = '900 76px Impact, "Arial Black", sans-serif'; c.shadowColor = accent; c.shadowBlur = 24; c.fillText('HAUNTED HOSTEL', W / 2, 120); c.shadowBlur = 0;
  c.fillStyle = 'rgba(255,255,255,0.6)'; c.font = '700 30px monospace'; c.fillText('3 AM  •  ' + (R.nightmare ? '💀 NIGHTMARE' : R.mode), W / 2, 178);
  c.fillStyle = accent; c.font = '900 64px Impact, "Arial Black", sans-serif'; c.fillText(win ? '✔ ESCAPED' : '✖ GAME OVER', W / 2, 252);
  // ghost portrait
  const cx = W / 2, cy = 520, r = 210;
  c.save(); c.shadowColor = col; c.shadowBlur = 50; c.fillStyle = '#120812'; c.beginPath(); c.arc(cx, cy, r + 14, 0, 7); c.fill(); c.restore();
  const img = await loadCardImg(def.img);
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
  const pg = c.createLinearGradient(0, cy - r, 0, cy + r); pg.addColorStop(0, col + '88'); pg.addColorStop(1, '#0d0610'); c.fillStyle = pg; c.fillRect(cx - r, cy - r, r * 2, r * 2);
  if (img) {
    // crop the transparent padding of cut-out portraits, then fill the circle (head stays at the top)
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    try {
      const t = document.createElement('canvas'); t.width = img.width; t.height = img.height; const tc = t.getContext('2d'); tc.drawImage(img, 0, 0);
      const d = tc.getImageData(0, 0, t.width, t.height).data; let x0 = t.width, y0 = t.height, x1 = 0, y1 = 0;
      for (let y = 0; y < t.height; y += 2) for (let x = 0; x < t.width; x += 2) if (d[(y * t.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 > x0 && y1 > y0) { sx = x0; sy = y0; sw = x1 - x0; sh = y1 - y0; }
    } catch (e) { /* tainted or no alpha: use the whole picture */ }
    const s = Math.max((r * 2) / sw, (r * 2) / sh) * 1.03, w = sw * s, h = sh * s;
    c.drawImage(img, sx, sy, sw, sh, cx - w / 2, cy - r, w, h);
  }
  else { c.font = '220px serif'; c.fillText('👻', cx, cy + 10); }
  c.restore();
  c.strokeStyle = col; c.lineWidth = 14; c.beginPath(); c.arc(cx, cy, r + 7, 0, 7); c.stroke();
  // title
  let y = 800;
  const caughtAny = R.count > 0;
  c.fillStyle = '#ffd166'; c.font = '800 44px sans-serif'; c.fillText(caughtAny ? R.title : 'NOBODY COULD CATCH ME, NOT EVEN', W / 2, y);
  c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 30; c.font = '900 120px Impact, "Arial Black", sans-serif';
  let fs = 120; while (c.measureText(def.name).width > W - 160 && fs > 50) { fs -= 6; c.font = `900 ${fs}px Impact, "Arial Black", sans-serif`; }
  c.fillText(def.name, W / 2, y + 100); c.shadowBlur = 0;
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.font = '600 34px sans-serif';
  c.fillText(caughtAny ? `caught me ${R.count} time${R.count > 1 ? 's' : ''}${R.total > R.count ? ` (${R.total} catches in total)` : ''}` : 'Zero catches. Absolute legend. 🏆', W / 2, y + 180);
  // stat boxes
  const m = String(Math.floor(R.time / 60)).padStart(2, '0'), s = String(Math.floor(R.time % 60)).padStart(2, '0');
  const stats = [['TIME', `${m}:${s}`], ['MODE', R.nightmare ? '💀 NIGHTMARE' : R.mode], ['CAUGHT', `${R.total}×`]];
  const bw = 290, gap = 30, x0 = (W - (bw * 3 + gap * 2)) / 2;
  stats.forEach(([k, v], i) => {
    const x = x0 + i * (bw + gap), yy = 1070;
    c.fillStyle = 'rgba(255,255,255,0.07)'; c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 2; c.beginPath(); c.roundRect ? c.roundRect(x, yy, bw, 130, 18) : c.rect(x, yy, bw, 130); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.font = '700 24px monospace'; c.fillText(k, x + bw / 2, yy + 34);
    c.fillStyle = '#fff'; let f2 = 44; c.font = `800 ${f2}px sans-serif`; while (c.measureText(v).width > bw - 24 && f2 > 20) { f2 -= 2; c.font = `800 ${f2}px sans-serif`; }
    c.fillText(v, x + bw / 2, yy + 84);
  });
  c.fillStyle = '#fff'; c.font = '800 40px sans-serif'; c.fillText(playerName ? `PLAYER: ${playerName}` : 'PLAYER', W / 2, 1250);
  c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = '600 26px sans-serif';
  const site = /^https?:/.test(location.href) && !/^(localhost|127\.|\[::1\])/.test(location.hostname) ? location.host : '';   // the APK runs on 'localhost'
  c.fillText(site ? `Can you survive? Play at ${site}` : 'Can you survive the Haunted Hostel?', W / 2, 1300);
  return cv;
}
function initScoreCard() {
  const modal = $('cardModal'); if (!modal) return;
  let canvas = null, t = null;
  const redraw = async () => {
    canvas = await renderScoreCard($('cardName').value.trim().toUpperCase());
    if (canvas) $('cardImg').src = canvas.toDataURL('image/png');
  };
  const open = () => {
    if (!LAST_RUN) return;
    $('cardName').value = cardPlayerName();
    modal.classList.add('on');
    redraw();
  };
  ['winCard', 'overCard'].forEach((id) => { const b = $(id); if (b) b.onclick = open; });
  $('cardName').oninput = () => { try { localStorage.setItem('hostel_player_name', $('cardName').value.trim()); } catch (e) { /* ignore */ } clearTimeout(t); t = setTimeout(redraw, 250); };
  $('cardClose').onclick = () => modal.classList.remove('on');

  // SAVE IMAGE
  $('cardSave').onclick = async () => {
    try {
      if (!canvas) return;
      const dataUrl = canvas.toDataURL('image/png');
      const base64Data = dataUrl.split(',')[1];
      const P = (window.Capacitor && window.Capacitor.Plugins) || {};

      // 1) Native ScoreCardPlugin inside Android APK
      if (P.ScoreCardPlugin && typeof P.ScoreCardPlugin.saveImageToGallery === 'function') {
        $('cardHint').textContent = 'Saving image to gallery...';
        await P.ScoreCardPlugin.saveImageToGallery({ base64Data, filename: `scorecard-${Date.now()}.png` });
        $('cardHint').textContent = '✅ Saved to Gallery! (Pictures/HostelHorrors)';
        return;
      }

      // 2) Browser download link fallback
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'haunted-hostel-scorecard.png';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
      $('cardHint').textContent = '✅ Image saved! (Or press & hold image above to save to gallery)';
    } catch (e) {
      console.warn('Save failed:', e);
      const msg = (e && e.message) ? e.message : String(e);
      $('cardHint').textContent = 'Save failed: ' + msg + '. Press & hold picture above to save.';
    }
  };

  // SHARE SCORE CARD
  $('cardShare').onclick = async () => {
    try {
      if (!canvas) return;
      const dataUrl = canvas.toDataURL('image/png');
      const base64Data = dataUrl.split(',')[1];
      const P = (window.Capacitor && window.Capacitor.Plugins) || {};

      // 1) Native ScoreCardPlugin inside Android APK
      if (P.ScoreCardPlugin && typeof P.ScoreCardPlugin.shareImage === 'function') {
        await P.ScoreCardPlugin.shareImage({
          base64Data,
          title: 'Haunted Hostel',
          text: 'Can you survive 3 AM in Haunted Hostel? 👻'
        });
        return;
      }

      // 2) Web Share API with File
      if (canvas.toBlob && navigator.canShare) {
        const b = await new Promise((res) => canvas.toBlob(res, 'image/png'));
        if (b) {
          const file = new File([b], 'haunted-hostel-scorecard.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: 'Haunted Hostel',
              text: 'Can you survive 3 AM in Haunted Hostel? 👻',
              files: [file]
            });
            return;
          }
        }
      }

      // 3) Web Share API text/url fallback
      if (navigator.share) {
        await navigator.share({
          title: 'Haunted Hostel',
          text: 'Can you survive 3 AM in Haunted Hostel? 👻'
        });
        return;
      }

      // 4) Fallback to save image
      $('cardSave').click();
    } catch (e) {
      if (e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''))) return; // User closed share sheet
      console.warn('Share failed:', e);
      $('cardHint').textContent = 'Press & hold the picture above to share or save.';
    }
  };
}

let editingGhostIdx = null;

function openRenameModal(idx) {
  editingGhostIdx = idx;
  const def = GHOST_DEFS[idx];
  const modal = $('renameModal');
  const input = $('renameInput');
  const title = $('renameTitle');
  if (!modal || !input) return;

  if (title) title.textContent = `RENAME ${def.defaultName || GHOST_NAMES[idx]}`;
  input.value = def.name;
  modal.classList.add('on');
  setTimeout(() => {
    input.focus();
    input.select();
  }, 60);
}

function closeRenameModal(save) {
  const modal = $('renameModal');
  const input = $('renameInput');
  if (modal) modal.classList.remove('on');
  if (save && editingGhostIdx !== null && input) {
    setGhostName(editingGhostIdx, input.value);
    buildGhostSelection();
  }
  editingGhostIdx = null;
}

function initRenameModal() {
  const saveBtn = $('renameSave');
  const cancelBtn = $('renameCancel');
  const renameInput = $('renameInput');
  const renameModal = $('renameModal');

  if (saveBtn) saveBtn.onclick = () => closeRenameModal(true);
  if (cancelBtn) cancelBtn.onclick = () => closeRenameModal(false);
  if (renameInput) {
    renameInput.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') closeRenameModal(true);
      else if (e.key === 'Escape') closeRenameModal(false);
    };
  }
  if (renameModal) {
    renameModal.onclick = (e) => {
      if (e.target === renameModal) closeRenameModal(false);
    };
  }
}

/* ---- bridge used by custom-ghosts.js (photos / voices picked on the ghost screen) ---- */
window.__HOSTEL_BRIDGE = {
  ghostDefs: GHOST_DEFS,
  get faceData() { return faceData; },
  get selectedGhostIndices() { return selectedGhostIndices; },
  setSelectedGhostIndices(arr) { selectedGhostIndices.length = 0; arr.forEach((i) => selectedGhostIndices.push(i)); },
  setGhostImage(idx, url) { setCustomFace(idx, url); },
  setGhostVoice(idx, url) {
    const d = GHOST_DEFS[idx];
    if (!d) return;
    d.voice = url || d.defaultVoice;
    d.customVoice = !!url && url !== d.defaultVoice;
  },
  refreshGhostGrid() { buildGhostSelection(); },
};

/* ---- API used by mobile.js ---- */
window.__gameAPI = {
  get camera() { return camera; },
  get controls() { return controls; },
  get S() { return S; },
  get difficulty() { return difficulty; },
  get keys() { return keys; },
  settings: SETTINGS,
  IS_TOUCH,
  showScreen,
  setPaused,
};

/* ---- intro video (skippable, muted fallback, never gets stuck) ---- */
function initIntro() {
  const splash = $('bootSplash'), intro = $('introVideoScreen'), video = $('introVideo'), hint = $('introSkipHint');
  const hideSplash = () => {
    if (splash && !splash.classList.contains('hide')) { splash.classList.add('hide'); setTimeout(() => splash.remove(), 450); }
  };
  if (!intro || !video) { hideSplash(); return; }
  let started = false, finished = false;
  const portrait = () => { const rw = $('rotateWarning'); return !!rw && getComputedStyle(rw).display !== 'none'; };
  function finish() {
    if (finished) return;
    finished = true;
    try { video.pause(); } catch (e) { /* ignore */ }
    intro.classList.add('fade-out');
    setTimeout(() => { intro.classList.remove('active', 'fade-out'); hideSplash(); showScreen('main'); }, 350);
  }
  function play() {
    if (started || finished) return;
    started = true;
    intro.classList.add('active');
    video.muted = false;
    const p = video.play();
    if (p && p.catch) p.catch(() => {
      video.muted = true;
      video.play().catch(() => { started = false; if (hint) hint.textContent = 'Tap to Start'; });
    });
    hideSplash();
  }
  video.load();
  const t = setTimeout(play, 250);
  video.addEventListener('canplay', () => { clearTimeout(t); play(); }, { once: true });
  video.addEventListener('ended', finish);
  video.addEventListener('error', finish);
  const src = video.querySelector('source');
  if (src) src.addEventListener('error', finish);      // missing intro.mp4 -> straight to the menu
  intro.addEventListener('click', () => { if (!started) play(); else finish(); });
  if (portrait()) {
    intro.classList.remove('active');
    const w = setInterval(() => { if (!portrait()) { clearInterval(w); play(); } }, 300);
  }
}

async function boot() {
  loadSettings();
  initThree();
  if (IS_TOUCH) document.body.classList.add('touch-device');   // CSS + mobile.js hook
  initMaterials();
  await loadFaces();
  initMenus();
  initScoreCard();
  initRenameModal();
  initInput();
  showScreen('main');
  animate();
  initIntro();
}

boot();