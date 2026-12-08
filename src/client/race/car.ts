// Detailed top-down car models, pre-rendered once per car into sprites, with
// live wheels, lights and body motion drawn every frame. World units:
// 1 unit = 0.5 m. Cars point along +x; +y is the car's right-hand side.
import type { CarId } from '../../shared/apex';
import { liveryById } from '../../shared/garage';

type Spec = {
  len: number;
  wid: number;
  wheelbase: number;
  track: number; // distance between left and right wheel centres
  tyreLen: number;
  tyreWid: number;
  body: string;
  bodyDark: string;
  accent: string;
  exhaust: { x: number; y: number }[];
};

export const SPECS: Record<CarId, Spec> = {
  kart: {
    len: 3.9,
    wid: 2.9,
    wheelbase: 2.3,
    track: 2.75,
    tyreLen: 0.75,
    tyreWid: 0.62,
    body: '#f2b53a',
    bodyDark: '#a8721a',
    accent: '#16181c',
    exhaust: [{ x: -1.75, y: 0.75 }],
  },
  gt: {
    len: 9.2,
    wid: 4.0,
    wheelbase: 5.4,
    track: 3.95,
    tyreLen: 1.5,
    tyreWid: 0.72,
    body: '#e9eef4',
    bodyDark: '#8b97a6',
    accent: '#1d6fe0',
    exhaust: [
      { x: -4.6, y: -0.7 },
      { x: -4.6, y: 0.7 },
    ],
  },
  proto: {
    len: 9.8,
    wid: 4.0,
    wheelbase: 6.0,
    track: 3.95,
    tyreLen: 1.55,
    tyreWid: 0.78,
    body: '#ff4f3d',
    bodyDark: '#8f1d12',
    accent: '#111316',
    exhaust: [{ x: -4.75, y: 0 }],
  },
};

const PX = 18; // sprite resolution, pixels per unit
const PAD = 1.6; // units of padding around the car in the sprite

const sprites = new Map<string, HTMLCanvasElement>();

const rr = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.lineTo(x + w - q, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + q);
  ctx.lineTo(x + w, y + h - q);
  ctx.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
  ctx.lineTo(x + q, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - q);
  ctx.lineTo(x, y + q);
  ctx.quadraticCurveTo(x, y, x + q, y);
  ctx.closePath();
};

/** Cel shading across the car's width: hard-edged shadow bands, no gradients. */
const sideShade = (ctx: CanvasRenderingContext2D, wid: number, base: string, dark: string) => {
  const g = ctx.createLinearGradient(0, -wid / 2, 0, wid / 2);
  g.addColorStop(0, dark);
  g.addColorStop(0.17, dark);
  g.addColorStop(0.17, base);
  g.addColorStop(0.83, base);
  g.addColorStop(0.83, dark);
  g.addColorStop(1, dark);
  return g;
};

