// Cosmetic bodies, set A: Midnight Coupe, Sakura Kei, Dune Buggy, Chrome Roadster, Tokyo Taxi, Interceptor.
// Top-down, nose to +x, all sizes proportional to the footprint (g.L × g.W).
import { INK, glass, rr, sideShade, spine } from './kit';
import type { BodyDraw, Paint } from './kit';

type Ctx = CanvasRenderingContext2D;
type Seg = [number, number, number, number];

/** Symmetric outline: starts on the axis at (x0, 0), follows quadratic segments down the right side (+y)
 *  back to the axis, then mirrors them up the left side. Segments are [cx, cy, x, y]. */
const sym = (ctx: Ctx, x0: number, segs: Seg[]) => {
  ctx.beginPath();
  ctx.moveTo(x0, 0);
  let px = x0;
  let py = 0;
  const back: Seg[] = [];
  for (const [cx, cy, x, y] of segs) {
    ctx.quadraticCurveTo(cx, cy, x, y);
    back.push([cx, -cy, px, -py]);
    px = x;
    py = y;
  }
  back.reverse();
  for (const [cx, cy, x, y] of back) ctx.quadraticCurveTo(cx, cy, x, y);
  ctx.closePath();
};

const ink = (ctx: Ctx, w = 0.16) => {
  ctx.strokeStyle = INK;
  ctx.lineWidth = w;
  ctx.stroke();
};

const line = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number) => {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
};

/** A thick tube (roll cage, push bar): dark core with a thin light highlight. */
const tube = (ctx: Ctx, pts: Array<[number, number]>, w: number, col: string, shine: string) => {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [c, lw, off] of [[INK, w + 0.1, 0], [col, w, 0], [shine, w * 0.3, -w * 0.2]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = lw;
    ctx.beginPath();
    let first = true;
    for (const [x, y] of pts) {
      if (first) ctx.moveTo(x + off, y + off);
      else ctx.lineTo(x + off, y + off);
      first = false;
    }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
};

const disc = (ctx: Ctx, x: number, y: number, r: number, fill: string, stroke = 0) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) ink(ctx, stroke);
};

const chromeBar = (ctx: Ctx, x: number, y: number, w: number, h: number) => {
  rr(ctx, x, y, w, h, Math.min(w, h) / 2);
  ctx.fillStyle = '#c3cad3';
  ctx.fill();
  ink(ctx, 0.08);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  if (h > w) ctx.fillRect(x + w * 0.55, y + h * 0.08, w * 0.22, h * 0.84);
  else ctx.fillRect(x + w * 0.08, y + h * 0.22, w * 0.84, h * 0.22);
};

/** Sedan glasshouse: one glass shape, then a body-coloured roof panel over it, leaving windscreen,
 *  rear window and thin side windows. */
const glasshouse = (ctx: Ctx, xf: number, xr: number, hwF: number, hwR: number) => {
  ctx.fillStyle = glass(ctx, xf, xr);
  ctx.beginPath();
  ctx.moveTo(xf, -hwF);
  ctx.quadraticCurveTo(xf + (xf - xr) * 0.08, 0, xf, hwF);
  ctx.lineTo(xr, hwR);
  ctx.quadraticCurveTo(xr - (xf - xr) * 0.05, 0, xr, -hwR);
  ctx.closePath();
  ctx.fill();
};

const windscreenGlare = (ctx: Ctx, x: number, hw: number, dx: number) => {
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 0.1;
  line(ctx, x, -hw * 0.75, x - dx, hw * 0.1);
};

export const PAINTS: Record<string, Paint> = {
  midnight: { body: '#1d2846', dark: '#0a0f1f', accent: '#ffb74d' },
  sakura: { body: '#ff9ec7', dark: '#b4527f', accent: '#fff4f8' },
  lime: { body: '#c6ff3d', dark: '#6a9410', accent: '#111316' },
  chrome: { body: '#dde4ec', dark: '#5a6470', accent: '#8b95a3' },
  taxi: { body: '#ffd21f', dark: '#a98200', accent: '#16181c' },
  police: { body: '#f2f4f8', dark: '#15181e', accent: '#2a5cff' },
};

