// Apex: Midnight Pass — track generation, line handling and lap-time physics.
// Shared, dependency-free, deterministic: runs identically in the browser,
// on the Devvit server (which re-runs every line to verify times) and in tests.
//
// Physics: quasi-steady-state (QSS) point-mass lap simulation, the standard
// method used by real lap-time simulators. Speed is integrated over distance
// with a forward (acceleration) and backward (braking) pass, limited by a
// friction circle whose radius grows with aerodynamic downforce, by engine
// power, and by aerodynamic drag.

export type Pt = { x: number; y: number };

/** World size in units; 1 unit = 0.5 m. */
export const WORLD = { w: 360, h: 640 };
export const M_PER_UNIT = 0.5;
/** Line sampling step (units). */
export const STEP = 2;
const G = 9.81;
const RHO = 1.225;

// ---------------------------------------------------------------------------
// Cars and conditions
// ---------------------------------------------------------------------------
export type CarId = 'kart' | 'gt' | 'proto';

export type Car = {
  id: CarId;
  name: string;
  blurb: string;
  mass: number; // kg
  power: number; // W
  mu: number; // tyre friction coefficient (dry)
  cda: number; // drag area m²
  cla: number; // downforce (lift) area m²
  gears: number[]; // top speed of each gear, m/s (for sound & HUD)
  redline: number; // rpm
  color: string;
};

export const CARS: Record<CarId, Car> = {
  kart: {
    id: 'kart',
    name: 'Kart',
    blurb: 'Little power, lots of grip. Keep your momentum: smooth, wide arcs win.',
    mass: 165,
    power: 16000,
    mu: 1.45,
    cda: 0.7,
    cla: 0,
    gears: [12, 18, 24, 30, 36],
    redline: 14000,
    color: '#f2b53a',
  },
  gt: {
    id: 'gt',
    name: 'GT',
    blurb: 'The classic. Brake straight, turn in wide, clip a late apex, power out.',
    mass: 1300,
    power: 360000,
    mu: 1.55,
    cda: 0.69,
    cla: 1.7,
    gears: [17, 27, 37, 47, 57, 68],
    redline: 8200,
    color: '#e8eef5',
  },
  proto: {
    id: 'proto',
    name: 'Le Mans Prototype',
    blurb: 'Huge downforce: fast corners are nearly flat out. Brake impossibly late.',
    mass: 950,
    power: 480000,
    mu: 1.7,
    cda: 1.0,
    cla: 4.2,
    gears: [20, 31, 42, 53, 64, 75, 86],
    redline: 9500,
    color: '#ff4f3d',
  },
};

export const WET_GRIP = 0.62;

export type Conditions = { car: CarId; wet: boolean };

type Phys = {
  m: number;
  p: number;
  mu: number;
  kDrag: number; // 0.5 ρ CdA
  kDown: number; // 0.5 ρ ClA
};

const physFor = (c: Conditions): Phys => {
  const car = CARS[c.car];
  return {
    m: car.mass,
    p: car.power,
    mu: car.mu * (c.wet ? WET_GRIP : 1),
    kDrag: 0.5 * RHO * car.cda,
    kDown: 0.5 * RHO * car.cla,
  };
};

// ---------------------------------------------------------------------------
// Seeded randomness
// ---------------------------------------------------------------------------
export const hashString = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export const polyLength = (pts: readonly Pt[]): number => {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1] as Pt, pts[i] as Pt);
  return L;
};

/** Resample a polyline at a fixed spacing (keeps first point; last point appended). */
export const resample = (pts: readonly Pt[], step: number): Pt[] => {
  if (pts.length === 0) return [];
  const first = pts[0] as Pt;
  const out: Pt[] = [{ x: first.x, y: first.y }];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    const seg = dist(a, b);
    if (seg === 0) continue;
    let t = step - carry;
    while (t <= seg) {
      out.push({ x: a.x + ((b.x - a.x) * t) / seg, y: a.y + ((b.y - a.y) * t) / seg });
      t += step;
    }
    carry = seg - (t - step);
  }
  const last = pts[pts.length - 1] as Pt;
  const tail = out[out.length - 1] as Pt;
  if (dist(tail, last) > step * 0.25) out.push({ x: last.x, y: last.y });
  return out;
};

