import { load, save } from './storage.js';

export const prefs = { sfx: load('sfx', true), music: load('music', true) };

export const TRACKS = [
  { id: 'ambient', name: 'Ambient', short: 'Amb' },
  { id: 'synthwave', name: 'Synthwave', short: 'Synth' },
  { id: 'stealth', name: 'Sigilo', short: 'Sigilo' },
  { id: 'arcade', name: 'Arcade', short: 'Arcade' },
];

let ac, sfxBus, musicBus, noise, blastNoise, timer;
let next = 0, step = 0, tempo = 1, currentTrack = 'arcade';

export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ac) {
    ac = new AC();
    const limiter = ac.createDynamicsCompressor();
    limiter.connect(ac.destination);
    const bus = volume => { const g = ac.createGain(); g.gain.value = volume; g.connect(limiter); return g; };
    sfxBus = bus(0.5);
    musicBus = bus(0.16);

    noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.2), ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);

    blastNoise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.38), ac.sampleRate);
    const bData = blastNoise.getChannelData(0);
    for (let i = 0; i < bData.length; i++) bData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bData.length, 1.4);
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}

function tone(freq, dur, { type = 'square', to, vol = 0.3, at = ac.currentTime, out = sfxBus, attack = 0.005, cutoff, q = 1 } = {}) {
  const osc = ac.createOscillator(), env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
  const atkEnd = Math.min(at + attack, at + dur * 0.45);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), atkEnd);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);

  if (cutoff) {
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, at);
    filter.Q.value = q;
    osc.connect(filter).connect(env).connect(out);
  } else {
    osc.connect(env).connect(out);
  }
  osc.start(at);
  osc.stop(at + dur + 0.03);
}