/** A crisp specular stripe along the roof line (anime highlight). */
const spine = (ctx: CanvasRenderingContext2D, x0: number, x1: number, w: number, a = 0.45) => {
  ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`;
  ctx.fillRect(x0, -w * 0.62, x1 - x0, w * 0.2);
};

const INK = '#05060c';

/** Wrap a sprite in a solid ink outline by stamping its silhouette around itself. */
const outline = (src: HTMLCanvasElement, px: number): HTMLCanvasElement => {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const o = out.getContext('2d');
  if (!o) return src;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    o.drawImage(src, Math.cos(a) * px, Math.sin(a) * px);
  }
  o.globalCompositeOperation = 'source-in';
  o.fillStyle = INK;
  o.fillRect(0, 0, out.width, out.height);
  o.globalCompositeOperation = 'source-over';
  o.drawImage(src, 0, 0);
  return out;
};

const drawGT = (ctx: CanvasRenderingContext2D, s: Spec, body = s.body, dark = s.bodyDark, accent = s.accent) => {
  const L = s.len;
  const W = s.wid;
  // Body outline: tapered nose, wide rear haunches.
  ctx.beginPath();
  ctx.moveTo(L / 2 - 0.2, -W * 0.36);
  ctx.quadraticCurveTo(L / 2 + 0.15, 0, L / 2 - 0.2, W * 0.36);
  ctx.quadraticCurveTo(L * 0.36, W * 0.47, L * 0.18, W * 0.46);
  ctx.quadraticCurveTo(-L * 0.08, W * 0.44, -L * 0.22, W * 0.5);
  ctx.quadraticCurveTo(-L * 0.44, W * 0.5, -L / 2 + 0.05, W * 0.4);
  ctx.lineTo(-L / 2 + 0.05, -W * 0.4);
  ctx.quadraticCurveTo(-L * 0.44, -W * 0.5, -L * 0.22, -W * 0.5);
  ctx.quadraticCurveTo(-L * 0.08, -W * 0.44, L * 0.18, -W * 0.46);
  ctx.quadraticCurveTo(L * 0.36, -W * 0.47, L / 2 - 0.2, -W * 0.36);
  ctx.closePath();
  ctx.fillStyle = sideShade(ctx, W, body, dark);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.16;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  // Livery: twin racing stripes.
  ctx.fillStyle = accent;
  ctx.fillRect(-L / 2, -0.55, L, 0.34);
  ctx.fillRect(-L / 2, 0.21, L, 0.34);
  spine(ctx, -L / 2, L / 2, W * 0.42, 0.35);
  ctx.restore();
  // Bonnet vents
  ctx.fillStyle = 'rgba(10,12,16,0.75)';
  for (const y of [-1, 1]) rr(ctx, L * 0.2, y * 0.95 - 0.18, 0.9, 0.36, 0.15);
  ctx.fill();
  // Glasshouse
  const glass = ctx.createLinearGradient(L * 0.12, 0, -L * 0.2, 0);
  glass.addColorStop(0, '#2b3a4d');
  glass.addColorStop(0.45, '#0e141c');
  glass.addColorStop(1, '#1a2533');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(L * 0.13, -W * 0.33);
  ctx.quadraticCurveTo(L * 0.17, 0, L * 0.13, W * 0.33);
  ctx.lineTo(-L * 0.17, W * 0.3);
  ctx.quadraticCurveTo(-L * 0.21, 0, -L * 0.17, -W * 0.3);
  ctx.closePath();
  ctx.fill();
  // Roof panel + number roundel
  ctx.fillStyle = sideShade(ctx, W * 0.56, body, dark);
  rr(ctx, -L * 0.1, -W * 0.26, L * 0.17, W * 0.52, 0.5);
  ctx.fill();
  ctx.fillStyle = '#f7f7f7';
  ctx.beginPath();
  ctx.arc(-L * 0.015, 0, 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = '700 0.72px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(-L * 0.015, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('7', 0, 0.04);
  ctx.restore();
  // Windscreen glare
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  ctx.moveTo(L * 0.1, -W * 0.24);
  ctx.lineTo(L * 0.05, W * 0.05);
  ctx.stroke();
  // Mirrors
  ctx.fillStyle = dark;
  for (const y of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(L * 0.1, y * W * 0.52, 0.32, 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rear wing with end plates
  ctx.fillStyle = '#16191e';
  rr(ctx, -L / 2 - 0.25, -W * 0.48, 0.8, W * 0.96, 0.15);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(-L / 2 - 0.3, -W * 0.5, 0.95, 0.18);
  ctx.fillRect(-L / 2 - 0.3, W * 0.5 - 0.18, 0.95, 0.18);
  // Headlight housings (lit parts are drawn live)
  ctx.fillStyle = '#c9d3de';
  for (const y of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L / 2 - 0.45, y * W * 0.2);
    ctx.lineTo(L / 2 - 0.15, y * W * 0.33);
    ctx.lineTo(L / 2 - 0.85, y * W * 0.4);
    ctx.closePath();
    ctx.fill();
  }
};

const drawProto = (ctx: CanvasRenderingContext2D, s: Spec, body = s.body, dark = s.bodyDark, accent = s.accent) => {
  const L = s.len;
  const W = s.wid;
  // Front splitter
  ctx.fillStyle = '#121417';
  rr(ctx, L / 2 - 0.8, -W * 0.48, 1.0, W * 0.96, 0.3);
  ctx.fill();
  // Main tub with wheel pods
  ctx.beginPath();
  ctx.moveTo(L / 2 - 0.1, -W * 0.18);
  ctx.quadraticCurveTo(L / 2 + 0.3, 0, L / 2 - 0.1, W * 0.18);
  ctx.quadraticCurveTo(L * 0.4, W * 0.48, L * 0.22, W * 0.5);
  ctx.quadraticCurveTo(L * 0.06, W * 0.52, -L * 0.05, W * 0.36);
  ctx.quadraticCurveTo(-L * 0.18, W * 0.3, -L * 0.26, W * 0.5);
  ctx.quadraticCurveTo(-L * 0.42, W * 0.52, -L / 2 + 0.2, W * 0.34);
  ctx.lineTo(-L / 2 + 0.2, -W * 0.34);
  ctx.quadraticCurveTo(-L * 0.42, -W * 0.52, -L * 0.26, -W * 0.5);
  ctx.quadraticCurveTo(-L * 0.18, -W * 0.3, -L * 0.05, -W * 0.36);
  ctx.quadraticCurveTo(L * 0.06, -W * 0.52, L * 0.22, -W * 0.5);
  ctx.quadraticCurveTo(L * 0.4, -W * 0.48, L / 2 - 0.1, -W * 0.18);
  ctx.closePath();
  ctx.fillStyle = sideShade(ctx, W, body, dark);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.16;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(L / 2, -0.3);
  ctx.lineTo(-L / 2, -1.2);
  ctx.lineTo(-L / 2, 1.2);
  ctx.lineTo(L / 2, 0.3);
  ctx.closePath();
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  spine(ctx, -L / 2, L / 2, W * 0.3, 0.4);
  ctx.restore();
  // Canopy bubble (offset like a real LMP)
  const g = ctx.createRadialGradient(L * 0.06, -0.35, 0.2, L * 0.02, -0.2, 1.6);
  g.addColorStop(0, '#3c5068');
  g.addColorStop(0.5, '#0f151d');
  g.addColorStop(1, '#070a0e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(L * 0.02, -0.15, 1.55, 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.ellipse(L * 0.06, -0.3, 0.9, 0.45, 0, Math.PI * 1.05, Math.PI * 1.6);
  ctx.stroke();
  // Shark fin
  ctx.fillStyle = dark;
  ctx.fillRect(-L * 0.42, -0.09, L * 0.36, 0.18);
  // Big rear wing
  ctx.fillStyle = '#0f1114';
  rr(ctx, -L / 2 - 0.6, -W * 0.52, 1.1, W * 1.04, 0.2);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.fillRect(-L / 2 - 0.65, -W * 0.54, 1.2, 0.2);
  ctx.fillRect(-L / 2 - 0.65, W * 0.54 - 0.2, 1.2, 0.2);
  // Number panel on the side pod
  ctx.fillStyle = '#f5f5f5';
  rr(ctx, -L * 0.36, W * 0.12, 1.1, 0.7, 0.15);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = '800 0.6px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('24', -L * 0.36 + 0.55, W * 0.12 + 0.37);
};

const drawKart = (ctx: CanvasRenderingContext2D, s: Spec, body = s.body, dark = s.bodyDark, accent = s.accent) => {
  const L = s.len;
  const W = s.wid;
  // Chassis tubes
  ctx.strokeStyle = '#30343b';
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.moveTo(L * 0.38, -W * 0.18);
  ctx.lineTo(-L * 0.4, -W * 0.22);
  ctx.moveTo(L * 0.38, W * 0.18);
  ctx.lineTo(-L * 0.4, W * 0.22);
  ctx.moveTo(L * 0.3, -W * 0.4);
  ctx.lineTo(L * 0.3, W * 0.4);
  ctx.moveTo(-L * 0.3, -W * 0.42);
  ctx.lineTo(-L * 0.3, W * 0.42);
  ctx.stroke();
  // Nose cone
  ctx.fillStyle = sideShade(ctx, W * 0.6, body, dark);
  ctx.beginPath();
  ctx.moveTo(L / 2, -W * 0.28);
  ctx.quadraticCurveTo(L / 2 + 0.15, 0, L / 2, W * 0.28);
  ctx.lineTo(L * 0.28, W * 0.2);
  ctx.lineTo(L * 0.28, -W * 0.2);
  ctx.closePath();
  ctx.fill();
  // Side pods
  for (const y of [-1, 1]) {
    ctx.fillStyle = sideShade(ctx, 0.6, body, dark);
    rr(ctx, -L * 0.22, y * W * 0.3 - 0.28, L * 0.42, 0.56, 0.25);
    ctx.fill();
  }
  // Seat + driver
  ctx.fillStyle = '#16181c';
  rr(ctx, -L * 0.28, -0.5, 1.1, 1.0, 0.35);
  ctx.fill();
  const hg = ctx.createRadialGradient(-L * 0.12 + 0.12, -0.12, 0.05, -L * 0.12, 0, 0.5);
  hg.addColorStop(0, '#ffffff');
  hg.addColorStop(0.4, accent === '#16181c' ? '#e34234' : accent);
  hg.addColorStop(1, '#7a1510');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(-L * 0.12, 0, 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(15,20,30,0.85)';
  ctx.beginPath();
  ctx.arc(-L * 0.12, 0, 0.46, -0.9, 0.9);
  ctx.lineTo(-L * 0.12 + 0.15, 0);
  ctx.closePath();
  ctx.fill();
  // Steering wheel
  ctx.strokeStyle = '#0d0e10';
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.arc(L * 0.08, 0, 0.32, -1.2, 1.2);
  ctx.stroke();
  // Rear bumper
  ctx.fillStyle = '#25282e';
  rr(ctx, -L / 2 - 0.1, -W * 0.38, 0.28, W * 0.76, 0.1);
  ctx.fill();
};

/** Body sprite (no wheels, no live lights). Cached per car and tint. */
const spriteFor = (id: CarId, tint?: string, livery?: string): HTMLCanvasElement => {
  const paint = tint ? undefined : liveryById(livery).paint;
  const key = `${id}:${tint ?? ''}:${paint ? livery : ''}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const s = SPECS[id];
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((s.len + PAD * 2) * PX);
  cv.height = Math.ceil((s.wid + PAD * 2) * PX);
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.setTransform(PX, 0, 0, PX, cv.width / 2, cv.height / 2);
    const body = tint ?? paint?.body ?? s.body;
    const dark = tint ? 'rgba(0,0,0,0.5)' : (paint?.dark ?? s.bodyDark);
    const accent = paint?.accent ?? s.accent;
    if (id === 'gt') drawGT(ctx, s, body, dark, accent);
    else if (id === 'proto') drawProto(ctx, s, body, dark, accent);
    else drawKart(ctx, s, body, dark, accent);
  }
  const done = tint ? cv : outline(cv, PX * 0.17);
  sprites.set(key, done);
  return done;
};