/** Moving-average smoothing with fixed endpoints. */
export const smooth = (pts: readonly Pt[], passes: number, radius = 2): Pt[] => {
  let cur = pts.map((p) => ({ x: p.x, y: p.y }));
  const n = cur.length;
  if (n < 3) return cur;
  for (let p = 0; p < passes; p++) {
    const next = cur.map((q) => ({ x: q.x, y: q.y }));
    for (let i = 1; i < n - 1; i++) {
      const r = Math.min(radius, i, n - 1 - i);
      let sx = 0;
      let sy = 0;
      for (let k = -r; k <= r; k++) {
        const q = cur[i + k] as Pt;
        sx += q.x;
        sy += q.y;
      }
      const w = 2 * r + 1;
      next[i] = { x: sx / w, y: sy / w };
    }
    cur = next;
  }
  return cur;
};

const catmullRom = (ctrl: readonly Pt[], perSeg: number): Pt[] => {
  const out: Pt[] = [];
  const P = (i: number): Pt => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))] as Pt;
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = P(i - 1);
    const p1 = P(i);
    const p2 = P(i + 1);
    const p3 = P(i + 2);
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push({ ...(ctrl[ctrl.length - 1] as Pt) });
  return out;
};

/** Signed curvature (1/units) at each point using a chord of ±k samples. */
export const curvature = (pts: readonly Pt[], k: number): number[] => {
  const n = pts.length;
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - k)] as Pt;
    const b = pts[i] as Pt;
    const c = pts[Math.min(n - 1, i + k)] as Pt;
    const ab = dist(a, b);
    const bc = dist(b, c);
    const ca = dist(c, a);
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const denom = ab * bc * ca;
    out[i] = denom > 1e-9 ? (2 * cross) / denom : 0;
  }
  return out;
};

// ---------------------------------------------------------------------------
// Tracks
// ---------------------------------------------------------------------------
export type Track = {
  /** Centre line sampled every 1 unit, start → finish. */
  center: Pt[];
  /** Cumulative distance along the centre line (units). */
  s: number[];
  length: number;
  width: number;
  /** Set only on the emergency layout used if generation ever fails. */
  fallback?: true;
};

export const makeTrack = (center: readonly Pt[], width: number): Track => {
  const c = resample(center, 1);
  const s: number[] = [0];
  for (let i = 1; i < c.length; i++) s.push((s[i - 1] ?? 0) + dist(c[i - 1] as Pt, c[i] as Pt));
  return { center: c, s, length: s[s.length - 1] ?? 0, width };
};

export type TrackIssue = 'bounds' | 'overlap' | 'tight' | 'short' | 'long';

/** Raceability checks shared by the generator and the community track builder. */
export const checkTrack = (t: Track): TrackIssue | null => {
  const half = t.width / 2;
  if (t.length < 380) return 'short';
  if (t.length > 1500) return 'long';
  const m = half + 6;
  for (const p of t.center) {
    if (p.x < m || p.x > WORLD.w - m || p.y < m || p.y > WORLD.h - m) return 'bounds';
  }
  // The inside edge must not fold over itself.
  const k = curvature(t.center, 6);
  for (const kk of k) if (Math.abs(kk) > 1 / (half * 1.15)) return 'tight';
  // Separate parts of the road must not touch.
  const gap = t.width + 14;
  const skip = Math.ceil(t.width * 2.2);
  const c = t.center;
  for (let i = 0; i < c.length; i += 3) {
    for (let j = i + skip; j < c.length; j += 3) {
      if (dist(c[i] as Pt, c[j] as Pt) < gap) return 'overlap';
    }
  }
  return null;
};

export type Difficulty = 'Gentle' | 'Steady' | 'Tricky' | 'Fiendish';

export type DayPlan = {
  day: string;
  number: number;
  name: string;
  difficulty: Difficulty;
  conditions: Conditions;
  track: Track;
};

export const LAUNCH_DAY = '2026-12-01';

