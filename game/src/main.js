// Lanternwater — a dusk-lake fishing day.
// Cast from the old dock, hook on the flash, reel against the surge, and fill
// the festival fund before the lanterns are lit at eight. Original game, art
// and sounds; everything is drawn and synthesized in code.
import { SPECIES, RARITY, RODS, LINES, BAITS, EXTRAS, WEATHERS, GOAL_COINS, DAY_START, DAY_END, DAY_SECONDS } from './data.js';
import { initAudio, toggleMute, isMuted, sfx } from './audio.js';

const W = 1280, H = 720, WATER_Y = 452;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H, 1.15);
  canvas.style.width = Math.floor(W * s) + 'px';
  canvas.style.height = Math.floor(H * s) + 'px';
}
window.addEventListener('resize', fitCanvas); fitCanvas();

// ---------- seeded rng (deterministic screenshot states) ----------
const params = new URLSearchParams(location.search);
let seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rng() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const rand = (a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// ---------- game state ----------
const G = {
  mode: 'title', overlay: null, t: 0, day: 1, clock: 17.2 * 60,
  coins: 24, catches: 0, dayEarned: 0, totalEarned: 0, bestCatch: null,
  rodTier: 0, lineTier: 0, baitIdx: 0, baitStock: { crumb: 99, worm: 0, glow: 0, feast: 0 },
  extras: {}, weather: WEATHERS[0], weatherTimer: 70,
  log: [], almanac: {}, message: '', messageT: 0,
  angle: -0.72, power: 0, powerDir: 1, charging: false,
  lure: null, bobber: null, waitT: 0, nibbleAt: 0, nibblesLeft: 0, biteT: 0,
  fish: null, tension: 0, dist: 0, surge: 0, surgeTimer: 2.2, snapT: 0, slackT: 0,
  lastCatch: null, perfectHook: false, goalCelebrated: false,
  ripples: [], particles: [], floaters: [], ambientFish: [], birds: [], rain: [],
  mouse: { x: 900, y: 300, down: false }, keys: {}, buttons: [],
  shot: params.get('shot') || null, reelClickT: 0, castSplashT: 0,
};
for (let i = 0; i < 7; i++) G.ambientFish.push({ x: rand(420, 1220), y: rand(520, 660), sp: rand(6, 20) * (rng() < 0.5 ? -1 : 1), s: rand(0.5, 1.15), ph: rand(0, TAU) });
for (let i = 0; i < 130; i++) G.rain.push({ x: rand(0, W), y: rand(0, H), v: rand(520, 780) });

function say(msg, dur = 2.6) { G.message = msg; G.messageT = dur; }
function rodTip() {
  const bend = G.mode === 'reel' ? G.tension / 100 * 34 : G.charging ? G.power * 16 : 4;
  const a = G.mode === 'reel' || G.mode === 'wait' || G.mode === 'bite' ? -0.62 : G.angle;
  return { x: 268 + Math.cos(a) * 168, y: 322 + Math.sin(a) * 168 + bend, hx: 268, hy: 322 };
}
function clockLabel() {
  const m = Math.floor(G.clock), hh = Math.floor(m / 60), mm = m % 60;
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}
function dayFrac() { return clamp((G.clock - DAY_START) / (DAY_END - DAY_START), 0, 1); }

// ---------- fish rolling ----------
function rollFish(castDepth) {
  const bait = BAITS[G.baitIdx];
  const dusk = G.clock > 17.5 * 60 ? 0.45 : 0;
  const lantern = G.extras.lantern && G.clock > 17 * 60 ? 0.3 : 0;
  const luck = bait.luck + dusk + lantern;
  const weights = SPECIES.map(sp => {
    let w = Math.pow(0.42, sp.rarity * (1.55 - luck * 0.55));
    w *= 1.25 - Math.abs(sp.depth - castDepth) * 1.15;          // cast far for deep fish
    if (sp.id === 'moonfish' && G.clock < 17 * 60) w *= 0.12;    // dusk species
    if (sp.id === 'ember' && G.weather.id !== 'rain') w *= 0.45; // loves the rain
    return Math.max(0.004, w);
  });
  let sum = weights.reduce((a, b) => a + b, 0), r = rng() * sum, sp = SPECIES[0];
  for (let i = 0; i < SPECIES.length; i++) { r -= weights[i]; if (r <= 0) { sp = SPECIES[i]; break; } }
  const len = rand(sp.len[0], sp.len[1]);
  const sizeFrac = (len - sp.len[0]) / (sp.len[1] - sp.len[0]);
  const weight = Math.pow(len / 10, 3) * 0.011 * rand(0.85, 1.2); // kg, rough cube law
  let value = Math.round(sp.coins * (0.55 + sizeFrac * 1.15));
  if (G.extras.creel) value = Math.round(value * 1.15);
  return { sp, len, weight, value, sizeFrac, x: 0, y: 0, wig: rand(0, TAU) };
}

// ---------- flow ----------
function startDay(keep) {
  G.clock = DAY_START; G.dayEarned = 0; G.catches = 0; G.goalCelebrated = false;
  G.mode = 'aim'; G.overlay = null; G.fish = null; G.bobber = null; G.lure = null;
  if (!keep) { G.day = 1; }
  say('Day ' + G.day + ' — fill the festival fund: ' + GOAL_COINS + ' coins by 20:00!', 4);
}
function beginCharge() {
  if (G.mode !== 'aim' || G.overlay) return;
  G.mode = 'charge'; G.charging = true; G.power = 0; G.powerDir = 1;
}
function releaseCast() {
  if (G.mode !== 'charge') return;
  G.charging = false; G.mode = 'cast';
  const tip = rodTip();
  const speed = (430 + G.power * 560) * RODS[G.rodTier].power;
  G.lure = { x: tip.x, y: tip.y, vx: Math.cos(G.angle) * speed, vy: Math.sin(G.angle) * speed };
  const bait = BAITS[G.baitIdx];
  if (bait.id !== 'crumb') {
    G.baitStock[bait.id]--;
    if (G.baitStock[bait.id] <= 0) { G.baitStock[bait.id] = 0; G.baitIdx = 0; say('Out of ' + bait.name + ' — back to bread crumbs.'); }
  }
  sfx.cast();
}
function landInWater(x) {
  const bx = clamp(x, 400, 1215);
  G.bobber = { x: bx, y: WATER_Y, dip: 0 };
  G.mode = 'wait'; G.lure = null;
  const castDepth = clamp((bx - 400) / 815, 0, 1);
  G.fish = rollFish(castDepth);
  G.fish.x = bx + rand(90, 200); G.fish.y = WATER_Y + 70 + G.fish.sp.depth * 130;
  const biteRate = G.weather.bite * (1 + BAITS[G.baitIdx].luck * 0.25) * (G.extras.lantern && G.clock > 17 * 60 ? 1.3 : 1);
  G.nibblesLeft = Math.floor(rand(0, 3));
  G.nibbleAt = rand(1.6, 4.2) / biteRate;
  G.waitT = 0;
  splash(bx, WATER_Y, 16); ripple(bx, 1); sfx.plop();
  say(castDepth > 0.72 ? 'A long cast — deep water, big shadows…' : castDepth < 0.3 ? 'Shallow reeds. Something small stirs…' : 'The bobber settles. Watch it…', 2.2);
}
function startBite() {
  G.mode = 'bite'; G.biteT = 0.9; G.bobber.dip = 14;
  splash(G.bobber.x, WATER_Y, 22); ripple(G.bobber.x, 1.6); sfx.bite();
}
function tryHook() {
  if (G.mode !== 'bite') return;
  G.perfectHook = G.biteT > 0.62;
  G.mode = 'reel';
  G.dist = clamp((G.bobber.x - 380) / 835, 0.18, 1);
  G.tension = G.perfectHook ? 34 : 48;
  G.surge = 0; G.surgeTimer = rand(1.6, 2.6); G.snapT = 0; G.slackT = 0;
  sfx.hook(); if (G.perfectHook) { sfx.perfect(); floater(G.bobber.x, WATER_Y - 70, 'PERFECT HOOK!', '#ffd95e', 30); }
  say('Hooked a ' + G.fish.sp.name + '! Hold to reel — ease off when it surges!', 3);
}
function loseFish(reason) {
  if (reason === 'snap') { sfx.snap(); say('The line snapped! A stronger line would forgive that.'); }
  else if (reason === 'slack') { sfx.escape(); say('Too much slack — it shook the hook free.'); }
  else { sfx.escape(); say('It slipped away at the last moment…'); }
  if (G.fish) splash(G.fish.x, WATER_Y, 26);
  G.fish = null; G.bobber = null; G.mode = 'aim'; G.tension = 0;
}
function landFish() {
  const f = G.fish;
  let bonus = 0;
  if (G.perfectHook) bonus = Math.round(f.value * (G.extras.hat ? 0.5 : 0.25));
  const total = f.value + bonus;
  G.coins += total; G.dayEarned += total; G.totalEarned += total; G.catches++;
  const isNew = !G.almanac[f.sp.id];
  const prevBest = G.almanac[f.sp.id];
  if (!prevBest || f.weight > prevBest.weight) G.almanac[f.sp.id] = { weight: f.weight, len: f.len, count: (prevBest ? prevBest.count : 0) + 1 };
  else prevBest.count++;
  if (!G.bestCatch || total > G.bestCatch.value) G.bestCatch = { name: f.sp.name, value: total, weight: f.weight };
  G.lastCatch = { ...f, bonus, total, isNew, time: clockLabel() };
  G.log.unshift(G.lastCatch);
  G.mode = 'catch'; G.bobber = null; G.tension = 0;
  splash(330, WATER_Y, 30); sfx.catchJingle(f.sp.rarity); sfx.coin();
  if (G.dayEarned >= GOAL_COINS && !G.goalCelebrated) { G.goalCelebrated = true; sfx.fanfare(); }
}
function endDay() {
  G.mode = 'dayend'; G.overlay = null; G.fish = null; G.bobber = null; G.lure = null;
  sfx.fanfare();
}

// ---------- effects ----------
function splash(x, y, n) {
  for (let i = 0; i < n; i++) G.particles.push({ x, y, vx: rand(-90, 90), vy: rand(-260, -60), life: rand(0.35, 0.8), t: 0, r: rand(1.5, 3.6), kind: 'drop' });
}
function sparkle(x, y, n, color) {
  for (let i = 0; i < n; i++) G.particles.push({ x: x + rand(-40, 40), y: y + rand(-30, 30), vx: rand(-25, 25), vy: rand(-45, -8), life: rand(0.5, 1.1), t: 0, r: rand(1.5, 3), kind: 'spark', color });
}
function ripple(x, s) { G.ripples.push({ x, r: 6, s: s || 1, a: 0.75 }); }
function floater(x, y, text, color, size) { G.floaters.push({ x, y, text, color: color || '#fff', size: size || 22, t: 0 }); }

// ---------- update ----------
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === 'drop') p.vy += 760 * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const r of G.ripples) { r.r += 46 * r.s * dt; r.a -= dt * 0.55; }
  G.ripples = G.ripples.filter(r => r.a > 0);
  for (const f of G.floaters) { f.t += dt; f.y -= 34 * dt; }
  G.floaters = G.floaters.filter(f => f.t < 1.6);
  for (const a of G.ambientFish) {
    a.x += a.sp * dt; a.ph += dt * 3;
    if (a.x > 1260) a.sp = -Math.abs(a.sp); if (a.x < 390) a.sp = Math.abs(a.sp);
  }
  if (rng() < dt * 0.14 && G.birds.length < 5) G.birds.push({ x: -30, y: rand(60, 180), sp: rand(38, 62), ph: rand(0, TAU) });
  for (const b of G.birds) { b.x += b.sp * dt; b.ph += dt * 9; }
  G.birds = G.birds.filter(b => b.x < W + 40);
  if (G.weather.id === 'rain') for (const d of G.rain) { d.y += d.v * dt; d.x += 90 * dt; if (d.y > WATER_Y) { d.y = rand(-40, 0); d.x = rand(-60, W); if (rng() < 0.3) ripple(d.x, 0.35); } }

  const playing = !['title', 'dayend'].includes(G.mode) && !G.overlay;
  if (playing) {
    G.clock += dt * (DAY_END - DAY_START) / DAY_SECONDS;
    G.weatherTimer -= dt;
    if (G.weatherTimer <= 0) {
      G.weatherTimer = rand(55, 95);
      const next = WEATHERS[Math.floor(rng() * WEATHERS.length)];
      if (next.id !== G.weather.id) { G.weather = next; say('The weather turns: ' + next.label + (next.id === 'rain' ? ' — fish rise in the rain!' : ''), 3); }
    }
    if (G.clock >= DAY_END && G.mode !== 'reel' && G.mode !== 'catch') { G.clock = DAY_END; endDay(); return; }
    if (G.clock > DAY_END + 12) { endDay(); return; }
  }
  if (G.overlay || G.mode === 'title' || G.mode === 'dayend') return;

  if (G.mode === 'aim') {
    if (G.keys.ArrowUp) G.angle = clamp(G.angle - dt * 0.9, -1.25, -0.28);
    if (G.keys.ArrowDown) G.angle = clamp(G.angle + dt * 0.9, -1.25, -0.28);
  } else if (G.mode === 'charge') {
    G.power += G.powerDir * dt * 1.15;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.mode === 'cast' && G.lure) {
    const l = G.lure;
    l.vy += 880 * dt; l.x += l.vx * dt; l.y += l.vy * dt;
    if (l.y >= WATER_Y && l.vy > 0) landInWater(l.x);
  } else if (G.mode === 'wait') {
    G.waitT += dt;
    const f = G.fish;
    f.x = lerp(f.x, G.bobber.x + Math.sin(G.t * 1.7) * 26, dt * 0.55);
    f.y = lerp(f.y, WATER_Y + 46 + f.sp.depth * 60, dt * 0.4);
    G.bobber.dip = lerp(G.bobber.dip, Math.sin(G.t * 2.4) * 2.2, dt * 6);
    if (G.waitT >= G.nibbleAt) {
      if (G.nibblesLeft > 0) {
        G.nibblesLeft--; G.bobber.dip = 7; ripple(G.bobber.x, 0.8); sfx.nibble();
        G.waitT = 0; G.nibbleAt = rand(0.9, 2.2);
        say('A nibble… not yet…', 1.2);
      } else startBite();
    }
  } else if (G.mode === 'bite') {
    G.biteT -= dt;
    G.bobber.dip = 13 + Math.sin(G.t * 26) * 3;
    if (rng() < dt * 9) splash(G.bobber.x, WATER_Y, 3);
    if (G.biteT <= 0) { say('Too slow — it took the bait and left. Cast again!'); G.fish = null; G.bobber = null; G.mode = 'aim'; sfx.escape(); }
  } else if (G.mode === 'reel') {
    updateReel(dt);
  }
}