function hat(at, vol = 0.09) {
  if (!noise) return;
  const src = ac.createBufferSource();
  const hp = ac.createBiquadFilter();
  const env = ac.createGain();
  src.buffer = noise;
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(5200, at);
  env.gain.setValueAtTime(vol, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
  src.connect(hp).connect(env).connect(musicBus);
  src.start(at);
  src.stop(at + 0.055);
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
  cascade: n => notes([587, 740, 880, 1175, 1480].slice(0, Math.min(5, Math.max(3, Math.ceil((n || 4) / 3)))), 0.045, { type: 'triangle', vol: 0.34 }),
  eat: n => tone(440 + (n % 12) * 40, 0.1, { to: 1200 }),
  level: () => notes([392, 523, 659, 784, 1047], 0.075, { type: 'triangle', vol: 0.5 }),
  over: () => { boom(); notes([392, 330, 262, 196, 131], 0.14, { type: 'sawtooth', vol: 0.24 }); },
  reveal: () => tone(520, 0.055, { type: 'triangle', to: 740, vol: 0.16 }),
  flag: () => tone(420, 0.045, { type: 'square', to: 680, vol: 0.15 }),
  unflag: () => tone(560, 0.045, { type: 'triangle', to: 320, vol: 0.12 }),
  scan: () => {
    tone(260, 0.22, { type: 'sine', to: 1320, vol: 0.3 });
    tone(520, 0.18, { type: 'triangle', to: 1040, vol: 0.2, at: ac.currentTime + 0.06 });
  },
  shield: () => {
    thud();
    tone(190, 0.22, { type: 'sawtooth', to: 860, vol: 0.32 });
    tone(760, 0.16, { type: 'triangle', to: 420, vol: 0.25, at: ac.currentTime + 0.08 });
  },
  win: () => notes([523, 659, 784, 1047, 1319, 1568], 0.07, { type: 'triangle', vol: 0.42 }),
  tickWarn: () => tone(880, 0.05, { type: 'sine', to: 660, vol: 0.18 }),
};

export const play = (name, arg) => { if (ac && prefs.sfx) SFX[name]?.(arg); };

// ==========================================
// SECUENCIADORES POR PISTA (RADIO NEÓN)
// ==========================================
const ARCADE_BASS = [110, 0, 110, 165, 98, 0, 98, 147, 87, 0, 87, 131, 98, 0, 147, 165];
const ARCADE_LEAD = [440, 523, 0, 659, 587, 0, 494, 392, 349, 440, 0, 523, 494, 0, 587, 0];

const AMBIENT_CHORDS = [
  [110, 220, 261.63, 329.63],   // Am7
  [87.31, 174.61, 220, 329.63], // Fmaj7
  [73.42, 146.83, 220, 261.63], // Dm7
  [82.41, 164.81, 196, 293.66], // Em7
];
const AMBIENT_PINGS = { 2: 523.25, 6: 659.25, 11: 440, 14: 783.99, 19: 587.33, 23: 523.25, 28: 659.25, 30: 880 };

const SYNTH_ROOTS = [73.42, 58.27, 65.41, 55.0]; // Dm - Bb - C - Am
const SYNTH_ARP = [
  [293.66, 349.23, 440, 523.25, 440, 349.23, 329.63, 293.66],
  [233.08, 293.66, 349.23, 440, 349.23, 293.66, 261.63, 233.08],
  [261.63, 329.63, 392, 523.25, 392, 329.63, 293.66, 261.63],
  [220, 261.63, 329.63, 392, 329.63, 261.63, 246.94, 220],
];

const STEALTH_MOTIF = [164.81, 0, 0, 196, 0, 174.61, 0, 0, 164.81, 0, 246.94, 0, 0, 196, 174.61, 0];

function scheduleStep(s, at) {
  if (currentTrack === 'ambient') {
    const i = s % 32;
    if (i % 8 === 0) {
      const chord = AMBIENT_CHORDS[Math.floor(i / 8)];
      chord.forEach((f, idx) => {
        tone(f, 3.4, {
          type: idx === 0 ? 'sine' : 'triangle',
          vol: idx === 0 ? 0.36 : 0.14,
          attack: 0.45,
          cutoff: 680,
          at,
          out: musicBus,
        });
      });
    }
    if (AMBIENT_PINGS[i]) {
      tone(AMBIENT_PINGS[i], 0.95, { type: 'sine', vol: 0.15, attack: 0.02, at, out: musicBus });
    }
    return 0.42;
  }

  if (currentTrack === 'synthwave') {
    const i = s % 32;
    const bar = Math.floor(i / 8);
    const root = SYNTH_ROOTS[bar];
    const cutoff = 380 + Math.min(tempo - 1, 0.8) * 320 + (i % 4 === 0 ? 120 : 0);

    // Bajo rolling synthwave con filtro cálido
    tone(root, 0.16, { type: 'sawtooth', vol: 0.42, cutoff, q: 2.2, at, out: musicBus });

    // Pulso rítmico suave en negras
    if (i % 4 === 0) {
      tone(112, 0.14, { type: 'sine', to: 38, vol: 0.55, at, out: musicBus });
    }
    if (i % 8 === 4) hat(at, 0.08);

    // Arpegio cristalino filtrado
    const arpNote = SYNTH_ARP[bar][i % 8];
    if (arpNote && i % 2 === 0) {
      tone(arpNote, 0.28, { type: 'triangle', vol: 0.2, attack: 0.015, cutoff: 1450, at, out: musicBus });
    }
    return 0.18 / (1 + (tempo - 1) * 0.45);
  }

  if (currentTrack === 'stealth') {
    const i = s % 16;
    // Latido sub-grave táctico
    if (i === 0 || i === 2 || i === 8 || i === 10) {
      const f = i === 0 || i === 8 ? 82.41 : 73.42;
      tone(f, 0.16, { type: 'sine', to: f * 0.65, vol: 0.58, at, out: musicBus });
    }
    // Hi-hats filtrados tipo reloj digital
    if (i % 2 === 1) hat(at, i === 5 || i === 13 ? 0.12 : 0.055);

    // Motivo de tensión en escala frigia menor
    const m = STEALTH_MOTIF[i];
    if (m) {
      tone(m, 0.2, { type: 'triangle', vol: 0.22, cutoff: 820 + (tempo - 1) * 350, at, out: musicBus });
    }
    return 0.165 / (1 + (tempo - 1) * 0.65);
  }

  // Pista Arcade original (Snake / Tetris)
  const i = s % 16;
  if (ARCADE_BASS[i]) tone(ARCADE_BASS[i], 0.18, { type: 'triangle', vol: 0.85, at, out: musicBus });
  if (ARCADE_LEAD[i]) tone(ARCADE_LEAD[i], 0.1, { vol: 0.24, at, out: musicBus });
  return 0.19 / tempo;
}

export function setTrack(trackId) {
  const valid = TRACKS.some(t => t.id === trackId) ? trackId : 'arcade';
  if (valid === currentTrack) return;
  currentTrack = valid;
  step = 0;
  if (ac && timer) next = ac.currentTime + 0.04;
}

export const getTrack = () => currentTrack;

export function startMusic(trackId) {
  if (trackId) setTrack(trackId);
  if (!ac || timer || !prefs.music) return;
  next = ac.currentTime + 0.05;
  timer = setInterval(() => {
    next = Math.max(next, ac.currentTime);
    while (next < ac.currentTime + 0.16) {
      next += scheduleStep(step++, next);
    }
  }, 40);
}

export const stopMusic = () => { clearInterval(timer); timer = null; };
export const setTempo = level => { tempo = 1 + Math.min(Math.max(0, (level || 1) - 1), 12) * 0.05; };
export const toggle = key => { prefs[key] = !prefs[key]; save(key, prefs[key]); };
