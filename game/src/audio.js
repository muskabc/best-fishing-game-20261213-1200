// Lanternwater — every sound is synthesized with WebAudio; no audio files.

let ctx = null, master = null, muted = false, ambientOn = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    startAmbient();
  } catch (e) { /* audio is optional */ }
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function noise(dur, vol, filterFreq, type = 'lowpass', delay = 0, sweepTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(filterFreq, t0);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

function startAmbient() {
  if (!ctx || ambientOn) return;
  ambientOn = true;
  // Gentle water: looped filtered noise with a slow swell.
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.05;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  lfo.frequency.value = 0.09; lfoG.gain.value = 0.022;
  lfo.connect(lfoG).connect(g.gain);
  src.connect(f).connect(g).connect(master);
  src.start(); lfo.start();
  // Occasional distant birdsong / frog.
  const chirp = () => {
    if (!muted && Math.random() < 0.75) {
      const base = 2100 + Math.random() * 900;
      tone(base, 0.09, 'sine', 0.028, base * 1.25);
      tone(base * 1.1, 0.08, 'sine', 0.022, base * 0.9, 0.13);
    } else if (!muted) {
      tone(150, 0.16, 'triangle', 0.03, 110);
    }
    setTimeout(chirp, 5000 + Math.random() * 9000);
  };
  setTimeout(chirp, 2500);
}

export const sfx = {
  cast()   { noise(0.35, 0.10, 900, 'bandpass', 0, 2400); },
  plop()   { tone(420, 0.16, 'sine', 0.16, 90); noise(0.12, 0.05, 700); },
  nibble() { tone(880, 0.06, 'sine', 0.05, 660); },
  bite()   { tone(1320, 0.14, 'triangle', 0.16); tone(1760, 0.2, 'triangle', 0.14, null, 0.1); noise(0.2, 0.08, 1200); },
  hook()   { tone(520, 0.12, 'triangle', 0.18, 940); noise(0.25, 0.1, 900); },
  perfect(){ [880, 1174, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, null, i * 0.07)); },
  reel()   { tone(1900 + Math.random() * 500, 0.03, 'square', 0.016); },
  splash() { noise(0.3, 0.12, 1000, 'lowpass', 0, 300); },
  snap()   { tone(1500, 0.1, 'sawtooth', 0.1, 200); noise(0.15, 0.1, 3000, 'highpass'); },
  escape() { tone(660, 0.3, 'sine', 0.1, 330); noise(0.35, 0.08, 800); },
  coin()   { tone(1568, 0.09, 'square', 0.05); tone(2093, 0.16, 'square', 0.05, null, 0.07); },
  buy()    { [784, 988, 1318].forEach((f, i) => tone(f, 0.16, 'triangle', 0.12, null, i * 0.06)); },
  denied() { tone(220, 0.16, 'square', 0.06, 180); },
  catchJingle(rarity) {
    const scale = [523, 587, 659, 784, 880, 1046, 1318, 1568];
    const n = 4 + rarity;
    for (let i = 0; i < n; i++) tone(scale[i % scale.length], 0.3, 'triangle', 0.13, null, i * 0.09);
    noise(0.4, 0.07, 1400, 'lowpass', 0, 500);
  },
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.14, null, i * 0.14));
  },
  click()  { tone(700, 0.05, 'triangle', 0.06); },
};
