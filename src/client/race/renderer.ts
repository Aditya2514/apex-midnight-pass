// Apex race renderer: planning view (draw your line), chase-cam run, review.
import { chooseLoupeCorner, loupeCorners } from './loupe';
import type { Corner } from './loupe';
import {
  CAR_HALF_WIDTH,
  CARS,
  KERB,
  M_PER_UNIT,
  START_ZONE,
  WORLD,
  MEDAL_RATIOS,
  assistPoint,
  fitLine,
  medalFor,
  tidyStroke,
  prepareLine,
  project,
  runLine,
} from '../../shared/apex';
import type { CarId, Pt, RunResult } from '../../shared/apex';
import { C as PAL, carveLights, drawCornerLabels, drawLit, drawWorld } from './world';
import type { Scenery, View } from './world';
import { SPECS, drawCar, drawHeadlights, exhaustPoints, wheelPoints } from './car';
import { EngineSound, PenSound, beep, buzz, thump } from './audio';

export type Ghost = { name: string; run: RunResult; color: string; car?: CarId; /** A pace car (not a real line). */ pace?: boolean };

/**
 * What the live gap compares you with. Either another run (your best, a
 * rival), or the reference run's pace scaled to a medal target
 * (e.g. Gold = the Engineer's pace x 1.05).
 */
export type Target = {
  label: string;
  color: string;
  run?: RunResult;
  scale?: number;
  /** The Engineer's lap time, so the finish can name the medal you earned. */
  engineer?: number;
  /** Set for a medal-pace target: which tier it is (the target steps up mid-race). */
  tier?: 'bronze' | 'silver' | 'gold' | 'apex';
  /** A rival duel: the finish says who won. */
  duel?: boolean;
};

export const TIERS = ['bronze', 'silver', 'gold', 'apex'] as const;
const TIER_NAME = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', apex: 'Apex' } as const;
export const TIER_HEX = { bronze: '#e39a5f', silver: '#d7dde8', gold: '#ffcf4a', apex: '#8af3ff' } as const;
/** The medal-pace target for a tier. */
export const tierTarget = (tier: (typeof TIERS)[number], engineer: number): Target => ({
  label: `${TIER_NAME[tier]} pace`,
  color: TIER_HEX[tier],
  scale: MEDAL_RATIOS[tier],
  engineer,
  tier,
});

export type LineState = {
  points: number;
  complete: boolean;
  /** Index into the prepared path where it first leaves the road, or -1. */
  offAt: number;
  hint: 'start' | 'edit' | null;
  /** Whether there is an earlier version of the line to go back to. */
  canUndo: boolean;
};

type Mode = 'plan' | 'run' | 'review';

type RunState = {
  res: RunResult;
  target: Target | null;
  /** Corner-exit checkpoints, for split times. */
  splits: { s: number; label: string; done: boolean }[];
  flash: { text: string; sub: string; color: string; at: number } | null;
  lastBeat: number;
  finishNote: { head: string | null; headColor: string; text: string; color: string; celebrate: boolean } | null;
  /** One-off call as the last third of the lap begins. */
  callout: { text: string; color: string; at: number } | null;
  calledLast: boolean;
  steppedUp: boolean;
  /** Top speed of this run, for the speed-coloured trail. */
  vMax: number;
  /** Last centre-line index the car was nearest, so lookups stay local. */
  hint: number;
  heading: number[];
  steer: number[];
  ghosts: { g: Ghost; heading: number[] }[];
  reference: RunResult | null;
  clock: number; // real seconds since run start
  sim: number; // simulated seconds
  phase: 'countdown' | 'race' | 'finish' | 'crash' | 'outro' | 'done';
  phaseAt: number;
  skip: boolean;
  speed: number; // playback speed chosen by the player (1, 2 or 4); visual only
  onDone: (r: RunResult) => void;
  engine: EngineSound;
  lights: number;
};

type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; kind: 'spark' | 'smoke' | 'spray' | 'flame' };

/** Visual body dynamics, driven by the physics through damped springs. */
type Dyn = {
  slip: number;
  slipV: number;
  pitch: number;
  pitchV: number;
  roll: number;
  rollV: number;
  steer: number;
  spin: number;
  heat: number;
  bump: number;
  gear: number;
  lastAx: number;
  marks: { x1: number; y1: number; x2: number; y2: number; a: number }[];
  prevWheels: { x: number; y: number }[] | null;
  crash: { x: number; y: number; vx: number; vy: number; h: number; w: number } | null;
};

const freshDyn = (): Dyn => ({
  slip: 0,
  slipV: 0,
  pitch: 0,
  pitchV: 0,
  roll: 0,
  rollV: 0,
  steer: 0,
  spin: 0,
  heat: 0,
  bump: 0,
  gear: 1,
  lastAx: 0,
  marks: [],
  prevWheels: null,
  crash: null,
});

/** Per-car feel: how much the body moves (soft GT, stiff prototype, twitchy kart). */
const FEEL: Record<CarId, { roll: number; pitch: number; slip: number; stiff: number }> = {
  kart: { roll: 0.08, pitch: 0.06, slip: 0.06, stiff: 140 },
  gt: { roll: 0.32, pitch: 0.3, slip: 0.075, stiff: 55 },
  proto: { roll: 0.14, pitch: 0.16, slip: 0.05, stiff: 110 },
};

const gearFor = (car: CarId, v: number): number => {
  const g = CARS[car].gears;
  let i = 0;
  while (i < g.length - 1 && v > (g[i] ?? 0) * 0.97) i++;
  return i + 1;
};

/** Damped spring step (semi-implicit Euler). */
const spring = (x: number, v: number, target: number, k: number, c: number, dt: number): [number, number] => {
  const a = k * (target - x) - c * v;
  const nv = v + a * dt;
  return [x + nv * dt, nv];
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const angLerp = (a: number, b: number, t: number) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
};
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Colour-blind-friendly speed ramp on a dark background: orange → yellow → cyan. */
export const speedColor = (v: number, vMax: number): string => {
  const u = Math.max(0, Math.min(1, v / Math.max(1, vMax)));
  const stops = [
    [255, 84, 46],
    [255, 196, 60],
    [120, 230, 200],
    [70, 190, 255],
  ];
  const f = u * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(f));
  const t = f - i;
  const a = stops[i] ?? [0, 0, 0];
  const b = stops[i + 1] ?? [0, 0, 0];
  return `rgb(${Math.round(lerp(a[0] ?? 0, b[0] ?? 0, t))},${Math.round(lerp(a[1] ?? 0, b[1] ?? 0, t))},${Math.round(lerp(a[2] ?? 0, b[2] ?? 0, t))})`;
};

const headingsOf = (path: Pt[]): number[] =>
  path.map((_, i) => {
    const a = path[Math.max(0, i - 2)] as Pt;
    const b = path[Math.min(path.length - 1, i + 2)] as Pt;
    return Math.atan2(b.y - a.y, b.x - a.x);
  });

const indexAt = (t: number[], time: number): number => {
  let lo = 0;
  let hi = t.length - 1;
  if (time <= 0) return 0;
  if (time >= (t[hi] ?? 0)) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((t[mid] ?? 0) <= time) lo = mid;
    else hi = mid;
  }
  return lo;
};

/** Interpolated state at a simulated time. */
const sample = (r: RunResult, heading: number[], time: number) => {
  const i = indexAt(r.t, time);
  const j = Math.min(r.path.length - 1, i + 1);
  const ta = r.t[i] ?? 0;
  const tb = r.t[j] ?? ta;
  const u = tb > ta ? Math.min(1, (time - ta) / (tb - ta)) : 0;
  const a = r.path[i] as Pt;
  const b = r.path[j] as Pt;
  return {
    i,
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
    heading: angLerp(heading[i] ?? 0, heading[j] ?? 0, u),
    v: lerp(r.v[i] ?? 0, r.v[j] ?? 0, u),
    ax: r.ax[i] ?? 0,
    ay: r.ay[i] ?? 0,
    grip: r.grip[i] ?? 0,
    progress: lerp(r.progress[i] ?? 0, r.progress[j] ?? 0, u),
  };
};

/** Track progress a run had reached at time t. */
const sampleProgress = (r: RunResult, t: number): number => {
  const T = r.t;
  let lo = 0;
  let hi = T.length - 1;
  if (hi < 1 || t <= (T[0] ?? 0)) return r.progress[0] ?? 0;
  if (t >= (T[hi] ?? 0)) return r.progress[hi] ?? 0;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((T[mid] ?? 0) <= t) lo = mid;
    else hi = mid;
  }
  const ta = T[lo] ?? 0;
  const tb = T[hi] ?? ta;
  const u = tb > ta ? (t - ta) / (tb - ta) : 0;
  return lerp(r.progress[lo] ?? 0, r.progress[hi] ?? 0, u);
};

/** Time the reference run reached a given track progress (for the live delta). */
const timeAtProgress = (r: RunResult, s: number): number => {
  const p = r.progress;
  let lo = 0;
  let hi = p.length - 1;
  if (s <= (p[0] ?? 0)) return 0;
  if (s >= (p[hi] ?? 0)) return r.t[hi] ?? 0;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((p[mid] ?? 0) <= s) lo = mid;
    else hi = mid;
  }
  const pa = p[lo] ?? 0;
  const pb = p[hi] ?? pa;
  const u = pb > pa ? (s - pa) / (pb - pa) : 0;
  return lerp(r.t[lo] ?? 0, r.t[hi] ?? 0, u);
};

