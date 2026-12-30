import { load, save } from './storage.js';

export const prefs = { sfx: load('sfx', true), music: load('music', true) };
let ac, sfxBus, musicBus, noise, timer, next = 0, step = 0, tempo = 1;

// Llamar desde un gesto del usuario (política de autoplay)
export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ac) {
    ac = new AC();
    const limiter = ac.createDynamicsCompressor();
    limiter.connect(ac.destination);
    const bus = volume => { const g = ac.createGain(); g.gain.value = volume; g.connect(limiter); return g; };
    sfxBus = bus(0.5);
    musicBus = bus(0.15);
    noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.2), ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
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

const notes = (freqs, gap, opts) =>
  freqs.forEach((f, i) => tone(f, gap * 1.8, { ...opts, at: ac.currentTime + i * gap }));

const SFX = {
  move: () => tone(220, 0.04, { vol: 0.1 }),
  rotate: () => tone(330, 0.07, { to: 520, vol: 0.15 }),
  lock: () => tone(140, 0.1, { type: 'triangle', to: 70, vol: 0.5 }),
  drop: () => { thud(); tone(110, 0.16, { type: 'sine', to: 40, vol: 0.8 }); },
  clear: n => notes([523, 659, 784, 1047, 1319].slice(0, n + 1), 0.06),
  eat: n => tone(440 + (n % 12) * 40, 0.1, { to: 1200 }),
  level: () => notes([392, 523, 659, 784, 1047], 0.08, { type: 'triangle', vol: 0.5 }),
  over: () => notes([392, 330, 262, 196, 131], 0.16, { type: 'sawtooth' }),
};

export const play = (name, arg) => { if (ac && prefs.sfx) SFX[name]?.(arg); };

// Loop original de 16 pasos (0 = silencio)
const BASS = [110, 0, 110, 165, 98, 0, 98, 147, 87, 0, 87, 131, 98, 0, 147, 165];
const LEAD = [440, 523, 0, 659, 587, 0, 494, 392, 349, 440, 0, 523, 494, 0, 587, 0];

export function startMusic() {
  if (!ac || timer || !prefs.music) return;
  next = ac.currentTime + 0.05;
  // Lookahead sobre el reloj de audio: el ritmo no se desfasa si el hilo se atrasa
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
export const setTempo = level => { tempo = 1 + Math.min(level - 1, 10) * 0.05; };
export const toggle = key => { prefs[key] = !prefs[key]; save(key, prefs[key]); };