function updateReel(dt) {
  const f = G.fish, reeling = G.mouse.down || G.keys[' '];
  G.surgeTimer -= dt;
  if (G.surge === 0 && G.surgeTimer <= 0) { G.surge = 1; G.surgeTimer = 0.65; say('It gathers itself — SURGE coming!', 1.1); }
  else if (G.surge === 1 && G.surgeTimer <= 0) { G.surge = 2; G.surgeTimer = rand(0.9, 1.4); splash(f.x, WATER_Y, 18); sfx.splash(); }
  else if (G.surge === 2 && G.surgeTimer <= 0) { G.surge = 0; G.surgeTimer = rand(1.7, 3.0) / (0.7 + f.sp.fight * 0.45); }

  const fight = f.sp.fight;
  if (reeling) {
    const pull = G.surge === 2 ? 0.35 : 1;
    G.dist -= dt * 0.115 * RODS[G.rodTier].reel * pull / (0.75 + fight * 0.4);
    G.tension += dt * (G.surge === 2 ? 52 : 21) * fight / LINES[G.lineTier].strength;
    G.reelClickT -= dt; if (G.reelClickT <= 0) { G.reelClickT = 0.07; sfx.reel(); }
  } else {
    G.tension -= dt * 46;
    G.dist += dt * (G.surge === 2 ? 0.055 * fight : 0.012 * fight);
  }
  if (G.surge === 2 && !reeling) G.tension += dt * 10 * fight;
  G.tension = clamp(G.tension, 0, 100);
  G.dist = clamp(G.dist, 0, 1.08);

  if (G.tension >= 99) { G.snapT += dt; if (G.snapT > 0.55 * LINES[G.lineTier].strength) return loseFish('snap'); }
  else G.snapT = Math.max(0, G.snapT - dt * 2);
  if (G.tension <= 4 && G.surge !== 2) { G.slackT += dt; if (G.slackT > 3.6) return loseFish('slack'); }
  else G.slackT = Math.max(0, G.slackT - dt * 2);
  if (G.dist >= 1.07) return loseFish('run');

  f.wig += dt * (G.surge === 2 ? 17 : 10);
  f.x = lerp(372, 1150, G.dist) + Math.sin(f.wig * 0.7) * 12;
  f.y = WATER_Y + 58 + f.sp.depth * 105 + Math.sin(G.t * 2.1) * 16 - (G.surge === 2 ? 26 : 0);
  if (rng() < dt * (G.surge === 2 ? 14 : 4)) splash(f.x, WATER_Y, 2);
  if (G.dist <= 0.015) landFish();
}

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(str, x, y, size, color, align = 'left', weight = 'bold', font = 'Georgia, serif') {
  ctx.font = weight + ' ' + size + 'px ' + font; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function shadowText(str, x, y, size, color, align = 'center') {
  ctx.font = 'bold ' + size + 'px Georgia, serif'; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,16,34,0.55)'; ctx.fillText(str, x + 2, y + 3);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function lerpColor(c1, c2, t) {
  const p = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  return 'rgb(' + a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',') + ')';
}
// sky keyframes: [clockMinutes, top, mid, horizon, waterTop, waterDeep, sunColor]
const SKY = [
  [360, '#7d94c4', '#d9a8a0', '#f7c489', '#5d86a8', '#274b63', '#ffd9a0'],
  [540, '#5f9fd8', '#a8cdea', '#e8f2e4', '#4f93b8', '#1f5674', '#fff3c4'],
  [780, '#4f97d9', '#9fd0ee', '#eef6e8', '#4793ba', '#1c5476', '#fff8d8'],
  [1020,'#5d8fc9', '#b3c4e2', '#f6ddae', '#4a84ac', '#234f6e', '#ffe9b0'],
  [1140,'#4a5d9e', '#c97e6d', '#ffb36b', '#3f6d96', '#1d425f', '#ffb36b'],
  [1200,'#232c55', '#6d4a72', '#e07a52', '#2c4d70', '#142f47', '#ff9a5c'],
];
function skyAt() {
  const c = clamp(G.clock, 360, 1200);
  let i = 0; while (i < SKY.length - 2 && c > SKY[i + 1][0]) i++;
  const a = SKY[i], b = SKY[i + 1], t = clamp((c - a[0]) / (b[0] - a[0]), 0, 1);
  return { top: lerpColor(a[1], b[1], t), mid: lerpColor(a[2], b[2], t), hor: lerpColor(a[3], b[3], t),
           wTop: lerpColor(a[4], b[4], t), wDeep: lerpColor(a[5], b[5], t), sun: lerpColor(a[6], b[6], t) };
}