export class RaceRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dark: HTMLCanvasElement;
  private planCache: HTMLCanvasElement | null = null;
  private sc: Scenery;
  private car: CarId;
  /** Cosmetic paint for your car (never affects physics). */
  livery = 'stock';
  private dpr = 1;
  /** Highest backing-store density; lowered automatically if frames run slow. */
  private dprCap = RaceRenderer.savedCap();
  private slowFrames = 0;
  private frameEma = 0.016;
  /** The density this device settled on last time, so the first run starts smooth. */
  private static savedCap(): number {
    try {
      const v = Number(localStorage.getItem('apex.quality'));
      return v >= 1 && v <= 2 ? v : 2;
    } catch {
      return 2;
    }
  }

  /** Darkness is a soft mask, so it is painted at half resolution. */
  private static DARK_SCALE = 0.5;
  private w = 0;
  private h = 0;
  private mode: Mode = 'plan';
  private raw: Pt[] = [];
  private prepared: Pt[] = [];
  private offAt = -1;
  private complete = false;
  private drawing = false;
  private pointer: Pt | null = null;
  /** Bending a section of the line: where it was grabbed and the line as it was. */
  private bend: { anchor: number; p0: Pt; raw0: Pt[]; arc: number[] } | null = null;
  /** Earlier versions of the line, newest last (undo). */
  private history: Pt[][] = [];
  /** Predicted speed along the line, shown once the finger lifts. */
  private preview: RunResult | null = null;
  private assistHint = -1;
  /** First raw index of the stroke being drawn (tidied when the finger lifts), or -1. */
  private strokeFrom = -1;
  private clampedLast = false;
  private lastBuzz = 0;
  private pen = new PenSound();
  private penLast: { x: number; y: number; t: number } | null = null;
  private hint: LineState['hint'] = null;
  private run: RunState | null = null;
  private reviewRes: RunResult | null = null;
  private reviewGhosts: Ghost[] = [];
  private reviewReference: RunResult | null = null;
  private particles: Particle[] = [];
  /** Mini-map of the whole track for the race HUD, painted once per run. */
  private mini: { cv: HTMLCanvasElement; s: number; bx: number; by: number; w: number; h: number } | null = null;
  /** TV helicopter overhead: only its shadow and searchlight reach the ground. */
  private heli = { x: 0, y: 0, h: 0 };
  /** Finish fireworks (world units) and confetti (screen pixels). */
  private shells: { x: number; y: number; at: number; col: string }[] = [];
  private sparks: { x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; max: number; col: string }[] = [];
  private bursts: { x: number; y: number; life: number }[] = [];
  private confetti: { x: number; y: number; vx: number; vy: number; r: number; vr: number; col: string }[] = [];
  private dyn: Dyn = freshDyn();
  private cam = { x: 0, y: 0, rot: 0, zoom: 1, trauma: 0 };
  private raf = 0;
  private last = 0;
  private reduced = false;
  /** Playback speed the player picked; kept for the next runs and replays. */
  private playSpeed = 1;
  private dirty = true;
  private ro: ResizeObserver;
  private listeners: (() => void)[] = [];
  onLine: (s: LineState) => void = () => undefined;
  /** When true, pointer input is ignored (e.g. a sheet is open). */
  locked = false;

  constructor(canvas: HTMLCanvasElement, sc: Scenery, car: CarId) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context');
    this.ctx = ctx;
    this.dark = document.createElement('canvas');
    this.sc = sc;
    this.car = car;
    try {
      this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      this.reduced = false;
    }
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.bindPointer();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    for (const off of this.listeners) off();
    this.run?.engine.stop();
  }

  // -------------------------------------------------------------------------
  // Layout
  // -------------------------------------------------------------------------
  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(this.dprCap, window.devicePixelRatio || 1);
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.dark.width = Math.max(1, Math.ceil(this.canvas.width * RaceRenderer.DARK_SCALE));
    this.dark.height = Math.max(1, Math.ceil(this.canvas.height * RaceRenderer.DARK_SCALE));
    this.planCache = null;
    this.dirty = true;
  }

  private bbox: { x0: number; y0: number; x1: number; y1: number } | null = null;

  /** Plan-view transform: fit the road (plus room for labels), not the whole map. */
  private planXf() {
    if (!this.bbox) {
      const c = this.sc.track.center;
      const m = this.sc.track.width / 2 + 22;
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const p of c) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
      this.bbox = { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m };
    }
    const b = this.bbox;
    const pad = 4;
    // Keep the bottom strip free for the hint bar, so it never covers START
    const bottom = 50;
    const bw = b.x1 - b.x0;
    const bh = b.y1 - b.y0;
    const s = Math.min((this.w - pad * 2) / bw, (this.h - pad - bottom) / bh);
    const ox = (this.w - bw * s) / 2 - b.x0 * s;
    const oy = (this.h - bottom - bh * s) / 2 + pad / 2 - b.y0 * s;
    return { s, ox, oy };
  }

  private toWorld(clientX: number, clientY: number): Pt {
    const r = this.canvas.getBoundingClientRect();
    const { s, ox, oy } = this.planXf();
    return { x: (clientX - r.left - ox) / s, y: (clientY - r.top - oy) / s };
  }

  // -------------------------------------------------------------------------
  // Line editing
  // -------------------------------------------------------------------------
  setLine(raw: Pt[]) {
    this.raw = raw.map((p) => ({ ...p }));
    this.recompute();
    this.refreshPreview();
  }

  /** Go back to the line as it was before the last stroke, bend or clear. */
  undo(): boolean {
    const prev = this.history.pop();
    if (!prev) return false;
    this.raw = prev;
    this.recompute();
    this.refreshPreview();
    return true;
  }

  private remember() {
    if (this.raw.length < 2) return;
    this.history.push(this.raw.map((p) => ({ ...p })));
    if (this.history.length > 30) this.history.shift();
  }

  /** Race the line in the background and colour it by speed (no time shown: tries keep their value). */
  private refreshPreview() {
    this.preview = null;
    if (this.drawing || this.bend || !this.complete || this.offAt >= 0) return;
    try {
      const r = runLine(this.sc.track, fitLine(this.raw), { car: this.car, wet: this.sc.wet });
      this.preview = r.ok ? r : null;
    } catch {
      this.preview = null;
    }
    this.dirty = true;
  }

  getLine(): Pt[] {
    return this.raw.map((p) => ({ ...p }));
  }

  clearLine() {
    this.remember();
    this.raw = [];
    this.preview = null;
    this.recompute();
  }

  private recompute() {
    const t = this.sc.track;
    this.prepared = this.raw.length > 1 ? prepareLine(this.raw) : [];
    this.offAt = -1;
    this.complete = false;
    const limit = t.width / 2 - CAR_HALF_WIDTH + KERB;
    let hint = -1;
    for (let i = 0; i < this.prepared.length; i++) {
      const pr = project(t, this.prepared[i] as Pt, hint, hint < 0 ? 0 : 60);
      hint = pr.i;
      if (pr.d > limit && this.offAt < 0) this.offAt = i;
      if (pr.s >= t.length - 0.5) {
        this.complete = true;
        break;
      }
    }
    this.dirty = true;
    this.onLine({ points: this.raw.length, complete: this.complete && this.offAt < 0, offAt: this.offAt, hint: this.hint, canUndo: this.history.length > 0 });
  }

  private bindPointer() {
    const c = this.canvas;
    const t = this.sc.track;
    const startPt = t.center[0] as Pt;
    const BEND_R = 26; // world units of line that a bend drags along, with a smooth falloff

    /** Add a finger point to the line, through the edge assist. Returns true if the flag was crossed. */
    const addPoint = (q0: Pt): boolean => {
      const a = assistPoint(t, q0, this.assistHint);
      this.assistHint = a.i;
      const q = a.p;
      // A light tick the moment the line starts riding the edge
      if (a.clamped && !this.clampedLast) this.tick(8);
      this.clampedLast = a.clamped;
      const last = this.raw[this.raw.length - 1] as Pt;
      if (Math.hypot(q.x - last.x, q.y - last.y) < 1.2) return false;
      this.raw.push(q);
      // Crossing the flag completes the line automatically.
      const pr = project(t, q, -1);
      if (pr.s >= t.length - 1 && pr.d < t.width / 2 + KERB) {
        const end = t.center[t.center.length - 1] as Pt;
        const pre = t.center[t.center.length - 5] as Pt;
        const l = Math.hypot(end.x - pre.x, end.y - pre.y) || 1;
        this.raw.push({ x: q.x + ((end.x - pre.x) / l) * 8, y: q.y + ((end.y - pre.y) / l) * 8 });
        return true;
      }
      return false;
    };

    const beginStroke = (p: Pt) => {
      this.remember();
      this.drawing = true;
      this.preview = null;
      this.assistHint = -1;
      this.clampedLast = false;
      this.penLast = null;
      this.pen.start();
      this.pointer = p;
    };

    const down = (e: PointerEvent) => {
      if (this.mode !== 'plan' || this.locked) return;
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      const p = this.toWorld(e.clientX, e.clientY);
      this.pointer = p;
      this.hint = null;
      const sc = this.planXf().s;
      const nearStart = Math.hypot(p.x - startPt.x, p.y - startPt.y) < Math.max(t.width * 0.75, START_ZONE + 8);
      if (this.raw.length > 1) {
        // 1. The glowing end of an unfinished line: carry on drawing from it.
        const end = this.raw[this.raw.length - 1] as Pt;
        if (!this.complete && Math.hypot(end.x - p.x, end.y - p.y) * sc < 30) {
          beginStroke(p);
          this.strokeFrom = this.raw.length;
          this.recompute();
          return;
        }
        // 2. The START: a fresh line (the old one can be brought back with undo).
        if (nearStart && Math.hypot(p.x - startPt.x, p.y - startPt.y) * sc < 34) {
          beginStroke(p);
          this.raw = [{ ...startPt }];
          this.strokeFrom = 1;
          addPoint(p);
          this.recompute();
          return;
        }
        // 3. Anywhere else on the line: grab it and bend that section.
        let best = Infinity;
        let bi = -1;
        for (let i = 1; i < this.raw.length; i++) {
          const q = this.raw[i] as Pt;
          const d = Math.hypot(q.x - p.x, q.y - p.y);
          if (d < best) {
            best = d;
            bi = i;
          }
        }
        if (bi > 0 && best * sc < 22) {
          this.remember();
          const raw0 = this.raw.map((q) => ({ ...q }));
          const arc: number[] = [0];
          for (let i = 1; i < raw0.length; i++) arc.push((arc[i - 1] ?? 0) + Math.hypot((raw0[i] as Pt).x - (raw0[i - 1] as Pt).x, (raw0[i] as Pt).y - (raw0[i - 1] as Pt).y));
          this.bend = { anchor: bi, p0: p, raw0, arc };
          this.preview = null;
          this.pen.start();
          this.penLast = null;
          this.tick(12);
          this.dirty = true;
          return;
        }
        // 3. The start: begin a fresh line.
        if (nearStart) {
          beginStroke(p);
          this.raw = [{ ...startPt }];
          this.strokeFrom = 1;
          addPoint(p);
          this.recompute();
          return;
        }
        this.hint = 'edit';
        this.recompute();
        return;
      }
      if (nearStart) {
        beginStroke(p);
        this.raw = [{ ...startPt }];
        this.strokeFrom = 1;
        addPoint(p);
        this.recompute();
      } else {
        this.hint = 'start';
        this.recompute();
      }
    };

    const move = (e: PointerEvent) => {
      if (this.mode !== 'plan') return;
      const p = this.toWorld(e.clientX, e.clientY);
      // Pencil sound follows the finger's speed
      if (this.drawing || this.bend) {
        const now = performance.now();
        if (this.penLast) {
          const dt = Math.max(1, now - this.penLast.t);
          this.pen.speed((Math.hypot(e.clientX - this.penLast.x, e.clientY - this.penLast.y) / dt) * 1000);
        }
        this.penLast = { x: e.clientX, y: e.clientY, t: now };
      }
      if (this.bend) {
        const B = this.bend;
        this.pointer = p;
        const dx = p.x - B.p0.x;
        const dy = p.y - B.p0.y;
        const a0 = B.arc[B.anchor] ?? 0;
        let hint = -1;
        const out: Pt[] = [];
        for (let i = 0; i < B.raw0.length; i++) {
          const q = B.raw0[i] as Pt;
          const ds = Math.abs((B.arc[i] ?? 0) - a0);
          if (i === 0 || ds >= BEND_R) {
            out.push(q);
            continue;
          }
          const u = 1 - (ds / BEND_R) * (ds / BEND_R);
          const w = u * u;
          const moved = assistPoint(t, { x: q.x + dx * w, y: q.y + dy * w }, hint);
          hint = moved.i;
          out.push(moved.p);
        }
        this.raw = out;
        this.recompute();
        return;
      }
      this.pointer = this.drawing ? p : null;
      if (!this.drawing) return;
      const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
      const rect = c.getBoundingClientRect();
      let changed = false;
      for (const ev of events.length ? events : [e]) {
        // A finger that slides off the canvas is held to its edge: no wild jumps, and a
        // flick past a flag near the edge still crosses it.
        const cx = Math.min(rect.right - 1, Math.max(rect.left + 1, ev.clientX));
        const cy = Math.min(rect.bottom - 1, Math.max(rect.top + 1, ev.clientY));
        const before = this.raw.length;
        const done = addPoint(this.toWorld(cx, cy));
        if (this.raw.length !== before) changed = true;
        if (done) {
          this.drawing = false;
          this.pointer = null;
          this.pen.stop();
          buzz(25);
          break;
        }
      }
      if (changed) {
        const wasOff = this.offAt >= 0;
        this.recompute();
        if (!wasOff && this.offAt >= 0) this.tick(40);
        if (!this.drawing) this.refreshPreview();
      } else this.dirty = true;
    };

    const up = () => {
      this.penHint = -1;
      // Tidy the stroke just drawn: finger tremor out, your shape kept
      if (this.strokeFrom >= 0 && this.raw.length - this.strokeFrom > 4) this.raw = tidyStroke(t, this.raw, this.strokeFrom);
      this.strokeFrom = -1;
      this.drawing = false;
      this.bend = null;
      this.pointer = null;
      this.pen.stop();
      this.recompute();
      this.refreshPreview();
      this.dirty = true;
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    this.listeners.push(() => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
      this.pen.stop();
    });
  }

  /** A short vibration, at most every 120 ms. */
  private tick(ms: number) {
    const now = performance.now();
    if (now - this.lastBuzz < 120) return;
    this.lastBuzz = now;
    buzz(ms);
  }

  // -------------------------------------------------------------------------
  // Modes
  // -------------------------------------------------------------------------
  showPlan() {
    this.mode = 'plan';
    this.run?.engine.stop();
    this.run = null;
    this.dirty = true;
  }

  showReview(res: RunResult, ghosts: Ghost[], reference: RunResult | null) {
    this.mode = 'review';
    this.reviewRes = res;
    this.reviewGhosts = ghosts;
    this.reviewReference = reference;
    this.dirty = true;
  }

  startRun(res: RunResult, ghosts: Ghost[], reference: RunResult | null, onDone: (r: RunResult) => void, target: Target | null = null) {
    const engine = new EngineSound(this.car);
    const tgt = target ?? (reference ? { label: 'Engineer', color: '#8af3ff' } : null);
    this.run = {
      res,
      target: tgt,
      splits: this.sc.corners.map((cr) => ({ s: cr.to, label: cr.label, done: false })),
      flash: null,
      lastBeat: 0,
      finishNote: null,
      callout: null,
      calledLast: false,
      steppedUp: false,
      vMax: res.v.reduce((m, v) => (v > m ? v : m), 1),
      hint: -1,
      heading: headingsOf(res.path),
      steer: [],
      ghosts: [...this.paceGhost(tgt, reference), ...ghosts].map((g) => ({ g, heading: headingsOf(g.run.path) })),
      reference,
      clock: 0,
      sim: 0,
      phase: 'countdown',
      phaseAt: 0,
      skip: false,
      speed: this.playSpeed,
      onDone,
      engine,
      lights: 0,
    };
    // Steering from path curvature sign (visual only)
    const h = this.run.heading;
    this.run.steer = h.map((_, i) => {
      let d = (h[Math.min(h.length - 1, i + 3)] ?? 0) - (h[Math.max(0, i - 3)] ?? 0);
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      return Math.max(-1, Math.min(1, d * 4));
    });
    this.particles = [];
    this.mini = this.buildMini();
    this.shells = [];
    this.sparks = [];
    this.bursts = [];
    this.confetti = [];
    {
      const p0 = res.path[0] ?? { x: 0, y: 0 };
      this.heli = { x: p0.x - 30, y: p0.y + 20, h: 0 };
    }
    this.dyn = freshDyn();
    const { s, ox, oy } = this.planXf();
    // Camera starts where the plan view is, then swoops down behind the car.
    this.cam = { x: (this.w / 2 - ox) / s, y: (this.h / 2 - oy) / s, rot: 0, zoom: s, trauma: 0 };
    this.mode = 'run';
    engine.start();
  }

  /** Start the current run without the countdown (replays). */
  startNow() {
    const R = this.run;
    if (R && R.phase === 'countdown') {
      R.phase = 'race';
      R.lights = 4;
      R.phaseAt = R.clock;
    }
  }

  /** Watch the run at 1x, 2x or 4x. The result is already computed, so this only changes playback. */
  setSpeed(n: number) {
    const v = n === 2 || n === 4 ? n : 1;
    this.playSpeed = v;
    if (this.run) {
      this.run.speed = v;
      this.run.skip = false;
    }
  }

  getSpeed(): number {
    return this.playSpeed;
  }

  skipRun() {
    const R = this.run;
    if (!R) return;
    if (R.phase === 'countdown') {
      // Skip the lights too
      R.phase = 'race';
      R.lights = 4;
      R.phaseAt = R.clock;
    }
    if (R.phase === 'race') R.skip = true;
  }

  isRunning(): boolean {
    return this.mode === 'run';
  }

  // -------------------------------------------------------------------------
  // Frame loop
  // -------------------------------------------------------------------------
  private loop(now: number) {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
    this.last = now;
    if (this.mode === 'run') {
      this.adaptQuality(dt);
      this.frameRun(dt);
    }
    else if (this.dirty || this.drawing) this.framePlan();
    this.raf = requestAnimationFrame(this.loop);
  }

  /**
   * Keep the race smooth on slow phones: if frames stay slow for about a
   * second, render fewer pixels (2x → 1.5x → 1.2x density). Fill rate, not
   * JavaScript, is what limits this renderer.
   */
  private adaptQuality(dt: number) {
    if (dt <= 0 || dt >= 0.05) return; // tab switches and hitches are not a trend
    this.frameEma = this.frameEma * 0.9 + dt * 0.1;
    this.slowFrames = this.frameEma > 0.024 ? this.slowFrames + 1 : 0;
    if (this.slowFrames < 30 || this.dprCap <= 1 || this.dpr <= 1) return;
    // 2x → 1.5x → 1.2x → 1x with the decorative passes off ("lite").
    this.dprCap = this.dprCap > 1.6 ? 1.5 : this.dprCap > 1.3 ? 1.2 : 1;
    try {
      localStorage.setItem('apex.quality', String(this.dprCap));
    } catch {
      // storage unavailable: adapt again next time
    }
    this.slowFrames = 0;
    this.frameEma = 0.016;
    this.resize();
  }

  private ensurePlanCache() {
    if (this.planCache) return this.planCache;
    const cv = document.createElement('canvas');
    cv.width = this.canvas.width;
    cv.height = this.canvas.height;
    const cx = cv.getContext('2d');
    if (!cx) return cv;
    const { s, ox, oy } = this.planXf();
    cx.setTransform(this.dpr * s, 0, 0, this.dpr * s, this.dpr * ox, this.dpr * oy);
    const all = { x0: -40, y0: -40, x1: WORLD.w + 40, y1: WORLD.h + 40 };
    drawWorld(cx, this.sc, all, 'plan');
    drawLit(cx, this.sc, all, { x: -999, y: -999, heading: 0 }, 0, false);
    drawCornerLabels(cx, this.sc, s);
    // Soft vignette for night mood
    cx.setTransform(1, 0, 0, 1, 0, 0);
    const g = cx.createRadialGradient(cv.width / 2, cv.height / 2, Math.min(cv.width, cv.height) * 0.3, cv.width / 2, cv.height / 2, Math.max(cv.width, cv.height) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    cx.fillStyle = g;
    cx.fillRect(0, 0, cv.width, cv.height);
    this.planCache = cv;
    return cv;
  }

  private framePlan() {
    this.dirty = false;
    const ctx = this.ctx;
    const { s, ox, oy } = this.planXf();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.ensurePlanCache(), 0, 0);
    ctx.setTransform(this.dpr * s, 0, 0, this.dpr * s, this.dpr * ox, this.dpr * oy);
    const t = this.sc.track;
    const start = t.center[0] as Pt;
    const finish = t.center[t.center.length - 1] as Pt;

    if (this.mode === 'review' && this.reviewRes) {
      this.drawReview(s);
    } else {
      // Start beacon when there is no line yet
      if (this.raw.length < 2) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
        ctx.strokeStyle = `rgba(110,255,170,${0.4 + pulse * 0.5})`;
        ctx.lineWidth = 2 / s;
        ctx.beginPath();
        ctx.arc(start.x, start.y, 9 + pulse * 3, 0, Math.PI * 2);
        ctx.stroke();
        this.dirty = true;
      }
      // Your line (what the car will actually drive)
      const p = this.prepared;
      if (p.length > 1) {
        const offFrom = this.offAt < 0 ? p.length : this.offAt;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Glow as a wide translucent stroke underneath (shadowBlur is very slow without a GPU)
        ctx.beginPath();
        ctx.moveTo((p[0] as Pt).x, (p[0] as Pt).y);
        for (let i = 1; i < Math.min(p.length, offFrom + 1); i++) ctx.lineTo((p[i] as Pt).x, (p[i] as Pt).y);
        ctx.strokeStyle = 'rgba(160,220,255,0.22)';
        ctx.lineWidth = 7 / s;
        ctx.stroke();
        ctx.strokeStyle = '#eaf6ff';
        ctx.lineWidth = 2.4 / s;
        ctx.stroke();
        // Once you lift your finger: the line coloured by the speed the car will carry
        const pv = this.preview;
        if (pv && !this.drawing && !this.bend) {
          ctx.shadowBlur = 0;
          const vMax = pv.v.reduce((m, v) => (v > m ? v : m), 1);
          const BUCKETS = 8;
          ctx.lineWidth = 2.6 / s;
          for (let b = 0; b < BUCKETS; b++) {
            ctx.beginPath();
            let any = false;
            for (let i = 1; i < pv.path.length; i++) {
              const u = (pv.v[i] ?? 0) / vMax;
              if (Math.min(BUCKETS - 1, Math.floor(u * BUCKETS)) !== b) continue;
              const a0 = pv.path[i - 1] as Pt;
              const a1 = pv.path[i] as Pt;
              ctx.moveTo(a0.x, a0.y);
              ctx.lineTo(a1.x, a1.y);
              any = true;
            }
            if (!any) continue;
            ctx.strokeStyle = speedColor(((b + 0.5) / BUCKETS) * vMax, vMax);
            ctx.stroke();
          }
        }
        if (offFrom < p.length) {
          ctx.strokeStyle = '#ff3fa4';
          ctx.beginPath();
          ctx.moveTo((p[offFrom - 1] ?? p[0] as Pt).x, (p[offFrom - 1] ?? p[0] as Pt).y);
          for (let i = offFrom; i < p.length; i++) ctx.lineTo((p[i] as Pt).x, (p[i] as Pt).y);
          ctx.stroke();
          const o = p[offFrom] as Pt;
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#ff3fa4';
          ctx.beginPath();
          ctx.arc(o.x, o.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.shadowBlur = 0;
        // Pen tip
        const tip = p[p.length - 1] as Pt;
        if (!this.complete) {
          ctx.fillStyle = '#eaf6ff';
          ctx.beginPath();
          ctx.arc(tip.x, tip.y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Start lights and flag icons
    ctx.fillStyle = '#6effaa';
    ctx.beginPath();
    ctx.arc(start.x, start.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 ${11 / s}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(230,240,250,0.85)';
    ctx.fillText('START', start.x, start.y + 18);
    ctx.fillText('FINISH', finish.x, finish.y - 16);

    // An unfinished line: a glowing handle at its end says "carry on from here"
    if (this.mode === 'plan' && !this.drawing && !this.bend && !this.complete && this.raw.length > 1) {
      const end = this.raw[this.raw.length - 1] as Pt;
      const pulse = this.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(performance.now() / 260);
      ctx.strokeStyle = `rgba(255,181,71,${0.5 + 0.5 * pulse})`;
      ctx.lineWidth = 2.2 / s;
      ctx.beginPath();
      ctx.arc(end.x, end.y, (9 + pulse * 5) / s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffb547';
      ctx.beginPath();
      ctx.arc(end.x, end.y, 4.5 / s, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `800 ${11 / s}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3 / s;
      ctx.strokeStyle = PAL.ink;
      ctx.strokeText('touch to continue', end.x, end.y - 20 / s);
      ctx.fillStyle = '#ffd38a';
      ctx.fillText('touch to continue', end.x, end.y - 20 / s);
      if (!this.reduced) this.dirty = true; // keep pulsing
    }

    // Look-ahead window while drawing: the road just past your finger, magnified
    if (this.pointer && (this.drawing || this.bend)) this.drawLoupe(this.pointer);
  }

  private drawReview(s: number) {
    const ctx = this.ctx;
    const r = this.reviewRes;
    if (!r) return;
    const vMax = r.v.reduce((m, v) => (v > m ? v : m), 1);
    // Reference (the Engineer) and ghosts underneath
    const ghostLine = (path: Pt[], color: string, dash: number[]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4 / s;
      ctx.setLineDash(dash.map((d) => d / s));
      ctx.beginPath();
      path.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.stroke();
      ctx.setLineDash([]);
    };
    if (this.reviewReference) ghostLine(this.reviewReference.path, 'rgba(255,215,90,0.85)', [5, 4]);
    for (const g of this.reviewGhosts) ghostLine(g.run.path, g.color, [2, 3]);
    // Name the dashed lines
    const tag = (path: Pt[], text: string, color: string, at: number) => {
      const q = path[Math.floor(path.length * at)];
      if (!q) return;
      ctx.font = `800 ${10 / s}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3 / s;
      ctx.strokeStyle = PAL.ink;
      ctx.strokeText(text, q.x + 10 / s, q.y);
      ctx.fillStyle = color;
      ctx.fillText(text, q.x + 10 / s, q.y);
    };
    if (this.reviewReference && this.reviewReference.path.length > 2) tag(this.reviewReference.path, 'Engineer', 'rgba(255,215,90,0.95)', 0.42);
    this.reviewGhosts.forEach((g, i) => tag(g.run.path, g.name, g.color, 0.55 + i * 0.1));
    // Your line, coloured by speed
    ctx.lineCap = 'round';
    ctx.lineWidth = 3 / s;
    for (let i = 1; i < r.path.length; i++) {
      const a = r.path[i - 1] as Pt;
      const b = r.path[i] as Pt;
      ctx.strokeStyle = speedColor(r.v[i] ?? 0, vMax);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    if (r.crash) {
      const q = r.path[r.path.length - 1] as Pt;
      ctx.strokeStyle = '#ff5a3c';
      ctx.lineWidth = 2 / s;
      ctx.beginPath();
      ctx.moveTo(q.x - 5, q.y - 5);
      ctx.lineTo(q.x + 5, q.y + 5);
      ctx.moveTo(q.x + 5, q.y - 5);
      ctx.lineTo(q.x - 5, q.y + 5);
      ctx.stroke();
    }
  }

  private penHint = -1;
  /** Where the AHEAD window sits (device px), its corner, and where it is gliding to. */
  private loupeAt: { x: number; y: number } | null = null;
  private loupeCorner: Corner | '' = '';

  /**
   * Choose the AHEAD window's corner. On a phone the hand lies *below* the
   * fingertip, so the window must avoid the fingertip itself and the band under
   * it. Preference: top corner away from the finger, the other top corner,
   * bottom-left (clear of a right hand), bottom-right last. The window only
   * moves when its corner becomes covered (no flicker), and glides there.
   */
  private placeLoupe(pen: { x: number; y: number }, W: number): { x: number; y: number } {
    const dpr = this.dpr;
    const corners = loupeCorners(this.canvas.width, this.canvas.height, W, dpr);
    this.loupeCorner = chooseLoupeCorner(pen, this.canvas.width, this.canvas.height, W, dpr, this.loupeCorner);
    const m = 8 * dpr;
    const target = corners[this.loupeCorner] ?? { x: m, y: m };
    if (!this.loupeAt) this.loupeAt = { ...target };
    // Glide: fast enough to get out of the way, smooth enough to follow by eye.
    this.loupeAt.x += (target.x - this.loupeAt.x) * 0.35;
    this.loupeAt.y += (target.y - this.loupeAt.y) * 0.35;
    if (Math.abs(target.x - this.loupeAt.x) < 0.5 && Math.abs(target.y - this.loupeAt.y) < 0.5) this.loupeAt = { ...target };
    return { x: Math.round(this.loupeAt.x), y: Math.round(this.loupeAt.y) };
  }

  /**
   * The look-ahead window. A finger hides the road it is about to draw on, so
   * this shows, in a corner away from the hand, a magnified view centred on
   * the road just *ahead* of the pen: your line so far, the pen, and the next
   * corner coming up.
   */
  private drawLoupe(p: Pt) {
    const ctx = this.ctx;
    const t = this.sc.track;
    const { s, ox, oy } = this.planXf();
    const dpr = this.dpr;
    const toScreen = (q: Pt) => ({ x: (q.x * s + ox) * dpr, y: (q.y * s + oy) * dpr });
    // Where along the road the pen is, and a point 32 units further on
    const pr = project(t, p, this.penHint, this.penHint < 0 ? 0 : 60);
    this.penHint = pr.i;
    const ahead = t.center[Math.min(t.center.length - 1, pr.i + 32)] as Pt;
    const focus = { x: p.x + (ahead.x - p.x) * 0.55, y: p.y + (ahead.y - p.y) * 0.55 };
    // Window: about 44% of the canvas width, in a corner the hand cannot cover.
    const W = Math.min(190, this.w * 0.46) * dpr;
    const pen = toScreen(p);
    const { x: wx, y: wy } = this.placeLoupe(pen, W);
    // Magnify so the window spans ~62 world units (a road and a half)
    const mag = Math.max(1.5, Math.min(3.2, W / (62 * s * dpr)));
    const f = toScreen(focus);
    const half = W / 2 / mag;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.roundRect(wx, wy, W, W, 14 * dpr);
    ctx.closePath();
    ctx.fillStyle = '#0d1122';
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Paint from the cached map (copying the canvas onto itself forces a full-canvas copy)
    ctx.drawImage(this.ensurePlanCache(), f.x - half, f.y - half, half * 2, half * 2, wx, wy, W, W);
    // ...then the line itself, in window space
    const lp = this.prepared;
    if (lp.length > 1) {
      const k = dpr * s * mag;
      ctx.save();
      ctx.setTransform(k, 0, 0, k, wx + (dpr * ox - (f.x - half)) * mag, wy + (dpr * oy - (f.y - half)) * mag);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const offFrom = this.offAt < 0 ? lp.length : this.offAt;
      ctx.beginPath();
      ctx.moveTo((lp[0] as Pt).x, (lp[0] as Pt).y);
      for (let i = 1; i < Math.min(lp.length, offFrom + 1); i++) ctx.lineTo((lp[i] as Pt).x, (lp[i] as Pt).y);
      ctx.strokeStyle = 'rgba(160,220,255,0.25)';
      ctx.lineWidth = 6 / (s * mag) * 1.6;
      ctx.stroke();
      ctx.strokeStyle = '#eaf6ff';
      ctx.lineWidth = 2.4 / (s * mag) * 1.6;
      ctx.stroke();
      if (offFrom < lp.length) {
        ctx.beginPath();
        ctx.moveTo((lp[Math.max(0, offFrom - 1)] as Pt).x, (lp[Math.max(0, offFrom - 1)] as Pt).y);
        for (let i = offFrom; i < lp.length; i++) ctx.lineTo((lp[i] as Pt).x, (lp[i] as Pt).y);
        ctx.strokeStyle = '#ff3fa4';
        ctx.stroke();
      }
      ctx.restore();
    }
    // Pen crosshair inside the window
    const px = wx + (pen.x - (f.x - half)) * mag;
    const py = wy + (pen.y - (f.y - half)) * mag;
    ctx.strokeStyle = 'rgba(255,181,71,0.95)';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.arc(px, py, 7 * dpr, 0, Math.PI * 2);
    ctx.moveTo(px - 12 * dpr, py);
    ctx.lineTo(px - 4 * dpr, py);
    ctx.moveTo(px + 4 * dpr, py);
    ctx.lineTo(px + 12 * dpr, py);
    ctx.moveTo(px, py - 12 * dpr);
    ctx.lineTo(px, py - 4 * dpr);
    ctx.moveTo(px, py + 4 * dpr);
    ctx.lineTo(px, py + 12 * dpr);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 4 * dpr;
    ctx.beginPath();
    ctx.roundRect(wx, wy, W, W, 14 * dpr);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,181,71,0.85)';
    ctx.lineWidth = 1.5 * dpr;
    ctx.stroke();
    ctx.font = `800 ${10 * dpr}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,211,138,0.95)';
    ctx.fillText('AHEAD', wx + 9 * dpr, wy + 7 * dpr);
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // The run
  // -------------------------------------------------------------------------
  private frameRun(dt: number) {
    const R = this.run;
    if (!R) return;
    R.clock += dt;
    const res = R.res;
    const total = res.t[res.t.length - 1] ?? 0;
    const COUNT = 2.4;
    // Phases
    if (R.phase === 'countdown') {
      const lit = Math.min(4, Math.floor((R.clock / COUNT) * 4) + 1);
      if (lit !== R.lights) {
        R.lights = lit;
        if (lit <= 3) {
          beep(440);
          buzz(20);
        } else {
          beep(880, 0.3, 0.22);
          buzz(60);
        }
      }
      if (R.clock >= COUNT) {
        R.phase = 'race';
        R.phaseAt = R.clock;
      }
    }
    if (R.phase === 'race') {
      // Photo finish: within 0.2 s of the target near the flag, time slows down
      let rate = R.skip ? 8 : R.speed;
      if (!R.skip && !this.reduced) {
        const sNow = sampleProgress(res, R.sim);
        if (sNow > this.sc.track.length - 28) {
          const tt = this.targetTimeAt(R, sNow);
          if (tt !== null && Math.abs(R.sim - tt) < 0.2) rate = 0.45 * R.speed;
        }
      }
      R.sim += dt * rate;
      if (R.sim >= total) {
        R.sim = total;
        if (res.ok) {
          R.phase = 'finish';
          R.finishNote = this.verdict(R, res.time);
          if (R.finishNote.celebrate) this.launchFireworks(res.path[res.path.length - 1] as Pt, R.clock);
          beep(988, 0.25, 0.2);
          buzz([30, 40, 30]);
        } else {
          R.phase = 'crash';
          this.cam.trauma = 1;
          {
            const cs = sample(res, R.heading, total);
            const turn = Math.sign(R.steer[cs.i] ?? 1) || 1;
            const u = cs.v / M_PER_UNIT;
            this.dyn.crash = { x: cs.x, y: cs.y, vx: Math.cos(cs.heading) * u, vy: Math.sin(cs.heading) * u, h: cs.heading + this.dyn.slip, w: turn * (2.5 + cs.v * 0.12) };
          }
          buzz([80, 40, 80]);
          this.burst(res.path[res.path.length - 1] as Pt, 'spark', 40);
          this.burst(res.path[res.path.length - 1] as Pt, 'smoke', 14);
        }
        R.phaseAt = R.clock;
        R.engine.stop();
      }
    } else if (R.phase === 'finish') {
      R.sim += dt * 0.25; // slow-mo past the flag
      if (R.clock - R.phaseAt > 1.1) {
        R.phase = 'outro';
        R.phaseAt = R.clock;
      }
    } else if (R.phase === 'crash') {
      if (R.clock - R.phaseAt > 1.4) {
        R.phase = 'outro';
        R.phaseAt = R.clock;
      }
    } else if (R.phase === 'outro') {
      if (R.clock - R.phaseAt > 0.9) {
        R.phase = 'done';
        this.mode = 'review';
        this.reviewRes = res;
        this.reviewGhosts = R.ghosts.map((g) => g.g).filter((g) => !g.pace);
        this.reviewReference = R.reference;
        this.dirty = true;
        const cb = R.onDone;
        this.run = null;
        cb(res);
        return;
      }
    }

    const simT = Math.min(R.sim, total);
    const st = sample(res, R.heading, simT);
    const vMs = st.v;
    const D = this.dyn;
    const feel = FEEL[this.car];
    const turn = Math.sign(R.steer[st.i] ?? 0);
    const wet = this.sc.wet;

    // ---- body dynamics (visual only; the lap time comes from the physics) ----
    if (R.phase === 'race' || R.phase === 'finish') {
      const g = 9.81;
      const latG = Math.abs(st.ay) / g;
      // Front wheels steer to the path's curvature (bicycle model), exaggerated a touch to read on screen.
      const kappa = vMs > 1 ? Math.abs(st.ay) / (vMs * vMs) : 0;
      const wheelbaseM = SPECS[this.car].wheelbase * M_PER_UNIT;
      const steerT = Math.max(-0.55, Math.min(0.55, turn * Math.atan(wheelbaseM * kappa) * 1.8));
      D.steer += (steerT - D.steer) * (1 - Math.exp(-dt * 14));
      // Weight transfer: dive under braking, squat on throttle, roll to the outside.
      [D.pitch, D.pitchV] = spring(D.pitch, D.pitchV, Math.max(-1.6, Math.min(1, -st.ax / g)) * feel.pitch, feel.stiff, 9, dt);
      [D.roll, D.rollV] = spring(D.roll, D.rollV, -turn * Math.min(1.4, latG / 1.5) * feel.roll, feel.stiff, 9, dt);
      // At the limit the rear steps out a little; trail-braking rotates the car; wet nights slide more.
      const limit = Math.max(0, (st.grip - 0.9) / 0.1);
      const trail = st.ax < -4 && latG > 0.4 ? 0.5 : 0;
      const launch = R.clock - R.phaseAt < 1.1 && st.ax > 3 ? Math.sin((R.clock - R.phaseAt) * 18) * 0.05 * (1 - (R.clock - R.phaseAt)) : 0;
      const slipT = turn * feel.slip * (limit + trail) * (wet ? 1.8 : 1) + launch;
      [D.slip, D.slipV] = spring(D.slip, D.slipV, slipT, 40, 8, dt);
      D.spin += (vMs / M_PER_UNIT) * dt * (R.clock - R.phaseAt < 0.6 && st.ax > 3 ? 1.6 : 1);
      // Brake discs heat up under heavy braking and cool slowly.
      D.heat = Math.max(0, Math.min(1, D.heat + (st.ax < -10 ? dt * 1.6 : -dt * 0.35)));
      // Gear changes: a jolt and an exhaust flame; lifting off the throttle pops too.
      const gear = gearFor(this.car, vMs);
      if (gear > D.gear) {
        D.pitchV -= 1.2;
        if (this.car !== 'kart') this.flames(st, 3);
      }
      D.gear = gear;
      if (D.lastAx > 2 && st.ax < -5 && this.car !== 'kart') this.flames(st, 5);
      D.lastAx = st.ax;
      // Tyre marks from the actual wheel positions when sliding, braking hard or launching.
      const pose = { x: st.x, y: st.y, heading: st.heading, slip: D.slip };
      const wheels = wheelPoints(this.car, pose);
      const launching = R.clock - R.phaseAt < 0.7 && st.ax > 3;
      const marking = (st.grip > 0.96 && (st.ax < -7 || Math.abs(D.slip) > 0.035)) || launching;
      if (D.prevWheels && marking) {
        wheels.forEach((w, i) => {
          const pw = D.prevWheels?.[i];
          if (!pw || (launching && !w.rear)) return;
          D.marks.push({ x1: pw.x, y1: pw.y, x2: w.x, y2: w.y, a: launching ? 0.5 : 0.32 });
        });
        if (D.marks.length > 2400) D.marks.splice(0, D.marks.length - 2400);
      }
      D.prevWheels = wheels.map((w) => ({ x: w.x, y: w.y }));
      if (launching && Math.random() < 0.35) for (const w of wheels) if (w.rear) this.puff(w.x, w.y, st.heading, 'smoke');
    }
    // Crash: the car spins off, scrubbing speed.
    if (D.crash) {
      const cr = D.crash;
      const sp = Math.hypot(cr.vx, cr.vy);
      const dec = Math.max(0, sp - 30 * dt);
      cr.vx = sp > 0 ? (cr.vx / sp) * dec : 0;
      cr.vy = sp > 0 ? (cr.vy / sp) * dec : 0;
      cr.x += cr.vx * dt;
      cr.y += cr.vy * dt;
      cr.w *= Math.exp(-dt * 1.6);
      cr.h += cr.w * dt;
      if (sp > 8 && Math.random() < 0.7) this.puff(cr.x, cr.y, cr.h, Math.random() < 0.5 ? 'spark' : 'smoke');
    }
    const carX = D.crash ? D.crash.x : st.x;
    const carY = D.crash ? D.crash.y : st.y;
    const carH = D.crash ? D.crash.h : st.heading;

    // Engine audio
    if (R.phase === 'race') R.engine.update(st.v, st.ax > 0.5 ? 1 : st.ax < -2 ? -1 : 0.2, st.grip);

    // Camera
    const W = this.canvas.width;
    const H = this.canvas.height;
    const minDim = Math.min(this.w, this.h);
    const baseZoom = (minDim / 46) * (this.car === 'kart' ? 1.45 : 1);
    const zoom = baseZoom / (1 + 0.85 * (1 - Math.exp(-vMs / 24)));
    const look = D.crash ? 0 : (vMs / 0.5) * 0.32;
    const tx = carX + Math.cos(st.heading) * look;
    const ty = carY + Math.sin(st.heading) * look;
    const targetRot = -st.heading - Math.PI / 2;
    if (R.phase === 'countdown') {
      const u = easeInOut(Math.min(1, R.clock / 1.8));
      const plan = this.planXf();
      const px = (this.w / 2 - plan.ox) / plan.s;
      const py = (this.h / 2 - plan.oy) / plan.s;
      this.cam.x = lerp(px, tx, u);
      this.cam.y = lerp(py, ty, u);
      this.cam.rot = angLerp(0, targetRot, u);
      this.cam.zoom = Math.exp(lerp(Math.log(plan.s), Math.log(zoom), u));
    } else if (R.phase === 'outro') {
      const u = easeInOut(Math.min(1, (R.clock - R.phaseAt) / 0.9));
      const plan = this.planXf();
      const px = (this.w / 2 - plan.ox) / plan.s;
      const py = (this.h / 2 - plan.oy) / plan.s;
      this.cam.x = lerp(this.cam.x, px, u);
      this.cam.y = lerp(this.cam.y, py, u);
      this.cam.rot = angLerp(this.cam.rot, 0, u);
      this.cam.zoom = Math.exp(lerp(Math.log(this.cam.zoom), Math.log(plan.s), u));
    } else {
      const k = 1 - Math.exp(-dt * 7);
      this.cam.x = lerp(this.cam.x, tx, k);
      this.cam.y = lerp(this.cam.y, ty, k);
      // The camera trails the car's rotation slightly, so drift and turn-in are visible.
      this.cam.rot = angLerp(this.cam.rot, targetRot, 1 - Math.exp(-dt * 3.6));
      this.cam.zoom = lerp(this.cam.zoom, zoom, 1 - Math.exp(-dt * 2.5));
    }

    // Trauma-based shake: heavy braking, kerbs, crashes; a faint buzz at speed.
    if (R.phase === 'race') {
      const braking = Math.max(0, -st.ax - 9) / 25;
      const half = this.sc.track.width / 2;
      const pr = project(this.sc.track, { x: st.x, y: st.y }, R.hint, 40);
      R.hint = pr.i;
      const kerb = pr.d > half - CAR_HALF_WIDTH - 0.5;
      if (kerb) D.bump = 1;
      this.cam.trauma = Math.min(1, Math.max(this.cam.trauma, braking * 0.6 + (kerb ? 0.16 : 0)));
      if (st.ax < -13 && st.v > 28 && Math.random() < 0.5) this.emitAt(st, 'spark');
      if (st.grip > 0.97 && st.ax < -7 && Math.abs(st.ay) > 6 && Math.random() < 0.35) this.emitAt(st, 'smoke');
      if (wet && st.v > 12 && Math.random() < 0.7) this.emitAt(st, 'spray');
    }
    D.bump = Math.max(0, D.bump - dt * 4);
    this.cam.trauma = Math.max(0, this.cam.trauma - dt * 1.4);
    const shake = this.reduced ? 0 : this.cam.trauma * this.cam.trauma;
    const tNow = R.clock * 37;
    const shx = shake * 9 * Math.sin(tNow * 1.3) + (R.phase === 'race' ? (vMs / 90) * 0.6 * Math.sin(tNow * 5.1) : 0);
    const shy = shake * 9 * Math.cos(tNow * 1.7);
    const shr = shake * 0.025 * Math.sin(tNow * 0.9);

    // ---- draw world ----
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAL.ground;
    ctx.fillRect(0, 0, W, H);
    const z = this.cam.zoom * this.dpr;
    const rot = this.cam.rot + shr;
    const anchorY = R.phase === 'race' || R.phase === 'finish' || R.phase === 'crash' ? H * 0.62 : H / 2;
    const anchorBlend = R.phase === 'countdown' ? easeInOut(Math.min(1, R.clock / 1.8)) : R.phase === 'outro' ? 1 - easeInOut(Math.min(1, (R.clock - R.phaseAt) / 0.9)) : 1;
    const ay = lerp(H / 2, anchorY, anchorBlend);
    const cosr = Math.cos(rot);
    const sinr = Math.sin(rot);
    const a = z * cosr;
    const b = z * sinr;
    const c = -z * sinr;
    const d = z * cosr;
    const e = W / 2 + shx * this.dpr - (a * this.cam.x + c * this.cam.y);
    const f = ay + shy * this.dpr - (b * this.cam.x + d * this.cam.y);
    ctx.setTransform(a, b, c, d, e, f);
    const halfDiag = Math.hypot(W, H) / z / 2 + 30;
    const view: View = { x0: this.cam.x - halfDiag, y0: this.cam.y - halfDiag, x1: this.cam.x + halfDiag, y1: this.cam.y + halfDiag };
    const lite = this.dprCap <= 1;
    // Fake-3D eye: above the camera's focus point, high enough that a
    // 15-storey block leans a few metres at the screen edge.
    const eye = { x: this.cam.x, y: this.cam.y, k: 1 / 110 };
    drawWorld(ctx, this.sc, view, lite ? 'lite' : 'chase', eye);

    // Tyre marks
    ctx.lineCap = 'round';
    ctx.lineWidth = SPECS[this.car].tyreWid * 0.9;
    // One path per opacity instead of one stroke per segment.
    for (const alpha of [0.32, 0.5]) {
      ctx.strokeStyle = `rgba(6,6,7,${alpha})`;
      ctx.beginPath();
      let any = false;
      for (const m of D.marks) {
        if (m.a !== alpha || m.x2 < view.x0 || m.x2 > view.x1 || m.y2 < view.y0 || m.y2 > view.y1) continue;
        ctx.moveTo(m.x1, m.y1);
        ctx.lineTo(m.x2, m.y2);
        any = true;
      }
      if (any) ctx.stroke();
    }

    // Speed trail: segments grouped into a few speed/fade buckets, one stroke each
    const upto = st.i;
    const trailFrom = Math.max(0, upto - 90);
    const vMax = R.vMax;
    const SPEEDS = 6;
    const FADES = 3;
    ctx.lineWidth = 0.9;
    for (let fb = 0; fb < FADES; fb++) {
      for (let sb = 0; sb < SPEEDS; sb++) {
        let any = false;
        ctx.beginPath();
        for (let i = trailFrom + 1; i <= upto; i++) {
          const fade = (i - trailFrom) / Math.max(1, upto - trailFrom);
          if (Math.min(FADES - 1, Math.floor(fade * FADES)) !== fb) continue;
          const u = (res.v[i] ?? 0) / Math.max(1, vMax);
          if (Math.min(SPEEDS - 1, Math.floor(u * SPEEDS)) !== sb) continue;
          const p0 = res.path[i - 1] as Pt;
          const p1 = res.path[i] as Pt;
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          any = true;
        }
        if (!any) continue;
        ctx.globalAlpha = ((fb + 1) / FADES) * 0.6;
        ctx.strokeStyle = speedColor(((sb + 0.5) / SPEEDS) * vMax, vMax);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Ghost cars
    // Name tags are placed in screen space: never on each other or on the HUD
    const placed: { x: number; y: number }[] = [];
    const tagFree = (x: number, y: number) => {
      const W2 = this.w;
      const H2 = this.h;
      if (y < 118) return false; // timer, gap, callouts
      if (x < 150 && y > H2 - 84) return false; // speed readout
      if (x > W2 - 110 && y > H2 - 250) return false; // mini-map and grip meter
      if (R.flash && Math.abs(x - W2 / 2) < 95 && Math.abs(y - H2 * 0.24) < 42) return false; // split pop-up
      return placed.every((q) => Math.abs(q.x - x) > 70 || Math.abs(q.y - y) > 18);
    };
    for (const g of R.ghosts) {
      const gs = sample(g.g.run, g.heading, simT);
      if (simT > (g.g.run.t[g.g.run.t.length - 1] ?? 0) + 1.5) continue;
      drawCar(ctx, g.g.car ?? this.car, {
        x: gs.x,
        y: gs.y,
        heading: gs.heading,
        slip: 0,
        pitch: 0,
        roll: 0,
        steer: 0,
        spin: 0,
        speed: gs.v,
        brake: gs.ax < -3 ? 1 : 0,
        heat: 0,
        bump: 0,
        ghost: true,
        tint: g.g.color,
      });
      // Name tags only when the ghost is clear of your car (no pile of labels on the grid)
      if (Math.hypot(gs.x - carX, gs.y - carY) < 9) continue;
      {
        const m = ctx.getTransform();
        const sx = (m.a * gs.x + m.c * gs.y + m.e) / this.dpr;
        const sy = (m.b * gs.x + m.d * gs.y + m.f) / this.dpr - 18;
        if (!tagFree(sx, sy)) continue;
        placed.push({ x: sx, y: sy });
      }
      ctx.save();
      ctx.translate(gs.x, gs.y);
      ctx.rotate(-rot);
      // Constant on-screen size whatever the camera zoom (11 css px)
      const fs = 11 / Math.max(0.1, this.cam.zoom);
      ctx.font = `700 ${fs}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = fs * 0.28;
      ctx.strokeStyle = PAL.ink;
      ctx.strokeText(g.g.name, 0, -fs * 1.6);
      ctx.fillStyle = g.g.color;
      ctx.fillText(g.g.name, 0, -fs * 1.6);
      ctx.restore();
    }

    // Particles (smoke and spray under the car; sparks and flames over it)
    this.stepParticles(dt);
    this.drawParticles(ctx, false);
    this.drawHeli(ctx, dt, carX, carY, carH, R.clock);

    // Darkness with a headlight cut-out
    // Slowest phones skip the full-screen night layer: the circuit is floodlit anyway.
    const dk = lite ? null : this.dark.getContext('2d');
    const pose = { x: carX, y: carY, heading: carH, slip: D.crash ? 0 : D.slip };
    const reach = 34 + vMs * 0.9;
    if (dk) {
      const k = RaceRenderer.DARK_SCALE;
      const dw = this.dark.width;
      const dh = this.dark.height;
      dk.setTransform(1, 0, 0, 1, 0, 0);
      dk.globalCompositeOperation = 'copy';
      // Indigo, not black: an anime night.
      // A floodlit street circuit: the night is indigo and never pitch black.
      dk.fillStyle = wet ? 'rgba(5,7,26,0.5)' : 'rgba(5,6,24,0.42)';
      dk.fillRect(0, 0, dw, dh);
      dk.globalCompositeOperation = 'destination-out';
      dk.setTransform(a * k, b * k, c * k, d * k, e * k, f * k);
      carveLights(dk, this.sc, view);
      // The TV helicopter's searchlight wanders around the car
      const spot = this.spot(carX, carY, R.clock);
      dk.fillStyle = 'rgba(0,0,0,0.32)';
      dk.beginPath();
      dk.arc(spot.x, spot.y, 13, 0, Math.PI * 2);
      dk.fill();
      if (this.car !== 'kart') {
        drawHeadlights(dk, this.car, pose, reach);
        drawHeadlights(dk, this.car, pose, reach * 0.7);
      }
      const pool = dk.createRadialGradient(carX, carY, 2, carX, carY, this.car === 'kart' ? 30 : 22);
      pool.addColorStop(0, 'rgba(0,0,0,0.9)');
      pool.addColorStop(1, 'rgba(0,0,0,0)');
      dk.fillStyle = pool;
      dk.beginPath();
      dk.arc(carX, carY, 30, 0, Math.PI * 2);
      dk.fill();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.dark, 0, 0, dw, dh, 0, 0, W, H);
      ctx.setTransform(a, b, c, d, e, f);
    }
    // Neon, floodlights, LED boards and the live crowd
    const excite = R.phase === 'finish' || R.phase === 'outro' ? 1 : 0;
    drawLit(ctx, this.sc, view, pose, R.clock, true, excite, lite, eye);
    if (!lite) this.drawSearchlight(ctx, carX, carY, R.clock);
    this.stepFireworks(ctx, dt, R.clock);

    // Your car
    drawCar(ctx, this.car, {
      ...pose,
      pitch: D.pitch,
      roll: D.roll,
      steer: D.crash ? 0 : D.steer,
      spin: D.spin,
      speed: vMs,
      brake: D.crash ? 1 : st.ax < -2 ? Math.min(1, -st.ax / 15) : 0,
      heat: D.heat,
      bump: Math.sin(R.clock * 45) * D.bump,
      livery: this.livery,
    });
    this.drawParticles(ctx, true);

    // Rain and speed streaks in screen space
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (wet && !this.reduced) this.drawRain(vMs);
    if (!this.reduced && (R.phase === 'finish' || R.phase === 'outro')) this.drawConfetti(dt);
    if (!this.reduced && !lite && (R.phase === 'race' || R.phase === 'finish')) {
      // Manga focus lines: they close in on the car at the fastest parts of the run,
      // and slam in for the slow-motion finish.
      const frac = vMs / Math.max(1, R.vMax);
      const strength = R.phase === 'finish' ? Math.max(0, 1 - (R.clock - R.phaseAt) / 1.1) : Math.max(0, Math.min(1, (frac - 0.72) / 0.24));
      if (strength > 0.02) this.drawFocusLines((W / 2 + shx * this.dpr) / this.dpr, ay / this.dpr, strength, R.phase === 'finish');
    }

    // HUD
    this.drawHud(R, st, simT, total);
  }

  private drawParticles(ctx: CanvasRenderingContext2D, over: boolean) {
    for (const p of this.particles) {
      const isOver = p.kind === 'spark' || p.kind === 'flame';
      if (isOver !== over) continue;
      const life = p.life / p.max;
      if (p.kind === 'spark') {
        ctx.strokeStyle = `rgba(255,${180 + Math.round(60 * life)},90,${life})`;
        ctx.lineWidth = 0.3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else if (p.kind === 'flame') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = 0.5 + (1 - life) * 1.1;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(200,220,255,${0.9 * life})`);
        g.addColorStop(0.4, `rgba(255,150,40,${0.8 * life})`);
        g.addColorStop(1, 'rgba(255,60,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        const rr = (p.kind === 'smoke' ? 1 : 1.2) + (1 - life) * (p.kind === 'smoke' ? 3.5 : 3);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
        if (p.kind === 'smoke') {
          // Cartoon smoke: flat puff, ink rim, a lit cap
          ctx.fillStyle = `rgba(196,202,222,${0.3 * life})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(14,16,30,${0.32 * life})`;
          ctx.lineWidth = 0.22;
          ctx.stroke();
          ctx.fillStyle = `rgba(236,240,255,${0.22 * life})`;
          ctx.beginPath();
          ctx.arc(p.x - rr * 0.25, p.y - rr * 0.28, rr * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(170,200,235,${0.18 * life})`;
          ctx.fill();
        }
      }
    }
  }

  private flames(st: { x: number; y: number; heading: number; v: number }, n: number) {
    if (this.reduced) return;
    for (const p of exhaustPoints(this.car, { x: st.x, y: st.y, heading: st.heading, slip: this.dyn.slip })) {
      for (let i = 0; i < n; i++) {
        const ang = st.heading + Math.PI + (Math.random() - 0.5) * 0.5;
        const sp = 4 + Math.random() * 6;
        const max = 0.08 + Math.random() * 0.1;
        this.particles.push({ x: p.x, y: p.y, vx: Math.cos(ang) * sp + Math.cos(st.heading) * st.v, vy: Math.sin(ang) * sp + Math.sin(st.heading) * st.v, life: max, max, kind: 'flame' });
      }
    }
  }

  private puff(x: number, y: number, heading: number, kind: Particle['kind']) {
    const ang = heading + Math.PI + (Math.random() - 0.5) * 1.2;
    const sp = kind === 'spark' ? 15 + Math.random() * 25 : 2 + Math.random() * 3;
    const max = kind === 'spark' ? 0.4 : 1.1;
    this.particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: max, max, kind });
    if (this.particles.length > 320) this.particles.splice(0, this.particles.length - 320);
  }

  private emitAt(st: { x: number; y: number; heading: number; v: number }, kind: Particle['kind']) {
    const back = kind === 'spray' ? -5 : -3;
    const x = st.x + Math.cos(st.heading) * back;
    const y = st.y + Math.sin(st.heading) * back;
    const spread = kind === 'spark' ? 1.2 : 0.6;
    const sp = kind === 'spark' ? st.v * 1.4 : kind === 'spray' ? st.v * 0.5 : st.v * 0.2;
    const ang = st.heading + Math.PI + (Math.random() - 0.5) * spread;
    const max = kind === 'spark' ? 0.35 : kind === 'smoke' ? 1.2 : 0.5;
    this.particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: max, max, kind });
    if (this.particles.length > 260) this.particles.splice(0, this.particles.length - 260);
  }

  private burst(p: Pt, kind: Particle['kind'], n: number) {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = kind === 'spark' ? 20 + Math.random() * 40 : 3 + Math.random() * 6;
      const max = kind === 'spark' ? 0.6 : 1.6;
      this.particles.push({ x: p.x, y: p.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: max, max, kind });
    }
  }

  private stepParticles(dt: number) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = p.kind === 'spark' ? 0.9 : 0.6;
      p.vx *= Math.pow(1 - drag, dt);
      p.vy *= Math.pow(1 - drag, dt);
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  private drawRain(v: number) {
    const ctx = this.ctx;
    const n = 70;
    const t = performance.now() / 1000;
    ctx.strokeStyle = 'rgba(180,205,235,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const sx = ((i * 97.13 + t * 40) % (this.w + 40)) - 20;
      const sy = ((i * 53.7 + t * (420 + v * 4)) % (this.h + 40)) - 20;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 3, sy + 12 + v * 0.15);
    }
    ctx.stroke();
  }

  /**
   * The pace car: a ghost that drives the middle of the road at the target
   * medal's pace (the Engineer's timing x the medal ratio). It shows where you
   * need to be, never the Engineer's line.
   */
  private paceGhost(T: Target | null, ref: RunResult | null): Ghost[] {
    if (!T || T.run || !T.scale || !ref || ref.progress.length < 2 || ref.t.length !== ref.progress.length) return [];
    const c = this.sc.track.center;
    const at = (sv: number): Pt => {
      const i = Math.max(0, Math.min(c.length - 1, Math.floor(sv)));
      const j = Math.min(c.length - 1, i + 1);
      const u = Math.max(0, Math.min(1, sv - i));
      const a = c[i] as Pt;
      const b = c[j] as Pt;
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    };
    const k = T.scale;
    const run: RunResult = {
      ok: true,
      path: ref.progress.map(at),
      v: ref.v.map((v) => v / k),
      t: ref.t.map((t) => t * k),
      ax: ref.ax.map((a) => a / (k * k)),
      ay: ref.ay.map((a) => a / (k * k)),
      grip: ref.grip.slice(),
      progress: ref.progress.slice(),
      time: ref.time * k,
    };
    return [{ name: T.label.toUpperCase(), run, color: T.color, pace: true }];
  }

  /**
   * How the run ended, decided once at the flag with the same thresholds as
   * the result sheet: the medal you earned first, then the margin that matters
   * (to the next medal, to your best, or to the rival). Only real wins
   * celebrate with fireworks.
   */
  private verdict(R: RunState, total: number): NonNullable<RunState['finishNote']> {
    const T = R.target;
    const none = { head: null, headColor: '#fff', text: '', color: '#fff', celebrate: false };
    if (!T) return { ...none, celebrate: true };
    if (T.duel && T.run) {
      const theirs = T.run.ok ? T.run.time : Infinity;
      const win = total < theirs;
      const m = Number.isFinite(theirs) ? Math.abs(total - theirs).toFixed(2) : '';
      if (win) {
        beep(1320, 0.08, 0.14);
        setTimeout(() => beep(1760, 0.08, 0.14), 90);
        setTimeout(() => beep(2350, 0.14, 0.14), 180);
      } else beep(330, 0.3, 0.14);
      return win
        ? { head: 'YOU WIN', headColor: '#4dffa0', text: `beat ${T.label} by ${m}`, color: '#4dffa0', celebrate: true }
        : { head: 'YOU LOSE', headColor: '#ff7a5c', text: `${T.label} by ${m}`, color: '#ffb0a0', celebrate: false };
    }
    const eng = T.engineer ?? null;
    const medal = eng ? medalFor(total, eng) : null;
    const got = medal && medal !== 'finish' ? medal : null;
    const head = got ? `${TIER_NAME[got].toUpperCase()}!` : null;
    const headColor = got ? TIER_HEX[got] : '#fff';
    let text = '';
    let color = '#ffb0a0';
    if (T.run && T.label === 'your best') {
      const m = total - (T.run.ok ? T.run.time : Infinity);
      text = m <= 0 ? `NEW BEST by ${Math.abs(m).toFixed(2)}` : `+${m.toFixed(2)} off your best`;
      color = m <= 0 ? '#4dffa0' : '#ffb0a0';
    } else if (eng) {
      const idx = got ? TIERS.indexOf(got) : -1;
      const next = TIERS[idx + 1];
      if (next) {
        const m = total - eng * MEDAL_RATIOS[next];
        text = `${m.toFixed(2)} short of ${TIER_NAME[next].toUpperCase()}`;
        color = got ? 'rgba(242,246,250,0.85)' : '#ffb0a0';
      } else {
        text = total < eng ? 'faster than the Engineer!' : `${(total - eng).toFixed(2)} off the Engineer`;
        color = '#8af3ff';
      }
    }
    if (got) {
      beep(1320, 0.08, 0.14);
      setTimeout(() => beep(1760, 0.08, 0.14), 90);
      setTimeout(() => beep(2350, 0.14, 0.14), 180);
    }
    return { head, headColor, text, color, celebrate: Boolean(got) || color === '#4dffa0' };
  }

  private drawCallout(text: string, color: string, el: number, w: number) {
    const ctx = this.ctx;
    ctx.globalAlpha = el < 1.8 ? 1 : Math.max(0, 1 - (el - 1.8) / 0.4);
    ctx.font = '900 13px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = PAL.ink;
    ctx.strokeText(text, w / 2, 102);
    ctx.fillStyle = color;
    ctx.fillText(text, w / 2, 102);
    ctx.globalAlpha = 1;
  }

  /** Target's time at a given track progress, or null. */
  private targetTimeAt(R: RunState, s: number): number | null {
    const T = R.target;
    if (!T) return null;
    if (T.run) return T.run.ok || (T.run.progress[T.run.progress.length - 1] ?? 0) >= s ? timeAtProgress(T.run, s) : null;
    if (!R.reference) return null;
    return timeAtProgress(R.reference, s) * (T.scale ?? 1);
  }

  /** Paint the track outline into a small canvas that fits a 70 x 100 px box. */
  private buildMini() {
    try {
      const t = this.sc.track;
      const m = t.width / 2 + 4;
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const p of t.center) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
      x0 -= m;
      y0 -= m;
      x1 += m;
      y1 += m;
      const sc = Math.min(70 / (x1 - x0), 100 / (y1 - y0));
      const w = Math.ceil((x1 - x0) * sc) + 8;
      const h = Math.ceil((y1 - y0) * sc) + 8;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(w * dpr);
      cv.height = Math.ceil(h * dpr);
      const g = cv.getContext('2d');
      if (!g) return null;
      g.scale(dpr, dpr);
      g.fillStyle = 'rgba(8,10,22,0.78)';
      g.strokeStyle = PAL.ink;
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(1, 1, w - 2, h - 2, 8);
      g.fill();
      g.stroke();
      g.translate(4, 4);
      g.scale(sc, sc);
      g.translate(-x0, -y0);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.beginPath();
      t.center.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.strokeStyle = PAL.ink;
      g.lineWidth = Math.max(t.width * 0.5, 5.5 / sc);
      g.stroke();
      g.strokeStyle = '#4a5275';
      g.lineWidth = Math.max(t.width * 0.3, 3 / sc);
      g.stroke();
      const a = t.center[0] as Pt;
      const z = t.center[t.center.length - 1] as Pt;
      g.fillStyle = '#4dffa0';
      g.beginPath();
      g.arc(a.x, a.y, 3 / sc, 0, Math.PI * 2);
      g.fill();
      const cs = 2.2 / sc;
      for (let r = -1; r < 1; r++)
        for (let c = -1; c < 1; c++) {
          g.fillStyle = (r + c) % 2 === 0 ? '#f4f4f4' : '#111';
          g.fillRect(z.x + c * cs, z.y + r * cs, cs, cs);
        }
      return { cv, s: sc, bx: x0, by: y0, w, h };
    } catch {
      return null;
    }
  }

  /** The mini-map: where you are on the whole track, the ground you have covered, and the ghosts. */
  private drawMini(R: RunState, st: ReturnType<typeof sample>, simT: number, right: number, bottom: number) {
    const mm = this.mini;
    if (!mm) return;
    const ctx = this.ctx;
    const x = right - mm.w;
    const y = bottom - mm.h;
    ctx.drawImage(mm.cv, x, y, mm.w, mm.h);
    const map = (p: Pt) => ({ x: x + 4 + (p.x - mm.bx) * mm.s, y: y + 4 + (p.y - mm.by) * mm.s });
    // Ground covered so far
    const path = R.res.path;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffb547';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= st.i && i < path.length; i += 3) {
      const q = map(path[i] as Pt);
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    }
    const here = map({ x: st.x, y: st.y });
    ctx.lineTo(here.x, here.y);
    ctx.stroke();
    // Rivals and the Engineer
    const dots: { x: number; y: number; col: string }[] = [];
    // Only runs that carry a path can be placed (the Engineer's run has none until it is unlocked).
    if (R.reference?.ok && R.reference.path.length > 1 && R.reference.t.length === R.reference.path.length) {
      const rs = sample(R.reference, [], simT); // position only
      dots.push({ ...map(rs), col: '#8af3ff' });
    }
    for (const g of R.ghosts) {
      if (g.g.run.path.length < 2 || g.g.run.t.length !== g.g.run.path.length) continue;
      const gs = sample(g.g.run, g.heading, simT);
      dots.push({ ...map(gs), col: g.g.color });
    }
    for (const d of dots) {
      ctx.fillStyle = PAL.ink;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = d.col;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // You: a pulsing amber dot
    const pulse = 0.5 + 0.5 * Math.sin(R.clock * 8);
    ctx.strokeStyle = `rgba(255,181,71,${0.35 + 0.4 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(here.x, here.y, 5 + pulse * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PAL.ink;
    ctx.beginPath();
    ctx.arc(here.x, here.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb547';
    ctx.beginPath();
    ctx.arc(here.x, here.y, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  private spot(x: number, y: number, t: number) {
    return { x: x + Math.sin(t * 1.7) * 3.5, y: y + Math.cos(t * 1.25) * 3.5 };
  }

  /** The helicopter's shadow: it shadows the car from behind and to one side, rotor spinning. */
  private drawHeli(ctx: CanvasRenderingContext2D, dt: number, x: number, y: number, heading: number, t: number) {
    const H = this.heli;
    const ox = -18;
    const oy = 12 + Math.sin(t * 0.6) * 4;
    const tx = x + Math.cos(heading) * ox - Math.sin(heading) * oy;
    const ty = y + Math.sin(heading) * ox + Math.cos(heading) * oy;
    const k = 1 - Math.exp(-dt * 1.4);
    H.x += (tx - H.x) * k;
    H.y += (ty - H.y) * k;
    let dh = heading - H.h;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    H.h += dh * (1 - Math.exp(-dt * 1.2));
    if (this.reduced) return;
    // Shadow falls away from the floodlights: offset down-right
    const sx = H.x + 5;
    const sy = H.y + 7;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(H.h);
    ctx.fillStyle = 'rgba(0,0,8,0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.4, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-8, -0.35, 5, 0.7);
    ctx.beginPath();
    ctx.arc(-8.2, 0, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,8,0.12)';
    ctx.beginPath();
    ctx.arc(0.3, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,8,0.34)';
    ctx.lineWidth = 0.5;
    const rot = t * 47;
    ctx.beginPath();
    for (let b = 0; b < 2; b++) {
      const a = rot + (b * Math.PI) / 2;
      ctx.moveTo(0.3 + Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.lineTo(0.3 - Math.cos(a) * 6, -Math.sin(a) * 6);
    }
    ctx.stroke();
    ctx.restore();
  }

  /** A faint cool beam from the helicopter down to its spot on the road. */
  private drawSearchlight(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
    if (this.reduced) return;
    const s = this.spot(x, y, t);
    const H = this.heli;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const dx = s.x - H.x;
    const dy = s.y - H.y;
    const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l;
    const ny = dx / l;
    ctx.fillStyle = 'rgba(160,190,255,0.05)';
    ctx.beginPath();
    ctx.moveTo(H.x + nx * 0.8, H.y + ny * 0.8);
    ctx.lineTo(s.x + nx * 12, s.y + ny * 12);
    ctx.lineTo(s.x - nx * 12, s.y - ny * 12);
    ctx.lineTo(H.x - nx * 0.8, H.y - ny * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(190,210,255,0.035)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private launchFireworks(at: Pt, now: number) {
    if (this.reduced) return;
    const cols = ['#ff3fa4', '#3ff0ff', '#ffb547', '#9d7bff', '#7cff6b', '#ffffff'];
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 22 + Math.random() * 40;
      this.shells.push({ x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r, at: now + 0.05 + i * 0.2 + Math.random() * 0.15, col: cols[i % cols.length] as string });
    }
    const w = this.w;
    for (let i = 0; i < 90; i++) {
      this.confetti.push({
        x: Math.random() * w,
        y: -20 - Math.random() * this.h * 0.6,
        vx: (Math.random() - 0.5) * 40,
        vy: 90 + Math.random() * 120,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
        col: cols[i % cols.length] as string,
      });
    }
  }

  private stepFireworks(ctx: CanvasRenderingContext2D, dt: number, now: number) {
    if (!this.shells.length && !this.sparks.length && !this.bursts.length) return;
    for (const sh of this.shells) {
      if (sh.at > now) continue;
      sh.at = Infinity;
      this.bursts.push({ x: sh.x, y: sh.y, life: 0.3 });
      for (let k = 0; k < 42; k++) {
        const a = (k / 42) * Math.PI * 2 + Math.random() * 0.1;
        const v = 16 + Math.random() * 12;
        const max = 1.0 + Math.random() * 0.5;
        this.sparks.push({ x: sh.x, y: sh.y, px: sh.x, py: sh.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, col: sh.col });
      }
      buzz(15);
    }
    this.shells = this.shells.filter((sh) => sh.at !== Infinity);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.bursts) {
      b.life -= dt;
      ctx.fillStyle = `rgba(255,245,220,${Math.max(0, b.life) * 1.6})`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    this.bursts = this.bursts.filter((b) => b.life > 0);
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.55;
    for (const p of this.sparks) {
      p.px = p.x;
      p.py = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = Math.pow(0.25, dt);
      p.vx *= drag;
      p.vy *= drag;
      p.life -= dt;
      const a = Math.max(0, p.life / p.max);
      ctx.strokeStyle = p.col;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(p.px - p.vx * 0.06, p.py - p.vy * 0.06);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    this.sparks = this.sparks.filter((p) => p.life > 0);
  }

  private drawConfetti(dt: number) {
    const ctx = this.ctx;
    for (const c of this.confetti) {
      c.x += (c.vx + Math.sin(c.y * 0.05) * 30) * dt;
      c.y += c.vy * dt;
      c.r += c.vr * dt;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.r);
      ctx.fillStyle = c.col;
      ctx.fillRect(-3, -1.5 * Math.abs(Math.cos(c.r * 2)) - 0.5, 6, 3 * Math.abs(Math.cos(c.r * 2)) + 1);
      ctx.restore();
    }
    this.confetti = this.confetti.filter((c) => c.y < this.h + 20);
  }

  private focusSeed = 1;
  private focusFrame = 0;

  /** Radial speed lines (集中線) drawn as thin wedges from the screen edge towards the car. */
  private drawFocusLines(cx: number, cy: number, strength: number, impact: boolean) {
    const ctx = this.ctx;
    // Re-roll every other frame: the hand-drawn flicker of anime speed lines.
    if (++this.focusFrame % 2 === 0) this.focusSeed = (this.focusSeed * 16807) % 2147483647;
    let seed = this.focusSeed;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Wedges stop just past the screen edge, not at a fixed far radius.
    const far = Math.hypot(Math.max(cx, this.w - cx), Math.max(cy, this.h - cy)) + 4;
    const inner = Math.min(this.w, this.h) * (impact ? 0.3 : 0.62 - 0.14 * strength);
    const n = impact ? 44 : 26;
    ctx.fillStyle = impact ? `rgba(255,255,255,${0.5 * strength})` : `rgba(225,235,255,${0.32 * strength})`;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rnd() * 0.12;
      const r0 = inner + rnd() * inner * 0.6;
      const half = (impact ? 0.012 : 0.007) * (0.5 + rnd());
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      ctx.moveTo(cx + ca * r0, cy + sa * r0);
      ctx.lineTo(cx + Math.cos(ang - half) * far, cy + Math.sin(ang - half) * far);
      ctx.lineTo(cx + Math.cos(ang + half) * far, cy + Math.sin(ang + half) * far);
      ctx.closePath();
    }
    ctx.fill();
  }

  /** Italic, ink-outlined, drop-shadowed lettering that slams in from a larger scale. */
  private slamText(text: string, x: number, y: number, size: number, scale: number, color: string) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.transform(1, 0, -0.18, 1, 0, 0);
    ctx.font = `italic 900 ${size}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.fillStyle = PAL.ink;
    ctx.fillText(text, 4, 4);
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = PAL.ink;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private drawHud(R: RunState, st: ReturnType<typeof sample>, simT: number, total: number) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    ctx.textBaseline = 'alphabetic';
    // Countdown lights
    if (R.phase === 'countdown') {
      const lit = R.lights;
      const r = 13;
      const gap = 36;
      const x0 = w / 2 - gap;
      ctx.fillStyle = 'rgba(8,10,14,0.85)';
      ctx.beginPath();
      ctx.roundRect(x0 - 26, 34, gap * 2 + 52, 46, 12);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const on = lit > i;
        const green = lit >= 4;
        ctx.fillStyle = green ? '#3dff8a' : on ? '#ff3b2f' : '#2a2d33';
        ctx.beginPath();
        ctx.arc(x0 + i * gap, 57, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Timer + live delta vs the Engineer
    ctx.textAlign = 'center';
    ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#f2f6fa';
    const shown = R.phase === 'countdown' ? 0 : simT;
    ctx.fillText(shown.toFixed(2), w / 2, R.phase === 'countdown' ? 112 : 40);
    const tgtTime = (s: number): number | null => this.targetTimeAt(R, s);
    const refNow = R.phase !== 'countdown' ? tgtTime(st.progress) : null;
    if (refNow !== null && R.target) {
      const delta = simT - refNow;
      const ahead = delta <= 0;
      // The gap to the target, with a coloured tag naming the target
      const gapText = `${ahead ? '−' : '+'}${Math.abs(delta).toFixed(2)}`;
      const label = `vs ${R.target.label}`;
      ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
      const lw = ctx.measureText(label).width;
      ctx.font = '900 20px ui-monospace, SFMono-Regular, Menlo, monospace';
      const gw = ctx.measureText(gapText).width;
      const total2 = gw + 8 + lw + 12;
      const gx = w / 2 - total2 / 2;
      // Dark backing so the gap reads over anything
      ctx.fillStyle = 'rgba(8,10,22,0.7)';
      ctx.beginPath();
      ctx.roundRect(gx - 8, 44, total2 + 16, 26, 8);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = PAL.ink;
      ctx.strokeText(gapText, gx, 64);
      ctx.fillStyle = ahead ? '#4dffa0' : '#ff7a5c';
      ctx.fillText(gapText, gx, 64);
      ctx.fillStyle = R.target.color;
      ctx.beginPath();
      ctx.roundRect(gx + gw + 8, 49, lw + 12, 17, 4);
      ctx.fill();
      ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = PAL.ink;
      ctx.fillText(label, gx + gw + 14, 61);
      ctx.textAlign = 'center';
      if (R.phase === 'race') {
        // The last third begins: say what it takes
        if (!R.calledLast && st.progress > this.sc.track.length * 0.66) {
          R.calledLast = true;
          const name = R.target.label.replace(/ pace$/, '').toUpperCase();
          R.callout = { text: `LAST SECTOR:${name}`, color: '#ffb547', at: R.sim };
          beep(660, 0.08, 0.1);
        }
        // Checkpoint splits at every corner exit: a big green or red flash and a beep
        for (const sp of R.splits) {
          if (sp.done || st.progress < sp.s) continue;
          sp.done = true;
          const at = tgtTime(sp.s);
          if (at === null) continue;
          const d = timeAtProgress(R.res, sp.s) - at;
          if (R.skip) continue; // fast-forward: no pop-ups or beeps
          R.flash = { text: `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`, sub: sp.label, color: d <= 0 ? '#4dffa0' : '#ff7a5c', at: R.clock };
          if (d <= 0) {
            beep(1320, 0.06, 0.12);
            setTimeout(() => beep(1760, 0.08, 0.12), 70);
          } else beep(440, 0.12, 0.1);
          // Beating this tier comfortably? Step the target up to the next medal.
          const T = R.target;
          if (!R.steppedUp && T?.tier && T.engineer && R.reference && sp.s > this.sc.track.length * 0.35) {
            const pace = timeAtProgress(R.res, sp.s) / Math.max(0.01, timeAtProgress(R.reference, sp.s));
            const nextTier = TIERS[TIERS.indexOf(T.tier) + 1];
            // Once per race, and only with a clear margin: an early fast sector must not overpromise
            if (nextTier && nextTier !== 'apex' && pace <= MEDAL_RATIOS[nextTier] - 0.015) {
              const up = tierTarget(nextTier, T.engineer);
              R.target = up;
              R.steppedUp = true;
              const pg = this.paceGhost(up, R.reference)[0];
              const i = R.ghosts.findIndex((g) => g.g.name === T.label.toUpperCase());
              if (pg && i >= 0) R.ghosts[i] = { g: pg, heading: headingsOf(pg.run.path) };
              R.callout = { text: `ON ${TIER_NAME[nextTier].toUpperCase()} PACE!`, color: TIER_HEX[nextTier], at: R.sim };
              beep(1760, 0.08, 0.12);
              setTimeout(() => beep(2350, 0.12, 0.12), 90);
            }
          }
        }
        // Photo-finish tension: close to the target in the last third, the heart starts pounding
        const close = Math.abs(delta) < 0.35 && st.progress > this.sc.track.length * 0.66;
        if (close) {
          const pulse = 0.5 + 0.5 * Math.sin(R.clock * 12);
          ctx.font = '900 13px ui-sans-serif, system-ui, sans-serif';
          ctx.lineWidth = 4;
          ctx.strokeStyle = PAL.ink;
          ctx.strokeText('IT\u2019S CLOSE', w / 2, 84);
          ctx.fillStyle = `rgba(255,${Math.round(200 - 80 * pulse)},${Math.round(90 - 40 * pulse)},1)`;
          ctx.fillText('IT\u2019S CLOSE', w / 2, 84);
          if (R.clock - R.lastBeat > 0.42) {
            R.lastBeat = R.clock;
            thump();
            if (!this.reduced) this.cam.trauma = Math.max(this.cam.trauma, 0.18);
          }
          // Red-edged vignette pulsing with the heartbeat
          if (!this.reduced) {
            const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
            g.addColorStop(0, 'rgba(255,40,40,0)');
            g.addColorStop(1, `rgba(255,40,40,${0.1 + 0.12 * pulse})`);
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
          }
        }
      }
    }
    // Last-sector callout under the gap
    if (R.callout && R.phase === 'race' && !R.skip) {
      // Timed in race seconds; the last-sector call reads the live gap every frame so it never goes stale
      const el = R.sim - R.callout.at;
      if (el > 2.2) R.callout = null;
      else if (R.callout.text.startsWith('LAST SECTOR:') && refNow !== null) {
        const name = R.callout.text.slice('LAST SECTOR:'.length);
        const d2 = simT - refNow;
        R.callout.color = d2 <= 0 ? '#4dffa0' : '#ffb547';
        this.drawCallout(d2 <= 0 ? `LAST SECTOR · hold it for ${name}!` : `LAST SECTOR · need −${d2.toFixed(2)} for ${name}`, R.callout.color, el, w);
      } else this.drawCallout(R.callout.text, R.callout.color, el, w);
    }
    // Split flash: slams in at the corner exit and fades after a second
    if (R.flash && R.phase === 'race' && !R.skip) {
      const el = R.clock - R.flash.at;
      if (el > 1.1) R.flash = null;
      else {
        const a = el < 0.8 ? 1 : 1 - (el - 0.8) / 0.3;
        const sc2 = this.reduced ? 1 : 1 + 0.5 * Math.pow(Math.max(0, 1 - el / 0.14), 2);
        ctx.globalAlpha = a;
        this.slamText(R.flash.text, w / 2, h * 0.24, 30, sc2, R.flash.color);
        ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.strokeText(R.flash.sub, w / 2, h * 0.24 + 26);
        ctx.fillStyle = 'rgba(242,246,250,0.9)';
        ctx.fillText(R.flash.sub, w / 2, h * 0.24 + 26);
        ctx.globalAlpha = 1;
      }
    }
    // Speed + gear
    const kmh = Math.round(st.v * 3.6);
    ctx.textAlign = 'left';
    ctx.font = '800 38px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = '#f2f6fa';
    ctx.fillText(String(kmh), 18, h - 34);
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(242,246,250,0.65)';
    ctx.fillText(`KM/H · GEAR ${gearFor(this.car, st.v)}`, 20, h - 16);
    // g-g circle
    const car = CARS[this.car];
    const lim = car.mu * 9.81 * 1.6;
    const cx = w - 50;
    const cy = h - 52;
    const rad = 30;
    // Dark backing so the meter reads over a busy grandstand
    ctx.fillStyle = 'rgba(8,10,22,0.62)';
    ctx.beginPath();
    ctx.arc(cx, cy, rad + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,246,250,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.moveTo(cx - rad, cy);
    ctx.lineTo(cx + rad, cy);
    ctx.moveTo(cx, cy - rad);
    ctx.lineTo(cx, cy + rad);
    ctx.stroke();
    const steer = R.steer[st.i] ?? 0;
    const gx = Math.max(-1, Math.min(1, (st.ay / lim) * Math.sign(steer || 1)));
    const gy = Math.max(-1, Math.min(1, -st.ax / lim));
    ctx.fillStyle = st.grip > 0.93 ? '#ff7a5c' : '#4dd8ff';
    ctx.beginPath();
    ctx.arc(cx + gx * rad, cy + gy * rad, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(242,246,250,0.6)';
    ctx.fillText(`${(Math.hypot(st.ax, st.ay) / 9.81).toFixed(1)} g`, cx, cy + rad + 14);
    // Caption: the meter shows tyre grip in use (red = on the limit)
    ctx.font = '800 9px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = st.grip > 0.93 ? '#ff7a5c' : 'rgba(242,246,250,0.75)';
    ctx.fillText(st.grip > 0.93 ? 'GRIP · LIMIT' : 'GRIP', cx, cy - rad - 6);
    // Mini-map above the meter
    this.drawMini(R, st, simT, w - 12, cy - rad - 18);
    // Banners: an anime impact frame at the flag, a jolt for a crash
    if (R.phase === 'finish' || R.phase === 'crash') {
      const el = R.clock - R.phaseAt;
      const finish = R.phase === 'finish';
      if (finish && !this.reduced && el < 0.18) {
        ctx.fillStyle = `rgba(255,250,235,${0.55 * (1 - el / 0.18)})`;
        ctx.fillRect(0, 0, w, h);
      }
      const slam = this.reduced ? 1 : 1 + 0.9 * Math.pow(Math.max(0, 1 - el / 0.16), 2);
      const jx = !finish && !this.reduced && el < 0.5 ? Math.sin(el * 90) * 6 * (1 - el / 0.5) : 0;
      this.slamText(finish ? 'FINISH!' : 'OFF THE ROAD', w / 2 + jx, h * 0.3, finish ? 44 : 34, slam, finish ? '#ffb547' : '#ff5a3c');
      if (finish && R.finishNote) {
        const N = R.finishNote;
        let y = h * 0.3 + 66;
        if (N.head) {
          // The medal you just earned, slammed in under the time
          const el = R.clock - R.phaseAt;
          const sc3 = this.reduced ? 1 : 1 + 0.7 * Math.pow(Math.max(0, 1 - (el - 0.15) / 0.18), 2) * (el > 0.15 ? 1 : 0);
          if (el > 0.15 || this.reduced) this.slamText(N.head, w / 2, y + 4, 26, sc3, N.headColor);
          y += 30;
        }
        ctx.font = '900 14px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAL.ink;
        ctx.strokeText(N.text, w / 2, y);
        ctx.fillStyle = N.color;
        ctx.fillText(N.text, w / 2, y);
      }
      if (finish) {
        ctx.font = '800 24px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.ink;
        ctx.strokeText(total.toFixed(3), w / 2, h * 0.3 + 38);
        ctx.fillStyle = '#f2f6fa';
        ctx.fillText(total.toFixed(3), w / 2, h * 0.3 + 38);
      }
    }
    if (R.skip && R.phase === 'race') {
      ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(242,246,250,0.7)';
      ctx.fillText('FAST-FORWARD', w / 2, 80);
    } else if (R.speed > 1 && R.phase === 'race') {
      ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(242,246,250,0.7)';
      ctx.fillText(`${R.speed}\u00d7 SPEED`, w / 2, 80);
    }
  }
}