export const BODIES: Record<string, BodyDraw> = {
  // ---------------------------------------------------------------- Midnight Coupe: low fastback
  midnight: (ctx, g, p) => {
    const { L, W } = g;
    sym(ctx, L * 0.5, [
      [L * 0.5, W * 0.2, L * 0.44, W * 0.29],
      [L * 0.3, W * 0.4, L * 0.12, W * 0.41],
      [-L * 0.02, W * 0.42, -L * 0.13, W * 0.46],
      [-L * 0.27, W * 0.51, -L * 0.42, W * 0.45],
      [-L * 0.5, W * 0.4, -L * 0.49, 0],
    ]);
    ctx.fillStyle = sideShade(ctx, W, p.body, p.dark);
    ctx.fill();
    ink(ctx);
    ctx.save();
    ctx.clip();
    // Haunch highlights over the rear wheels
    ctx.fillStyle = 'rgba(160,190,255,0.16)';
    for (const y of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-L * 0.27, y * W * 0.36, L * 0.12, W * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Twin amber pinstripes following the shoulders, nose to tail
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 0.08;
    for (const y of [-1, 1]) {
      for (const o of [0, 0.045]) {
        ctx.beginPath();
        ctx.moveTo(L * 0.47, y * W * (0.13 + o));
        ctx.quadraticCurveTo(L * 0.1, y * W * (0.28 + o), -L * 0.5, y * W * (0.26 + o));
        ctx.stroke();
      }
    }
    spine(ctx, -L / 2, L / 2, W * 0.4, 0.3);
    ctx.restore();
    // Long bonnet: centre bulge creases and slim vents
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.08;
    for (const y of [-1, 1]) line(ctx, L * 0.42, y * W * 0.06, L * 0.05, y * W * 0.08);
    ctx.fillStyle = 'rgba(5,6,12,0.8)';
    for (const y of [-1, 1]) {
      rr(ctx, L * 0.15, y * W * 0.2 - W * 0.025, L * 0.1, W * 0.05, W * 0.025);
      ctx.fill();
    }
    // Narrow glasshouse set well back, long fastback rear glass
    ctx.fillStyle = glass(ctx, -L * 0.02, -L * 0.38);
    ctx.beginPath();
    ctx.moveTo(-L * 0.02, -W * 0.29);
    ctx.quadraticCurveTo(L * 0.03, 0, -L * 0.02, W * 0.29);
    ctx.lineTo(-L * 0.38, W * 0.15);
    ctx.quadraticCurveTo(-L * 0.4, 0, -L * 0.38, -W * 0.15);
    ctx.closePath();
    ctx.fill();
    // Roof panel tapering into the fastback
    ctx.fillStyle = sideShade(ctx, W * 0.5, p.body, p.dark);
    ctx.beginPath();
    ctx.moveTo(-L * 0.07, -W * 0.24);
    ctx.quadraticCurveTo(-L * 0.05, 0, -L * 0.07, W * 0.24);
    ctx.lineTo(-L * 0.22, W * 0.19);
    ctx.quadraticCurveTo(-L * 0.235, 0, -L * 0.22, -W * 0.19);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-L * 0.2, -W * 0.16, L * 0.12, W * 0.05);
    // Rear-window louvres
    ctx.strokeStyle = '#33426e';
    ctx.lineWidth = 0.1;
    for (const f of [0.26, 0.3, 0.34]) {
      const h = W * 0.85 * (0.29 - ((f - 0.02) / 0.36) * 0.14);
      line(ctx, -L * f, -h, -L * f, h);
    }
    windscreenGlare(ctx, -L * 0.03, W * 0.27, L * 0.03);
    // Ducktail lip + unlit tail-lamp bar
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    ctx.moveTo(-L * 0.44, -W * 0.36);
    ctx.quadraticCurveTo(-L * 0.46, 0, -L * 0.44, W * 0.36);
    ctx.stroke();
    ctx.fillStyle = '#3a0d14';
    rr(ctx, -L * 0.495, -W * 0.3, L * 0.025, W * 0.6, L * 0.012);
    ctx.fill();
    // Slim swept headlamp housings
    ctx.fillStyle = '#c9d3de';
    for (const y of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.48, y * W * 0.1);
      ctx.lineTo(L * 0.44, y * W * 0.27);
      ctx.lineTo(L * 0.41, y * W * 0.26);
      ctx.lineTo(L * 0.455, y * W * 0.09);
      ctx.closePath();
      ctx.fill();
    }
    // Mirrors
    ctx.fillStyle = p.dark;
    for (const y of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-L * 0.01, y * W * 0.43, L * 0.025, W * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
      ink(ctx, 0.06);
    }
  },

  // ---------------------------------------------------------------- Sakura Kei: tiny tall box
  sakura: (ctx, g, p) => {
    const { L, W } = g;
    const hw = W * 0.46;
    const r = Math.min(L, W) * 0.16;
    rr(ctx, -L * 0.49, -hw, L * 0.98, hw * 2, r);
    ctx.fillStyle = sideShade(ctx, hw * 2, p.body, p.dark);
    ctx.fill();
    ink(ctx);
    // Short flat bonnet: shut line + grille + round lamps
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 0.08;
    line(ctx, L * 0.33, -hw * 0.85, L * 0.33, hw * 0.85);
    ctx.fillStyle = p.dark;
    rr(ctx, L * 0.455, -hw * 0.32, L * 0.025, hw * 0.64, L * 0.012);
    ctx.fill();
    const lr = Math.min(L * 0.04, W * 0.085);
    for (const y of [-1, 1]) {
      disc(ctx, L * 0.43, y * hw * 0.62, lr, '#c9d3de', 0.08);
      disc(ctx, L * 0.43 + lr * 0.25, y * hw * 0.62 - lr * 0.25, lr * 0.35, 'rgba(255,255,255,0.85)');
    }
    // Big upright glasshouse: windscreen, side windows, small rear window
    glasshouse(ctx, L * 0.31, -L * 0.455, hw * 0.88, hw * 0.86);
    windscreenGlare(ctx, L * 0.29, hw * 0.8, L * 0.05);
    // White roof taking most of the length
    rr(ctx, -L * 0.42, -hw * 0.76, L * 0.62, hw * 1.52, r * 0.7);
    ctx.fillStyle = sideShade(ctx, hw * 1.52, p.accent, '#efc9da');
    ctx.fill();
    ink(ctx, 0.08);
    // Roof rails + a little sakura blossom
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 0.09;
    for (const y of [-1, 1]) line(ctx, L * 0.15, y * hw * 0.55, -L * 0.37, y * hw * 0.55);
    const br = Math.min(L * 0.035, W * 0.07);
    ctx.fillStyle = p.body;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(-L * 0.11 + Math.cos(a) * br, Math.sin(a) * br, br * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    disc(ctx, -L * 0.11, 0, br * 0.45, '#ffe066');
    ctx.save();
    rr(ctx, -L * 0.42, -hw * 0.76, L * 0.62, hw * 1.52, r * 0.7);
    ctx.clip();
    spine(ctx, -L * 0.42, L * 0.2, hw * 1.2, 0.35);
    ctx.restore();
    // Bubble mirrors
    for (const y of [-1, 1]) disc(ctx, L * 0.27, y * (hw - W * 0.005), W * 0.035, p.dark, 0.06);
    // Tail lamp housings + bumper
    ctx.fillStyle = '#4a1222';
    for (const y of [-1, 1]) {
      rr(ctx, -L * 0.485, y * hw * 0.72 - hw * 0.13, L * 0.025, hw * 0.26, L * 0.01);
      ctx.fill();
    }
  },

  // ---------------------------------------------------------------- Dune Buggy: open tub, cage, exposed wheels
  lime: (ctx, g, p) => {
    const { L, W } = g;
    const tw = g.hy - g.tw / 2 - 0.1; // tub half-width: stays inside the tyres
    const inner = g.hy - g.tw / 2;
    // Suspension arms to the hubs (stop at the tyre's inner face)
    ctx.strokeStyle = '#3a3f47';
    ctx.lineWidth = Math.max(0.1, W * 0.025);
    for (const x of [-g.hx, g.hx]) {
      for (const y of [-1, 1]) {
        line(ctx, x - g.tl * 0.35, y * tw * 0.8, x, y * inner);
        line(ctx, x + g.tl * 0.35, y * tw * 0.8, x, y * inner);
      }
    }
    // Tub
    sym(ctx, L * 0.47, [
      [L * 0.48, tw * 0.45, L * 0.42, tw * 0.6],
      [L * 0.3, tw * 0.95, L * 0.16, tw],
      [-L * 0.1, tw * 1.0, -L * 0.3, tw * 0.98],
      [-L * 0.46, tw * 0.95, -L * 0.47, tw * 0.5],
      [-L * 0.48, tw * 0.2, -L * 0.47, 0],
    ]);
    ctx.fillStyle = sideShade(ctx, tw * 2, p.body, p.dark);
    ctx.fill();
    ink(ctx);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.12, -tw * 0.1, L * 0.4, tw * 0.2);
    spine(ctx, -L / 2, L / 2, tw * 0.85, 0.35);
    ctx.restore();
    // Open cockpit floor + seats
    ctx.fillStyle = '#1b1e22';
    rr(ctx, -L * 0.26, -tw * 0.8, L * 0.38, tw * 1.6, tw * 0.25);
    ctx.fill();
    for (const y of [-1, 1]) {
      rr(ctx, -L * 0.21, y * tw * 0.42 - tw * 0.28, L * 0.17, tw * 0.56, tw * 0.15);
      ctx.fillStyle = '#4a505a';
      ctx.fill();
      ink(ctx, 0.07);
      rr(ctx, -L * 0.21, y * tw * 0.42 - tw * 0.28, L * 0.05, tw * 0.56, tw * 0.12);
      ctx.fillStyle = '#2a2e35';
      ctx.fill();
      // Harness straps
      ctx.strokeStyle = p.body;
      ctx.lineWidth = 0.07;
      line(ctx, -L * 0.17, y * tw * 0.42 - tw * 0.13, -L * 0.06, y * tw * 0.42 - tw * 0.13);
      line(ctx, -L * 0.17, y * tw * 0.42 + tw * 0.13, -L * 0.06, y * tw * 0.42 + tw * 0.13);
    }
    // Steering wheel in front of the left seat
    ctx.strokeStyle = '#c9ced6';
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.ellipse(-L * 0.015, -tw * 0.42, L * 0.018 + 0.05, tw * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Rear deck: engine grille
    ctx.fillStyle = '#26292f';
    rr(ctx, -L * 0.45, -tw * 0.62, L * 0.17, tw * 1.24, tw * 0.15);
    ctx.fill();
    // Spare tyre lying flat on the back
    const sr = Math.min(tw * 0.5, L * 0.085);
    const sx = -L * 0.37;
    disc(ctx, sx, 0, sr, '#111316', 0.1);
    ctx.strokeStyle = '#2c3036';
    ctx.lineWidth = sr * 0.18;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      line(ctx, sx + Math.cos(a) * sr * 0.72, Math.sin(a) * sr * 0.72, sx + Math.cos(a) * sr * 0.95, Math.sin(a) * sr * 0.95);
    }
    disc(ctx, sx, 0, sr * 0.48, '#8d949e', 0.06);
    disc(ctx, sx, 0, sr * 0.15, '#2a2e35');
    // Roll cage (thick tubes)
    const cw = Math.max(0.17, W * 0.055);
    const cy = tw * 0.82;
    const cf = L * 0.1;
    const cr = -L * 0.24;
    const dk = p.accent;
    const sh = '#6b727d';
    tube(ctx, [[L * 0.36, -tw * 0.45], [cf, -cy], [cr, -cy], [-L * 0.44, -tw * 0.5]], cw, dk, sh);
    tube(ctx, [[L * 0.36, tw * 0.45], [cf, cy], [cr, cy], [-L * 0.44, tw * 0.5]], cw, dk, sh);
    tube(ctx, [[cf, -cy], [cf, cy]], cw, dk, sh);
    tube(ctx, [[cr, -cy], [cr, cy]], cw, dk, sh);
    tube(ctx, [[cf, -cy], [cr, cy]], cw * 0.8, dk, sh);
    tube(ctx, [[cf, cy], [cr, -cy]], cw * 0.8, dk, sh);
    // Front bumper tube
    tube(ctx, [[L * 0.36, -tw * 0.45], [L * 0.47, -tw * 0.4], [L * 0.47, tw * 0.4], [L * 0.36, tw * 0.45]], cw * 0.8, dk, sh);
    // Lamp pods on the front hoop
    const lr = Math.min(tw * 0.13, L * 0.03);
    for (const y of [-1, 1]) {
      disc(ctx, cf + lr * 0.4, y * tw * 0.4, lr, '#c9d3de', 0.07);
    }
  },

  // ---------------------------------------------------------------- Chrome Roadster: 1950s open two-seater
  chrome: (ctx, g, p) => {
    const { L, W } = g;
    const f = g.hx;
    const t = g.tl;
    sym(ctx, L * 0.475, [
      [L * 0.48, W * 0.2, L * 0.44, W * 0.29],
      [f + t * 0.6, W * 0.52, f - t * 0.5, W * 0.48],
      [f - t * 1.1, W * 0.4, 0, W * 0.4],
      [-f + t * 1.1, W * 0.4, -f + t * 0.5, W * 0.48],
      [-f - t * 0.7, W * 0.53, -L * 0.45, W * 0.32],
      [-L * 0.49, W * 0.2, -L * 0.48, 0],
    ]);
    ctx.fillStyle = sideShade(ctx, W, p.body, p.dark);
    ctx.fill();
    ink(ctx);
    ctx.save();
    ctx.clip();
    // Fender crowns catch the light
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (const x of [f, -f]) {
      for (const y of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(x, y * W * 0.38, t * 0.55, W * 0.035, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Side spears
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 0.1;
    for (const y of [-1, 1]) line(ctx, f - t * 0.2, y * W * 0.36, -f + t * 0.4, y * W * 0.36);
    spine(ctx, -L / 2, L / 2, W * 0.36, 0.4);
    ctx.restore();
    // Long bonnet: centre seam + louvres
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 0.09;
    line(ctx, L * 0.45, 0, -L * 0.04, 0);
    ctx.strokeStyle = 'rgba(20,24,30,0.6)';
    ctx.lineWidth = 0.07;
    for (let i = 0; i < 5; i++) {
      const x = L * (0.06 + i * 0.045);
      for (const y of [-1, 1]) line(ctx, x, y * W * 0.12, x, y * W * 0.22);
    }
    // Round headlamp housings on the front fenders (chrome rims)
    const lr = Math.min(W * 0.07, L * 0.032);
    for (const y of [-1, 1]) {
      disc(ctx, f + t * 0.42, y * W * 0.34, lr, '#c3cad3', 0.07);
      disc(ctx, f + t * 0.42, y * W * 0.34, lr * 0.6, '#e9eef3');
    }
    // Small wrap-around windscreen with chrome frame
    ctx.fillStyle = 'rgba(170,215,240,0.55)';
    ctx.beginPath();
    ctx.moveTo(-L * 0.04, -W * 0.31);
    ctx.quadraticCurveTo(L * 0.01, 0, -L * 0.04, W * 0.31);
    ctx.lineTo(-L * 0.065, W * 0.29);
    ctx.quadraticCurveTo(-L * 0.015, 0, -L * 0.065, -W * 0.29);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c3cad3';
    ctx.lineWidth = 0.08;
    ctx.stroke();
    // Open cockpit: leather tub, two seats, ivory steering wheel
    rr(ctx, -L * 0.33, -W * 0.31, L * 0.27, W * 0.62, W * 0.12);
    ctx.fillStyle = '#5c1b22';
    ctx.fill();
    ctx.strokeStyle = '#c3cad3';
    ctx.lineWidth = 0.1;
    ctx.stroke();
    for (const y of [-1, 1]) {
      rr(ctx, -L * 0.3, y * W * 0.15 - W * 0.12, L * 0.15, W * 0.24, W * 0.08);
      ctx.fillStyle = '#8c2c33';
      ctx.fill();
      ink(ctx, 0.06);
      ctx.strokeStyle = 'rgba(40,8,12,0.6)';
      ctx.lineWidth = 0.05;
      for (const o of [-0.05, 0, 0.05]) line(ctx, -L * 0.28, y * W * 0.15 + W * o, -L * 0.17, y * W * 0.15 + W * o);
    }
    const wr = Math.min(W * 0.09, L * 0.04);
    ctx.strokeStyle = '#efe6d2';
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    ctx.ellipse(-L * 0.11, -W * 0.15, wr * 0.45, wr, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 0.06;
    line(ctx, -L * 0.11, -W * 0.15 - wr, -L * 0.11, -W * 0.15 + wr);
    // Rear deck lid
    ctx.strokeStyle = 'rgba(20,24,30,0.45)';
    ctx.lineWidth = 0.07;
    rr(ctx, -L * 0.46, -W * 0.22, L * 0.1, W * 0.44, W * 0.1);
    ctx.stroke();
    // Tail lamp housings at the fender tips
    for (const y of [-1, 1]) disc(ctx, -L * 0.44, y * W * 0.3, lr * 0.7, '#5a1820', 0.06);
    // Chrome bumpers with overriders
    const bd = Math.min(L * 0.03, 0.32);
    chromeBar(ctx, L / 2 - bd, -W * 0.36, bd, W * 0.72);
    chromeBar(ctx, -L / 2, -W * 0.34, bd, W * 0.68);
    for (const y of [-1, 1]) {
      chromeBar(ctx, L / 2 - bd * 2, y * W * 0.16 - W * 0.03, bd * 1.6, W * 0.06);
      chromeBar(ctx, -L / 2 + bd * 0.4, y * W * 0.16 - W * 0.03, bd * 1.6, W * 0.06);
    }
  },

  // ---------------------------------------------------------------- Tokyo Taxi: boxy three-box sedan
  taxi: (ctx, g, p) => {
    const { L, W } = g;
    const hw = W * 0.47;
    rr(ctx, -L * 0.49, -hw, L * 0.98, hw * 2, Math.min(L, W) * 0.09);
    ctx.fillStyle = sideShade(ctx, hw * 2, p.body, p.dark);
    ctx.fill();
    ink(ctx);
    ctx.save();
    ctx.clip();
    // Chequered band along both sides
    const sq = W * 0.055;
    const x0 = -L * 0.27;
    const n = Math.max(4, Math.floor((L * 0.5) / sq));
    for (const s of [-1, 1]) {
      const yOut = s * hw;
      const yIn = s * (hw - sq * 2);
      ctx.fillStyle = '#f4f2ea';
      ctx.fillRect(x0, Math.min(yIn, yOut), n * sq, sq * 2);
      ctx.fillStyle = p.accent;
      for (let i = 0; i < n; i++) {
        for (const row of [0, 1]) {
          if ((i + row) % 2 === 0) ctx.fillRect(x0 + i * sq, Math.min(yIn, yOut) + row * sq, sq, sq);
        }
      }
    }
    spine(ctx, -L / 2, L / 2, hw * 0.75, 0.3);
    ctx.restore();
    // Panel lines: bonnet and boot shut lines make the three boxes
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.08;
    line(ctx, L * 0.22, -hw * 0.82, L * 0.22, hw * 0.82);
    line(ctx, -L * 0.31, -hw * 0.82, -L * 0.31, hw * 0.82);
    for (const y of [-1, 1]) line(ctx, L * 0.45, y * hw * 0.35, L * 0.24, y * hw * 0.35);
    // Glasshouse (upright, flat) + roof panel
    glasshouse(ctx, L * 0.2, -L * 0.29, hw * 0.78, hw * 0.76);
    windscreenGlare(ctx, L * 0.18, hw * 0.7, L * 0.04);
    rr(ctx, -L * 0.21, -hw * 0.68, L * 0.3, hw * 1.36, W * 0.05);
    ctx.fillStyle = sideShade(ctx, hw * 1.36, p.body, p.dark);
    ctx.fill();
    // Roof sign ("andon") with TAXI reading across the car
    const d = Math.min(L * 0.11, W * 0.2);
    const sw = Math.min(W * 0.5, hw * 1.2);
    const sx = -L * 0.06;
    rr(ctx, sx - d / 2, -sw / 2, d, sw, d * 0.3);
    ctx.fillStyle = '#fff8dc';
    ctx.fill();
    ink(ctx, 0.08);
    ctx.fillStyle = p.accent;
    ctx.fillRect(sx - d / 2 + d * 0.1, -sw / 2 + d * 0.15, d * 0.12, sw - d * 0.3);
    ctx.save();
    ctx.translate(sx + d * 0.04, 0);
    ctx.rotate(Math.PI / 2);
    ctx.scale(d / 1.0, d / 1.0);
    ctx.fillStyle = p.accent;
    ctx.font = '800 0.62px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAXI', 0, 0.03);
    ctx.restore();
    // Fender-mounted mirrors on the bonnet corners
    for (const y of [-1, 1]) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.06;
      line(ctx, L * 0.36, y * hw * 0.78, L * 0.33, y * hw * 0.88);
      disc(ctx, L * 0.33, y * hw * 0.88, Math.min(W * 0.035, L * 0.02), '#2b2f36', 0.05);
    }
    // Grille, square lamp housings, chrome bumpers
    ctx.fillStyle = '#2b2f36';
    rr(ctx, L * 0.46, -hw * 0.38, L * 0.02, hw * 0.76, 0.05);
    ctx.fill();
    ctx.fillStyle = '#c9d3de';
    for (const y of [-1, 1]) {
      rr(ctx, L * 0.445, y * hw * 0.66 - hw * 0.14, L * 0.035, hw * 0.28, 0.06);
      ctx.fill();
    }
    ctx.fillStyle = '#4a1418';
    for (const y of [-1, 1]) {
      rr(ctx, -L * 0.485, y * hw * 0.66 - hw * 0.16, L * 0.025, hw * 0.32, 0.05);
      ctx.fill();
    }
  },

  // ---------------------------------------------------------------- Interceptor: black/white police sedan
  police: (ctx, g, p) => {
    const { L, W } = g;
    const pb = Math.min(L * 0.05, 0.45); // push-bar depth
    const xn = L / 2 - pb;
    const hw = W * 0.47;
    sym(ctx, xn, [
      [xn + L * 0.01, hw * 0.6, xn - L * 0.04, hw * 0.88],
      [L * 0.3, hw, L * 0.15, hw],
      [-L * 0.2, hw, -L * 0.42, hw * 0.97],
      [-L * 0.5, hw * 0.9, -L * 0.49, 0],
    ]);
    ctx.fillStyle = sideShade(ctx, hw * 2, p.dark, '#000000');
    ctx.fill();
    ctx.save();
    ctx.clip();
    // White doors / roof section
    const xa = L * 0.22;
    const xb = -L * 0.3;
    ctx.fillStyle = sideShade(ctx, hw * 2, p.body, '#aab2bf');
    ctx.fillRect(xb, -W, xa - xb, W * 2);
    ctx.fillStyle = p.accent;
    ctx.fillRect(xa - 0.12, -W, 0.12, W * 2);
    ctx.fillRect(xb, -W, 0.12, W * 2);
    spine(ctx, -L / 2, L / 2, hw * 0.8, 0.3);
    ctx.restore();
    ink(ctx);
    // Bonnet creases
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 0.08;
    for (const y of [-1, 1]) line(ctx, xn - L * 0.03, y * hw * 0.4, L * 0.22, y * hw * 0.45);
    // POLICE on the bonnet, reading across
    const fs = Math.min(W * 0.11, L * 0.065);
    ctx.save();
    ctx.translate(L * 0.33, 0);
    ctx.rotate(Math.PI / 2);
    ctx.scale(fs, fs);
    ctx.fillStyle = '#f2f4f8';
    ctx.font = '800 1px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLICE', 0, 0.05);
    ctx.restore();
    // Glasshouse + white roof
    glasshouse(ctx, L * 0.18, -L * 0.25, hw * 0.66, hw * 0.6);
    windscreenGlare(ctx, L * 0.16, hw * 0.7, L * 0.04);
    rr(ctx, -L * 0.18, -hw * 0.56, L * 0.26, hw * 1.12, W * 0.06);
    ctx.fillStyle = sideShade(ctx, hw * 1.12, p.body, '#aab2bf');
    ctx.fill();
    // Roof light bar: red | blue
    const d = Math.min(L * 0.07, W * 0.15);
    const lx = -L * 0.03;
    const sw = hw * 1.5;
    rr(ctx, lx - d / 2, -sw / 2, d, sw, d * 0.35);
    ctx.fillStyle = '#1a1d24';
    ctx.fill();
    ink(ctx, 0.08);
    const gap = sw * 0.06;
    rr(ctx, lx - d * 0.35, -sw / 2 + d * 0.15, d * 0.7, sw / 2 - d * 0.15 - gap, d * 0.2);
    ctx.fillStyle = '#e0303e';
    ctx.fill();
    rr(ctx, lx - d * 0.35, gap, d * 0.7, sw / 2 - d * 0.15 - gap, d * 0.2);
    ctx.fillStyle = p.accent;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(lx + d * 0.05, -sw / 2 + d * 0.3, d * 0.15, sw - d * 0.6);
    // Spotlight on the A-pillar + antenna
    disc(ctx, L * 0.16, -hw * 0.82, Math.min(W * 0.04, L * 0.02), '#c9d3de', 0.05);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.05;
    line(ctx, -L * 0.36, hw * 0.3, -L * 0.45, hw * 0.3);
    // Mirrors
    for (const y of [-1, 1]) disc(ctx, L * 0.15, y * hw * 0.98, W * 0.03, p.dark, 0.05);
    // Lamp housings
    ctx.fillStyle = '#8a94a3';
    for (const y of [-1, 1]) {
      rr(ctx, xn - L * 0.05, y * hw * 0.62 - hw * 0.13, L * 0.04, hw * 0.26, 0.06);
      ctx.fill();
    }
    ctx.fillStyle = '#4a1418';
    for (const y of [-1, 1]) {
      rr(ctx, -L * 0.485, y * hw * 0.62 - hw * 0.17, L * 0.025, hw * 0.34, 0.05);
      ctx.fill();
    }
    // Push bar on the nose
    const bw = Math.max(0.13, W * 0.04);
    const sh = '#6b727d';
    for (const y of [-1, 1]) tube(ctx, [[xn - pb * 0.3, y * hw * 0.38], [L / 2 - bw / 2, y * hw * 0.38]], bw, '#22262d', sh);
    tube(ctx, [[L / 2 - bw / 2, -hw * 0.55], [L / 2 - bw / 2, hw * 0.55]], bw, '#22262d', sh);
  },
};
