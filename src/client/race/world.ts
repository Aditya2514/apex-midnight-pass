// A floodlit night street circuit in a cel-shaded, ink-outlined anime style:
// neon city blocks, packed grandstands, pit garages, concrete walls, tyre
// stacks and floodlight towers. Expensive things (every grandstand's crowd,
// the pit garages, the LED text) are painted once into sprites; each frame
// only stamps what is on screen and animates the small live details.
import { KERB, curvature, hashString, mulberry32, WORLD } from '../../shared/apex';
import type { Pt, Track } from '../../shared/apex';

export type Corner = { label: string; apex: number; from: number; to: number; sign: number; at: Pt };

/** A grandstand or the pit building: a straight band beside the road. */
export type Stand = {
  kind: 'stand' | 'pits';
  /** Corner of the band nearest the road at its start; x runs along the road, y away from it. */
  o: Pt;
  ux: number;
  uy: number;
  vx: number;
  vy: number;
  len: number;
  depth: number;
  roof: boolean;
  /** A narrow standing terrace behind the fence (no LED board, no roof). */
  small: boolean;
  /** True when the local frame is mirrored (stand on the -1 side): text must be flipped back. */
  flip: boolean;
  seed: number;
  box: [number, number, number, number];
  sprite?: HTMLCanvasElement | null;
};
/** An oriented city block: local x along (ux, uy), y along (vx, vy); units are rooftop plant in local coords. */
type Building = {
  o: Pt;
  ux: number;
  uy: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  tone: number;
  neon: string | null;
  pad: boolean;
  units: number[];
  /** Height in world units (1 unit = 0.5 m), for the fake-3D extrusion. */
  height: number;
  /** Lit-window colour on its facades. */
  win: string;
  box: [number, number, number, number];
};

/**
 * Where the camera looks down from, for fake 3D: a point at height H above
 * `x, y` (k = 1 / H). A roof at height h is the footprint scaled about that
 * point by 1 / (1 - h k), so buildings lean away from the screen centre.
 */
export type Eye = { x: number; y: number; k: number };
type Tree = { x: number; y: number; r: number; body: number[]; hi: number[] };
type Tower = { base: Pt; head: Pt; pool: Pt };

export type Scenery = {
  track: Track;
  left: Pt[];
  right: Pt[];
  normals: Pt[];
  kappa: number[];
  kerbs: { from: number; to: number; side: 1 | -1 }[];
  stands: Stand[];
  buildings: Building[];
  trees: Tree[];
  tyres: number[];
  towers: Tower[];
  corners: Corner[];
  glow: Pt;
  wet: boolean;
};

export type View = { x0: number; y0: number; x1: number; y1: number };

/** Palette: indigo night city, concrete, sodium and neon. */
export const C = {
  ink: '#05060c',
  ground: '#0e1124',
  plaza: '#151a33',
  roofs: ['#1c2140', '#222848', '#272d50', '#1f2a44'],
  roofLit: 'rgba(160,175,255,0.16)',
  roofShade: 'rgba(0,0,0,0.28)',
  asphalt: '#2a2e3d',
  asphaltCrown: '#30354a',
  asphaltWet: '#222839',
  asphaltWetCrown: '#2a3350',
  edge: 'rgba(240,244,250,0.9)',
  wall: '#cfd5e2',
  kerbA: '#e0402f',
  kerbB: '#f1f3f7',
  tree: '#123232',
  treeLit: '#2a6a5e',
  neon: ['#ff3fa4', '#3ff0ff', '#ffb547', '#9d7bff', '#7cff6b'],
  shirts: ['#ff4f6d', '#ffd23f', '#4dd8ff', '#7cff6b', '#f4f4f4', '#ff9b3d', '#b18cff', '#ff6fd8'],
};

const rectHit = (p: Pt, s: Stand, pad: number) => {
  const dx = p.x - s.o.x;
  const dy = p.y - s.o.y;
  const a = dx * s.ux + dy * s.uy;
  const b = dx * s.vx + dy * s.vy;
  return a > -pad && a < s.len + pad && b > -pad && b < s.depth + pad;
};

