// Synthesised engine, tyre and wind sound with Web Audio. No samples to load.
import { CARS } from '../../shared/apex';
import type { CarId } from '../../shared/apex';

const MUTE_KEY = 'apex.muted';

let memMuted: boolean | null = null;

export const isMuted = (): boolean => {
  if (memMuted !== null) return memMuted;
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
};

/** Mute or unmute everything at once, including sounds that are already playing. */
export const setMuted = (m: boolean) => {
  memMuted = m;
  try {
    window.localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* storage unavailable: the in-memory flag still works this session */
  }
  if (shared && bus) {
    bus.gain.cancelScheduledValues(shared.currentTime);
    bus.gain.setTargetAtTime(m ? 0 : 1, shared.currentTime, 0.015);
    if (!m && shared.state === 'suspended') void shared.resume();
  }
};

type Voice = {
  ctx: AudioContext;
  master: GainNode;
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  filter: BiquadFilterNode;
  engineGain: GainNode;
  squealGain: GainNode;
  squealFilter: BiquadFilterNode;
  windGain: GainNode;
  windFilter: BiquadFilterNode;
  noise: AudioBufferSourceNode;
};

let shared: AudioContext | null = null;

const getCtx = (): AudioContext | null => {
  try {
    if (!shared) {
      // Older iPhones (before iOS 14.5) only have the prefixed constructor.
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      shared = new Ctor();
    }
    return shared;
  } catch {
    return null;
  }
};

/**
 * Every sound goes through this one gain node, so the mute button silences or
 * restores all of them together, including the engine and pen while they play.
 */
let bus: GainNode | null = null;
const out = (ctx: AudioContext): AudioNode => {
  if (!bus) {
    bus = ctx.createGain();
    bus.gain.value = isMuted() ? 0 : 1;
    bus.connect(ctx.destination);
  }
  return bus;
};

/** Call from a click handler so mobile browsers allow sound. */
export const unlockAudio = () => {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') void ctx.resume();
};

const firing: Record<CarId, number> = { kart: 1, gt: 4, proto: 3 };

export class EngineSound {
  private v: Voice | null = null;
  private car: CarId;
  private gear = 0;
  private shiftUntil = 0;

  constructor(car: CarId) {
    this.car = car;
  }

  start() {
    // Runs even when muted (silently, through the master gain) so unmuting mid-race brings it back.
    const ctx = getCtx();
    if (!ctx) return;
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(out(ctx));
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.5;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 2 - 1;
      curve[i] = Math.tanh(2.4 * x);
    }
    shaper.curve = curve;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 3;
    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    const oscB = ctx.createOscillator();
    oscB.type = 'square';
    const gB = ctx.createGain();
    gB.gain.value = 0.35;
    oscA.connect(shaper);
    oscB.connect(gB).connect(shaper);
    shaper.connect(filter).connect(engineGain).connect(master);
    // Shared noise source for tyres and wind.
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const squealFilter = ctx.createBiquadFilter();
    squealFilter.type = 'bandpass';
    squealFilter.frequency.value = 1300;
    squealFilter.Q.value = 9;
    const squealGain = ctx.createGain();
    squealGain.gain.value = 0;
    noise.connect(squealFilter).connect(squealGain).connect(master);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 400;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(master);
    oscA.start();
    oscB.start();
    noise.start();
    master.gain.setTargetAtTime(0.32, ctx.currentTime, 0.15);
    this.v = { ctx, master, oscA, oscB, filter, engineGain, squealGain, squealFilter, windGain, windFilter, noise };
  }

  /** v in m/s, throttle -1..1 (negative = braking), grip usage 0..1. */
  update(v: number, throttle: number, grip: number) {
    const s = this.v;
    if (!s) return;
    const car = CARS[this.car];
    const gears = car.gears;
    let g = 0;
    while (g < gears.length - 1 && v > (gears[g] ?? 0) * 0.97) g++;
    const now = s.ctx.currentTime;
    if (g > this.gear) this.shiftUntil = now + 0.09;
    this.gear = g;
    const lo = g === 0 ? 0 : (gears[g - 1] ?? 0) * 0.75;
    const hi = gears[g] ?? 1;
    const frac = Math.min(1, Math.max(0, (v - lo) / Math.max(1, hi - lo)));
    const rpm = car.redline * (0.32 + 0.66 * frac);
    const f = (rpm / 60) * (firing[this.car] / 2) * (this.car === 'kart' ? 1 : 1);
    const base = Math.max(28, f);
    const dip = now < this.shiftUntil ? 0.82 : 1;
    s.oscA.frequency.setTargetAtTime(base * dip, now, 0.03);
    s.oscB.frequency.setTargetAtTime(base * 0.5 * dip, now, 0.03);
    const on = throttle > 0.05 ? 1 : 0.35;
    s.filter.frequency.setTargetAtTime(500 + 2600 * on * (0.4 + frac * 0.6), now, 0.05);
    s.engineGain.gain.setTargetAtTime(0.25 + 0.3 * on, now, 0.05);
    const squeal = Math.max(0, (grip - 0.9) / 0.1);
    s.squealGain.gain.setTargetAtTime(squeal * 0.18, now, 0.04);
    s.squealFilter.frequency.setTargetAtTime(1100 + v * 6, now, 0.05);
    s.windGain.gain.setTargetAtTime(Math.min(0.12, v * v * 0.00005), now, 0.1);
    s.windFilter.frequency.setTargetAtTime(300 + v * 12, now, 0.1);
  }

  currentGear(): number {
    return this.gear + 1;
  }

  stop() {
    const s = this.v;
    if (!s) return;
    const now = s.ctx.currentTime;
    s.master.gain.setTargetAtTime(0.0001, now, 0.12);
    window.setTimeout(() => {
      try {
        s.oscA.stop();
        s.oscB.stop();
        s.noise.stop();
        s.master.disconnect();
      } catch {
        /* already stopped */
      }
    }, 600);
    this.v = null;
  }
}

