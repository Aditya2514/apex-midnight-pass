// Cosmetic bodies, set B: hypercar, rally hatch, muscle car, open-wheeler, drift coupe, pickup.
// Top-down, nose to +x, +y is the car's right. Everything is proportional to g.L / g.W.
import { INK, glass, rr, sideShade, spine } from './kit';
import type { BodyDraw, Paint } from './kit';

type Ctx = CanvasRenderingContext2D;
/** One quadratic segment on the right-hand (+y) side: control x,y then end x,y. */
type Seg = readonly [number, number, number, number];

/** A symmetric closed outline: starts on the centreline at the nose, runs down the right side, mirrors back. */
const sym = (ctx: Ctx, x0: number, segs: readonly Seg[]) => {
  ctx.beginPath();
  ctx.moveTo(x0, 0);
  const ends: [number, number][] = [[x0, 0]];
  for (const s of segs) {
    ctx.quadraticCurveTo(s[0], s[1], s[2], s[3]);
    ends.push([s[2], s[3]]);
  }
  const last = ends[ends.length - 1];
  if (last) ctx.lineTo(last[0], -last[1]);
  for (let i = segs.length - 1; i >= 0; i--) {
    const s = segs[i];
    const e = ends[i];
    if (!s || !e) continue;
    ctx.quadraticCurveTo(s[0], -s[1], e[0], -e[1]);
  }
  ctx.closePath();
};

const inked = (ctx: Ctx, fill: string | CanvasGradient, lw = 0.16) => {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
};