function drawFishShape(x, y, len, sp, flip, wig, alpha) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -1 : 1, 1);
  ctx.globalAlpha = alpha === undefined ? 1 : alpha;
  const h = len * (sp.pattern === 'eel' ? 0.16 : 0.34);
  const tailWag = Math.sin(wig) * len * 0.09;
  // tail
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.quadraticCurveTo(-len * 0.62, -h * 0.85 + tailWag, -len * 0.66, -h * 0.95 + tailWag);
  ctx.quadraticCurveTo(-len * 0.56, tailWag * 0.4, -len * 0.66, h * 0.95 + tailWag);
  ctx.quadraticCurveTo(-len * 0.62, h * 0.85 + tailWag, -len * 0.42, 0);
  ctx.fill();
  // body
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, sp.body); g.addColorStop(0.62, sp.body); g.addColorStop(1, sp.belly);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-len * 0.48, 0);
  ctx.quadraticCurveTo(-len * 0.1, -h * 0.62, len * 0.3, -h * 0.34);
  ctx.quadraticCurveTo(len * 0.52, -h * 0.1, len * 0.52, 0);
  ctx.quadraticCurveTo(len * 0.52, h * 0.12, len * 0.3, h * 0.36);
  ctx.quadraticCurveTo(-len * 0.1, h * 0.62, -len * 0.48, 0);
  ctx.fill();
  ctx.save(); ctx.clip();
  if (sp.pattern === 'stripes') {
    ctx.fillStyle = 'rgba(60,32,18,0.35)';
    for (let i = 0; i < 5; i++) { const sx = -len * 0.3 + i * len * 0.15; ctx.beginPath(); ctx.ellipse(sx, 0, len * 0.035, h * 0.55, 0.25, 0, TAU); ctx.fill(); }
  } else if (sp.pattern === 'spots' || sp.pattern === 'plates') {
    ctx.fillStyle = sp.pattern === 'plates' ? 'rgba(40,36,26,0.4)' : 'rgba(255,240,200,0.55)';
    let s2 = sp.id.length * 977;
    for (let i = 0; i < 26; i++) { s2 = (s2 * 16807) % 2147483647; const px = -len * 0.42 + (s2 / 2147483647) * len * 0.85; s2 = (s2 * 16807) % 2147483647; const py = ((s2 / 2147483647) - 0.5) * h * 0.8; ctx.beginPath(); ctx.arc(px, py, len * 0.022 + 1, 0, TAU); ctx.fill(); }
  } else if (sp.pattern === 'patches') {
    ctx.fillStyle = '#e0764a';
    ctx.beginPath(); ctx.ellipse(-len * 0.18, -h * 0.14, len * 0.17, h * 0.34, 0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(len * 0.22, h * 0.16, len * 0.13, h * 0.28, -0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3c3c44'; ctx.beginPath(); ctx.ellipse(len * 0.02, -h * 0.3, len * 0.08, h * 0.18, 0.2, 0, TAU); ctx.fill();
  } else if (sp.pattern === 'glow' || sp.pattern === 'crown') {
    ctx.fillStyle = sp.pattern === 'crown' ? 'rgba(255,240,180,0.85)' : 'rgba(255,214,140,0.9)';
    for (let i = 0; i < 7; i++) { const px = -len * 0.36 + i * len * 0.12; ctx.beginPath(); ctx.arc(px, Math.sin(i * 1.7) * h * 0.16, 2.6, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
  // dorsal + pectoral fins
  ctx.fillStyle = sp.fin;
  ctx.beginPath(); ctx.moveTo(-len * 0.16, -h * 0.42); ctx.quadraticCurveTo(len * 0.02, -h * 0.85, len * 0.2, -h * 0.36); ctx.quadraticCurveTo(0, -h * 0.3, -len * 0.16, -h * 0.42); ctx.fill();
  ctx.save(); ctx.translate(len * 0.16, h * 0.18); ctx.rotate(0.7 + Math.sin(wig) * 0.25);
  ctx.beginPath(); ctx.ellipse(0, len * 0.07, len * 0.045, len * 0.1, 0, 0, TAU); ctx.fill(); ctx.restore();
  if (sp.id === 'catfish' || sp.id === 'king') { // whiskers
    ctx.strokeStyle = sp.fin; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(len * 0.48, sgn * h * 0.12); ctx.quadraticCurveTo(len * 0.66, sgn * h * 0.3, len * 0.78, sgn * h * 0.16 + Math.sin(wig) * 3); ctx.stroke(); }
  }
  if (sp.pattern === 'crown') { // little lantern crown
    ctx.fillStyle = '#ffdf7e'; ctx.strokeStyle = '#a87f24'; ctx.lineWidth = 1.6;
    const cx = len * 0.3, cy = -h * 0.52;
    ctx.beginPath(); ctx.moveTo(cx - 11, cy); ctx.lineTo(cx - 11, cy - 12); ctx.lineTo(cx - 4, cy - 5); ctx.lineTo(cx, cy - 15); ctx.lineTo(cx + 4, cy - 5); ctx.lineTo(cx + 11, cy - 12); ctx.lineTo(cx + 11, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // gill + eye + mouth
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(len * 0.26, 0, h * 0.34, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(len * 0.38, -h * 0.13, Math.max(3, len * 0.045), 0, TAU); ctx.fill();
  ctx.fillStyle = '#18202e'; ctx.beginPath(); ctx.arc(len * 0.395, -h * 0.13, Math.max(1.8, len * 0.026), 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(len * 0.5, h * 0.06, len * 0.035, 0.4, 2.2); ctx.stroke();
  ctx.restore();
}

function pine(x, baseY, s, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 2.5 * s, baseY - 14 * s, 5 * s, 14 * s);
  for (let i = 0; i < 3; i++) {
    const wdt = (34 - i * 8) * s, y0 = baseY - (10 + i * 20) * s;
    ctx.beginPath(); ctx.moveTo(x - wdt / 2, y0); ctx.lineTo(x + wdt / 2, y0); ctx.lineTo(x, y0 - 30 * s); ctx.closePath(); ctx.fill();
  }
}

function drawScene() {
  const sky = skyAt(), frac = dayFrac();
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, sky.top); g.addColorStop(0.55, sky.mid); g.addColorStop(1, sky.hor);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, WATER_Y);
  // stars at dusk
  if (G.clock > 18.4 * 60) {
    ctx.fillStyle = 'rgba(255,255,255,' + clamp((G.clock - 18.4 * 60) / 70, 0, 0.9) + ')';
    let s2 = 4242;
    for (let i = 0; i < 90; i++) { s2 = (s2 * 16807) % 2147483647; const x = s2 / 2147483647 * W; s2 = (s2 * 16807) % 2147483647; const y = s2 / 2147483647 * 300; ctx.fillRect(x, y, 2, 2); }
  }
  // sun on its arc + glow
  const sunX = lerp(140, 1140, frac), sunY = WATER_Y - 60 - Math.sin(frac * Math.PI) * 300;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  glow.addColorStop(0, 'rgba(255,220,150,0.75)'); glow.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = sky.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(sunX - 9, sunY - 10, 22, 0, TAU); ctx.fill();
  // clouds
  ctx.fillStyle = G.weather.id === 'rain' ? 'rgba(90,104,128,0.85)' : 'rgba(255,250,240,0.8)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + G.t * (4 + i)) % (W + 260)) - 130, cy = 62 + (i % 3) * 46 + Math.sin(i * 2.1) * 10, s = 0.8 + (i % 3) * 0.35;
    for (const [ox, oy, orad] of [[-52, 8, 24], [-24, -4, 32], [8, -12, 36], [40, -2, 30], [64, 9, 22], [0, 10, 30]]) {
      ctx.beginPath(); ctx.arc(cx + ox * s, cy + oy * s, orad * s, 0, TAU); ctx.fill();
    }
    ctx.fillRect(cx - 74 * s, cy + 2 * s, 148 * s, 16 * s);
  }
  // birds
  ctx.strokeStyle = 'rgba(30,40,60,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const b of G.birds) {
    const flap = Math.sin(b.ph) * 6;
    ctx.beginPath(); ctx.moveTo(b.x - 11, b.y + flap); ctx.quadraticCurveTo(b.x - 3, b.y - 4, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 3, b.y - 4, b.x + 11, b.y + flap); ctx.stroke();
  }
  // mountain layers
  const ridge = (base, amp, color, seedOff) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, WATER_Y);
    for (let x = 0; x <= W; x += 40) {
      const y = base - Math.abs(Math.sin(x * 0.004 + seedOff)) * amp - Math.sin(x * 0.013 + seedOff * 2) * amp * 0.3;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, WATER_Y); ctx.closePath(); ctx.fill();
  };
  const duskDark = clamp((G.clock - 16.5 * 60) / 200, 0, 1);
  ridge(WATER_Y - 96, 128, lerpColor('#7d9bb8', '#3d4a72', duskDark), 1.7);
  ridge(WATER_Y - 34, 74, lerpColor('#4d7a66', '#27394f', duskDark), 4.2);
  // far shore pines
  for (let i = 0; i < 26; i++) {
    const x = 380 + i * 36 + Math.sin(i * 7.3) * 9;
    pine(x, WATER_Y - 4, 0.75 + (i % 4) * 0.22, lerpColor('#33523f', '#1c2c3a', duskDark));
  }
  // water body
  const wg = ctx.createLinearGradient(0, WATER_Y, 0, H);
  wg.addColorStop(0, sky.wTop); wg.addColorStop(0.25, lerpColor('#2e6d8f', '#1d425f', duskDark)); wg.addColorStop(1, sky.wDeep);
  ctx.fillStyle = wg; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun glitter path
  ctx.fillStyle = 'rgba(255,214,140,0.5)';
  for (let i = 0; i < 46; i++) {
    const y = WATER_Y + 8 + i * 5.4, spread = 26 + i * 3.4;
    const x = sunX + Math.sin(i * 12.9898 + Math.floor(G.t * 2.2)) * spread;
    ctx.globalAlpha = Math.max(0.05, 0.34 - i * 0.007);
    ctx.fillRect(x - 10 - i * 0.4, y, 20 + i * 0.8, 2.2);
  }
  ctx.globalAlpha = 1;
  // underwater: light rays, plants, rocks, ambient fish
  ctx.fillStyle = 'rgba(190,230,240,0.07)';
  for (let i = 0; i < 5; i++) {
    const x = 480 + i * 175 + Math.sin(G.t * 0.4 + i) * 14;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y); ctx.lineTo(x + 52, WATER_Y); ctx.lineTo(x + 130, H); ctx.lineTo(x + 40, H); ctx.closePath(); ctx.fill();
  }
  for (const a of G.ambientFish) drawFishShape(a.x, a.y + Math.sin(a.ph) * 5, 46 * a.s, SPECIES[2], a.sp < 0, a.ph * 2, 0.34);
  ctx.strokeStyle = 'rgba(46,110,80,0.75)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = 430 + i * 54 + Math.sin(i * 5.1) * 16, hh = 46 + (i % 5) * 17;
    ctx.beginPath(); ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + Math.sin(G.t * 1.3 + i) * 12, H - hh * 0.6, x + Math.sin(G.t * 1.3 + i + 0.7) * 18, H - hh);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,46,58,0.8)';
  for (let i = 0; i < 9; i++) { const x = 420 + i * 102; ctx.beginPath(); ctx.ellipse(x, H - 6, 44 + (i % 3) * 16, 17, 0, Math.PI, TAU); ctx.fill(); }
  // surface wave lines
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  for (let row = 0; row < 4; row++) {
    ctx.beginPath();
    for (let x = 330; x <= W; x += 26) {
      const y = WATER_Y + 3 + row * 15 + Math.sin(x * 0.045 + G.t * (1.6 + row * 0.4)) * 2.4;
      x === 330 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.globalAlpha = 0.5 - row * 0.1; ctx.stroke(); ctx.globalAlpha = 1;
  }
  // lily pads + reeds near dock
  for (const [lx, ly, ls] of [[402, 486, 1], [452, 512, 0.75], [1150, 492, 0.9], [1210, 528, 0.65]]) {
    ctx.fillStyle = '#3f7d4e'; ctx.beginPath(); ctx.ellipse(lx, ly + Math.sin(G.t * 1.8 + lx) * 2, 30 * ls, 9 * ls, 0, 0.25, TAU - 0.25); ctx.lineTo(lx, ly); ctx.fill();
    ctx.fillStyle = '#f2a7c3'; ctx.beginPath(); ctx.arc(lx + 8 * ls, ly - 5, 5.5 * ls, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd95e'; ctx.beginPath(); ctx.arc(lx + 8 * ls, ly - 5, 2.2 * ls, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = '#3c6b45'; ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const x = 348 + i * 7, hh = 66 + (i % 4) * 15;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y + 26);
    ctx.quadraticCurveTo(x + Math.sin(G.t * 1.5 + i) * 6, WATER_Y - hh * 0.5, x + Math.sin(G.t * 1.5 + i + 0.6) * 11, WATER_Y - hh);
    ctx.stroke();
    if (i % 3 === 0) { ctx.fillStyle = '#7a5230'; ctx.beginPath(); ctx.ellipse(x + Math.sin(G.t * 1.5 + i + 0.6) * 11, WATER_Y - hh + 8, 4, 12, 0.1, 0, TAU); ctx.fill(); }
  }
  drawDockAndFisher(sky, duskDark);
  // rain
  if (G.weather.id === 'rain') {
    ctx.strokeStyle = 'rgba(200,225,245,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const d of G.rain) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 5, d.y + 17); }
    ctx.stroke();
  }
  // fireflies at dusk
  if (G.clock > 17.8 * 60) {
    for (let i = 0; i < 22; i++) {
      const x = 120 + ((i * 173 + Math.sin(G.t * 0.7 + i * 2.4) * 46) % 1050);
      const y = 380 + Math.sin(G.t * 1.1 + i * 1.9) * 52 + (i % 5) * 12;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(G.t * 1.6 + i * 2.7));
      ctx.fillStyle = 'rgba(255,230,140,' + a + ')';
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,140,' + a * 0.22 + ')';
      ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fill();
    }
  }
  // ripples + particles + floaters
  for (const r of G.ripples) {
    ctx.strokeStyle = 'rgba(255,255,255,' + clamp(r.a, 0, 1) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, WATER_Y + 3, r.r, r.r * 0.24, 0, 0, TAU); ctx.stroke();
  }
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.kind === 'spark' ? (p.color || '#ffd95e') : '#dff2fb';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    ctx.globalAlpha = clamp(1.6 - f.t, 0, 1);
    shadowText(f.text, f.x, f.y, f.size, f.color);
    ctx.globalAlpha = 1;
  }
}

