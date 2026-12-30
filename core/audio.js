import { load, save } from './storage.js';

export const prefs = { sfx: load('sfx', true), music: load('music', true) };
let ac, sfxBus, musicBus, noise, blastNoise, timer, next = 0, step = 0, tempo = 1;

export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ac) {
    ac = new AC();
    const limiter = ac.createDynamicsCompressor();
    limiter.connect(ac.destination);
    const bus = volume => { const g = ac.createGain(); g.gain.value = volume; g.connect(limiter); return g; };
    sfxBus = bus(0.5);
    musicBus = bus(0.14);

    noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.2), ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);

    blastNoise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.38), ac.sampleRate);
    const bData = blastNoise.getChannelData(0);
    for (let i = 0; i < bData.length; i++) bData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bData.length, 1.4);
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}

function tone(freq, dur, { type = 'square', to, vol = 0.3, at = ac.currentTime, out = sfxBus } = {}) {
  const osc = ac.createOscillator(), env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(vol, at + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + dur);
}

function thud() {
  const src = ac.createBufferSource(), lowpass = ac.createBiquadFilter();
  src.buffer = noise;
  lowpass.frequency.value = 900;
  src.connect(lowpass).connect(sfxBus);
  src.start();
}

function boom() {
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  src.buffer = blastNoise || noise;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1600, now);
  filter.frequency.exponentialRampToValueAtTime(95, now + 0.35);
  gain.gain.setValueAtTime(0.85, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.36);
  src.connect(filter).connect(gain).connect(sfxBus);
  src.start(now);
  tone(150, 0.32, { type: 'sine', to: 34, vol: 0.9, at: now });
  tone(90, 0.24, { type: 'triangle', to: 28, vol: 0.55, at: now + 0.02 });
}

const notes = (freqs, gap, opts) =>
  freqs.forEach((f, i) => tone(f, gap * 1.8, { ...opts, at: ac.currentTime + i * gap }));

const SFX = {
  ui: () => tone(520, 0.045, { type: 'triangle', to: 720, vol: 0.14 }),
  move: () => tone(220, 0.035, { vol: 0.09 }),
  rotate: () => tone(340, 0.065, { to: 540, vol: 0.14 }),
  rotateCCW: () => tone(480, 0.065, { to: 300, vol: 0.14 }),
  lock: () => tone(140, 0.1, { type: 'triangle', to: 70, vol: 0.45 }),
  drop: () => { thud(); tone(115, 0.16, { type: 'sine', to: 42, vol: 0.78 }); },
  clear: n => notes([523, 659, 784, 1047, 1319].slice(0, Math.min(n + 1, 5)), 0.055, { type: n >= 4 ? 'triangle' : 'square', vol: n >= 4 ? 0.45 : 0.3 }),
  combo: c => tone(440 * Math.pow(1.09, Math.min(c, 8)), 0.12, { type: 'triangle', to: 660 * Math.pow(1.07, Math.min(c, 8)), vol: 0.25 }),
  solarReady: () => notes([587, 880, 1175], 0.06, { type: 'triangle', vol: 0.38 }),
  bombQueue: () => {
    tone(330, 0.09, { type: 'sawtooth', to: 660, vol: 0.22 });
    tone(660, 0.11, { type: 'triangle', to: 990, vol: 0.3, at: ac.currentTime + 0.08 });
  },
  explode: () => boom(),
  cascade: () => notes([659, 880, 1175, 1568], 0.05, { type: 'triangle', vol: 0.42 }),
  eat: n => tone(440 + (n % 12) * 40, 0.1, { to: 1200 }),
  level: () => notes([392, 523, 659, 784, 1047], 0.075, { type: 'triangle', vol: 0.5 }),
  over: () => notes([392, 330, 262, 196, 131], 0.16, { type: 'sawtooth', vol: 0.28 }),
};

export const play = (name, arg) => { if (ac && prefs.sfx) SFX[name]?.(arg); };

const BASS = [110, 0, 110, 165, 98, 0, 98, 147, 87, 0, 87, 131, 98, 0, 147, 165];
const LEAD = [440, 523, 0, 659, 587, 0, 494, 392, 349, 440, 0, 523, 494, 0, 587, 0];

export function startMusic() {
  if (!ac || timer || !prefs.music) return;
  next = ac.currentTime + 0.05;
  timer = setInterval(() => {
    next = Math.max(next, ac.currentTime);
    while (next < ac.currentTime + 0.15) {
      const i = step++ % 16;
      if (BASS[i]) tone(BASS[i], 0.18, { type: 'triangle', vol: 0.9, at: next, out: musicBus });
      if (LEAD[i]) tone(LEAD[i], 0.1, { vol: 0.25, at: next, out: musicBus });
      next += 0.19 / tempo;
    }
  }, 40);
}

export const stopMusic = () => { clearInterval(timer); timer = null; };
export const setTempo = level => { tempo = 1 + Math.min(Math.max(0, (level || 1) - 1), 12) * 0.05; };
export const toggle = key => { prefs[key] = !prefs[key]; save(key, prefs[key]); };