/** Short synthesized blips for the start lights and finish. */
export const beep = (freq: number, dur = 0.14, vol = 0.18) => {
  if (isMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'square';
  o.frequency.value = freq;
  g.gain.value = vol;
  g.gain.setTargetAtTime(0.0001, ctx.currentTime + dur * 0.6, 0.03);
  o.connect(g).connect(out(ctx));
  o.start();
  o.stop(ctx.currentTime + dur + 0.1);
};

export const buzz = (pattern: number | number[]) => {
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    /* unsupported */
  }
};

/**
 * A soft pencil-on-paper sound while drawing: looped noise through a band-pass
 * filter, its loudness following how fast the finger moves. Silent when muted.
 */
export class PenSound {
  private src: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;

  start() {
    if (this.src) return;
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const len = Math.floor(ctx.sampleRate * 0.6);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        // Slightly brown noise with a fine grain, like graphite on paper
        last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
        d[i] = last * (0.7 + 0.3 * Math.random());
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2200;
      filter.Q.value = 0.9;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(out(ctx));
      src.start();
      this.src = src;
      this.gain = gain;
      this.filter = filter;
    } catch {
      this.src = null;
    }
  }

  /** Finger speed in css px per second. */
  speed(pxPerSec: number) {
    const ctx = getCtx();
    if (!ctx || !this.gain || !this.filter) return;
    const u = Math.min(1, pxPerSec / 900);
    this.gain.gain.setTargetAtTime(0.05 * u, ctx.currentTime, 0.04);
    this.filter.frequency.setTargetAtTime(1600 + 1800 * u, ctx.currentTime, 0.05);
  }

  stop() {
    const ctx = getCtx();
    const src = this.src;
    const gain = this.gain;
    this.src = null;
    this.gain = null;
    this.filter = null;
    if (!ctx || !src || !gain) return;
    try {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      src.stop(ctx.currentTime + 0.2);
    } catch {
      /* already stopped */
    }
  }
}

/** A low heartbeat thump (sine with a fast decay), for photo-finish tension. */
export const thump = (vol = 0.35) => {
  if (isMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(78, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.16);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    o.connect(g).connect(out(ctx));
    o.start();
    o.stop(ctx.currentTime + 0.25);
  } catch {
    /* audio unavailable */
  }
};