const disc = (ctx: Ctx, x: number, y: number, r: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const roundel = (ctx: Ctx, x: number, y: number, r: number, num: string, ring: string) => {
  disc(ctx, x, y, r, '#f7f7f4');
  ctx.strokeStyle = ring;
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.font = `800 ${r * 1.15}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, x, y + r * 0.06);
};

/** Small spiral flourish (filigree). */
const curl = (ctx: Ctx, x: number, y: number, r: number, dir: number, a0: number) => {
  ctx.beginPath();
  for (let k = 0; k <= 24; k++) {
    const t = (k / 24) * Math.PI * 1.7;
    const rad = r * (1 - (t / (Math.PI * 2)) * 0.8);
    const a = a0 + dir * t;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
};

/** Deterministic 0..1 hash. */
const hash = (n: number) => {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
};

// ---------------------------------------------------------------------------------------------
// 1. Gold Leaf Hypercar
const goldleaf: BodyDraw = (ctx, g, p) => {
  const { L, W } = g;
  const outline = () =>
    sym(ctx, L * 0.5, [
      [L * 0.5, W * 0.2, L * 0.42, W * 0.3],
      [L * 0.33, W * 0.47, L * 0.2, W * 0.46],
      [L * 0.06, W * 0.45, -L * 0.03, W * 0.4],
      [-L * 0.1, W * 0.36, -L * 0.22, W * 0.47],
      [-L * 0.34, W * 0.52, -L * 0.46, W * 0.36],
      [-L * 0.5, W * 0.3, -L * 0.5, W * 0.13],
      [-L * 0.43, W * 0.04, -L * 0.39, 0],
    ]);
  // Front splitter blade
  ctx.fillStyle = p.accent;
  rr(ctx, L * 0.4, -W * 0.33, L * 0.1, W * 0.66, W * 0.12);
  ctx.fill();
  outline();
  inked(ctx, sideShade(ctx, W, p.body, p.dark));
  ctx.save();
  ctx.clip();
  // Gold filigree: flowing side lines ending in curls, and a bonnet motif.
  ctx.strokeStyle = p.dark;
  ctx.lineWidth = Math.max(0.05, W * 0.016);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.38, s * W * 0.2);
    ctx.bezierCurveTo(L * 0.22, s * W * 0.42, L * 0.02, s * W * 0.26, -L * 0.14, s * W * 0.33);
    ctx.bezierCurveTo(-L * 0.26, s * W * 0.38, -L * 0.36, s * W * 0.42, -L * 0.42, s * W * 0.3);
    ctx.stroke();
    curl(ctx, L * 0.36, s * W * 0.16, W * 0.06, s, s > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    curl(ctx, -L * 0.41, s * W * 0.26, W * 0.05, -s, 0);
    // bonnet scrolls
    ctx.beginPath();
    ctx.moveTo(L * 0.44, 0);
    ctx.quadraticCurveTo(L * 0.38, s * W * 0.02, L * 0.33, s * W * 0.1);
    ctx.stroke();
    curl(ctx, L * 0.31, s * W * 0.08, W * 0.045, s, Math.PI);
    // haunch scroll
    ctx.beginPath();
    ctx.arc(-L * 0.28, s * W * 0.5, W * 0.14, s > 0 ? Math.PI * 1.1 : Math.PI * 0.35, s > 0 ? Math.PI * 1.65 : Math.PI * 0.9);
    ctx.stroke();
  }
  spine(ctx, -L * 0.4, L * 0.45, W * 0.4, 0.4);
  // Split-tail diffuser shadow
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.moveTo(-L * 0.5, -W * 0.1);
  ctx.lineTo(-L * 0.4, 0);
  ctx.lineTo(-L * 0.5, W * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Bonnet ducts
  ctx.fillStyle = p.accent;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(L * 0.33, s * W * 0.25, L * 0.045, W * 0.045, s * -0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  // Side intakes ahead of the rear haunches
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.0, s * W * 0.38);
    ctx.quadraticCurveTo(-L * 0.08, s * W * 0.27, -L * 0.17, s * W * 0.33);
    ctx.quadraticCurveTo(-L * 0.1, s * W * 0.4, L * 0.0, s * W * 0.38);
    ctx.closePath();
    inked(ctx, p.accent, 0.08);
  }
  // Engine-cover louvres
  ctx.strokeStyle = 'rgba(26,18,6,0.8)';
  ctx.lineWidth = Math.max(0.05, W * 0.014);
  for (let k = 0; k < 5; k++) {
    const x = -L * (0.1 + k * 0.035);
    ctx.beginPath();
    ctx.moveTo(x, -W * 0.09);
    ctx.lineTo(x, W * 0.09);
    ctx.stroke();
  }
  // Twin tail fins running into the split tail
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-L * 0.14, s * W * 0.16);
    ctx.quadraticCurveTo(-L * 0.35, s * W * 0.17, -L * 0.49, s * W * 0.25);
    ctx.lineTo(-L * 0.49, s * W * 0.17);
    ctx.quadraticCurveTo(-L * 0.35, s * W * 0.12, -L * 0.14, s * W * 0.16);
    ctx.closePath();
    inked(ctx, p.accent, 0.1);
    ctx.strokeStyle = p.body;
    ctx.lineWidth = Math.max(0.05, W * 0.012);
    ctx.beginPath();
    ctx.moveTo(-L * 0.2, s * W * 0.155);
    ctx.quadraticCurveTo(-L * 0.36, s * W * 0.16, -L * 0.47, s * W * 0.22);
    ctx.stroke();
  }
  // Bubble canopy, set forward
  const cx = L * 0.12;
  const gg = ctx.createRadialGradient(cx + L * 0.04, -W * 0.06, W * 0.02, cx, 0, W * 0.3);
  gg.addColorStop(0, '#3c5068');
  gg.addColorStop(0.55, '#0f151d');
  gg.addColorStop(1, '#070a0e');
  ctx.beginPath();
  ctx.ellipse(cx, 0, L * 0.16, W * 0.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = gg;
  ctx.fill();
  ctx.strokeStyle = p.dark;
  ctx.lineWidth = Math.max(0.1, W * 0.025);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = Math.max(0.06, W * 0.02);
  ctx.beginPath();
  ctx.ellipse(cx + L * 0.03, -W * 0.03, L * 0.09, W * 0.12, 0, Math.PI * 1.05, Math.PI * 1.55);
  ctx.stroke();
  // Headlight housings
  ctx.fillStyle = '#c9d3de';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(L * 0.43, s * W * 0.22, L * 0.03, W * 0.05, s * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
};

// ---------------------------------------------------------------------------------------------
// 2. Rally Hatch
const rally: BodyDraw = (ctx, g, p) => {
  const { L, W, hx, tl } = g;
  const r = Math.min(L, W) * 0.13;
  rr(ctx, -L * 0.48, -W * 0.47, L * 0.96, W * 0.94, r);
  inked(ctx, sideShade(ctx, W, p.body, p.dark));
  ctx.save();
  ctx.clip();
  // Red nose band and rear-quarter flashes
  ctx.fillStyle = p.accent;
  ctx.fillRect(L * 0.42, -W / 2, L * 0.08, W);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-L * 0.18, s * W * 0.5);
    ctx.lineTo(-L * 0.28, s * W * 0.5);
    ctx.lineTo(-L * 0.44, s * W * 0.34);
    ctx.lineTo(-L * 0.34, s * W * 0.34);
    ctx.closePath();
    ctx.fill();
  }
  // Mud splatter on the lower sides
  for (let i = 0; i < 60; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    const x = -L * 0.47 + L * 0.94 * hash(i);
    const d = hash(i + 100);
    const y = s * (W * 0.47 - W * 0.13 * d * d);
    const rad = W * (0.016 + 0.03 * hash(i + 200)) * (1.25 - d);
    disc(ctx, x, y, rad, '#4a3622');
  }
  ctx.restore();
  // Glasshouse and roof
  rr(ctx, -L * 0.35, -W * 0.3, L * 0.5, W * 0.6, r * 0.6);
  ctx.fillStyle = glass(ctx, L * 0.15, -L * 0.35);
  ctx.fill();
  rr(ctx, -L * 0.29, -W * 0.25, L * 0.37, W * 0.5, r * 0.5);
  inked(ctx, sideShade(ctx, W * 0.5, p.accent, 'rgba(0,0,0,0.35)'), 0.1);
  ctx.save();
  ctx.clip();
  spine(ctx, -L * 0.29, L * 0.08, W * 0.32, 0.35);
  ctx.restore();
  // Roof spoiler at the hatch edge
  ctx.fillStyle = '#1b1e23';
  rr(ctx, -L * 0.36, -W * 0.3, L * 0.05, W * 0.6, W * 0.03);
  ctx.fill();
  // Roof scoop (open mouth facing forward)
  rr(ctx, -L * 0.06, -W * 0.11, L * 0.12, W * 0.22, W * 0.05);
  inked(ctx, p.body, 0.1);
  ctx.fillStyle = '#121417';
  rr(ctx, L * 0.03, -W * 0.08, L * 0.025, W * 0.16, W * 0.03);
  ctx.fill();
  // Bonnet vents
  ctx.fillStyle = 'rgba(10,12,16,0.75)';
  for (const s of [-1, 1]) {
    rr(ctx, L * 0.2, s * W * 0.16 - W * 0.05, L * 0.09, W * 0.1, W * 0.03);
    ctx.fill();
  }
  // 4-lamp light pod (unlit)
  rr(ctx, L * 0.335, -W * 0.37, L * 0.07, W * 0.74, W * 0.05);
  inked(ctx, '#1a1c21', 0.08);
  const lr = Math.min(L * 0.032, W * 0.075);
  for (const y of [-W * 0.27, -W * 0.09, W * 0.09, W * 0.27]) {
    disc(ctx, L * 0.37, y, lr, '#c9d3de');
    ctx.strokeStyle = '#3a414b';
    ctx.lineWidth = lr * 0.3;
    ctx.beginPath();
    ctx.arc(L * 0.37, y, lr * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Door number roundels
  for (const s of [-1, 1]) roundel(ctx, -L * 0.05, s * W * 0.36, Math.min(W * 0.13, L * 0.06), '4', p.accent);
  // Mirrors
  ctx.fillStyle = p.dark;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(L * 0.14, s * W * 0.46, L * 0.025, W * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mud flaps behind the rear wheels
  const fx = Math.max(-L * 0.47, -(hx + tl * 0.6));
  const ft = Math.max(0.12, L * 0.022);
  for (const s of [-1, 1]) {
    rr(ctx, fx - ft, s > 0 ? W * 0.3 : -W * 0.5, ft, W * 0.2, ft * 0.3);
    inked(ctx, p.accent, 0.08);
  }
  // Headlight housings
  ctx.fillStyle = '#c9d3de';
  for (const s of [-1, 1]) {
    rr(ctx, L * 0.455, s * W * 0.33 - W * 0.06, L * 0.02, W * 0.12, W * 0.02);
    ctx.fill();
  }
};

// ---------------------------------------------------------------------------------------------
// 3. Muscle '69
const muscle: BodyDraw = (ctx, g, p) => {
  const { L, W, hx, tl } = g;
  sym(ctx, L * 0.5, [
    [L * 0.5, W * 0.36, L * 0.47, W * 0.39],
    [L * 0.3, W * 0.41, L * 0.08, W * 0.4],
    [-L * 0.06, W * 0.39, -L * 0.15, W * 0.47],
    [-L * 0.3, W * 0.53, -L * 0.42, W * 0.48],
    [-L * 0.5, W * 0.46, -L * 0.5, W * 0.3],
    [-L * 0.5, W * 0.1, -L * 0.5, 0],
  ]);
  inked(ctx, sideShade(ctx, W, p.body, p.dark));
  ctx.save();
  ctx.clip();
  // Twin wide stripes nose to tail
  ctx.fillStyle = p.accent;
  ctx.fillRect(-L / 2, -W * 0.19, L, W * 0.13);
  ctx.fillRect(-L / 2, W * 0.06, L, W * 0.13);
  // Haunch crest lines
  ctx.strokeStyle = p.dark;
  ctx.lineWidth = Math.max(0.08, W * 0.025);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(-hx, s * W * 0.5, tl * 0.75, W * 0.16, 0, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2 : Math.PI);
    ctx.stroke();
  }
  spine(ctx, -L * 0.48, L * 0.48, W * 0.42, 0.3);
  ctx.restore();
  // Glasshouse set well back: long hood, short deck
  ctx.beginPath();
  ctx.moveTo(-L * 0.01, -W * 0.33);
  ctx.quadraticCurveTo(L * 0.02, 0, -L * 0.01, W * 0.33);
  ctx.lineTo(-L * 0.3, W * 0.3);
  ctx.quadraticCurveTo(-L * 0.32, 0, -L * 0.3, -W * 0.3);
  ctx.closePath();
  ctx.fillStyle = glass(ctx, 0, -L * 0.3);
  ctx.fill();
  rr(ctx, -L * 0.25, -W * 0.28, L * 0.17, W * 0.56, W * 0.08);
  inked(ctx, sideShade(ctx, W * 0.56, p.body, p.dark), 0.1);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = p.accent;
  ctx.fillRect(-L / 2, -W * 0.19, L, W * 0.13);
  ctx.fillRect(-L / 2, W * 0.06, L, W * 0.13);
  ctx.restore();
  // Raised bonnet scoop
  rr(ctx, L * 0.1, -W * 0.11, L * 0.17, W * 0.22, W * 0.06);
  inked(ctx, '#1c1d22', 0.1);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(ctx, L * 0.11, -W * 0.09, L * 0.13, W * 0.04, W * 0.02);
  ctx.fill();
  ctx.fillStyle = '#07080b';
  rr(ctx, L * 0.25, -W * 0.08, L * 0.015, W * 0.16, W * 0.02);
  ctx.fill();
  // Ducktail lip
  ctx.beginPath();
  ctx.moveTo(-L * 0.43, -W * 0.42);
  ctx.quadraticCurveTo(-L * 0.47, 0, -L * 0.43, W * 0.42);
  ctx.lineTo(-L * 0.49, W * 0.4);
  ctx.quadraticCurveTo(-L * 0.51, 0, -L * 0.49, -W * 0.4);
  ctx.closePath();
  inked(ctx, p.dark, 0.08);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = Math.max(0.05, W * 0.012);
  ctx.beginPath();
  ctx.moveTo(-L * 0.435, -W * 0.36);
  ctx.quadraticCurveTo(-L * 0.47, 0, -L * 0.435, W * 0.36);
  ctx.stroke();
  // Chrome bumpers, grille, round lamps
  ctx.fillStyle = '#d4d9df';
  rr(ctx, L * 0.475, -W * 0.4, L * 0.022, W * 0.8, W * 0.02);
  ctx.fill();
  ctx.fillStyle = '#111317';
  rr(ctx, L * 0.448, -W * 0.22, L * 0.025, W * 0.44, W * 0.02);
  ctx.fill();
  const lr = Math.min(L * 0.018, W * 0.045);
  for (const s of [-1, 1]) {
    disc(ctx, L * 0.458, s * W * 0.27, lr, '#c9d3de');
    disc(ctx, L * 0.458, s * W * 0.36, lr, '#c9d3de');
  }
  // Mirrors
  for (const s of [-1, 1]) disc(ctx, L * 0.0, s * W * 0.44, Math.min(L * 0.02, W * 0.04), '#d4d9df');
};

// ---------------------------------------------------------------------------------------------
// 4. Open-Wheeler
const formula: BodyDraw = (ctx, g, p) => {
  const { L, W, hx, hy, tl, tw } = g;
  const fw0 = hx + tl / 2 + L * 0.012;
  const rw1 = -(hx + tl / 2 + L * 0.012);
  const inY = hy - tw / 2 - W * 0.015;
  const podY = Math.min(W * 0.34, inY - W * 0.05);
  // Suspension wishbones + push rods, from the inner tyre faces to the chassis
  ctx.strokeStyle = '#1b1d22';
  ctx.lineWidth = Math.max(0.07, W * 0.016);
  for (const sx of [-1, 1]) {
    for (const s of [-1, 1]) {
      const wx = sx * hx;
      const cy = s * W * (sx > 0 ? 0.06 : 0.09);
      ctx.beginPath();
      ctx.moveTo(wx, s * inY);
      ctx.lineTo(wx + tl * 0.45, cy);
      ctx.moveTo(wx, s * inY);
      ctx.lineTo(wx - tl * 0.45, cy);
      ctx.stroke();
    }
  }
  // Front wing: full width, ahead of the front tyres
  ctx.beginPath();
  ctx.moveTo(L * 0.5, -W * 0.5);
  ctx.lineTo(L * 0.5, W * 0.5);
  ctx.lineTo(fw0, W * 0.5);
  ctx.quadraticCurveTo(fw0 + (L / 2 - fw0) * 0.6, 0, fw0, -W * 0.5);
  ctx.closePath();
  inked(ctx, p.dark, 0.1);
  ctx.strokeStyle = p.body;
  ctx.lineWidth = Math.max(0.07, (L / 2 - fw0) * 0.16);
  ctx.beginPath();
  ctx.moveTo(fw0 + (L / 2 - fw0) * 0.2, W * 0.47);
  ctx.quadraticCurveTo(fw0 + (L / 2 - fw0) * 0.75, 0, fw0 + (L / 2 - fw0) * 0.2, -W * 0.47);
  ctx.stroke();
  ctx.fillStyle = p.accent;
  for (const s of [-1, 1]) ctx.fillRect(fw0, s > 0 ? W * 0.45 : -W * 0.5, L / 2 - fw0, W * 0.05);
  // Sidepods (between the wheels, never over the tyres)
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.08, s * W * 0.1);
    ctx.quadraticCurveTo(L * 0.08, s * podY, L * 0.02, s * podY);
    ctx.quadraticCurveTo(-L * 0.14, s * podY, -L * 0.2, s * W * 0.15);
    ctx.lineTo(-L * 0.2, s * W * 0.08);
    ctx.closePath();
    inked(ctx, sideShade(ctx, W * 0.8, p.body, p.dark), 0.12);
    ctx.fillStyle = '#0c0e12';
    ctx.beginPath();
    ctx.ellipse(L * 0.065, s * (W * 0.1 + podY) / 2, L * 0.012, (podY - W * 0.1) * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Monocoque: needle nose to gearbox
  const tub = () =>
    sym(ctx, L * 0.49, [
      [L * 0.4, W * 0.035, L * 0.2, W * 0.075],
      [L * 0.08, W * 0.13, -L * 0.03, W * 0.13],
      [-L * 0.2, W * 0.13, -L * 0.3, W * 0.07],
      [-L * 0.4, W * 0.05, rw1 - L * 0.03, W * 0.045],
      [rw1 - L * 0.05, W * 0.04, rw1 - L * 0.05, 0],
    ]);
  tub();
  inked(ctx, sideShade(ctx, W * 0.26, p.body, p.dark), 0.12);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = p.accent;
  ctx.fillRect(L * 0.12, -W * 0.02, L * 0.38, W * 0.04);
  ctx.fillRect(-L * 0.5, -W * 0.015, L * 0.42, W * 0.03);
  ctx.restore();
  // Cockpit, driver helmet, airbox
  const ck = -L * 0.01;
  rr(ctx, ck - L * 0.06, -W * 0.075, L * 0.15, W * 0.15, W * 0.06);
  ctx.fillStyle = '#0b0c10';
  ctx.fill();
  ctx.fillStyle = '#16181d';
  rr(ctx, ck - L * 0.13, -W * 0.06, L * 0.06, W * 0.12, W * 0.04);
  ctx.fill();
  const hr = Math.min(W * 0.075, L * 0.038);
  const hgr = ctx.createRadialGradient(ck + hr * 0.3, -hr * 0.3, hr * 0.1, ck, 0, hr);
  hgr.addColorStop(0, '#ffffff');
  hgr.addColorStop(0.5, p.accent);
  hgr.addColorStop(1, '#9aa0a8');
  disc(ctx, ck, 0, hr, '#000');
  ctx.fillStyle = hgr;
  ctx.beginPath();
  ctx.arc(ck, 0, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(15,20,30,0.9)';
  ctx.beginPath();
  ctx.arc(ck, 0, hr, -0.9, 0.9);
  ctx.lineTo(ck + hr * 0.3, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = p.body;
  ctx.fillRect(ck - hr, -hr * 0.18, hr * 1.2, hr * 0.36);
  // Halo: curved bar around the front of the cockpit with a centre pillar
  ctx.strokeStyle = '#5b626d';
  ctx.lineWidth = Math.max(0.14, W * 0.035);
  ctx.beginPath();
  ctx.ellipse(ck - L * 0.005, 0, L * 0.065, W * 0.11, 0, -Math.PI * 0.62, Math.PI * 0.62);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ck + L * 0.06, 0);
  ctx.lineTo(ck + L * 0.11, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(0.05, W * 0.012);
  ctx.beginPath();
  ctx.ellipse(ck - L * 0.005, 0, L * 0.065, W * 0.11, 0, -Math.PI * 0.45, -Math.PI * 0.1);
  ctx.stroke();
  // Mirrors on stalks
  for (const s of [-1, 1]) {
    ctx.strokeStyle = '#1b1d22';
    ctx.lineWidth = Math.max(0.05, W * 0.012);
    ctx.beginPath();
    ctx.moveTo(L * 0.07, s * W * 0.12);
    ctx.lineTo(L * 0.07, s * W * 0.18);
    ctx.stroke();
    ctx.fillStyle = p.dark;
    rr(ctx, L * 0.06, s * W * 0.18 - W * 0.025, L * 0.025, W * 0.05, W * 0.015);
    ctx.fill();
  }
  // Rear wing: narrower than the front, behind the rear tyres
  rr(ctx, -L * 0.5, -W * 0.35, rw1 + L * 0.5, W * 0.7, W * 0.02);
  inked(ctx, '#121418', 0.1);
  ctx.fillStyle = p.body;
  ctx.fillRect(-L * 0.5 + (rw1 + L * 0.5) * 0.15, -W * 0.33, (rw1 + L * 0.5) * 0.3, W * 0.66);
  ctx.fillStyle = p.accent;
  for (const s of [-1, 1]) ctx.fillRect(-L * 0.5, s > 0 ? W * 0.31 : -W * 0.35, rw1 + L * 0.5, W * 0.04);
};

// ---------------------------------------------------------------------------------------------
// 5. Drift Coupe
const drift: BodyDraw = (ctx, g, p) => {
  const { L, W, hx, tl } = g;
  const fl = Math.min(tl * 0.85, L * 0.15);
  const slash = () => {
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.moveTo(L * 0.32, -W * 0.55);
    ctx.lineTo(L * 0.14, -W * 0.55);
    ctx.lineTo(-L * 0.26, W * 0.55);
    ctx.lineTo(-L * 0.04, W * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(L * 0.08, -W * 0.55);
    ctx.lineTo(L * 0.03, -W * 0.55);
    ctx.lineTo(-L * 0.36, W * 0.55);
    ctx.lineTo(-L * 0.31, W * 0.55);
    ctx.closePath();
    ctx.fill();
  };
  const body = () =>
    sym(ctx, L * 0.49, [
      [L * 0.5, W * 0.28, L * 0.44, W * 0.34],
      [L * 0.3, W * 0.38, 0, W * 0.37],
      [-L * 0.35, W * 0.38, -L * 0.47, W * 0.33],
      [-L * 0.5, W * 0.3, -L * 0.5, 0],
    ]);
  body();
  inked(ctx, sideShade(ctx, W, p.body, p.dark));
  ctx.save();
  ctx.clip();
  slash();
  spine(ctx, -L * 0.45, L * 0.45, W * 0.4, 0.3);
  ctx.restore();
  // Bolt-on wide-body flares bulging out at each wheel
  const flare = (cx: number, s: number) => {
    ctx.beginPath();
    ctx.moveTo(cx + fl, s * W * 0.27);
    ctx.quadraticCurveTo(cx + fl * 1.05, s * W * 0.36, cx + fl * 0.75, s * W * 0.44);
    ctx.quadraticCurveTo(cx, s * W * 0.56, cx - fl * 0.75, s * W * 0.44);
    ctx.quadraticCurveTo(cx - fl * 1.05, s * W * 0.36, cx - fl, s * W * 0.27);
    ctx.closePath();
  };
  for (const cx of [hx, -hx]) {
    for (const s of [-1, 1]) {
      flare(cx, s);
      inked(ctx, p.body, 0.12);
      ctx.save();
      ctx.clip();
      slash();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(cx - fl * 1.1, s > 0 ? W * 0.43 : -W * 0.5, fl * 2.2, W * 0.07);
      ctx.restore();
      // rivets along the seam
      for (let k = -2; k <= 2; k++) disc(ctx, cx + (k * fl) / 2.6, s * W * (0.31 + 0.02 * (1 - Math.abs(k) / 2)), Math.max(0.05, W * 0.01), '#1a1c22');
    }
  }
  // Glasshouse and roof
  ctx.beginPath();
  ctx.moveTo(L * 0.11, -W * 0.31);
  ctx.quadraticCurveTo(L * 0.14, 0, L * 0.11, W * 0.31);
  ctx.lineTo(-L * 0.23, W * 0.28);
  ctx.quadraticCurveTo(-L * 0.26, 0, -L * 0.23, -W * 0.28);
  ctx.closePath();
  ctx.fillStyle = glass(ctx, L * 0.11, -L * 0.23);
  ctx.fill();
  rr(ctx, -L * 0.17, -W * 0.25, L * 0.21, W * 0.5, W * 0.1);
  inked(ctx, sideShade(ctx, W * 0.5, p.body, p.dark), 0.1);
  ctx.save();
  ctx.clip();
  spine(ctx, -L * 0.17, L * 0.04, W * 0.3, 0.35);
  ctx.restore();
  // Bonnet vents (slanted)
  ctx.fillStyle = 'rgba(10,12,16,0.8)';
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      ctx.save();
      ctx.translate(L * (0.24 + k * 0.035), s * W * 0.16);
      ctx.rotate(s * 0.5);
      ctx.fillRect(-L * 0.008, -W * 0.05, L * 0.016, W * 0.1);
      ctx.restore();
    }
  }
  // Front lip with tow hook
  ctx.beginPath();
  ctx.moveTo(L * 0.44, -W * 0.42);
  ctx.quadraticCurveTo(L * 0.52, 0, L * 0.44, W * 0.42);
  ctx.lineTo(L * 0.42, W * 0.4);
  ctx.quadraticCurveTo(L * 0.49, 0, L * 0.42, -W * 0.4);
  ctx.closePath();
  inked(ctx, '#121418', 0.08);
  ctx.fillStyle = p.accent;
  rr(ctx, L * 0.455, W * 0.12, L * 0.03, W * 0.06, W * 0.02);
  ctx.fill();
  // Headlight housings
  ctx.fillStyle = '#c9d3de';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.4, s * W * 0.22);
    ctx.lineTo(L * 0.44, s * W * 0.34);
    ctx.lineTo(L * 0.36, s * W * 0.37);
    ctx.closePath();
    ctx.fill();
  }
  // Mirrors
  ctx.fillStyle = p.dark;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(L * 0.08, s * W * 0.43, L * 0.025, W * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Big swan-neck rear wing on two stands
  rr(ctx, -L * 0.5, -W * 0.46, L * 0.085, W * 0.92, W * 0.02);
  inked(ctx, '#15171c', 0.1);
  ctx.fillStyle = p.accent;
  ctx.fillRect(-L * 0.5, -W * 0.44, L * 0.015, W * 0.88);
  for (const s of [-1, 1]) {
    rr(ctx, -L * 0.5, s > 0 ? W * 0.44 : -W * 0.5, L * 0.11, W * 0.06, W * 0.02);
    inked(ctx, p.dark, 0.08);
  }
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-L * 0.36, s * W * 0.19);
    ctx.bezierCurveTo(-L * 0.4, s * W * 0.27, -L * 0.43, s * W * 0.1, -L * 0.465, s * W * 0.18);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.16, W * 0.05);
    ctx.stroke();
    ctx.strokeStyle = '#8f96a3';
    ctx.lineWidth = Math.max(0.08, W * 0.025);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
};

// ---------------------------------------------------------------------------------------------
// 6. Pickup Truck
const pickup: BodyDraw = (ctx, g, p) => {
  const { L, W, hx, tl } = g;
  rr(ctx, -L * 0.48, -W * 0.46, L * 0.94, W * 0.92, W * 0.08);
  inked(ctx, sideShade(ctx, W, p.body, p.dark));
  ctx.save();
  ctx.clip();
  spine(ctx, L * 0.18, L * 0.44, W * 0.4, 0.3);
  ctx.restore();
  // Black fender flares at the wheels
  for (const cx of [hx, -hx]) {
    for (const s of [-1, 1]) {
      rr(ctx, cx - tl * 0.6, s > 0 ? W * 0.41 : -W * 0.48, tl * 1.2, W * 0.07, W * 0.03);
      inked(ctx, '#22252a', 0.06);
    }
  }
  // Load bed: floor, ribs, wheel-well humps
  const bx0 = -L * 0.445;
  const bx1 = -L * 0.13;
  rr(ctx, bx0, -W * 0.37, bx1 - bx0, W * 0.74, W * 0.03);
  inked(ctx, '#27241f', 0.1);
  ctx.strokeStyle = '#3d3830';
  ctx.lineWidth = Math.max(0.06, W * 0.014);
  for (const y of [-W * 0.27, -W * 0.18, -W * 0.09, 0, W * 0.09, W * 0.18, W * 0.27]) {
    ctx.beginPath();
    ctx.moveTo(bx0 + L * 0.01, y);
    ctx.lineTo(bx1 - L * 0.01, y);
    ctx.stroke();
  }
  for (const s of [-1, 1]) {
    rr(ctx, -hx - tl * 0.5, s > 0 ? W * 0.29 : -W * 0.37, tl, W * 0.08, W * 0.03);
    inked(ctx, p.dark, 0.06);
  }
  // Wooden crate
  const cw = Math.min(L * 0.13, W * 0.3);
  const cxx = -L * 0.33;
  const cy = -W * 0.13;
  const ch = W * 0.3;
  rr(ctx, cxx - cw / 2, cy - ch / 2, cw, ch, W * 0.01);
  inked(ctx, p.accent, 0.1);
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(110,80,40,0.85)';
  ctx.lineWidth = Math.max(0.05, W * 0.01);
  for (let k = 1; k < 4; k++) {
    const x = cxx - cw / 2 + (cw * k) / 4;
    ctx.beginPath();
    ctx.moveTo(x, cy - ch / 2);
    ctx.lineTo(x, cy + ch / 2);
    ctx.stroke();
  }
  ctx.lineWidth = Math.max(0.08, W * 0.02);
  ctx.strokeStyle = 'rgba(90,62,30,0.95)';
  ctx.beginPath();
  ctx.moveTo(cxx - cw / 2, cy - ch / 2);
  ctx.lineTo(cxx + cw / 2, cy + ch / 2);
  ctx.moveTo(cxx + cw / 2, cy - ch / 2);
  ctx.lineTo(cxx - cw / 2, cy + ch / 2);
  ctx.stroke();
  ctx.strokeRect(cxx - cw / 2, cy - ch / 2, cw, ch);
  ctx.restore();
  // Strapped tarp bundle beside it
  rr(ctx, -L * 0.4, W * 0.04, L * 0.2, W * 0.22, W * 0.08);
  inked(ctx, '#55606b', 0.1);
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = Math.max(0.06, W * 0.014);
  for (const x of [-L * 0.35, -L * 0.25]) {
    ctx.beginPath();
    ctx.moveTo(x, W * 0.04);
    ctx.lineTo(x, W * 0.26);
    ctx.stroke();
  }
  // Tailgate edge
  ctx.fillStyle = p.dark;
  ctx.fillRect(-L * 0.475, -W * 0.36, L * 0.015, W * 0.72);
  // Cab: windscreen, roof, rear glass
  ctx.beginPath();
  ctx.moveTo(L * 0.19, -W * 0.36);
  ctx.quadraticCurveTo(L * 0.21, 0, L * 0.19, W * 0.36);
  ctx.lineTo(L * 0.05, W * 0.36);
  ctx.lineTo(L * 0.05, -W * 0.36);
  ctx.closePath();
  ctx.fillStyle = glass(ctx, L * 0.19, L * 0.05);
  ctx.fill();
  rr(ctx, -L * 0.11, -W * 0.37, L * 0.18, W * 0.74, W * 0.06);
  inked(ctx, sideShade(ctx, W * 0.74, p.body, p.dark), 0.1);
  ctx.save();
  ctx.clip();
  spine(ctx, -L * 0.11, L * 0.07, W * 0.36, 0.3);
  ctx.restore();
  ctx.fillStyle = '#d08a2a';
  for (const y of [-W * 0.12, 0, W * 0.12]) {
    rr(ctx, L * 0.055, y - W * 0.025, L * 0.012, W * 0.05, W * 0.01);
    ctx.fill();
  }
  // Roll bar behind the cab, with two unlit lamp housings
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(0.2, W * 0.06);
  ctx.beginPath();
  ctx.moveTo(-L * 0.15, -W * 0.38);
  ctx.lineTo(-L * 0.15, W * 0.38);
  ctx.stroke();
  ctx.strokeStyle = '#b9bec6';
  ctx.lineWidth = Math.max(0.1, W * 0.032);
  ctx.stroke();
  ctx.lineCap = 'butt';
  for (const s of [-1, 1]) {
    disc(ctx, -L * 0.15, s * W * 0.18, W * 0.055, INK);
    disc(ctx, -L * 0.15, s * W * 0.18, W * 0.04, '#c9d3de');
  }
  // Hood creases
  ctx.strokeStyle = p.dark;
  ctx.lineWidth = Math.max(0.06, W * 0.014);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.22, s * W * 0.14);
    ctx.lineTo(L * 0.42, s * W * 0.14);
    ctx.stroke();
  }
  // Big mirrors
  for (const s of [-1, 1]) {
    rr(ctx, L * 0.1, s > 0 ? W * 0.44 : -W * 0.5, L * 0.035, W * 0.06, W * 0.015);
    inked(ctx, '#22252a', 0.06);
  }
  // Grille and headlamp housings
  ctx.fillStyle = '#16181c';
  rr(ctx, L * 0.42, -W * 0.3, L * 0.025, W * 0.6, W * 0.02);
  ctx.fill();
  ctx.fillStyle = '#c9d3de';
  for (const s of [-1, 1]) {
    rr(ctx, L * 0.42, s * W * 0.36 - W * 0.05, L * 0.025, W * 0.1, W * 0.02);
    ctx.fill();
  }
  // Chunky front bumper with bolts
  rr(ctx, L * 0.435, -W * 0.48, L * 0.065, W * 0.96, W * 0.04);
  inked(ctx, '#2b2e33', 0.1);
  for (const y of [-W * 0.38, -W * 0.13, W * 0.13, W * 0.38]) disc(ctx, L * 0.467, y, Math.max(0.05, W * 0.014), '#8c939d');
  ctx.fillStyle = p.accent;
  for (const s of [-1, 1]) {
    rr(ctx, L * 0.485, s * W * 0.24 - W * 0.025, L * 0.015, W * 0.05, W * 0.01);
    ctx.fill();
  }
};

export const BODIES: Record<string, BodyDraw> = { goldleaf, rally, muscle, formula, drift, pickup };

export const PAINTS: Record<string, Paint> = {
  goldleaf: { body: '#ffcf4d', dark: '#9a6a10', accent: '#1a1206' },
  rally: { body: '#f4f4f0', dark: '#9aa0a8', accent: '#e03a2f' },
  muscle: { body: '#d8452a', dark: '#7d1d10', accent: '#f4f1e8' },
  formula: { body: '#1fb6a6', dark: '#0d5c54', accent: '#f7f7f7' },
  drift: { body: '#7c4dff', dark: '#3a1f8f', accent: '#39e6ff' },
  pickup: { body: '#3f7d4f', dark: '#1f4128', accent: '#d9c08a' },
};