const shadowFor = (id: CarId): HTMLCanvasElement => {
  const key = `${id}:shadow`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const s = SPECS[id];
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((s.len + PAD * 2) * PX);
  cv.height = Math.ceil((s.wid + PAD * 2) * PX);
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.setTransform(PX, 0, 0, PX, cv.width / 2, cv.height / 2);
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = PX * 1.1;
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    rr(ctx, -s.len / 2 + 0.3, -s.wid / 2 + 0.2, s.len - 0.6, s.wid - 0.4, 1.2);
    ctx.fill();
  }
  sprites.set(key, cv);
  return cv;
};

export type CarState = {
  x: number;
  y: number;
  heading: number;
  /** Body yaw relative to direction of travel (rad): drift / rotation. */
  slip: number;
  /** Body offset from weight transfer, in units: forward (pitch) and sideways (roll). */
  pitch: number;
  roll: number;
  /** Front wheel steering angle (rad). */
  steer: number;
  /** Wheel rotation phase (units travelled). */
  spin: number;
  speed: number; // m/s, for tread blur
  brake: number; // 0..1
  /** Brake disc heat 0..1 (glows orange). */
  heat: number;
  /** Small vertical jolt for kerbs (scales the body slightly). */
  bump: number;
  ghost?: boolean;
  tint?: string;
  /** Cosmetic livery id (player car only). */
  livery?: string;
};