export const buildScenery = (track: Track, wet: boolean, seed: string): Scenery => {
  const c = track.center;
  const n = c.length;
  const normals: Pt[] = c.map((_, i) => {
    const a = c[Math.max(0, i - 2)] as Pt;
    const b = c[Math.min(n - 1, i + 2)] as Pt;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: -dy / l, y: dx / l };
  });
  const half = track.width / 2;
  const left = c.map((p, i) => ({ x: p.x + (normals[i]?.x ?? 0) * half, y: p.y + (normals[i]?.y ?? 0) * half }));
  const right = c.map((p, i) => ({ x: p.x - (normals[i]?.x ?? 0) * half, y: p.y - (normals[i]?.y ?? 0) * half }));
  const kappa = curvature(c, 6);
  const rng = mulberry32(hashString(`city:${seed}`));
  const at = (i: number, off: number): Pt => {
    const p = c[i] as Pt;
    const nn = normals[i] as Pt;
    return { x: p.x + nn.x * off, y: p.y + nn.y * off };
  };
  /** Distance to the nearest centre-line point, optionally ignoring a stretch of it. */
  const roadDist = (p: Pt, skipA = -1, skipB = -1) => {
    let best = Infinity;
    for (let q = 0; q < n; q += 3) {
      if (q >= skipA && q <= skipB) continue;
      const r = c[q] as Pt;
      const dx = r.x - p.x;
      if (dx > best || -dx > best) continue;
      const d = Math.hypot(dx, r.y - p.y);
      if (d < best) best = d;
    }
    return best;
  };

  // Corners (for kerbs, tyre walls and the T-labels)
  const corners: Corner[] = [];
  let i = 0;
  while (i < n) {
    const k = kappa[i] ?? 0;
    if (Math.abs(k) > 1 / 75) {
      const sign = Math.sign(k);
      let j = i;
      let apex = i;
      while (j < n && Math.sign(kappa[j] ?? 0) === sign && Math.abs(kappa[j] ?? 0) > 1 / 110) {
        if (Math.abs(kappa[j] ?? 0) > Math.abs(kappa[apex] ?? 0)) apex = j;
        j++;
      }
      if (j - i > 10) corners.push({ label: `T${corners.length + 1}`, apex, from: i, to: j, sign, at: at(apex, -sign * (half + 16)) });
      i = j + 1;
    } else i++;
  }
  const kerbs: Scenery['kerbs'] = [];
  const tyres: number[] = [];
  for (const cr of corners) {
    const inside: 1 | -1 = cr.sign > 0 ? 1 : -1;
    const outside: 1 | -1 = inside === 1 ? -1 : 1;
    kerbs.push({ from: Math.max(0, cr.apex - 12), to: Math.min(n - 1, cr.apex + 12), side: inside });
    kerbs.push({ from: Math.min(n - 1, cr.to - 4), to: Math.min(n - 1, cr.to + 14), side: outside });
    // Tyre wall behind the outside barrier
    for (let q = Math.max(0, cr.from - 4); q <= Math.min(n - 1, cr.to + 6); q += 2) {
      const p = at(q, outside * (half + 5.4));
      if (roadDist(p) < half + 4.6) continue;
      tyres.push(p.x, p.y);
    }
  }

  // Grandstands on both sides of every straight with room; the first straight
  // gets the pit garages on one side, the last ones form the finish stadium.
  const stands: Stand[] = [];
  const DEPTH = 14;
  let q = 4;
  while (q < n - 30) {
    if (Math.abs(kappa[q] ?? 0) > 1 / 140) {
      q++;
      continue;
    }
    let e = q;
    while (e < n - 1 && e - q < 72 && Math.abs(kappa[e] ?? 0) <= 1 / 140) e++;
    if (e - q >= 34) {
      const a = q + 2;
      const b = e - 2;
      const pa = c[a] as Pt;
      const pb = c[b] as Pt;
      const len = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const ux = (pb.x - pa.x) / (len || 1);
      const uy = (pb.y - pa.y) / (len || 1);
      for (const side of [1, -1] as const) {
        const off = half + 5.5;
        // Normal pointing to this side
        const vx = -uy * side;
        const vy = ux * side;
        const o = { x: pa.x + vx * off, y: pa.y + vy * off };
        let ok = true;
        for (let t = 0; t <= 1.001 && ok; t += 0.125) {
          for (const d of [0, DEPTH / 2, DEPTH]) {
            const p = { x: o.x + ux * len * t + vx * d, y: o.y + uy * len * t + vy * d };
            if (p.x < 2 || p.y < 2 || p.x > WORLD.w - 2 || p.y > WORLD.h - 2 || roadDist(p, a - 40, b + 40) < half + 5) ok = false;
          }
        }
        if (!ok) continue;
        const pits = stands.length === 0 && a < 30 && side === -1;
        const xs = [o.x, o.x + ux * len, o.x + vx * DEPTH, o.x + ux * len + vx * DEPTH];
        const ys = [o.y, o.y + uy * len, o.y + vy * DEPTH, o.y + uy * len + vy * DEPTH];
        stands.push({
          kind: pits ? 'pits' : 'stand',
          o,
          ux,
          uy,
          vx,
          vy,
          len,
          depth: DEPTH,
          roof: !pits && (b > n - 90 || a < 30),
          small: false,
          flip: side === -1,
          seed: Math.floor(rng() * 1e9),
          box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
        });
      }
    }
    q = e + 1;
  }

  // Standing terraces packed behind the fences wherever there is room.
  const SMALL = 6;
  for (const sd of [1, -1] as const) {
    let a = 6;
    while (a < n - 12) {
      const L = 18 + Math.floor(rng() * 8);
      const b = Math.min(n - 1, a + L);
      const pa = c[a] as Pt;
      const pb = c[b] as Pt;
      const len = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const ux = (pb.x - pa.x) / (len || 1);
      const uy = (pb.y - pa.y) / (len || 1);
      const vx = -uy * sd;
      const vy = ux * sd;
      const off = half + 5.6;
      const o = { x: pa.x + vx * off, y: pa.y + vy * off };
      let ok = len > 12;
      for (let t = 0; t <= 1.001 && ok; t += 0.25) {
        for (const d of [0, SMALL / 2, SMALL]) {
          const p = { x: o.x + ux * len * t + vx * d, y: o.y + uy * len * t + vy * d };
          if (p.x < 1 || p.y < 1 || p.x > WORLD.w - 1 || p.y > WORLD.h - 1 || roadDist(p) < half + 5 || stands.some((st) => rectHit(p, st, 1))) ok = false;
        }
      }
      if (ok) {
        const xs = [o.x, o.x + ux * len, o.x + vx * SMALL, o.x + ux * len + vx * SMALL];
        const ys = [o.y, o.y + uy * len, o.y + vy * SMALL, o.y + uy * len + vy * SMALL];
        stands.push({
          kind: 'stand',
          o,
          ux,
          uy,
          vx,
          vy,
          len,
          depth: SMALL,
          roof: false,
          small: true,
          flip: sd === -1,
          seed: Math.floor(rng() * 1e9),
          box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
        });
      }
      a = b + 2;
    }
  }

  // City blocks. First, frontage rows that line the circuit and face the road
  // (so they sit square to the chase camera); then a street grid behind them.
  const buildings: Building[] = [];
  const inBuilding = (p: Pt, pad: number) =>
    buildings.some((b) => {
      const dx = p.x - b.o.x;
      const dy = p.y - b.o.y;
      const a = dx * b.ux + dy * b.uy;
      const bb = dx * b.vx + dy * b.vy;
      return a > -pad && a < b.w + pad && bb > -pad && bb < b.h + pad;
    });
  const addBlock = (o: Pt, ux: number, uy: number, vx: number, vy: number, w: number, h: number, gap: number, height: number) => {
    const pts: Pt[] = [];
    for (const fx of [0, 0.5, 1]) for (const fy of [0, 0.5, 1]) pts.push({ x: o.x + ux * w * fx + vx * h * fy, y: o.y + uy * w * fx + vy * h * fy });
    for (const p of pts) {
      if (p.x < -10 || p.y < -10 || p.x > WORLD.w + 10 || p.y > WORLD.h + 10) return false;
      if (roadDist(p) < half + gap || stands.some((st) => rectHit(p, st, 0.8)) || inBuilding(p, 1.5)) return false;
    }
    const units: number[] = [];
    const nu = 1 + Math.floor(rng() * 3);
    for (let u = 0; u < nu; u++) {
      const uw = 2 + rng() * Math.min(6, w * 0.3);
      const uh = 2 + rng() * Math.min(6, h * 0.3);
      units.push(2 + rng() * Math.max(0.1, w - uw - 4), 2.5 + rng() * Math.max(0.1, h - uh - 4.5), uw, uh);
    }
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    buildings.push({
      o,
      ux,
      uy,
      vx,
      vy,
      w,
      h,
      tone: Math.floor(rng() * C.roofs.length),
      neon: rng() < 0.38 ? (C.neon[Math.floor(rng() * C.neon.length)] as string) : null,
      pad: w > 16 && h > 16 && rng() < 0.12,
      units,
      height,
      win: rng() < 0.65 ? 'rgba(255,214,140,0.75)' : 'rgba(150,230,255,0.6)',
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    });
    return true;
  };
  for (const sd of [1, -1] as const) {
    for (const row of [0, 1]) {
      let q2 = Math.floor(rng() * 6);
      while (q2 < n - 8) {
        const len = 13 + rng() * 13;
        const e2 = Math.min(n - 1, q2 + Math.round(len));
        const pa = c[q2] as Pt;
        const pb = c[e2] as Pt;
        const l = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 1;
        const ux = (pb.x - pa.x) / l;
        const uy = (pb.y - pa.y) / l;
        const vx = -uy * sd;
        const vy = ux * sd;
        const off = half + 12.4 + row * 21;
        const depth = 14 + rng() * 5;
        // The front row stays low enough never to lean over the road; the row behind towers.
        addBlock({ x: pa.x + vx * off, y: pa.y + vy * off }, ux, uy, vx, vy, l, depth, 11.5, row === 0 ? 10 + rng() * 12 : 18 + rng() * 16);
        q2 = e2 + 4 + Math.floor(rng() * 3); // a side street
      }
    }
  }
  const CELL = 34;
  for (let gy = -6; gy < WORLD.h; gy += CELL) {
    for (let gx = -6; gx < WORLD.w; gx += CELL) {
      const sz = CELL - 6;
      if (rng() < 0.5 && addBlock({ x: gx + 3, y: gy + 3 }, 1, 0, 0, 1, sz, sz, 40, 14 + rng() * 30)) continue;
      const hs = sz / 2 - 1.5;
      for (const [dx, dy] of [
        [0, 0],
        [hs + 3, 0],
        [0, hs + 3],
        [hs + 3, hs + 3],
      ] as const) {
        if (rng() < 0.85) addBlock({ x: gx + 3 + dx, y: gy + 3 + dy }, 1, 0, 0, 1, hs, hs, 40, 8 + rng() * 22);
      }
    }
  }

  // Boulevard trees in the gaps between buildings and the road
  const trees: Tree[] = [];
  for (let a = 0; a < 700 && trees.length < 90; a++) {
    const p = { x: rng() * WORLD.w, y: rng() * WORLD.h };
    if (roadDist(p) < half + 9 || stands.some((s) => rectHit(p, s, 4))) continue;
    if (inBuilding(p, 3)) continue;
    const r = 2.6 + rng() * 2.4;
    const spikes = 7 + Math.floor(rng() * 3);
    const rot = rng() * Math.PI;
    const body: number[] = [];
    const hi: number[] = [];
    for (let s = 0; s < spikes * 2; s++) {
      const ang = rot + (s / (spikes * 2)) * Math.PI * 2;
      const rr = s % 2 === 0 ? r : r * 0.55;
      body.push(p.x + Math.cos(ang) * rr, p.y + Math.sin(ang) * rr);
      hi.push(p.x - r * 0.18 + Math.cos(ang) * rr * 0.55, p.y - r * 0.22 + Math.sin(ang) * rr * 0.55);
    }
    trees.push({ x: p.x, y: p.y, r, body, hi });
  }

  // Floodlight towers along the circuit, alternating sides
  const towers: Tower[] = [];
  let side: 1 | -1 = 1;
  for (let t = 10; t < n - 5; t += 58) {
    for (const s of [side, -side as 1 | -1]) {
      const base = at(t, s * (half + 8));
      if (roadDist(base) < half + 6 || stands.some((st) => rectHit(base, st, 1))) continue;
      towers.push({ base, head: at(t, s * (half + 5.5)), pool: at(t, s * half * 0.2) });
      side = side === 1 ? -1 : 1;
      break;
    }
  }

  const glow = { x: rng() < 0.5 ? -40 : WORLD.w + 40, y: 80 + rng() * 200 };
  return { track, left, right, normals, kappa, kerbs, stands, buildings, trees, tyres, towers, corners, glow, wet };
};