function drawDockAndFisher(sky, duskDark) {
  // dock posts + deck
  ctx.fillStyle = '#5a4030';
  for (const px of [86, 196, 306]) ctx.fillRect(px, WATER_Y - 6, 15, 120);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (const px of [86, 196, 306]) ctx.fillRect(px, WATER_Y + 8, 15, 4);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? '#8a6844' : '#7c5c3a';
    ctx.fillRect(38 + i * 46, WATER_Y - 16, 44, 15);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(38 + i * 46, WATER_Y - 3, 44, 2.5);
    ctx.fillStyle = '#4c3826';
    ctx.beginPath(); ctx.arc(46 + i * 46, WATER_Y - 9, 2.2, 0, TAU); ctx.arc(74 + i * 46, WATER_Y - 9, 2.2, 0, TAU); ctx.fill();
  }
  // bucket + tackle box + creel
  ctx.fillStyle = '#b0483e'; ctx.beginPath(); ctx.moveTo(96, WATER_Y - 16); ctx.lineTo(102, WATER_Y - 48); ctx.lineTo(134, WATER_Y - 48); ctx.lineTo(140, WATER_Y - 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8f382f'; ctx.fillRect(100, WATER_Y - 52, 36, 7);
  ctx.fillStyle = 'rgba(160,215,240,0.85)'; ctx.beginPath(); ctx.ellipse(118, WATER_Y - 50, 15, 3.4, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3e6b5e'; rr(150, WATER_Y - 42, 52, 26, 4); ctx.fill();
  ctx.fillStyle = '#2f5449'; rr(150, WATER_Y - 48, 52, 10, 4); ctx.fill();
  ctx.strokeStyle = '#d8c690'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(176, WATER_Y - 48, 13, Math.PI, TAU); ctx.stroke();
  if (G.extras.creel) { ctx.fillStyle = '#a8845a'; rr(60, WATER_Y - 44, 34, 28, 6); ctx.fill(); ctx.strokeStyle = '#7c5c3a'; ctx.lineWidth = 2; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(60, WATER_Y - 44 + i * 7); ctx.lineTo(94, WATER_Y - 44 + i * 7); ctx.stroke(); } }
  // lantern post (always there; glows when owned or at dusk)
  ctx.fillStyle = '#4c3826'; ctx.fillRect(322, WATER_Y - 132, 8, 118);
  ctx.fillRect(322, WATER_Y - 132, 30, 7);
  const lit = G.extras.lantern || G.clock > 17.6 * 60;
  if (lit) {
    const lg = ctx.createRadialGradient(356, WATER_Y - 104, 4, 356, WATER_Y - 104, 120);
    lg.addColorStop(0, 'rgba(255,196,96,0.55)'); lg.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = lg; ctx.fillRect(230, WATER_Y - 230, 260, 260);
  }
  ctx.strokeStyle = '#4c3826'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(350, WATER_Y - 126); ctx.lineTo(356, WATER_Y - 116); ctx.stroke();
  ctx.fillStyle = lit ? '#ffd98a' : '#e8dcc0';
  ctx.beginPath(); ctx.ellipse(356, WATER_Y - 100, 15, 17, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(160,90,40,0.6)'; ctx.lineWidth = 1.6;
  for (const off of [-9, -4.5, 0, 4.5, 9]) { ctx.beginPath(); ctx.ellipse(356, WATER_Y - 100, Math.abs(off) + 2, 17, 0, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = '#a85a2c'; ctx.fillRect(348, WATER_Y - 119, 16, 5); ctx.fillRect(348, WATER_Y - 86, 16, 5);

  // ---- fisher ----
  const fx = 238, fy = WATER_Y - 16; // feet
  const bob = Math.sin(G.t * 1.8) * 1.6;
  const lean = G.mode === 'reel' ? G.tension / 100 * 10 : G.charging ? -G.power * 7 : 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(fx + 6, fy + 3, 34, 6, 0, 0, TAU); ctx.stroke();
  // legs / boots
  ctx.strokeStyle = '#44506b'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(fx - 4, fy - 52); ctx.lineTo(fx - 12, fy - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx + 12, fy - 52); ctx.lineTo(fx + 24, fy - 4); ctx.stroke();
  ctx.fillStyle = '#33302c';
  rr(fx - 24, fy - 9, 24, 9, 3); ctx.fill(); rr(fx + 14, fy - 9, 26, 9, 3); ctx.fill();
  // coat
  const coatG = ctx.createLinearGradient(fx, fy - 128, fx, fy - 44);
  coatG.addColorStop(0, '#d97b4f'); coatG.addColorStop(1, '#b85a36');
  ctx.fillStyle = coatG;
  ctx.beginPath();
  ctx.moveTo(fx - 22 + lean * 0.4, fy - 46);
  ctx.quadraticCurveTo(fx - 27 + lean * 0.7, fy - 96 + bob, fx - 13 + lean, fy - 124 + bob);
  ctx.lineTo(fx + 19 + lean, fy - 124 + bob);
  ctx.quadraticCurveTo(fx + 29 + lean * 0.7, fy - 92 + bob, fx + 24 + lean * 0.4, fy - 46);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3e3b3'; ctx.fillRect(fx - 3 + lean * 0.75, fy - 122 + bob, 9, 74); // shirt stripe
  ctx.fillStyle = '#8a4a2c'; ctx.fillRect(fx - 22 + lean * 0.45, fy - 58, 46, 8); // belt
  ctx.fillStyle = '#ffd95e'; ctx.fillRect(fx - 2 + lean * 0.5, fy - 57, 10, 6);
  // head + straw hat
  const hx = fx + 4 + lean, hy = fy - 142 + bob;
  ctx.fillStyle = '#f0c39a'; ctx.beginPath(); ctx.arc(hx, hy, 17, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5a4030'; ctx.beginPath(); ctx.arc(hx - 6, hy + 6, 13, 0.4, 2.4); ctx.fill(); // beard-ish shadow
  ctx.fillStyle = '#f0c39a'; ctx.beginPath(); ctx.arc(hx + 3, hy - 1, 14, 0, TAU); ctx.fill();
  ctx.fillStyle = '#26221e'; ctx.beginPath(); ctx.arc(hx + 9, hy - 3, 2.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#a86a44'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx + 8, hy + 5, 5, 0.3, 1.9); ctx.stroke();
  ctx.fillStyle = G.extras.hat ? '#ffd95e' : '#e3c078';
  ctx.beginPath(); ctx.ellipse(hx, hy - 13, 30, 7.5, -0.06, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(hx - 1, hy - 19, 16, 10, 0, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = '#b0483e'; ctx.fillRect(hx - 17, hy - 17, 32, 5);
  // arms to rod grip
  const grip = { x: 268, y: 322 + bob * 0.4 };
  ctx.strokeStyle = '#c96a42'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(fx + 14 + lean, fy - 112 + bob); ctx.quadraticCurveTo(fx + 34, fy - 104, grip.x - 6, grip.y + 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx + 2 + lean, fy - 108 + bob); ctx.quadraticCurveTo(fx + 26, fy - 92, grip.x - 16, grip.y + 20); ctx.stroke();
  ctx.fillStyle = '#f0c39a';
  ctx.beginPath(); ctx.arc(grip.x - 4, grip.y + 7, 6.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(grip.x - 15, grip.y + 19, 6, 0, TAU); ctx.fill();
  // rod (bent curve) + reel
  const tip = rodTip();
  ctx.strokeStyle = ['#7c5c3a', '#9a6a3f', '#5d8a96', '#caa53d'][G.rodTier]; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(grip.x - 22, grip.y + 26);
  ctx.quadraticCurveTo(grip.x + (tip.x - grip.x) * 0.55, grip.y + (tip.y - grip.y) * 0.55 - 12, tip.x, tip.y);
  ctx.stroke();
  ctx.fillStyle = '#333a48'; ctx.beginPath(); ctx.arc(grip.x - 8, grip.y + 22, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c9d4e2'; ctx.beginPath(); ctx.arc(grip.x - 8, grip.y + 22, 3.4, 0, TAU); ctx.fill();
  if (G.mode === 'reel' && (G.mouse.down || G.keys[' '])) {
    const a = G.t * 22;
    ctx.strokeStyle = '#c9d4e2'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(grip.x - 8, grip.y + 22); ctx.lineTo(grip.x - 8 + Math.cos(a) * 11, grip.y + 22 + Math.sin(a) * 11); ctx.stroke();
  }
  drawLineAndBobber(tip);
}

function drawLineAndBobber(tip) {
  ctx.strokeStyle = 'rgba(240,248,255,0.85)'; ctx.lineWidth = 1.7;
  if (G.mode === 'cast' && G.lure) {
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + G.lure.x) / 2, Math.min(tip.y, G.lure.y) - 26, G.lure.x, G.lure.y); ctx.stroke();
    ctx.fillStyle = '#e8b13c'; ctx.beginPath(); ctx.ellipse(G.lure.x, G.lure.y, 7, 4, 0.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(G.lure.x + 5, G.lure.y - 2, 2.6, 0, TAU); ctx.fill();
  } else if ((G.mode === 'wait' || G.mode === 'bite') && G.bobber) {
    const b = G.bobber, by = WATER_Y + b.dip * 0.55 + Math.sin(G.t * 2.4) * 2;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.max(tip.y, by) + 66, b.x, by - 8); ctx.stroke();
    if (G.fish) { // approaching shadow under the bobber
      const f = G.fish;
      drawFishShape(f.x, f.y, 60 + f.len * 0.85, f.sp, f.x > b.x, G.t * 7, 0.5);
    }
    // bobber
    ctx.save(); ctx.translate(b.x, by); ctx.rotate(Math.sin(G.t * 2.4) * 0.16 + (G.mode === 'bite' ? Math.sin(G.t * 26) * 0.3 : 0));
    ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d63c30'; ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, TAU); ctx.fill();
    ctx.fillRect(-1.6, -19, 3.2, 11);
    ctx.fillStyle = '#ffd95e'; ctx.beginPath(); ctx.arc(0, -20, 3.4, 0, TAU); ctx.fill();
    ctx.restore();
    if (G.mode === 'bite') {
      const s = 1 + Math.sin(G.t * 18) * 0.14;
      ctx.save(); ctx.translate(b.x, by - 66); ctx.scale(s, s);
      ctx.fillStyle = '#ffcf3f'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill(); ctx.stroke();
      text('!', 0, 2, 38, '#7a3a08', 'center');
      ctx.restore();
      shadowText('CLICK!', b.x, by - 108, 24, '#ffe9a8');
    }
  } else if (G.mode === 'reel' && G.fish) {
    const f = G.fish, mouthX = f.x - (46 + f.len * 0.55), mouthY = f.y - 4;
    ctx.strokeStyle = G.tension > 82 ? 'rgba(255,120,90,0.95)' : 'rgba(240,248,255,0.9)';
    ctx.lineWidth = G.tension > 82 ? 2.2 : 1.7;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    const sag = lerp(90, 6, G.tension / 100);
    ctx.quadraticCurveTo((tip.x + mouthX) / 2, Math.max(tip.y, mouthY) + sag * 0.4, mouthX, mouthY);
    ctx.stroke();
    const shake = G.surge === 1 ? Math.sin(G.t * 40) * 3 : 0;
    drawFishShape(f.x + shake, f.y, 74 + f.len * 1.05, f.sp, true, f.wig, 0.96);
    if (G.surge === 1) shadowText('⚠ SURGE!', f.x, f.y - 74, 27, '#ffb36b');
    if (G.surge === 2) shadowText('IT RUNS!', f.x, f.y - 74, 27, '#ff8a6b');
  } else if (G.mode === 'aim' || G.mode === 'charge' || G.mode === 'title') {
    // dangling lure + aim guide
    const sway = Math.sin(G.t * 1.7) * 7;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tip.x + 4 + sway, tip.y + 52); ctx.stroke();
    ctx.fillStyle = '#e8b13c'; ctx.beginPath(); ctx.ellipse(tip.x + 4 + sway, tip.y + 57, 7, 4, 0.5, 0, TAU); ctx.fill();
    if (G.mode === 'aim' || G.mode === 'charge') {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      const p = G.mode === 'charge' ? G.power : 0.55;
      const speed = (430 + p * 560) * RODS[G.rodTier].power;
      let x = tip.x, y = tip.y, vx = Math.cos(G.angle) * speed, vy = Math.sin(G.angle) * speed;
      for (let i = 0; i < 42; i++) {
        vy += 880 * 0.045; x += vx * 0.045; y += vy * 0.045;
        if (y > WATER_Y) break;
        if (i % 2 === 0) { ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fill(); }
      }
      if (y >= WATER_Y) { ctx.strokeStyle = 'rgba(255,217,94,0.9)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(x, WATER_Y + 3, 22, 6, 0, 0, TAU); ctx.stroke(); }
    }
  }
}

// ---------- HUD & panels ----------
function button(x, y, w, h, label, action, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.fillStyle = opts.disabled ? 'rgba(70,80,100,0.85)' : hover ? (opts.hot || '#e8a13c') : (opts.bg || 'rgba(24,36,58,0.88)');
  rr(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = opts.disabled ? 'rgba(255,255,255,0.15)' : 'rgba(255,217,140,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 17, opts.disabled ? '#93a2ba' : (hover ? '#2a1c08' : '#ffeec9'), 'center');
  if (!opts.disabled) G.buttons.push({ x, y, w, h, action });
  return hover;
}
function coinIcon(x, y, r) {
  ctx.fillStyle = '#f6c945'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2; ctx.stroke();
  text('¢', x, y + 1, r * 1.25, '#8a5a10', 'center');
}
function fishIcon(x, y, s, color) {
  ctx.fillStyle = color || '#bfe0f2';
  ctx.beginPath(); ctx.ellipse(x, y, 13 * s, 6.5 * s, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 11 * s, y); ctx.lineTo(x - 20 * s, y - 7 * s); ctx.lineTo(x - 20 * s, y + 7 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#18202e'; ctx.beginPath(); ctx.arc(x + 7 * s, y - 1.5 * s, 1.8 * s, 0, TAU); ctx.fill();
}
function drawHUD() {
  ctx.fillStyle = 'rgba(13,22,40,0.72)'; ctx.fillRect(0, 0, W, 58);
  ctx.fillStyle = 'rgba(255,217,140,0.5)'; ctx.fillRect(0, 58, W, 2);
  text('🏮 Lanternwater', 20, 30, 23, '#ffe9b8');
  coinIcon(232, 29, 13); text(String(G.coins), 252, 30, 23, '#ffd95e');
  fishIcon(338, 29, 1); text('Catches ' + G.catches, 366, 30, 20, '#dff2fb');
  // clock + day progress
  text('Day ' + G.day + '  ' + clockLabel(), 520, 22, 19, '#ffeec9', 'center');
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(450, 38, 140, 8, 4); ctx.fill();
  ctx.fillStyle = '#ffb36b'; rr(450, 38, 140 * dayFrac(), 8, 4); ctx.fill();
  text(G.weather.id === 'rain' ? '🌧 ' + G.weather.label : G.weather.id === 'breeze' ? '🍃 ' + G.weather.label : '☀ ' + G.weather.label, 600, 30, 16, '#cfe6f5');
  // festival goal
  text('Festival fund', 756, 19, 14, '#cfe6f5', 'center', 'normal');
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(691, 32, 130, 13, 6); ctx.fill();
  ctx.fillStyle = G.dayEarned >= GOAL_COINS ? '#8fd49a' : '#f6c945';
  rr(691, 32, 130 * clamp(G.dayEarned / GOAL_COINS, 0, 1), 13, 6); ctx.fill();
  text(G.dayEarned + ' / ' + GOAL_COINS, 756, 39, 13, '#18202e', 'center');
  const bait = BAITS[G.baitIdx];
  text(bait.name + (bait.id === 'crumb' ? '' : ' ×' + G.baitStock[bait.id]), 834, 30, 16, '#ffeec9');
  button(1010, 11, 78, 37, '🛒 Shop', () => toggleOverlay('shop'), { size: 16 });
  button(1094, 11, 66, 37, '📖 Log', () => toggleOverlay('log'), { size: 16 });
  button(1166, 11, 46, 37, isMuted() ? '🔇' : '🔊', () => { toggleMute(); }, { size: 17 });
  button(1218, 11, 46, 37, '⏸', () => toggleOverlay('pause'), { size: 17 });
}
function promptText() {
  if (G.overlay) return '';
  switch (G.mode) {
    case 'aim': return 'Move mouse to aim · HOLD mouse / SPACE to charge your cast';
    case 'charge': return 'Release to cast!  Farther = deeper water = bigger fish';
    case 'cast': return 'Away it goes…';
    case 'wait': return 'Watch the bobber… nibbles are not the bite';
    case 'bite': return 'NOW! Click / SPACE to set the hook!';
    case 'reel': return 'HOLD to reel · release during a SURGE · keep tension out of the red';
    case 'catch': return 'Click / SPACE to cast again';
    default: return '';
  }
}
function drawPromptAndMeters() {
  const p = promptText();
  if (p) {
    ctx.font = 'bold 19px Georgia, serif';
    const wdt = ctx.measureText(p).width + 44;
    ctx.fillStyle = 'rgba(13,22,40,0.68)'; rr(W / 2 - wdt / 2, H - 52, wdt, 38, 19); ctx.fill();
    text(p, W / 2, H - 32, 19, '#ffeec9', 'center');
  }
  if (G.messageT > 0 && G.message) {
    ctx.globalAlpha = clamp(G.messageT, 0, 1);
    shadowText(G.message, W / 2, G.mode === 'reel' ? 232 : 92, 25, '#fff3d6');
    ctx.globalAlpha = 1;
  }
  if (G.mode === 'charge') {
    const x = 470, y = 128, w = 340;
    text('CAST POWER', W / 2, y - 22, 16, '#ffeec9', 'center');
    ctx.fillStyle = 'rgba(13,22,40,0.7)'; rr(x - 4, y - 4, w + 8, 30, 10); ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#8fd49a'); grad.addColorStop(0.65, '#ffd95e'); grad.addColorStop(1, '#ff8a6b');
    ctx.fillStyle = grad; rr(x, y, w * G.power, 22, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; rr(x, y, w, 22, 8); ctx.stroke();
  }
  if (G.mode === 'reel' && G.fish) {
    const x = 390, y = 118, w = 500;
    ctx.fillStyle = 'rgba(13,22,40,0.78)'; rr(x - 16, y - 34, w + 32, 120, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,140,0.6)'; ctx.stroke();
    text('🎣 ' + G.fish.sp.name + '  ·  ' + G.fish.len.toFixed(0) + ' cm', x, y - 14, 19, RARITY[G.fish.sp.rarity].color);
    text(G.surge === 2 ? 'SURGE — LET GO!' : G.surge === 1 ? 'brace…' : 'reel it in!', x + w, y - 14, 18, G.surge ? '#ffb36b' : '#cfe6f5', 'right');
    text('LINE TENSION', x, y + 14, 13, '#cfe6f5', 'left', 'normal');
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(x, y + 24, w, 17, 8); ctx.fill();
    const tc = G.tension > 82 ? '#ff5a3c' : G.tension > 62 ? '#ffb36b' : '#8fd49a';
    ctx.fillStyle = tc; rr(x, y + 24, w * G.tension / 100, 17, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,90,60,0.85)'; ctx.fillRect(x + w * 0.85, y + 22, 3, 21);
    text('DISTANCE TO DOCK', x, y + 54, 13, '#cfe6f5', 'left', 'normal');
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(x, y + 62 - 18 + 18, w, 12, 6); ctx.fill();
    ctx.fillStyle = '#7db8f0'; rr(x, y + 62, w * (1 - clamp(G.dist, 0, 1)), 12, 6); ctx.fill();
    fishIcon(x + w * (1 - clamp(G.dist, 0, 1)), y + 68, 0.8, '#ffd95e');
    if (G.snapT > 0.08) shadowText('⚠ LINE ABOUT TO SNAP!', W / 2, y + 104, 24, '#ff8a6b');
    else if (G.slackT > 1.6) shadowText('⚠ TOO MUCH SLACK!', W / 2, y + 104, 24, '#ffd95e');
  }
}
function panel(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(8,14,28,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1b2a45'; rr(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#caa53d'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = '#24365a'; rr(x, y, w, 56, 18); ctx.fill(); ctx.fillRect(x, y + 38, w, 18);
  text(title, x + 28, y + 29, 27, '#ffe9b8');
  coinIcon(x + w - 118, y + 28, 12); text(String(G.coins), x + w - 98, y + 29, 22, '#ffd95e');
  button(x + w - 52, y + 10, 38, 38, '✕', () => { G.overlay = null; sfx.click(); }, { size: 18 });
}
function shopRow(x, y, w, name, note, priceLabel, canBuy, owned, action) {
  ctx.fillStyle = owned ? 'rgba(143,212,154,0.13)' : 'rgba(255,255,255,0.06)';
  rr(x, y, w, 52, 10); ctx.fill();
  text(name, x + 14, y + 17, 18, owned ? '#bfe8c6' : '#fff3d6');
  text(note, x + 14, y + 38, 13.5, '#a9bed8', 'left', 'normal');
  if (owned) text('✓ yours', x + w - 14, y + 26, 16, '#8fd49a', 'right');
  else button(x + w - 104, y + 9, 92, 34, priceLabel, action, { size: 16, disabled: !canBuy });
}
function buy(cost, apply) {
  if (G.coins < cost) { sfx.denied(); return; }
  G.coins -= cost; apply(); sfx.buy(); sparkle(W / 2, 200, 18, '#ffd95e');
}
function drawShop() {
  const x = 120, y = 84, w = 1040, h = 572;
  panel(x, y, w, h, '🛒  Marigold\'s Tackle Stall');
  text('Better tackle, deeper water, legends. Bait is used per cast; press 1–4 to switch bait.', x + 28, y + 80, 16, '#cfe6f5', 'left', 'normal');
  const colW = 492, lx = x + 28, rx = x + w - 28 - colW;
  text('RODS', lx, y + 112, 17, '#ffd95e');
  RODS.forEach((r, i) => {
    const owned = i <= G.rodTier, next = i === G.rodTier + 1;
    shopRow(lx, y + 126 + i * 60, colW, (i === G.rodTier ? '🎣 ' : '') + r.name, r.note, next ? r.price + ' ¢' : '—', next && G.coins >= r.price, owned,
      () => buy(r.price, () => { G.rodTier = i; say('New rod: ' + r.name + '!'); }));
  });
  text('LINES', lx, y + 384, 17, '#ffd95e');
  LINES.forEach((l, i) => {
    const owned = i <= G.lineTier, next = i === G.lineTier + 1;
    shopRow(lx, y + 398 + i * 60, colW, (i === G.lineTier ? '🧵 ' : '') + l.name, l.note, next ? l.price + ' ¢' : '—', next && G.coins >= l.price, owned,
      () => buy(l.price, () => { G.lineTier = i; say('New line: ' + l.name + '!'); }));
  });
  text('BAIT  (click a stocked bait to equip it)', rx, y + 112, 17, '#ffd95e');
  BAITS.forEach((b, i) => {
    const stock = G.baitStock[b.id], equipped = G.baitIdx === i;
    ctx.fillStyle = equipped ? 'rgba(255,217,94,0.16)' : 'rgba(255,255,255,0.06)';
    rr(rx, y + 126 + i * 60, colW, 52, 10); ctx.fill();
    text((equipped ? '🪱 ' : '') + b.name + (b.id === 'crumb' ? '' : '  ×' + stock), rx + 14, y + 143 + i * 60, 18, '#fff3d6');
    text(b.note, rx + 14, y + 164 + i * 60, 13.5, '#a9bed8', 'left', 'normal');
    if (b.price > 0) button(rx + colW - 104, y + 135 + i * 60, 92, 34, b.price + ' ¢', () => buy(b.price, () => { G.baitStock[b.id] += b.pack; G.baitIdx = i; }), { size: 16, disabled: G.coins < b.price });
    if (stock > 0 && !equipped) G.buttons.push({ x: rx, y: y + 126 + i * 60, w: colW - 112, h: 52, action: () => { G.baitIdx = i; sfx.click(); } });
  });
  text('EXTRAS', rx, y + 384, 17, '#ffd95e');
  EXTRAS.forEach((e, i) => {
    shopRow(rx, y + 398 + i * 60, colW, e.name, e.note, e.price + ' ¢', G.coins >= e.price, !!G.extras[e.id],
      () => buy(e.price, () => { G.extras[e.id] = true; say(e.name + ' — lovely!'); }));
  });
}
function drawLog() {
  const x = 120, y = 84, w = 1040, h = 572;
  panel(x, y, w, h, '📖  Catch Log & Almanac');
  const found = Object.keys(G.almanac).length;
  text('Species found ' + found + ' / ' + SPECIES.length + '   ·   Today: ' + G.catches + ' catches, ' + G.dayEarned + ' coins   ·   All time: ' + G.totalEarned + ' coins', x + 28, y + 80, 16.5, '#cfe6f5', 'left', 'normal');
  // almanac grid (left)
  SPECIES.forEach((sp, i) => {
    const cx = x + 28 + (i % 3) * 196, cy = y + 104 + Math.floor(i / 3) * 112;
    const rec = G.almanac[sp.id];
    ctx.fillStyle = rec ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    rr(cx, cy, 184, 100, 12); ctx.fill();
    ctx.strokeStyle = rec ? RARITY[sp.rarity].color : 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1.6; ctx.stroke();
    if (rec) drawFishShape(cx + 92, cy + 36, 104, sp, false, G.t * 5 + i, 1);
    else drawFishShape(cx + 92, cy + 36, 104, { ...sp, body: '#2c3a52', belly: '#2c3a52', fin: '#22304a', pattern: 'plain' }, false, 0, 0.85);
    text(rec ? sp.name : '???', cx + 92, cy + 72, 15.5, rec ? '#fff3d6' : '#7d90ad', 'center');
    text(rec ? 'best ' + rec.weight.toFixed(2) + ' kg · ×' + rec.count : RARITY[sp.rarity].label, cx + 92, cy + 90, 12.5, rec ? '#a9bed8' : RARITY[sp.rarity].color, 'center', 'normal');
  });
  // recent catches (right)
  const rx = x + 640;
  text('RECENT CATCHES', rx, y + 112, 17, '#ffd95e');
  if (!G.log.length) text('Nothing yet — the lake is waiting.', rx, y + 150, 16, '#a9bed8', 'left', 'normal');
  G.log.slice(0, 9).forEach((c, i) => {
    const cy = y + 132 + i * 52;
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; rr(rx, cy, 372, 44, 9); ctx.fill();
    drawFishShape(rx + 44, cy + 22, 62, c.sp, false, G.t * 6 + i, 1);
    text(c.sp.name, rx + 88, cy + 15, 16, RARITY[c.sp.rarity].color);
    text(c.len.toFixed(0) + ' cm · ' + c.weight.toFixed(2) + ' kg · ' + c.time, rx + 88, cy + 33, 13, '#a9bed8', 'left', 'normal');
    coinIcon(rx + 308, cy + 22, 9); text('+' + c.total, rx + 322, cy + 23, 17, '#ffd95e');
  });
  const worth = G.log.reduce((a, c) => a + c.total, 0);
  text('This log is worth ' + worth + ' coins — that is what the day has given you.', rx, y + h - 26, 15, '#ffeec9', 'left', 'normal');
}
function drawHelp() {
  const x = 300, y = 110, w = 680, h = 500;
  panel(x, y, w, h, '🎣  How to fish Lanternwater');
  const lines = [
    ['Aim & cast', 'Move the mouse (or ↑ ↓) to aim. HOLD mouse / SPACE to charge, release to cast. Farther casts reach deeper water and bigger, rarer fish.'],
    ['The bite', 'Nibbles dip the bobber — wait. On the big ! you have a heartbeat: CLICK / SPACE to hook. Fast hooks are PERFECT and pay a bonus.'],
    ['The fight', 'HOLD to reel. Tension climbs while you reel and spikes when the fish SURGES — let go then, or the line snaps. Too much slack and it shakes free.'],
    ['The day', '06:00–20:00. Earn ' + GOAL_COINS + ' coins for the lantern festival fund. Dusk and rain wake the rare ones; glow bait helps.'],
    ['Tackle', 'B opens Marigold\'s stall (rods, lines, bait, extras). L is your catch log & almanac. Keys 1–4 switch bait. P pause · M mute.'],
  ];
  lines.forEach(([h, b], i) => {
    text(h, x + 32, y + 104 + i * 78, 19, '#ffd95e');
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#e6eef8'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const words = b.split(' '); let line = '', ly = y + 122 + i * 78;
    for (const word of words) {
      if (ctx.measureText(line + word).width > w - 70) { ctx.fillText(line, x + 32, ly); ly += 21; line = ''; }
      line += word + ' ';
    }
    ctx.fillText(line, x + 32, ly);
  });
}
function drawCatchCard() {
  const c = G.lastCatch; if (!c) return;
  ctx.fillStyle = 'rgba(8,14,28,0.42)'; ctx.fillRect(0, 0, W, H);
  const x = 390, y = 128, w = 500, h = 430;
  ctx.fillStyle = '#fdf6e0'; rr(x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = RARITY[c.sp.rarity].color; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = '#24365a'; rr(x, y, w, 64, 20); ctx.fill(); ctx.fillRect(x, y + 44, w, 20);
  text(c.isNew ? '✨ NEW SPECIES! ✨' : '🎉  You caught…', W / 2, y + 33, 26, '#ffe9b8', 'center');
  // fish portrait over water swash
  const wg = ctx.createLinearGradient(0, y + 92, 0, y + 252);
  wg.addColorStop(0, '#7db8d8'); wg.addColorStop(1, '#2e6d8f');
  ctx.fillStyle = wg; rr(x + 36, y + 88, w - 72, 158, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(W / 2, y + 218 + i * 8, 120 + i * 34, 9 + i * 3, 0, 0, TAU); ctx.stroke(); }
  ctx.save(); rr(x + 36, y + 88, w - 72, 158, 16); ctx.clip();
  drawFishShape(W / 2, y + 164 + Math.sin(G.t * 3) * 4, 215 + c.sizeFrac * 55, c.sp, false, G.t * 8, 1);
  ctx.restore();
  sparkle(W / 2, y + 150, 1, '#ffd95e');
  text(c.sp.name, W / 2, y + 282, 34, '#24365a', 'center');
  const stars = '★'.repeat(c.sp.rarity + 1) + '☆'.repeat(4 - c.sp.rarity);
  text(stars + '  ' + RARITY[c.sp.rarity].label, W / 2, y + 314, 19, c.sp.rarity >= 3 ? '#b8860b' : '#5d7a96', 'center');
  text(c.len.toFixed(0) + ' cm   ·   ' + c.weight.toFixed(2) + ' kg   ·   caught at ' + c.time, W / 2, y + 344, 18, '#44506b', 'center', 'normal');
  const coinLine = '+' + c.total + ' coins' + (c.bonus ? '  (incl. +' + c.bonus + ' perfect-hook bonus)' : '');
  ctx.font = 'bold 22px Georgia, serif';
  const coinW = ctx.measureText(coinLine).width;
  coinIcon(W / 2 - coinW / 2 - 22, y + 384, 14);
  text(coinLine, W / 2 + 12, y + 385, 22, '#8a5a10', 'center');
  text('Catch #' + G.catches + ' today · festival fund ' + G.dayEarned + ' / ' + GOAL_COINS, W / 2, y + h - 18, 15, '#7d90ad', 'center', 'normal');
}
function drawTitle() {
  ctx.fillStyle = 'rgba(10,16,34,0.34)'; ctx.fillRect(0, 0, W, H);
  shadowText('🏮 LANTERNWATER', W / 2, 150, 76, '#ffe9b8');
  shadowText('a dusk-lake fishing day', W / 2, 204, 27, '#dff2fb');
  const x = 340, y = 244, w = 600, h = 196;
  ctx.fillStyle = 'rgba(16,26,46,0.82)'; rr(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,140,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  const lines = [
    '🎣  Hold & release to cast — farther is deeper, deeper is rarer.',
    '❗  Click the instant the bobber plunges to set the hook.',
    '💪  Reel against the surge, but ease off or the line snaps.',
    '🏮  Earn ' + GOAL_COINS + ' coins before 20:00 to light the festival lanterns.',
  ];
  lines.forEach((l, i) => text(l, x + 36, y + 42 + i * 42, 19, '#ffeec9', 'left', 'normal'));
  button(W / 2 - 150, 478, 300, 62, '▶  Start fishing', () => { initAudio(); startDay(false); }, { size: 26, bg: '#b85a36', hot: '#e8a13c' });
  text('mouse + keyboard · sound on for plops & chimes · B shop · L log · H help', W / 2, 576, 16, '#cfe6f5', 'center', 'normal');
}
function drawDayEnd() {
  ctx.fillStyle = 'rgba(8,12,28,0.55)'; ctx.fillRect(0, 0, W, H);
  const x = 360, y = 104, w = 560, h = 500;
  ctx.fillStyle = '#1b2a45'; rr(x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = '#caa53d'; ctx.lineWidth = 2.6; ctx.stroke();
  text('🏮  The lanterns are lit', W / 2, y + 52, 34, '#ffe9b8', 'center');
  const won = G.dayEarned >= GOAL_COINS;
  text(won ? 'Festival fund complete — the whole lake glows tonight!' : 'The fund fell short today, but the lake keeps its promises.', W / 2, y + 92, 17, '#cfe6f5', 'center', 'normal');
  const grade = G.dayEarned >= 700 ? 'S — Legend of the Lake' : G.dayEarned >= GOAL_COINS ? 'A — Festival Fisher' : G.dayEarned >= 260 ? 'B — Dockside Regular' : G.dayEarned >= 130 ? 'C — Patient Angler' : 'D — The fish thank you';
  const rows = [
    ['Day', String(G.day)], ['Catches', String(G.catches)],
    ['Earned today', G.dayEarned + ' coins'], ['Festival fund', G.dayEarned + ' / ' + GOAL_COINS + (won ? '  ✓' : '')],
    ['Coins in purse', String(G.coins)],
    ['Best catch', G.bestCatch ? G.bestCatch.name + ' (' + G.bestCatch.value + ' ¢)' : '—'],
    ['Species in almanac', Object.keys(G.almanac).length + ' / ' + SPECIES.length],
    ['Grade', grade],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 140 + i * 40;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; rr(x + 36, ry - 17, w - 72, 34, 8); ctx.fill(); }
    text(k, x + 56, ry, 18, '#a9bed8', 'left', 'normal');
    text(v, x + w - 56, ry, 18, '#fff3d6', 'right');
  });
  button(W / 2 - 160, y + h - 76, 320, 54, '🌅  Fish day ' + (G.day + 1), () => { G.day++; startDay(true); }, { size: 22, bg: '#b85a36' });
}
function drawPause() {
  ctx.fillStyle = 'rgba(8,14,28,0.55)'; ctx.fillRect(0, 0, W, H);
  shadowText('⏸ Paused', W / 2, 280, 48, '#ffe9b8');
  button(W / 2 - 130, 330, 260, 54, '▶  Keep fishing', () => { G.overlay = null; }, { size: 21 });
  button(W / 2 - 130, 398, 260, 54, '🎣  How to play', () => { G.overlay = 'help'; }, { size: 21 });
  button(W / 2 - 130, 466, 260, 54, '🌅  Restart day', () => { G.overlay = null; startDay(true); }, { size: 21 });
}
function toggleOverlay(name) {
  if (G.mode === 'title' || G.mode === 'dayend') return;
  G.overlay = G.overlay === name ? null : name;
  sfx.click();
}

// ---------- input ----------
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousemove', e => {
  const p = canvasPos(e); G.mouse.x = p.x; G.mouse.y = p.y;
  if (G.mode === 'aim' && !G.overlay) {
    const tip = { x: 268, y: 322 };
    G.angle = clamp(Math.atan2(p.y - tip.y, Math.max(60, p.x - tip.x)), -1.25, -0.28);
  }
});
canvas.addEventListener('mousedown', e => {
  initAudio();
  const p = canvasPos(e); G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.down = true;
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  }
  if (G.overlay) return;
  if (G.mode === 'aim') beginCharge();
  else if (G.mode === 'bite') tryHook();
  else if (G.mode === 'catch') { G.mode = 'aim'; G.fish = null; }
});
window.addEventListener('mouseup', () => {
  const wasDown = G.mouse.down; G.mouse.down = false;
  if (wasDown && G.mode === 'charge' && !G.overlay) releaseCast();
});
window.addEventListener('keydown', e => {
  if (e.key === ' ') e.preventDefault();
  if (e.repeat) return;
  initAudio();
  G.keys[e.key] = true;
  const k = e.key.toLowerCase();
  if (k === 'b') toggleOverlay('shop');
  else if (k === 'l') toggleOverlay('log');
  else if (k === 'h') toggleOverlay('help');
  else if (k === 'p' || e.key === 'Escape') toggleOverlay('pause');
  else if (k === 'm') toggleMute();
  else if (['1', '2', '3', '4'].includes(k)) {
    const i = Number(k) - 1;
    if (G.baitStock[BAITS[i].id] > 0) { G.baitIdx = i; say('Bait: ' + BAITS[i].name, 1.4); }
  }
  if (G.overlay) return;
  if (e.key === ' ') {
    if (G.mode === 'aim') beginCharge();
    else if (G.mode === 'bite') tryHook();
    else if (G.mode === 'catch') { G.mode = 'aim'; G.fish = null; }
    else if (G.mode === 'title') startDay(false);
  }
  if (e.key === 'Enter' && G.mode === 'title') startDay(false);
});
window.addEventListener('keyup', e => {
  G.keys[e.key] = false;
  if (e.key === ' ' && G.mode === 'charge' && !G.overlay) releaseCast();
});

// ---------- deterministic screenshot states (real game states, fixed seed) ----------
function seedDemoDay() {
  G.day = 2; G.coins = 286; G.catches = 7; G.dayEarned = 264; G.totalEarned = 612;
  G.rodTier = 1; G.lineTier = 1; G.baitIdx = 2;
  G.baitStock = { crumb: 99, worm: 5, glow: 4, feast: 0 };
  G.extras = { lantern: true };
  const demo = [
    ['trout', 38, 0.62, 31, '07:42'], ['perch', 24, 0.31, 12, '08:15'],
    ['pike', 57, 1.48, 38, '09:03'], ['koi', 41, 0.94, 68, '10:27'],
    ['dace', 19, 0.18, 9, '11:50'], ['catfish', 49, 1.85, 29, '13:36'],
    ['moonfish', 31, 0.44, 77, '17:48'],
  ];
  G.log = demo.map(([id, len, weight, total, time]) => {
    const sp = SPECIES.find(s => s.id === id);
    const entry = { sp, len, weight, value: total, bonus: 0, total, isNew: false, time, sizeFrac: 0.6 };
    G.almanac[id] = { weight, len, count: id === 'perch' ? 3 : 1 };
    return entry;
  }).reverse();
  G.bestCatch = { name: 'Moonmoth Fish', value: 77, weight: 0.44 };
}
function setupShot(name) {
  seedDemoDay();
  G.t = 12.4;
  if (name === 'cover') {
    G.clock = 18.35 * 60; G.mode = 'reel'; G.overlay = null;
    G.fish = { sp: SPECIES.find(s => s.id === 'king'), len: 88, weight: 6.4, value: 388, sizeFrac: 0.72, x: 760, y: 560, wig: 2.2 };
    G.dist = 0.49; G.tension = 58; G.surge = 1; G.surgeTimer = 0.4;
    G.message = 'The Lantern King! Hold to reel — ease off on the surge!'; G.messageT = 9;
    for (let i = 0; i < 26; i++) G.particles.push({ x: 760 + rand(-70, 70), y: WATER_Y - rand(0, 46), vx: rand(-40, 40), vy: rand(-60, 30), life: 1, t: rand(0, 0.5), r: rand(1.6, 3.6), kind: 'drop' });
    ripple(760, 1.8); ripple(760, 1.1); ripple(430, 0.7);
  } else if (name === 'bite') {
    G.clock = 17.1 * 60; G.mode = 'bite'; G.biteT = 0.8;
    G.bobber = { x: 905, y: WATER_Y, dip: 14 };
    G.fish = { sp: SPECIES.find(s => s.id === 'trout'), len: 42, weight: 0.8, value: 34, sizeFrac: 0.6, x: 905, y: WATER_Y + 62, wig: 1 };
    G.message = 'A Lantern Trout takes it — click NOW!'; G.messageT = 9;
    for (let i = 0; i < 20; i++) G.particles.push({ x: 905 + rand(-36, 36), y: WATER_Y - rand(0, 40), vx: rand(-50, 50), vy: rand(-70, 20), life: 1, t: rand(0, 0.5), r: rand(1.6, 3.4), kind: 'drop' });
    ripple(905, 1.6); ripple(905, 0.9);
  } else if (name === 'shop') {
    G.clock = 16.4 * 60; G.mode = 'aim'; G.overlay = 'shop';
  } else if (name === 'log') {
    G.clock = 18.9 * 60; G.mode = 'aim'; G.overlay = 'log';
  } else if (name === 'catch') {
    G.clock = 18.55 * 60; G.mode = 'catch'; G.catches = 8; G.dayEarned = 341; G.coins = 363;
    const sp = SPECIES.find(s => s.id === 'moonfish');
    G.lastCatch = { sp, len: 36, weight: 0.71, value: 154, bonus: 38, total: 192, isNew: true, time: '18:33', sizeFrac: 0.8 };
    G.message = ''; G.messageT = 0;
  } else if (name === 'title') {
    G.clock = 18.2 * 60; G.mode = 'title';
  }
}

// ---------- main loop ----------
function draw() {
  G.buttons = [];
  drawScene();
  if (G.mode !== 'title') drawHUD();
  drawPromptAndMeters();
  if (G.mode === 'title') drawTitle();
  else if (G.mode === 'catch' && !G.overlay) drawCatchCard();
  else if (G.mode === 'dayend') drawDayEnd();
  if (G.overlay === 'shop') drawShop();
  else if (G.overlay === 'log') drawLog();
  else if (G.overlay === 'help') drawHelp();
  else if (G.overlay === 'pause') drawPause();
}
if (G.shot) setupShot(G.shot);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!G.shot) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