const drawTyre = (ctx: CanvasRenderingContext2D, s: Spec, st: CarState, front: boolean) => {
  const l = s.tyreLen;
  const w = s.tyreWid;
  ctx.fillStyle = '#0b0c0e';
  rr(ctx, -l / 2, -w / 2, l, w, 0.18);
  ctx.fill();
  ctx.strokeStyle = '#4a4e57';
  ctx.lineWidth = 0.07;
  ctx.stroke();
  // Tread blocks scroll with wheel rotation; blur into a sheen at speed.
  const blur = Math.min(1, st.speed / 22);
  ctx.save();
  rr(ctx, -l / 2, -w / 2, l, w, 0.18);
  ctx.clip();
  ctx.globalAlpha = 0.55 * (1 - blur);
  ctx.fillStyle = '#2a2d33';
  const gap = 0.28;
  const phase = (st.spin % gap) - gap;
  for (let x = -l / 2 + phase; x < l / 2; x += gap) ctx.fillRect(x, -w / 2, 0.1, w);
  ctx.globalAlpha = 0.25 * blur;
  ctx.fillStyle = '#5c6068';
  ctx.fillRect(-l / 2, -w * 0.15, l, w * 0.3);
  ctx.restore();
  // Rim face
  ctx.fillStyle = '#5d636d';
  ctx.fillRect(-l * 0.28, w * (st.ghost ? 0 : 0.08) - w * 0.12, l * 0.56, w * 0.16);
  // Hot brake disc glow peeking past the rim
  if (front && st.heat > 0.15 && !st.ghost) {
    ctx.fillStyle = `rgba(255,${Math.round(120 + 80 * (1 - st.heat))},40,${0.65 * st.heat})`;
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
};

export const carLength = (id: CarId): number => SPECS[id].len;

export const drawHeadlights = (ctx: CanvasRenderingContext2D, id: CarId, st: { x: number; y: number; heading: number; slip: number }, reach: number) => {
  const s = SPECS[id];
  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(st.heading + st.slip * 0.7);
  const x0 = s.len / 2;
  const g = ctx.createRadialGradient(x0, 0, 1, x0 + reach * 0.55, 0, reach);
  g.addColorStop(0, 'rgba(255,244,214,0.4)');
  g.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x0, -s.wid * 0.35);
  ctx.lineTo(x0 + reach, -reach * 0.42);
  ctx.lineTo(x0 + reach, reach * 0.42);
  ctx.lineTo(x0, s.wid * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
};

export const exhaustPoints = (id: CarId, st: { x: number; y: number; heading: number; slip: number }) => {
  const s = SPECS[id];
  const a = st.heading + st.slip;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  return s.exhaust.map((e) => ({ x: st.x + e.x * c - e.y * sn, y: st.y + e.x * sn + e.y * c }));
};

/** Wheel contact points in world space (for tyre marks and smoke). */
export const wheelPoints = (id: CarId, st: { x: number; y: number; heading: number; slip: number }) => {
  const s = SPECS[id];
  const a = st.heading + st.slip;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  const out: { x: number; y: number; rear: boolean }[] = [];
  for (const fx of [s.wheelbase / 2, -s.wheelbase / 2]) {
    for (const fy of [-s.track / 2, s.track / 2]) out.push({ x: st.x + fx * c - fy * sn, y: st.y + fx * sn + fy * c, rear: fx < 0 });
  }
  return out;
};

export const drawCar = (ctx: CanvasRenderingContext2D, id: CarId, st: CarState) => {
  const s = SPECS[id];
  const spr = spriteFor(id, st.ghost ? st.tint : undefined, st.ghost ? undefined : st.livery);
  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(st.heading + st.slip);
  if (st.ghost) ctx.globalAlpha = 0.45;
  // Shadow stays planted; the body moves over it (weight transfer).
  if (!st.ghost) {
    const sh = shadowFor(id);
    ctx.drawImage(sh, -sh.width / PX / 2 + 0.2, -sh.height / PX / 2 + 0.2, sh.width / PX, sh.height / PX);
  }
  // Wheels (front ones steer)
  const hx = s.wheelbase / 2;
  const hy = s.track / 2;
  for (const [x, y, front] of [
    [hx, -hy, true],
    [hx, hy, true],
    [-hx, -hy, false],
    [-hx, hy, false],
  ] as const) {
    ctx.save();
    ctx.translate(x, y);
    if (front) ctx.rotate(st.steer);
    drawTyre(ctx, s, st, front);
    ctx.restore();
  }
  // Body, shifted by pitch/roll and slightly scaled on kerb bumps
  ctx.save();
  ctx.translate(st.pitch, st.roll);
  const sc = 1 + st.bump * 0.035;
  ctx.scale(sc, sc);
  ctx.drawImage(spr, -spr.width / PX / 2, -spr.height / PX / 2, spr.width / PX, spr.height / PX);
  if (!st.ghost) {
    // Live lights
    const L = s.len;
    const W = s.wid;
    ctx.fillStyle = '#fff8e2';
    if (id === 'kart') {
      // karts have no lights
    } else {
      for (const y of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(L / 2 - 0.45, y * W * 0.3, 0.28, 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const on = 0.4 + st.brake * 0.6;
      ctx.fillStyle = `rgba(255,${Math.round(40 + 20 * (1 - st.brake))},30,${on})`;
      ctx.fillRect(-L / 2 + (id === 'proto' ? 0.25 : 0.02), -W * 0.36, 0.22, W * 0.72);
      if (st.brake > 0.15) {
        const g = ctx.createRadialGradient(-L / 2, 0, 0.3, -L / 2, 0, 5.5);
        g.addColorStop(0, `rgba(255,40,30,${0.4 * st.brake})`);
        g.addColorStop(1, 'rgba(255,40,30,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(-L / 2, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
  ctx.restore();
};

/** A car's body sprite in a livery, for UI previews (garage cards). */
export const liverySprite = (id: CarId, livery: string): HTMLCanvasElement => spriteFor(id, undefined, livery);