// ---------------------------------------------------------------------------
// Sprites (painted once)
// ---------------------------------------------------------------------------
const SPRITE_PPU = 10;

/** Grandstand or pit building in local coordinates: x along the road, y away from it. */
const paintStand = (s: Stand): HTMLCanvasElement | null => {
  try {
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(s.len * SPRITE_PPU);
    cv.height = Math.ceil(s.depth * SPRITE_PPU);
    const g = cv.getContext('2d');
    if (!g) return null;
    g.scale(SPRITE_PPU, SPRITE_PPU);
    const r = mulberry32(s.seed);
    const L = s.len;
    const D = s.depth;
    g.lineJoin = 'round';
    if (s.kind === 'pits') {
      // Pit lane, pit wall and a row of garages in team colours
      g.fillStyle = '#23273a';
      g.fillRect(0, 0, L, D * 0.42);
      g.strokeStyle = 'rgba(240,244,250,0.75)';
      g.lineWidth = 0.25;
      g.setLineDash([1.2, 1.2]);
      g.beginPath();
      g.moveTo(0, D * 0.21);
      g.lineTo(L, D * 0.21);
      g.stroke();
      g.setLineDash([]);
      const teams = ['#ff4f3d', '#1d6fe0', '#f2b53a', '#18c08a', '#e9eef4', '#9d7bff', '#ff6fd8', '#3ff0ff'];
      const gw = 6;
      for (let x = 0, k = 0; x + gw <= L; x += gw, k++) {
        g.fillStyle = '#2f3552';
        g.fillRect(x, D * 0.42, gw, D * 0.58);
        g.fillStyle = teams[k % teams.length] as string;
        g.fillRect(x + 0.5, D * 0.42, gw - 1, 1.1);
        g.fillStyle = 'rgba(255,240,200,0.18)';
        g.fillRect(x + 0.8, D * 0.42 + 1.4, gw - 1.6, 2.2);
        g.strokeStyle = C.ink;
        g.lineWidth = 0.22;
        g.strokeRect(x, D * 0.42, gw, D * 0.58);
      }
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(0, D * 0.42, L, 0.4);
      g.strokeStyle = C.ink;
      g.lineWidth = 0.4;
      g.strokeRect(0.2, D * 0.42, L - 0.4, D * 0.58 - 0.2);
      return cv;
    }
    // Stepped concrete terraces
    g.fillStyle = '#252a44';
    g.fillRect(0, 0, L, D);
    for (let y = 1.2; y < D; y += 1.35) {
      g.fillStyle = 'rgba(150,165,230,0.08)';
      g.fillRect(0, y, L, 0.25);
    }
    // The crowd: heads and shoulders in every colour of shirt
    const roofFrom = s.roof ? D * 0.58 : D;
    for (let y = 1.0; y < roofFrom - 0.4; y += 1.35) {
      for (let x = 0.6 + r() * 0.4; x < L - 0.5; x += 0.95 + r() * 0.35) {
        if (x % 12 < 1.4) continue; // aisles
        const shirt = C.shirts[Math.floor(r() * C.shirts.length)] as string;
        g.fillStyle = shirt;
        g.beginPath();
        g.ellipse(x, y + 0.25, 0.42, 0.3, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = r() < 0.5 ? '#2a1d16' : '#4a3426';
        g.beginPath();
        g.arc(x, y - 0.05, 0.24, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Front wall with a lit trim (a wire catch fence for the standing terraces)
    g.fillStyle = C.ink;
    g.fillRect(0, 0, L, s.small ? 0.35 : 0.6);
    g.fillStyle = s.small ? 'rgba(200,210,235,0.7)' : '#cfd5e2';
    g.fillRect(0, 0.08, L, s.small ? 0.14 : 0.28);
    if (s.small) {
      g.fillStyle = C.ink;
      for (let x = 0; x < L; x += 3) g.fillRect(x, -0.05, 0.3, 0.5);
    }
    if (s.roof) {
      // Cantilevered roof over the back rows, painted with the event name
      g.fillStyle = '#353b5c';
      g.fillRect(0, roofFrom, L, D - roofFrom);
      g.fillStyle = 'rgba(170,185,255,0.18)';
      g.fillRect(0, roofFrom, L, 0.6);
      g.strokeStyle = 'rgba(5,6,12,0.55)';
      g.lineWidth = 0.18;
      for (let x = 4; x < L; x += 4) {
        g.beginPath();
        g.moveTo(x, roofFrom);
        g.lineTo(x, D);
        g.stroke();
      }
      g.font = `900 ${(D - roofFrom) * 0.62}px ui-sans-serif, system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,181,71,0.85)';
      g.save();
      g.translate(L / 2, roofFrom + (D - roofFrom) / 2 + 0.2);
      if (s.flip) g.scale(-1, 1);
      g.fillText('APEX', 0, 0);
      g.restore();
      g.strokeStyle = C.ink;
      g.lineWidth = 0.35;
      g.strokeRect(0, roofFrom, L, D - roofFrom);
    }
    g.strokeStyle = C.ink;
    g.lineWidth = 0.45;
    g.strokeRect(0.2, 0.2, L - 0.4, D - 0.4);
    return cv;
  } catch {
    return null;
  }
};

const standSprite = (s: Stand) => {
  if (s.sprite === undefined) s.sprite = paintStand(s);
  return s.sprite;
};

/** Scrolling dot-matrix LED text, painted once. */
let ledSprite: HTMLCanvasElement | null | undefined;
const LED_H = 24;
const led = () => {
  if (ledSprite !== undefined) return ledSprite;
  try {
    const text = '  APEX ★ MIDNIGHT GP ★ DRAW YOUR LINE ★ NEON NOODLE ★ VOLT ENERGY ★ BEAT THE ENGINEER ★';
    const cv = document.createElement('canvas');
    const g0 = cv.getContext('2d');
    if (!g0) return (ledSprite = null);
    g0.font = `900 ${LED_H * 0.72}px ui-sans-serif, system-ui, sans-serif`;
    const w = Math.ceil(g0.measureText(text).width);
    cv.width = w;
    cv.height = LED_H;
    const g = cv.getContext('2d');
    if (!g) return (ledSprite = null);
    g.fillStyle = '#05060c';
    g.fillRect(0, 0, w, LED_H);
    g.font = `900 ${LED_H * 0.72}px ui-sans-serif, system-ui, sans-serif`;
    g.textBaseline = 'middle';
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#ffb547');
    grad.addColorStop(0.33, '#3ff0ff');
    grad.addColorStop(0.66, '#ff3fa4');
    grad.addColorStop(1, '#ffb547');
    g.fillStyle = grad;
    g.fillText(text, 0, LED_H / 2 + 1);
    // Dot-matrix grid
    g.fillStyle = 'rgba(5,6,12,0.55)';
    for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, LED_H);
    for (let y = 0; y < LED_H; y += 3) g.fillRect(0, y, w, 1);
    ledSprite = cv;
  } catch {
    ledSprite = null;
  }
  return ledSprite;
};

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
const inView = (p: Pt, v: View, pad: number) => p.x > v.x0 - pad && p.x < v.x1 + pad && p.y > v.y0 - pad && p.y < v.y1 + pad;
const boxInView = (b: [number, number, number, number], v: View, pad = 0) => b[2] > v.x0 - pad && b[0] < v.x1 + pad && b[3] > v.y0 - pad && b[1] < v.y1 + pad;

const strokeRange = (ctx: CanvasRenderingContext2D, pts: Pt[], from: number, to: number, step = 1) => {
  ctx.beginPath();
  const a = pts[from] as Pt;
  ctx.moveTo(a.x, a.y);
  for (let i = from + step; i <= to; i += step) {
    const p = pts[i] as Pt;
    ctx.lineTo(p.x, p.y);
  }
  const z = pts[to] as Pt;
  ctx.lineTo(z.x, z.y);
};

const polyPath = (ctx: CanvasRenderingContext2D, xs: number[]) => {
  ctx.beginPath();
  ctx.moveTo(xs[0] as number, xs[1] as number);
  for (let i = 2; i < xs.length; i += 2) ctx.lineTo(xs[i] as number, xs[i + 1] as number);
  ctx.closePath();
};

/** Offset polyline of the centre line (for painted lines and walls). */
const offsetPath = (ctx: CanvasRenderingContext2D, sc: Scenery, a: number, b: number, off: number, step = 1) => {
  const c = sc.track.center;
  ctx.beginPath();
  for (let i = a; i <= b; i += step) {
    const p = c[i] as Pt;
    const nn = sc.normals[i] as Pt;
    if (i === a) ctx.moveTo(p.x + nn.x * off, p.y + nn.y * off);
    else ctx.lineTo(p.x + nn.x * off, p.y + nn.y * off);
  }
  const p = c[b] as Pt;
  const nn = sc.normals[b] as Pt;
  ctx.lineTo(p.x + nn.x * off, p.y + nn.y * off);
};

/** Visible index ranges of the centre line, so the chase camera only draws what is on screen. */
const visibleRanges = (pts: Pt[], v: View, pad: number): [number, number][] => {
  const out: [number, number][] = [];
  let start = -1;
  for (let i = 0; i < pts.length; i += 2) {
    const vis = inView(pts[i] as Pt, v, pad);
    if (vis && start < 0) start = Math.max(0, i - 2);
    if (!vis && start >= 0) {
      out.push([start, Math.min(pts.length - 1, i + 2)]);
      start = -1;
    }
  }
  if (start >= 0) out.push([start, pts.length - 1]);
  return out;
};

const standXf = (ctx: CanvasRenderingContext2D, s: Stand) => {
  ctx.transform(s.ux, s.uy, s.vx, s.vy, s.o.x, s.o.y);
};

/** detail 'lite' is the chase view for the slowest phones: the same look minus decorative passes. */
const PLAN_EYE: Eye = { x: WORLD.w / 2, y: WORLD.h / 2, k: 1 / 520 };

/** Scale factor of a roof at height h seen from eye. */
const roofScale = (h: number, eye: Eye) => 1 / (1 - Math.min(0.6, h * eye.k));

export const drawWorld = (ctx: CanvasRenderingContext2D, sc: Scenery, v: View, detail: 'plan' | 'chase' | 'lite', eye: Eye = PLAN_EYE) => {
  const lite = detail === 'lite';
  const t = sc.track;
  const c = t.center;
  const w = t.width;
  const half = w / 2;
  const chase = detail !== 'plan';
  if (!chase) {
    ctx.fillStyle = C.ground;
    ctx.fillRect(v.x0 - 50, v.y0 - 50, v.x1 - v.x0 + 100, v.y1 - v.y0 + 100);
  }

  // City blocks in fake 3D: the walls that face the camera (with rows of lit
  // windows), then the roof, scaled about the eye so tall blocks lean outward.
  const vis: Building[] = [];
  for (const b of sc.buildings) if (boxInView(b.box, v, 6 + b.height * 0.5)) vis.push(b);
  // Far from the eye first, so nearer blocks paint over them
  const d2 = (b: Building) => {
    const cx = b.o.x + (b.ux * b.w + b.vx * b.h) / 2 - eye.x;
    const cy = b.o.y + (b.uy * b.w + b.vy * b.h) / 2 - eye.y;
    return cx * cx + cy * cy;
  };
  vis.sort((a, b) => d2(b) - d2(a));
  const LX = -0.6;
  const LY = -0.8;
  for (const b of vis) {
    const sR = roofScale(b.height, eye);
    const corners: Pt[] = [
      b.o,
      { x: b.o.x + b.ux * b.w, y: b.o.y + b.uy * b.w },
      { x: b.o.x + b.ux * b.w + b.vx * b.h, y: b.o.y + b.uy * b.w + b.vy * b.h },
      { x: b.o.x + b.vx * b.h, y: b.o.y + b.vy * b.h },
    ];
    const roofPt = (p: Pt) => ({ x: eye.x + (p.x - eye.x) * sR, y: eye.y + (p.y - eye.y) * sR });
    const roof = corners.map(roofPt);
    const mx = (corners[0]!.x + corners[2]!.x) / 2;
    const my = (corners[0]!.y + corners[2]!.y) / 2;
    // Slowest phones: flat roofs only (the walls are the costly part)
    for (let e = 0; e < (lite ? 0 : 4); e++) {
      const a = corners[e] as Pt;
      const c2 = corners[(e + 1) % 4] as Pt;
      const wx = (a.x + c2.x) / 2;
      const wy = (a.y + c2.y) / 2;
      // Outward normal of this wall
      let nx = -(c2.y - a.y);
      let ny = c2.x - a.x;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      if (nx * (wx - mx) + ny * (wy - my) < 0) {
        nx = -nx;
        ny = -ny;
      }
      // Only walls facing the eye are visible
      if (nx * (eye.x - wx) + ny * (eye.y - wy) <= 0) continue;
      const ra = roof[e] as Pt;
      const rc = roof[(e + 1) % 4] as Pt;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(rc.x, rc.y);
      ctx.lineTo(ra.x, ra.y);
      ctx.closePath();
      const lit = 0.5 + 0.5 * (nx * LX + ny * LY);
      ctx.fillStyle = `rgb(${Math.round(14 + 22 * lit)},${Math.round(17 + 24 * lit)},${Math.round(36 + 40 * lit)})`;
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 0.45;
      ctx.stroke();
      // Rows of lit windows, broken by dark ones
      {
        const along = Math.hypot(c2.x - a.x, c2.y - a.y);
        // Skip windows on walls too foreshortened to read
        const deep = Math.hypot(ra.x - a.x, ra.y - a.y);
        if (along > 3 && deep > 1.4) {
          ctx.strokeStyle = b.win;
          ctx.lineWidth = Math.max(0.35, Math.min(0.9, (sR - 1) * 9));
          ctx.setLineDash([0.8, 1.3, 0.8, 2.6]);
          ctx.beginPath();
          const rows = b.height > 24 ? [0.22, 0.42, 0.62, 0.82] : [0.3, 0.62];
          for (const t of rows) {
            const p0 = { x: a.x + (ra.x - a.x) * t, y: a.y + (ra.y - a.y) * t };
            const p1 = { x: c2.x + (rc.x - c2.x) * t, y: c2.y + (rc.y - c2.y) * t };
            ctx.moveTo(p0.x + (p1.x - p0.x) * 0.08, p0.y + (p1.y - p0.y) * 0.08);
            ctx.lineTo(p0.x + (p1.x - p0.x) * 0.92, p0.y + (p1.y - p0.y) * 0.92);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }
    // Roof: the footprint scaled about the eye
    ctx.save();
    ctx.translate(eye.x, eye.y);
    ctx.scale(sR, sR);
    ctx.translate(-eye.x, -eye.y);
    ctx.transform(b.ux, b.uy, b.vx, b.vy, b.o.x, b.o.y);
    ctx.fillStyle = C.roofs[b.tone] as string;
    ctx.fillRect(0, 0, b.w, b.h);
    if (!lite) {
      ctx.fillStyle = C.roofLit;
      ctx.fillRect(0, 0, b.w, 1);
      ctx.fillStyle = C.roofShade;
      ctx.fillRect(0, b.h - 1.4, b.w, 1.4);
      ctx.fillStyle = 'rgba(5,6,12,0.45)';
      for (let k = 0; k < b.units.length; k += 4) ctx.fillRect(b.units[k] as number, b.units[k + 1] as number, b.units[k + 2] as number, b.units[k + 3] as number);
    }
    if (b.pad) {
      const cx = b.w / 2;
      const cy = b.h / 2;
      ctx.strokeStyle = 'rgba(240,244,250,0.5)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(b.w, b.h) * 0.3, 0, Math.PI * 2);
      ctx.moveTo(cx - 1.6, cy - 2);
      ctx.lineTo(cx - 1.6, cy + 2);
      ctx.moveTo(cx + 1.6, cy - 2);
      ctx.lineTo(cx + 1.6, cy + 2);
      ctx.moveTo(cx - 1.6, cy);
      ctx.lineTo(cx + 1.6, cy);
      ctx.stroke();
    }
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 0.6 / sR;
    ctx.strokeRect(0, 0, b.w, b.h);
    ctx.restore();
  }

  // Boulevard trees
  for (const tr of sc.trees) {
    if (!inView(tr, v, 8)) continue;
    polyPath(ctx, tr.body);
    ctx.fillStyle = C.tree;
    ctx.fill();
    if (lite) continue;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 0.45;
    ctx.stroke();
    polyPath(ctx, tr.hi);
    ctx.fillStyle = C.treeLit;
    ctx.fill();
  }

  // Grandstands and pits (pre-painted sprites)
  for (const s of sc.stands) {
    if (!boxInView(s.box, v, 4)) continue;
    const spr = standSprite(s);
    ctx.save();
    standXf(ctx, s);
    if (spr) ctx.drawImage(spr, 0, 0, s.len, s.depth);
    else {
      ctx.fillStyle = '#252a44';
      ctx.fillRect(0, 0, s.len, s.depth);
    }
    ctx.restore();
  }

  const pad = w + 40;
  const ranges = visibleRanges(c, v, pad);
  const near = (from: number, to: number) => ranges.some(([a, b]) => a <= to && b >= from);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Road: ink outline, two-tone cel asphalt
  for (const [a, b] of ranges) {
    strokeRange(ctx, c, a, b, 2);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = w + 9.5;
    ctx.stroke();
    ctx.strokeStyle = '#1a1e2e';
    ctx.lineWidth = w + 6.4;
    ctx.stroke();
    ctx.strokeStyle = sc.wet ? C.asphaltWet : C.asphalt;
    ctx.lineWidth = w;
    ctx.stroke();
    if (!lite) {
      ctx.strokeStyle = sc.wet ? C.asphaltWetCrown : C.asphaltCrown;
      ctx.lineWidth = w * 0.46;
      ctx.stroke();
    }
  }
  if (sc.wet && !lite) {
    ctx.strokeStyle = 'rgba(150,180,255,0.09)';
    ctx.lineWidth = w * 0.14;
    for (const [a, b] of ranges) {
      offsetPath(ctx, sc, a, b, -w * 0.12, 2);
      ctx.stroke();
    }
  }
  // Kerbs
  for (const k of sc.kerbs) {
    if (!near(k.from, k.to)) continue;
    const off = (half - KERB / 2 + 0.4) * k.side;
    ctx.lineCap = 'butt';
    offsetPath(ctx, sc, k.from, k.to, off, 2);
    ctx.globalAlpha = chase ? 1 : 0.6;
    if (chase) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = KERB + 0.7;
      ctx.stroke();
    }
    ctx.lineWidth = chase ? KERB : KERB * 0.7;
    ctx.strokeStyle = C.kerbB;
    ctx.stroke();
    ctx.strokeStyle = C.kerbA;
    ctx.setLineDash([2.2, 2.2]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
  }
  // White edge lines, and concrete walls lining the whole street circuit
  for (const [a, b] of ranges) {
    ctx.strokeStyle = C.edge;
    ctx.lineWidth = chase ? 0.75 : 1.1;
    for (const s of [1, -1]) {
      offsetPath(ctx, sc, a, b, (half - 1.5) * s, 2);
      ctx.stroke();
    }
    ctx.strokeStyle = C.wall;
    ctx.lineWidth = chase ? 1.1 : 1.3;
    for (const s of [1, -1]) {
      offsetPath(ctx, sc, a, b, (half + 3.6) * s, 2);
      ctx.stroke();
    }
  }
  // Tyre walls: stacked tyres with red and white bands
  if (!lite || !chase) {
    for (let k = 0; k < sc.tyres.length; k += 2) {
      const x = sc.tyres[k] as number;
      const y = sc.tyres[k + 1] as number;
      if (x < v.x0 - 3 || x > v.x1 + 3 || y < v.y0 - 3 || y > v.y1 + 3) continue;
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.arc(x, y, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = (k / 2) % 2 === 0 ? '#e0402f' : '#e9eef4';
      ctx.beginPath();
      ctx.arc(x, y, 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16181f';
      ctx.beginPath();
      ctx.arc(x, y, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Floodlight tower bases and arms
  for (const tw of sc.towers) {
    if (!inView(tw.base, v, 12)) continue;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(tw.base.x, tw.base.y);
    ctx.lineTo(tw.head.x, tw.head.y);
    ctx.stroke();
    ctx.strokeStyle = '#6b7392';
    ctx.lineWidth = 0.55;
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.fillRect(tw.base.x - 1.3, tw.base.y - 1.3, 2.6, 2.6);
    ctx.fillStyle = '#4a5170';
    ctx.fillRect(tw.base.x - 0.8, tw.base.y - 0.8, 1.6, 1.6);
  }
  // Start line
  const s0 = c[0] as Pt;
  const n0 = sc.normals[0] as Pt;
  const s5 = c[Math.min(c.length - 1, 8)] as Pt;
  if (inView(s0, v, 40)) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(s5.x + n0.x * (half - 2), s5.y + n0.y * (half - 2));
    ctx.lineTo(s5.x - n0.x * (half - 2), s5.y - n0.y * (half - 2));
    ctx.stroke();
    // Grid slots
    if (chase) {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 0.4;
      const tx = n0.y;
      const ty = -n0.x;
      for (let g = 1; g <= 3; g++) {
        for (const sd of [-1, 1]) {
          const base = { x: s5.x - tx * g * 9 + n0.x * sd * half * 0.45, y: s5.y - ty * g * 9 + n0.y * sd * half * 0.45 + 0 };
          ctx.beginPath();
          ctx.moveTo(base.x + n0.x * 2.4, base.y + n0.y * 2.4);
          ctx.lineTo(base.x - n0.x * 2.4, base.y - n0.y * 2.4);
          ctx.stroke();
        }
      }
    }
  }
  // Finish: painted lettering, chequer and an overhead gantry
  const fi = c.length - 1;
  const f = c[fi] as Pt;
  const nf = sc.normals[fi] as Pt;
  if (inView(f, v, 60)) {
    const tx = -nf.y;
    const ty = nf.x;
    if (chase) {
      const li = Math.max(0, fi - 16);
      const lp = c[li] as Pt;
      ctx.save();
      ctx.translate(lp.x, lp.y);
      // Letters stand up in the direction of travel (tx, ty points back down the road).
      ctx.rotate(Math.atan2(-ty, -tx) + Math.PI / 2);
      ctx.font = `900 ${Math.min(9, w * 0.2)}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(240,244,250,0.55)';
      ctx.fillText('FINISH', 0, 0);
      ctx.restore();
    }
    const cells = 10;
    const cw = w / cells;
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < cells; k++) {
        ctx.fillStyle = (k + r) % 2 === 0 ? '#f4f4f4' : '#111';
        const ox = -half + k * cw;
        const oy = -r * cw;
        ctx.beginPath();
        ctx.moveTo(f.x + nf.x * ox + tx * oy, f.y + nf.y * ox + ty * oy);
        ctx.lineTo(f.x + nf.x * (ox + cw) + tx * oy, f.y + nf.y * (ox + cw) + ty * oy);
        ctx.lineTo(f.x + nf.x * (ox + cw) + tx * (oy - cw), f.y + nf.y * (ox + cw) + ty * (oy - cw));
        ctx.lineTo(f.x + nf.x * ox + tx * (oy - cw), f.y + nf.y * ox + ty * (oy - cw));
        ctx.fill();
      }
    }
    if (chase) {
      const g0 = { x: f.x + nf.x * (half + 3), y: f.y + nf.y * (half + 3) };
      const g1 = { x: f.x - nf.x * (half + 3), y: f.y - nf.y * (half + 3) };
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(g0.x, g0.y);
      ctx.lineTo(g1.x, g1.y);
      ctx.stroke();
      ctx.strokeStyle = '#ff4f3d';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = C.ink;
      for (const g of [g0, g1]) ctx.fillRect(g.x - 1.3, g.y - 1.3, 2.6, 2.6);
    }
  }
};

/** Floodlight pools (and anything else that lights the ground), cut out of the darkness layer. */
export const carveLights = (dk: CanvasRenderingContext2D, sc: Scenery, v: View) => {
  for (const tw of sc.towers) {
    if (!inView(tw.pool, v, 40)) continue;
    dk.fillStyle = 'rgba(0,0,0,0.5)';
    dk.beginPath();
    dk.arc(tw.pool.x, tw.pool.y, 30, 0, Math.PI * 2);
    dk.fill();
    dk.fillStyle = 'rgba(0,0,0,0.45)';
    dk.beginPath();
    dk.arc(tw.pool.x, tw.pool.y, 17, 0, Math.PI * 2);
    dk.fill();
  }
  // The grandstands are lit for the crowd
  for (const s of sc.stands) {
    if (!boxInView(s.box, v, 10)) continue;
    dk.save();
    dk.transform(s.ux, s.uy, s.vx, s.vy, s.o.x, s.o.y);
    dk.fillStyle = 'rgba(0,0,0,0.6)';
    dk.fillRect(-2, -2, s.len + 4, s.depth + 4);
    dk.restore();
  }
};

const sparkle = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
};

/**
 * Everything that glows or moves above the darkness: neon roof trims,
 * floodlight heads, scrolling LED boards along the walls, and a live crowd
 * (camera flashes, a wave that follows the car, waving flags).
 * With live false (the cached plan view) it draws only the static glow.
 */
export const drawLit = (
  ctx: CanvasRenderingContext2D,
  sc: Scenery,
  v: View,
  car: { x: number; y: number; heading: number },
  time: number,
  live: boolean,
  excite = 0,
  lite = false,
  eye: Eye = PLAN_EYE,
) => {
  // Neon roof trims
  ctx.lineWidth = 0.45;
  for (const b of sc.buildings) {
    if (!b.neon || !boxInView(b.box, v, 6 + b.height * 0.5)) continue;
    ctx.strokeStyle = b.neon;
    ctx.globalAlpha = live ? 0.75 + 0.25 * Math.sin(time * 2 + b.o.x) : 0.8;
    const sR = roofScale(b.height, eye);
    ctx.save();
    ctx.translate(eye.x, eye.y);
    ctx.scale(sR, sR);
    ctx.translate(-eye.x, -eye.y);
    ctx.transform(b.ux, b.uy, b.vx, b.vy, b.o.x, b.o.y);
    ctx.lineWidth = 0.45 / sR;
    ctx.strokeRect(1.2, 1.2, b.w - 2.4, b.h - 2.4);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // Floodlight heads: a bank of lamps on each tower
  for (const tw of sc.towers) {
    if (!inView(tw.head, v, 10)) continue;
    ctx.fillStyle = 'rgba(255,248,225,0.28)';
    ctx.beginPath();
    ctx.arc(tw.head.x, tw.head.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbe9';
    ctx.fillRect(tw.head.x - 1.3, tw.head.y - 1.3, 2.6, 2.6);
    ctx.fillStyle = C.ink;
    ctx.fillRect(tw.head.x - 0.08, tw.head.y - 1.3, 0.16, 2.6);
    ctx.fillRect(tw.head.x - 1.3, tw.head.y - 0.08, 2.6, 0.16);
  }
  const ledSpr = live ? led() : null;
  for (const s of sc.stands) {
    if (!boxInView(s.box, v, 6)) continue;
    // LED boards on the wall in front of every grandstand
    if (s.kind === 'stand' && !s.small && ledSpr) {
      ctx.save();
      // Board sits on the wall line, 2 units nearer the road than the stand
      ctx.transform(s.ux, s.uy, s.vx, s.vy, s.o.x - s.vx * 2.4, s.o.y - s.vy * 2.4);
      if (s.flip) {
        ctx.translate(s.len, 0);
        ctx.scale(-1, 1);
      }
      const H = 1.1;
      const pxPerUnit = LED_H / H;
      const scroll = (time * 70) % ledSpr.width;
      for (let x = 0; x < s.len; ) {
        const sx = (scroll + x * pxPerUnit) % ledSpr.width;
        const avail = (ledSpr.width - sx) / pxPerUnit;
        const seg = Math.min(s.len - x, avail, 30);
        ctx.drawImage(ledSpr, sx, 0, seg * pxPerUnit, LED_H, x, -H / 2, seg, H);
        x += seg;
      }
      ctx.restore();
    }
    if (!live || s.kind !== 'stand' || lite) continue;
    // Local car position relative to this stand
    const dx = car.x - s.o.x;
    const dy = car.y - s.o.y;
    const along = dx * s.ux + dy * s.uy;
    const across = dx * s.vx + dy * s.vy;
    const close = across > -60 && across < 30 && along > -40 && along < s.len + 40;
    ctx.save();
    ctx.transform(s.ux, s.uy, s.vx, s.vy, s.o.x, s.o.y);
    const rows = s.roof ? s.depth * 0.58 : s.depth;
    // The wave: the crowd jumps up as the car goes by
    if (close && along > 0 && along < s.len) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,240,210,0.16)';
      ctx.fillRect(Math.max(0, along - 4), 0.6, 8, rows - 0.6);
      ctx.globalCompositeOperation = 'source-over';
    }
    // Camera flashes
    const flashes = Math.round((s.small ? 1 : 2) + (close ? (s.small ? 3 : 6) : 0) + excite * (s.small ? 5 : 14));
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    for (let k = 0; k < flashes; k++) {
      const fx = Math.random() * s.len;
      const fy = 1 + Math.random() * (rows - 1.5);
      sparkle(ctx, fx, fy, 0.6 + Math.random() * 0.9);
    }
    ctx.stroke();
    // Flags along the back of the stand
    for (let x = 5; x < s.len - 2; x += s.small ? 14 : 9) {
      const wave = Math.sin(time * 7 + x * 0.7);
      const fy = s.roof ? rows - 0.3 : s.depth - 0.6;
      ctx.fillStyle = (C.shirts[Math.floor(x) % C.shirts.length] as string) || '#ffb547';
      ctx.beginPath();
      ctx.moveTo(x, fy);
      ctx.lineTo(x + 1.6 + wave * 0.4, fy - 1.0 - wave * 0.3);
      ctx.lineTo(x + 3.0 + wave * 0.6, fy - 0.4 + wave * 0.4);
      ctx.lineTo(x + 1.4, fy + 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 0.15;
      ctx.stroke();
    }
    ctx.restore();
  }
};

export const drawCornerLabels = (ctx: CanvasRenderingContext2D, sc: Scenery, scale: number) => {
  ctx.font = `600 ${Math.max(8, 10 / scale)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const cr of sc.corners) {
    ctx.fillStyle = 'rgba(200,215,240,0.6)';
    ctx.fillText(cr.label, cr.at.x, cr.at.y);
  }
};