export const dayNumber = (day: string): number =>
  Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${LAUNCH_DAY}T00:00:00Z`)) / 86400000) + 1;

export const addDays = (day: string, delta: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86400000).toISOString().slice(0, 10);

export const todayUTC = (now: number = Date.now()): string => new Date(now).toISOString().slice(0, 10);

/** The week has a shape: gentle karts on Monday, fiendish prototypes at the weekend. */
type WeekSlot = {
  car: CarId;
  wet: boolean;
  difficulty: Difficulty;
  width: number;
  /** Corner radius range (units) and how often corners are hairpins. */
  rMin: number;
  rMax: number;
  hairpin: number;
  length: number;
};
const WEEK: Record<number, WeekSlot> = {
  1: { car: 'kart', wet: false, difficulty: 'Gentle', width: 46, rMin: 34, rMax: 120, hairpin: 0.15, length: 600 },
  2: { car: 'gt', wet: false, difficulty: 'Gentle', width: 46, rMin: 34, rMax: 120, hairpin: 0.2, length: 630 },
  3: { car: 'gt', wet: true, difficulty: 'Steady', width: 44, rMin: 30, rMax: 110, hairpin: 0.3, length: 660 },
  4: { car: 'proto', wet: false, difficulty: 'Steady', width: 42, rMin: 30, rMax: 120, hairpin: 0.3, length: 700 },
  5: { car: 'kart', wet: true, difficulty: 'Tricky', width: 40, rMin: 27, rMax: 100, hairpin: 0.4, length: 700 },
  6: { car: 'proto', wet: false, difficulty: 'Fiendish', width: 38, rMin: 25, rMax: 110, hairpin: 0.45, length: 730 },
  0: { car: 'gt', wet: false, difficulty: 'Fiendish', width: 38, rMin: 25, rMax: 100, hairpin: 0.5, length: 760 },
};

const ADJ = ['Cobalt', 'Saffron', 'Ember', 'Midnight', 'Copper', 'Velvet', 'Thunder', 'Glass', 'Monsoon', 'Pine', 'Silver', 'Hollow', 'Lantern', 'Iron', 'Amber', 'Frost', 'Raven', 'Cedar', 'Static', 'Ghost'];
const NOUN = ['Boulevard', 'Esses', 'Hairpins', 'Ribbon', 'Corkscrew', 'Chicane', 'Serpent', 'Avenue', 'Harbour', 'Strip', 'Quarter', 'Docks', 'Arcade', 'Loop', 'Run', 'Riverside'];

/** Community tracks may only use generated names (no free text to moderate). */
export const isGeneratedName = (name: unknown): boolean => {
  if (typeof name !== 'string') return false;
  const parts = name.split(' ');
  return parts.length === 2 && ADJ.includes(parts[0] ?? '') && NOUN.includes(parts[1] ?? '');
};

export const trackName = (seed: string): string => {
  const r = mulberry32(hashString(`name:${seed}`));
  const a = ADJ[Math.floor(r() * ADJ.length)] ?? 'Cobalt';
  let b = NOUN[Math.floor(r() * NOUN.length)] ?? 'Pass';
  if (b === a) b = 'Pass';
  return `${a} ${b}`;
};

/** Every adjective/noun pairing in a fixed shuffled order: daily names never repeat for ~10 months. */
const NAME_ORDER: string[] = (() => {
  const all: string[] = [];
  for (const a of ADJ) for (const b of NOUN) if (a !== b) all.push(`${a} ${b}`);
  const r = mulberry32(hashString('apex:names'));
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [all[i], all[j]] = [all[j] as string, all[i] as string];
  }
  return all;
})();

export const dailyName = (day: string): string => {
  const n = Math.max(1, dayNumber(day));
  return NAME_ORDER[(n - 1) % NAME_ORDER.length] ?? trackName(day);
};

const angleDiff = (a: number, b: number): number => {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
};

/**
 * Lay out a street circuit like a road engineer would: straights joined by
 * constant-radius arcs, climbing from the start lights at the bottom of the
 * map, with hairpins and esses. Rejects anything that leaves the map, folds
 * its inside edge, or touches itself.
 */
export const generateTrack = (seedKey: string, slot: WeekSlot): Track => {
  const rng = mulberry32(hashString(seedKey));
  const width = slot.width;
  const margin = width / 2 + 10;
  const inBounds = (x: number, y: number) =>
    x > margin && x < WORLD.w - margin && y > margin && y < WORLD.h - margin;
  for (let attempt = 0; attempt < 1500; attempt++) {
    let x = 130 + rng() * 100;
    let y = WORLD.h - margin - 4;
    let h = -Math.PI / 2;
    const pts: Pt[] = [{ x, y }];
    let len = 0;
    let ok = true;
    const goal = { x: 80 + rng() * 200, y: margin + 30 };
    const walk = (dist: number, curv: number) => {
      const n = Math.max(1, Math.round(dist));
      const d = dist / n;
      for (let i = 0; i < n; i++) {
        h += curv * d;
        x += Math.cos(h) * d;
        y += Math.sin(h) * d;
        pts.push({ x, y });
        len += d;
        if (!inBounds(x, y)) {
          ok = false;
          return;
        }
      }
    };
    walk(50, 0); // start straight for the grid
    let lastSign = 0;
    while (ok && len < slot.length) {
      const r = rng();
      if (r < 0.22) {
        walk(18 + rng() * 60, 0);
        continue;
      }
      const hair = rng() < slot.hairpin;
      const R = hair ? slot.rMin + rng() * 10 : slot.rMin + Math.pow(rng(), 1.4) * (slot.rMax - slot.rMin);
      const ang = hair ? (150 + rng() * 40) * (Math.PI / 180) : (25 + rng() * 85) * (Math.PI / 180);
      // Steer toward the goal most of the time, alternate otherwise (esses).
      const toGoal = Math.atan2(goal.y - y, goal.x - x);
      let sign = Math.sign(angleDiff(toGoal, h)) || 1;
      if (rng() < 0.35) sign = lastSign === 0 ? sign : -lastSign;
      // Turn away from walls we are heading into.
      const ahead = { x: x + Math.cos(h) * 70, y: y + Math.sin(h) * 70 };
      if (ahead.x < margin + 10) sign = Math.sin(h) < 0 ? 1 : -1;
      if (ahead.x > WORLD.w - margin - 10) sign = Math.sin(h) < 0 ? -1 : 1;
      lastSign = sign;
      walk(R * ang, sign / R);
      if (ok && rng() < 0.6) walk(10 + rng() * 30, 0);
    }
    if (!ok) continue;
    walk(36, 0); // finish straight
    if (!ok) continue;
    const t = makeTrack(pts, width);
    if (checkTrack(t) === null) return t;
  }
  const safe = makeTrack(
    catmullRom(
      [
        { x: 180, y: WORLD.h - 40 },
        { x: 180, y: WORLD.h - 120 },
        { x: 100, y: 420 },
        { x: 260, y: 260 },
        { x: 180, y: 110 },
        { x: 180, y: 50 },
      ],
      40
    ),
    width
  );
  return { ...safe, fallback: true };
};

export const slotFor = (day: string): WeekSlot => {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  const w = WEEK[dow] ?? WEEK[1];
  if (!w) throw new Error('week table');
  return w;
};

export const planForDay = (day: string): DayPlan => {
  const w = slotFor(day);
  return {
    day,
    number: dayNumber(day),
    name: dailyName(day),
    difficulty: w.difficulty,
    conditions: { car: w.car, wet: w.wet },
    track: generateTrack(`apex:${day}`, w),
  };
};

// ---------------------------------------------------------------------------
// Lines: encoding, preparation, validation
// ---------------------------------------------------------------------------
/** Round to 0.1 unit so client and server simulate byte-identical input. */
export const quantize = (pts: readonly Pt[]): Pt[] =>
  pts.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));

export const encodeLine = (pts: readonly Pt[]): number[] => {
  const out: number[] = [];
  for (const p of pts) out.push(Math.round(p.x * 10), Math.round(p.y * 10));
  return out;
};

/** Longest line (units) the server will simulate: about 4x the longest track. */
export const MAX_LINE_LENGTH = 6000;

/**
 * Parse a line from the wire. Rejects anything that is not a short list of
 * finite numbers inside (a generous margin around) the map, and any line too
 * long to be a drawing: resampling an unbounded line would exhaust memory.
 */
export const decodeLine = (raw: unknown): Pt[] | null => {
  if (!Array.isArray(raw) || raw.length < 8 || raw.length % 2 !== 0 || raw.length > 6000) return null;
  const out: Pt[] = [];
  let len = 0;
  for (let i = 0; i < raw.length; i += 2) {
    const x = raw[i];
    const y = raw[i + 1];
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const p = { x: x / 10, y: y / 10 };
    if (p.x < -WORLD.w || p.x > 2 * WORLD.w || p.y < -WORLD.h || p.y > 2 * WORLD.h) return null;
    const prev = out[out.length - 1];
    if (prev) len += Math.hypot(p.x - prev.x, p.y - prev.y);
    if (len > MAX_LINE_LENGTH) return null;
    out.push(p);
  }
  return out;
};

/** Most points a submitted line may carry (decodeLine accepts 3000). */
export const MAX_LINE_POINTS = 2900;

/**
 * Make any drawing fit the wire limits, deterministically, before it is
 * simulated or sent: client and server then race exactly the same input.
 * Over-long scribbles are cut (they simply will not reach the flag) and very
 * dense drawings are thinned.
 */
export const fitLine = (pts: readonly Pt[]): Pt[] => {
  let out = quantize(pts).map((p) => ({
    x: Math.min(2 * WORLD.w - 1, Math.max(-WORLD.w + 1, p.x)),
    y: Math.min(2 * WORLD.h - 1, Math.max(-WORLD.h + 1, p.y)),
  }));
  let len = 0;
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1] as Pt;
    const b = out[i] as Pt;
    len += Math.hypot(b.x - a.x, b.y - a.y);
    if (len > MAX_LINE_LENGTH - 20) {
      out = out.slice(0, i);
      break;
    }
  }
  if (out.length > MAX_LINE_POINTS) out = quantize(resample(out, polyLength(out) / (MAX_LINE_POINTS - 100)));
  return out;
};

/** What the car actually drives: resampled and gently smoothed. */
export const prepareLine = (pts: readonly Pt[]): Pt[] => resample(smooth(resample(pts, STEP), 8, 3), STEP);

/** Nearest point on the centre line: returns along-track distance and offset. */
export const project = (t: Track, p: Pt, hint = -1, window = 90): { i: number; s: number; d: number } => {
  let best = Infinity;
  let bi = 0;
  const c = t.center;
  const lo = hint < 0 ? 0 : Math.max(0, hint - window);
  const hi = hint < 0 ? c.length - 1 : Math.min(c.length - 1, hint + window);
  for (let i = lo; i <= hi; i++) {
    const q = c[i] as Pt;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) {
      best = d2;
      bi = i;
    }
  }
  return { i: bi, s: t.s[bi] ?? 0, d: Math.sqrt(best) };
};

/** How far inside the legal edge the edge assist holds a line on straights and outsides. */
export const ASSIST_MARGIN = 1.6;

const kappaCache = new WeakMap<Track, number[]>();
const kappaOf = (t: Track) => {
  let k = kappaCache.get(t);
  if (!k) {
    k = curvature(t.center, 6);
    kappaCache.set(t, k);
  }
  return k;
};

/**
 * Edge assist for drawing: if a drawn point lies beyond the legal edge of the
 * road (where the car would leave it), pull it straight back onto the edge.
 * A finger that drifts wide then "scrapes the wall" instead of crashing.
 *
 * prepareLine smooths every line (8 passes, ±3 samples at 2 units: a variance
 * of about 128 units²), and smoothing tightens curves by roughly
 * sigma²/2 x curvature. On the inside of a corner the line's own radius is the
 * corner radius minus the offset, so the hold-back m solves
 * m = 64 / (R - lim + m); the result keeps assisted lines legal after smoothing.
 * Deterministic; the server just races the points it is sent.
 */
export const assistPoint = (t: Track, q: Pt, hint = -1, window = 60): { p: Pt; i: number; clamped: boolean } => {
  const pr = project(t, q, hint, hint < 0 ? 90 : window);
  const c = t.center[pr.i] as Pt;
  const edge = t.width / 2 - CAR_HALF_WIDTH + KERB;
  let margin = ASSIST_MARGIN;
  const kap = kappaOf(t)[pr.i] ?? 0;
  if (Math.abs(kap) > 1e-4) {
    const a = t.center[Math.max(0, pr.i - 1)] as Pt;
    const b = t.center[Math.min(t.center.length - 1, pr.i + 1)] as Pt;
    const side = Math.sign((b.x - a.x) * (q.y - c.y) - (b.y - a.y) * (q.x - c.x));
    if (side === Math.sign(kap)) {
      const gap = Math.max(0, 1 / Math.abs(kap) - edge);
      const m = (-gap + Math.sqrt(gap * gap + 256)) / 2;
      margin = Math.max(margin, 1.0 + m * 1.6);
    }
  }
  const lim = Math.max(1, edge - margin);
  if (pr.d <= lim || pr.d < 1e-6) return { p: q, i: pr.i, clamped: false };
  const k = lim / pr.d;
  return { p: { x: c.x + (q.x - c.x) * k, y: c.y + (q.y - c.y) * k }, i: pr.i, clamped: true };
};

/**
 * Tidy a freshly drawn stroke when the finger lifts: a few passes of a small
 * moving average over the points from `from` on (the point before the stroke
 * and the stroke's last point stay put, so strokes join and the flag is kept),
 * then the edge assist again. Removes finger tremor, keeps the shape you chose.
 */
export const tidyStroke = (t: Track, raw: readonly Pt[], from: number, passes = 3, radius = 3): Pt[] => {
  const out = raw.map((p) => ({ ...p }));
  const a = Math.max(1, from);
  const b = out.length - 2;
  if (b - a < 3) return out;
  for (let k = 0; k < passes; k++) {
    const prev = out.map((p) => ({ ...p }));
    for (let i = a; i <= b; i++) {
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (let j = Math.max(a - 1, i - radius); j <= Math.min(b + 1, i + radius); j++) {
        sx += (prev[j] as Pt).x;
        sy += (prev[j] as Pt).y;
        n++;
      }
      out[i] = { x: sx / n, y: sy / n };
    }
  }
  let hint = -1;
  for (let i = a; i <= b; i++) {
    const r = assistPoint(t, out[i] as Pt, hint);
    hint = r.i;
    out[i] = r.p;
  }
  return out;
};

export type Crash = { index: number; reason: 'off' | 'cut' | 'reverse' };

export type RunResult = {
  ok: boolean;
  reason?: 'start' | 'finish' | Crash['reason'];
  /** Path the car drives (units), truncated at the finish line or crash. */
  path: Pt[];
  /** Speed at each path point (m/s). */
  v: number[];
  /** Cumulative time at each path point (s). */
  t: number[];
  /** Longitudinal and lateral acceleration (m/s²) and grip usage 0..1. */
  ax: number[];
  ay: number[];
  grip: number[];
  /** Along-track progress of each point (units). */
  progress: number[];
  /** Lap time in seconds (to the finish, or to the crash). */
  time: number;
  crash?: Crash;
};

export const START_ZONE = 14;
export const CAR_HALF_WIDTH = 2.2; // units (1.1 m)
/** Wheels may ride the kerbs: this much past the white line is still legal. */
export const KERB = 2.6;

/**
 * Validate a line against a track: where it leaves the road, where it
 * crosses the finish, and where it starts. Returns the cut index.
 */
const validate = (t: Track, path: Pt[]): { end: number; progress: number[]; crash?: Crash; reason?: 'start' | 'finish' } => {
  const progress: number[] = [];
  const limit = t.width / 2 - CAR_HALF_WIDTH + KERB;
  let hint = -1;
  let maxS = 0;
  for (let i = 0; i < path.length; i++) {
    const p = path[i] as Pt;
    const pr = project(t, p, hint, hint < 0 ? 0 : 60);
    hint = pr.i;
    progress.push(pr.s);
    if (i === 0) {
      if (pr.s > START_ZONE || pr.d > t.width / 2) return { end: 0, progress, reason: 'start' };
      continue;
    }
    if (pr.d > limit) return { end: i, progress, crash: { index: i, reason: 'off' } };
    const prev = progress[i - 1] ?? 0;
    if (pr.s - prev > 14) return { end: i, progress, crash: { index: i, reason: 'cut' } };
    if (maxS - pr.s > 30) return { end: i, progress, crash: { index: i, reason: 'reverse' } };
    maxS = Math.max(maxS, pr.s);
    if (pr.s >= t.length - 0.5) return { end: i, progress };
  }
  return { end: path.length - 1, progress, reason: 'finish' };
};

/**
 * Quasi-steady-state lap simulation along a path.
 * Forward pass: engine power and the friction circle limit acceleration.
 * Backward pass: the friction circle (plus drag) limits braking.
 * Corner speed: lateral grip including downforce.
 */
export const simulatePath = (path: readonly Pt[], cond: Conditions): Omit<RunResult, 'ok' | 'progress' | 'path'> => {
  const ph = physFor(cond);
  const n = path.length;
  const ds: number[] = [];
  for (let i = 0; i < n - 1; i++) ds.push(dist(path[i] as Pt, path[i + 1] as Pt) * M_PER_UNIT);
  const kappa = curvature(path, 4).map((k) => Math.abs(k) / M_PER_UNIT); // 1/m
  const vTop = Math.cbrt(ph.p / ph.kDrag);
  // Corner (apex) speed limit, including downforce: m κ v² = μ (m g + kDown v²)
  const vLim = kappa.map((k) => {
    const den = ph.m * k - ph.mu * ph.kDown;
    if (den <= 1e-9) return vTop;
    return Math.min(vTop, Math.sqrt((ph.mu * ph.m * G) / den));
  });
  const gripForce = (v2: number) => ph.mu * (ph.m * G + ph.kDown * v2);
  // Forward pass from a standing start.
  const v2 = new Array<number>(n).fill(0);
  v2[0] = 0;
  for (let i = 0; i < n - 1; i++) {
    const vv = v2[i] ?? 0;
    const v = Math.sqrt(vv);
    const lat = ph.m * (kappa[i] ?? 0) * vv;
    const gf = gripForce(vv);
    const longGrip = Math.sqrt(Math.max(0, gf * gf - lat * lat));
    const engine = Math.min(ph.p / Math.max(v, 0.5), longGrip);
    const a = (engine - ph.kDrag * vv) / ph.m;
    const lim = (vLim[i + 1] ?? vTop) ** 2;
    v2[i + 1] = Math.max(0, Math.min(lim, vv + 2 * a * (ds[i] ?? 0)));
  }
  // Backward pass: the finish is a flying line, so only braking zones constrain.
  for (let i = n - 2; i >= 0; i--) {
    const vn = v2[i + 1] ?? 0;
    const lat = ph.m * (kappa[i + 1] ?? 0) * vn;
    const gf = gripForce(vn);
    const longGrip = Math.sqrt(Math.max(0, gf * gf - lat * lat));
    const a = (longGrip + ph.kDrag * vn) / ph.m;
    const cap = vn + 2 * a * (ds[i] ?? 0);
    if ((v2[i] ?? 0) > cap) v2[i] = cap;
  }
  const v = v2.map((x) => Math.sqrt(x));
  const t: number[] = [0];
  const ax: number[] = [];
  const ay: number[] = [];
  const grip: number[] = [];
  for (let i = 0; i < n; i++) {
    const d = ds[Math.min(i, n - 2)] ?? 0.001;
    if (i < n - 1) {
      const va = v[i] ?? 0;
      const vb = v[i + 1] ?? 0;
      t.push((t[i] ?? 0) + (va + vb > 1e-6 ? (2 * (ds[i] ?? 0)) / (va + vb) : 0));
    }
    const a = i < n - 1 ? ((v2[i + 1] ?? 0) - (v2[i] ?? 0)) / (2 * d) : (ax[i - 1] ?? 0);
    const lat = (kappa[i] ?? 0) * (v2[i] ?? 0);
    ax.push(a);
    ay.push(lat);
    const longForce = ph.m * a + ph.kDrag * (v2[i] ?? 0);
    grip.push(Math.min(1, Math.hypot(longForce, ph.m * lat) / gripForce(v2[i] ?? 0)));
  }
  return { v, t, ax, ay, grip, time: t[n - 1] ?? 0 };
};

/** Full run: prepare, validate, simulate. */
export const runLine = (track: Track, raw: readonly Pt[], cond: Conditions): RunResult => {
  const path = prepareLine(raw);
  if (path.length < 4) {
    return { ok: false, reason: 'start', path, v: [], t: [], ax: [], ay: [], grip: [], progress: [], time: 0 };
  }
  const val = validate(track, path);
  if (val.reason === 'start') {
    return { ok: false, reason: 'start', path, v: [], t: [], ax: [], ay: [], grip: [], progress: val.progress, time: 0 };
  }
  // Truncate at the finish line (or crash point) and simulate what the car drives.
  const driven = path.slice(0, val.end + 1);
  const sim = simulatePath(driven, cond);
  if (val.crash) {
    return { ok: false, reason: val.crash.reason, crash: val.crash, path: driven, progress: val.progress.slice(0, val.end + 1), ...sim };
  }
  if (val.reason === 'finish') {
    return { ok: false, reason: 'finish', path: driven, progress: val.progress.slice(0, val.end + 1), ...sim };
  }
  return { ok: true, path: driven, progress: val.progress.slice(0, val.end + 1), ...sim };
};

// ---------------------------------------------------------------------------
// The Engineer: numerically optimised line for medals and the "perfect" ghost
// ---------------------------------------------------------------------------
const normals = (c: readonly Pt[]): Pt[] =>
  c.map((_, i) => {
    const a = c[Math.max(0, i - 2)] as Pt;
    const b = c[Math.min(c.length - 1, i + 2)] as Pt;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: -dy / l, y: dx / l };
  });

/** Build a line from lateral offsets at stations (Catmull-Rom between them). */
const lineFromOffsets = (t: Track, nrm: Pt[], st: number[], off: number[]): Pt[] => {
  const c = t.center;
  const last = c.length - 1;
  const out: Pt[] = [];
  let k = 0;
  for (let i = 0; i <= last; i += STEP) {
    while (k < st.length - 2 && (st[k + 1] ?? 0) < i) k++;
    const a = st[k] ?? 0;
    const b = st[k + 1] ?? last;
    const u = b > a ? Math.min(1, Math.max(0, (i - a) / (b - a))) : 0;
    const p0 = off[Math.max(0, k - 1)] ?? 0;
    const p1 = off[k] ?? 0;
    const p2 = off[k + 1] ?? 0;
    const p3 = off[Math.min(off.length - 1, k + 2)] ?? 0;
    const u2 = u * u;
    const u3 = u2 * u;
    const o = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
    const p = c[i] as Pt;
    const nn = nrm[i] as Pt;
    out.push({ x: p.x + nn.x * o, y: p.y + nn.y * o });
  }
  // Run a few units past the flag along the road's final direction.
  const end = c[last] as Pt;
  const pre = c[Math.max(0, last - 4)] as Pt;
  const l = Math.hypot(end.x - pre.x, end.y - pre.y) || 1;
  out.push({ x: end.x + ((end.x - pre.x) / l) * 6, y: end.y + ((end.y - pre.y) / l) * 6 });
  return out;
};

export type Engineer = { line: Pt[]; time: number };

/**
 * The Engineer: multi-resolution coordinate descent over lateral offsets
 * (coarse 48-unit stations, then 24, then 12), each candidate scored by the
 * same physics players race against. Deterministic; ~1–2 s per track.
 */
export const engineerLine = (t: Track, cond: Conditions, budget = 7000): Engineer => {
  const nrm = normals(t.center);
  const maxOff = t.width / 2 - CAR_HALF_WIDTH - 1.6;
  let st: number[] = [];
  let off: number[] = [];
  let evals = 0;
  let best = Infinity;
  const evalOffs = (o: number[]): number => {
    evals++;
    const r = runLine(t, lineFromOffsets(t, nrm, st, o), cond);
    return r.ok ? r.time : Infinity;
  };
  for (const spacing of [48, 24, 12]) {
    const nst: number[] = [];
    for (let i = 0; i < t.center.length - 1; i += spacing) nst.push(i);
    nst.push(t.center.length - 1);
    const noff = nst.map((sIdx) => {
      if (st.length === 0) return 0;
      let k = 0;
      while (k < st.length - 2 && (st[k + 1] ?? 0) < sIdx) k++;
      const a = st[k] ?? 0;
      const b = st[k + 1] ?? a + 1;
      const u = Math.min(1, Math.max(0, (sIdx - a) / (b - a)));
      return (off[k] ?? 0) * (1 - u) + (off[k + 1] ?? 0) * u;
    });
    st = nst;
    off = noff;
    best = evalOffs(off);
    let step = maxOff * 0.5;
    while (step > 0.3 && evals < budget) {
      let improved = false;
      for (let k = 1; k < st.length - 1 && evals < budget; k++) {
        for (const dir of [1, -1]) {
          const trial = off.slice();
          trial[k] = Math.max(-maxOff, Math.min(maxOff, (off[k] ?? 0) + dir * step));
          if (trial[k] === off[k]) continue;
          const tm = evalOffs(trial);
          if (tm < best - 1e-6) {
            best = tm;
            off = trial;
            improved = true;
            break;
          }
        }
      }
      if (!improved) step *= 0.5;
    }
  }
  const line = quantize(lineFromOffsets(t, nrm, st, off));
  const check = runLine(t, line, cond);
  return { line, time: check.ok ? check.time : best };
};

/** Time for simply following the middle of the road. */
export const centreLineTime = (t: Track, cond: Conditions): number => {
  const pts: Pt[] = [];
  for (let i = 0; i < t.center.length; i += STEP) pts.push(t.center[i] as Pt);
  pts.push(t.center[t.center.length - 1] as Pt);
  const r = runLine(t, pts, cond);
  return r.ok ? r.time : 0;
};

// ---------------------------------------------------------------------------
// Medals (Trackmania-style ladder anchored to the Engineer's time)
// ---------------------------------------------------------------------------
export type Medal = 'apex' | 'gold' | 'silver' | 'bronze' | 'finish';

export const MEDAL_RATIOS: Record<Exclude<Medal, 'finish'>, number> = {
  apex: 1.015,
  gold: 1.05,
  silver: 1.1,
  bronze: 1.2,
};

export const medalFor = (time: number, engineer: number): Medal => {
  if (engineer <= 0) return 'finish';
  const r = time / engineer;
  if (r <= MEDAL_RATIOS.apex) return 'apex';
  if (r <= MEDAL_RATIOS.gold) return 'gold';
  if (r <= MEDAL_RATIOS.silver) return 'silver';
  if (r <= MEDAL_RATIOS.bronze) return 'bronze';
  return 'finish';
};

export const medalTimes = (engineer: number): Record<Exclude<Medal, 'finish'>, number> => ({
  apex: engineer * MEDAL_RATIOS.apex,
  gold: engineer * MEDAL_RATIOS.gold,
  silver: engineer * MEDAL_RATIOS.silver,
  bronze: engineer * MEDAL_RATIOS.bronze,
});

export const MAX_TRIES = 5;

export const fmtTime = (s: number): string => {
  if (!Number.isFinite(s) || s <= 0) return '--.---';
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return m > 0 ? `${m}:${rest.toFixed(3).padStart(6, '0')}` : rest.toFixed(3);
};
