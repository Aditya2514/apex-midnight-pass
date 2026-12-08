// Body set C: van, wedge, lemans, bubble, stockcar, jetcar.
// Top-down, nose to +x, +y = right side. All sizes are proportions of g.L / g.W.
import { INK, glass, rr, sideShade, spine } from './kit';
import type { BodyDraw, Geo, Paint } from './kit';

type Ctx = CanvasRenderingContext2D;

const ink = (ctx: Ctx, w = 0.16) => {
  ctx.strokeStyle = INK;
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
  ctx.stroke();
};

const line = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number) => {
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
};

const font = (ctx: Ctx, size: number, weight = 800) => {
  ctx.font = `${weight} ${size}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
};

// ---------------------------------------------------------------- van
const van: BodyDraw = (ctx, g, p) => {
  const { L, W } = g;
  const nose = L / 2;
  const roofF = L * 0.25; // front edge of the box roof
  const roofB = -L / 2 + L * 0.02;
  // Main shell: a long box with a short, rounded stubby nose.
  ctx.beginPath();
  ctx.moveTo(-L / 2, -W * 0.46);
  ctx.lineTo(roofF, -W * 0.48);
  ctx.quadraticCurveTo(L * 0.4, -W * 0.47, nose - L * 0.02, -W * 0.36);
  ctx.quadraticCurveTo(nose + L * 0.005, 0, nose - L * 0.02, W * 0.36);
  ctx.quadraticCurveTo(L * 0.4, W * 0.47, roofF, W * 0.48);
  ctx.lineTo(-L / 2, W * 0.46);
  ctx.closePath();
  ctx.fillStyle = sideShade(ctx, W, p.body, p.dark);
  ctx.fill();
  ink(ctx);
  ctx.save();
  ctx.clip();
  // Orange side stripes running the length of the box.
  ctx.fillStyle = p.accent;
  for (const y of [-1, 1]) ctx.fillRect(-L / 2, y * W * 0.4 - W * 0.035, L * 0.8, W * 0.07);
  ctx.restore();
  // Sliding-door track and seams on both flanks.
  ctx.strokeStyle = 'rgba(20,18,14,0.75)';
  ctx.lineWidth = 0.09;
  ctx.beginPath();
  for (const y of [-1, 1]) {
    line(ctx, -L * 0.18, y * W * 0.455, L * 0.12, y * W * 0.455);
    line(ctx, L * 0.12, y * W * 0.35, L * 0.12, y * W * 0.48);
    line(ctx, -L * 0.18, y * W * 0.35, -L * 0.18, y * W * 0.47);
    line(ctx, roofF + L * 0.01, y * W * 0.35, roofF + L * 0.01, y * W * 0.48);
  }
  ctx.stroke();
  // Door handles.
  ctx.fillStyle = '#22211d';
  for (const y of [-1, 1]) ctx.fillRect(L * 0.08, y * W * 0.43 - 0.05, L * 0.025, 0.1);
  // Stubby bonnet panel + grille vents.
  ctx.fillStyle = p.body;
  ctx.beginPath();
  ctx.moveTo(roofF + L * 0.08, -W * 0.36);
  ctx.quadraticCurveTo(nose - L * 0.02, -W * 0.34, nose - L * 0.03, 0);
  ctx.quadraticCurveTo(nose - L * 0.02, W * 0.34, roofF + L * 0.08, W * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,18,14,0.5)';
  ctx.lineWidth = 0.08;
  ctx.stroke();
  ctx.fillStyle = 'rgba(15,15,15,0.7)';
  for (const y of [-1, 1]) rr(ctx, nose - L * 0.07, y * W * 0.16 - W * 0.06, L * 0.025, W * 0.12, 0.05);
  ctx.fill();
  // Small windscreen right at the front of the box.
  ctx.fillStyle = glass(ctx, roofF + L * 0.08, roofF);
  ctx.beginPath();
  ctx.moveTo(roofF + L * 0.075, -W * 0.36);
  ctx.lineTo(roofF + L * 0.075, W * 0.36);
  ctx.lineTo(roofF + L * 0.005, W * 0.4);
  ctx.lineTo(roofF + L * 0.005, -W * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  line(ctx, roofF + L * 0.06, -W * 0.25, roofF + L * 0.025, W * 0.02);
  ctx.stroke();
  // Flat box roof (~75% of the length).
  rr(ctx, roofB, -W * 0.38, roofF - roofB, W * 0.76, W * 0.06);
  ctx.fillStyle = sideShade(ctx, W * 0.76, p.body, p.dark);
  ctx.fill();
  ink(ctx, 0.1);
  // Roof panel ribs.
  ctx.strokeStyle = 'rgba(60,55,45,0.35)';
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  for (const f of [0.2, 0.4, 0.6, 0.8]) {
    const x = roofB + (roofF - roofB) * f;
    line(ctx, x, -W * 0.33, x, W * 0.33);
  }
  ctx.stroke();
  spine(ctx, roofB + L * 0.02, roofF - L * 0.02, W * 0.4, 0.3);
  // Roof rack: two rails with cross bars.
  const r0 = -L * 0.38;
  const r1 = L * 0.12;
  ctx.strokeStyle = '#2a2c31';
  ctx.lineWidth = Math.max(0.1, W * 0.035);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const y of [-1, 1]) line(ctx, r0, y * W * 0.27, r1, y * W * 0.27);
  const bars = L < 6 ? 3 : 5;
  for (let i = 0; i < bars; i++) {
    const x = r0 + ((r1 - r0) * i) / (bars - 1);
    line(ctx, x, -W * 0.27, x, W * 0.27);
  }
  ctx.stroke();
  ctx.lineCap = 'butt';
  // Rear barn-door split + bumper.
  ctx.fillStyle = '#2b2a27';
  rr(ctx, -L / 2, -W * 0.4, L * 0.02, W * 0.8, 0.05);
  ctx.fill();
  // Mirrors.
  ctx.fillStyle = p.dark;
  for (const y of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(roofF + L * 0.03, y * W * 0.45, L * 0.018, W * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Headlight housings (unlit).
  ctx.fillStyle = '#c9d3de';
  for (const y of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(nose - L * 0.035, y * W * 0.3, L * 0.012, W * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
};

// ---------------------------------------------------------------- wedge
const wedge: BodyDraw = (ctx, g, p) => {
  const { L, W } = g;
  // Angular plan: knife nose, widening to a squared tail.
  const pts: [number, number][] = [
    [L / 2, -W * 0.04],
    [L * 0.36, -W * 0.3],
    [L * 0.12, -W * 0.46],
    [-L * 0.3, -W * 0.5],
    [-L / 2, -W * 0.44],
    [-L / 2, W * 0.44],
    [-L * 0.3, W * 0.5],
    [L * 0.12, W * 0.46],
    [L * 0.36, W * 0.3],
    [L / 2, W * 0.04],
  ];
  ctx.beginPath();
  let first = true;
  for (const [x, y] of pts) {
    if (first) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    first = false;
  }
  ctx.closePath();
  ctx.fillStyle = sideShade(ctx, W, p.body, p.dark);
  ctx.fill();
  ink(ctx);
  ctx.save();
  ctx.clip();
  // Facet panels: lighter upper deck triangles.
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath();
  ctx.moveTo(L / 2, 0);
  ctx.lineTo(-L * 0.3, -W * 0.3);
  ctx.lineTo(-L * 0.3, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.moveTo(L / 2, 0);
  ctx.lineTo(-L * 0.3, W * 0.3);
  ctx.lineTo(-L * 0.3, 0);
  ctx.closePath();
  ctx.fill();
  // Rear deck slats.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  for (let i = 0; i < 4; i++) ctx.fillRect(-L * 0.46 + i * L * 0.035, -W * 0.22, L * 0.018, W * 0.44);
  ctx.restore();
  // Faceted canopy: a long diamond split into planes.
  const cf = L * 0.16;
  const cm = -L * 0.06;
  const cb = -L * 0.28;
  const cw = W * 0.22;
  ctx.fillStyle = glass(ctx, cf, cb);
  ctx.beginPath();
  ctx.moveTo(cf, 0);
  ctx.lineTo(cm, -cw);
  ctx.lineTo(cb, -cw * 0.7);
  ctx.lineTo(cb, cw * 0.7);
  ctx.lineTo(cm, cw);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 0.1);
  ctx.fillStyle = 'rgba(120,200,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(cf, 0);
  ctx.lineTo(cm, -cw);
  ctx.lineTo(cm, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  line(ctx, cf, 0, cb, 0);
  line(ctx, cm, -cw, cm, cw);
  ctx.stroke();
  // Neon edge lines along every panel break (solid, no blur).
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = Math.max(0.08, W * 0.025);
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  for (const s of [-1, 1]) {
    // Outer edge, inset.
    ctx.moveTo(L / 2 - L * 0.04, s * W * 0.05);
    ctx.lineTo(L * 0.34, s * W * 0.27);
    ctx.lineTo(L * 0.11, s * W * 0.42);
    ctx.lineTo(-L * 0.3, s * W * 0.46);
    ctx.lineTo(-L * 0.47, s * W * 0.41);
    // Crease from nose, round the canopy, to the rear haunch.
    ctx.moveTo(L * 0.42, s * W * 0.03);
    ctx.lineTo(L * 0.12, s * W * 0.3);
    ctx.lineTo(-L * 0.36, s * W * 0.34);
  }
  // Canopy rim.
  ctx.moveTo(cf + L * 0.025, 0);
  ctx.lineTo(cm, -(cw + W * 0.035));
  ctx.lineTo(cb - L * 0.015, -(cw * 0.7 + W * 0.03));
  ctx.lineTo(cb - L * 0.015, cw * 0.7 + W * 0.03);
  ctx.lineTo(cm, cw + W * 0.035);
  ctx.closePath();
  // Tail light bar housing edge.
  line(ctx, -L * 0.485, -W * 0.3, -L * 0.485, W * 0.3);
  ctx.stroke();
  // Bright core line on the creases.
  ctx.strokeStyle = 'rgba(230,255,255,0.85)';
  ctx.lineWidth = Math.max(0.04, W * 0.01);
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(L * 0.42, s * W * 0.03);
    ctx.lineTo(L * 0.12, s * W * 0.3);
    ctx.lineTo(-L * 0.36, s * W * 0.34);
  }
  ctx.stroke();
  ctx.lineJoin = 'round';
  // Side intake slashes.
  ctx.fillStyle = '#020306';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-L * 0.08, s * W * 0.38);
    ctx.lineTo(-L * 0.2, s * W * 0.44);
    ctx.lineTo(-L * 0.22, s * W * 0.38);
    ctx.closePath();
    ctx.fill();
  }
};

// ---------------------------------------------------------------- lemans
const lemansShell = (ctx: Ctx, g: Geo) => {
  const { L, W, hx } = g;
  const a = Math.max(g.tl * 0.85, L * 0.09);
  const fa0 = Math.min(hx + a, L / 2 - L * 0.06);
  const fa1 = hx - a;
  const ra0 = -hx + a;
  const ra1 = Math.max(-hx - a, -L / 2 + L * 0.03);
  ctx.beginPath();
  ctx.moveTo(L / 2, -W * 0.2);
  ctx.quadraticCurveTo(L / 2, -W * 0.33, fa0, -W * 0.36);
  ctx.quadraticCurveTo(hx, -W * 0.64, fa1, -W * 0.34);
  ctx.quadraticCurveTo((fa1 + ra0) / 2, -W * 0.27, ra0, -W * 0.36);
  ctx.quadraticCurveTo(-hx, -W * 0.64, ra1, -W * 0.38);
  ctx.lineTo(-L / 2, -W * 0.38);
  ctx.lineTo(-L / 2, W * 0.38);
  ctx.lineTo(ra1, W * 0.38);
  ctx.quadraticCurveTo(-hx, W * 0.64, ra0, W * 0.36);
  ctx.quadraticCurveTo((fa1 + ra0) / 2, W * 0.27, fa1, W * 0.34);
  ctx.quadraticCurveTo(hx, W * 0.64, fa0, W * 0.36);
  ctx.quadraticCurveTo(L / 2, W * 0.33, L / 2, W * 0.2);
  ctx.closePath();
};

const lemans: BodyDraw = (ctx, g, p) => {
  const { L, W, hx } = g;
  // Front splitter.
  ctx.fillStyle = '#121417';
  rr(ctx, L / 2 - L * 0.06, -W * 0.36, L * 0.06, W * 0.72, 0.1);
  ctx.fill();
  lemansShell(ctx, g);
  ctx.fillStyle = sideShade(ctx, W, p.body, p.dark);
  ctx.fill();
  ink(ctx);
  ctx.save();
  ctx.clip();
  // Arch domes: lighter caps over each wheel.
  for (const x of [hx, -hx]) {
    for (const s of [-1, 1]) {
      ctx.fillStyle = p.body;
      ctx.beginPath();
      ctx.ellipse(x, s * W * 0.4, Math.max(g.tl * 0.7, L * 0.07), W * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(x + L * 0.01, s * W * 0.39, Math.max(g.tl * 0.4, L * 0.04), W * 0.025, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Accent livery: arrow sweeping back from the nose.
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.moveTo(L / 2, -W * 0.06);
  ctx.lineTo(L * 0.18, -W * 0.3);
  ctx.lineTo(-L / 2, -W * 0.3);
  ctx.lineTo(-L / 2, -W * 0.22);
  ctx.lineTo(L * 0.14, -W * 0.22);
  ctx.lineTo(L / 2, W * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(L / 2, W * 0.06);
  ctx.lineTo(L * 0.18, W * 0.3);
  ctx.lineTo(-L / 2, W * 0.3);
  ctx.lineTo(-L / 2, W * 0.22);
  ctx.lineTo(L * 0.14, W * 0.22);
  ctx.lineTo(L / 2, -W * 0.02);
  ctx.closePath();
  ctx.fill();
  spine(ctx, -L / 2, L / 2, W * 0.24, 0.35);
  ctx.restore();
  // Arch outlines to deepen the bulges.
  ctx.strokeStyle = 'rgba(30,34,42,0.55)';
  ctx.lineWidth = 0.08;
  for (const x of [hx, -hx]) {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x, s * W * 0.37, Math.max(g.tl * 0.85, L * 0.09), W * 0.1, 0, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2 : Math.PI);
      ctx.stroke();
    }
  }
  // Nose ducts.
  ctx.fillStyle = 'rgba(10,12,16,0.8)';
  for (const s of [-1, 1]) rr(ctx, L * 0.3, s * W * 0.1 - W * 0.04, L * 0.08, W * 0.08, 0.08);
  ctx.fill();
  // Side-pod intakes behind the front arches.
  ctx.fillStyle = '#0d0f13';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.02, s * W * 0.3);
    ctx.lineTo(-L * 0.12, s * W * 0.33);
    ctx.lineTo(-L * 0.12, s * W * 0.27);
    ctx.closePath();
    ctx.fill();
  }
  // Shark fin: tall thin blade from cockpit to wing.
  const fw = Math.max(0.12, W * 0.04);
  ctx.fillStyle = p.dark;
  ctx.beginPath();
  ctx.moveTo(-L * 0.02, 0);
  ctx.lineTo(-L * 0.12, -fw / 2);
  ctx.lineTo(-L * 0.44, -fw / 2);
  ctx.lineTo(-L * 0.44, fw / 2);
  ctx.lineTo(-L * 0.12, fw / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = p.accent;
  ctx.fillRect(-L * 0.44, -fw * 0.2, L * 0.3, fw * 0.4);
  // Central bubble cockpit.
  const cx = L * 0.08;
  const cg = ctx.createRadialGradient(cx + L * 0.03, -W * 0.06, 0.1, cx, 0, W * 0.3);
  cg.addColorStop(0, '#3c5068');
  cg.addColorStop(0.5, '#0f151d');
  cg.addColorStop(1, '#070a0e');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(cx, 0, L * 0.13, W * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.1);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 0.09;
  ctx.beginPath();
  ctx.ellipse(cx + L * 0.02, -W * 0.03, L * 0.08, W * 0.09, 0, Math.PI * 1.05, Math.PI * 1.6);
  ctx.stroke();
  // Full-width rear wing with accent end plates.
  ctx.fillStyle = '#0f1114';
  rr(ctx, -L / 2, -W * 0.5, L * 0.08, W, 0.1);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(-L / 2 + L * 0.05, -W * 0.46, L * 0.015, W * 0.92);
  ctx.fillStyle = p.accent;
  for (const s of [-1, 1]) ctx.fillRect(-L / 2, s > 0 ? W * 0.5 - W * 0.05 : -W * 0.5, L * 0.09, W * 0.05);
  // Number panel on the flank.
  ctx.fillStyle = '#f5f5f5';
  const nw = L * 0.1;
  const nh = W * 0.13;
  rr(ctx, -L * 0.3 - nw / 2, W * 0.12, nw, nh, 0.1);
  ctx.fill();
  ctx.fillStyle = '#111';
  font(ctx, nh * 0.8);
  ctx.fillText('8', -L * 0.3, W * 0.12 + nh / 2 + 0.02);
};

// ---------------------------------------------------------------- bubble
const bubble: BodyDraw = (ctx, g, p) => {
  const { L, W, hx, hy } = g;
  // Round fenders poking out at each wheel.
  const fr = Math.min(W * 0.17, L * 0.12);
  for (const x of [hx * 0.85, -hx * 0.85]) {
    for (const s of [-1, 1]) {
      const fy = s * Math.min(hy, W / 2 - fr);
      ctx.beginPath();
      ctx.ellipse(x, fy, fr * 1.15, fr, 0, 0, Math.PI * 2);
      ctx.fillStyle = sideShade(ctx, W, p.body, p.dark);
      ctx.fill();
      ink(ctx, 0.14);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + fr * 0.2, fy - fr * 0.3, fr * 0.5, fr * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Egg body: fuller front, tapered tail.
  const ew = W * 0.42;
  ctx.beginPath();
  ctx.moveTo(L / 2, 0);
  ctx.bezierCurveTo(L / 2, -ew * 0.85, L * 0.2, -ew, 0, -ew);
  ctx.bezierCurveTo(-L * 0.25, -ew, -L / 2, -ew * 0.7, -L / 2, 0);
  ctx.bezierCurveTo(-L / 2, ew * 0.7, -L * 0.25, ew, 0, ew);
  ctx.bezierCurveTo(L * 0.2, ew, L / 2, ew * 0.85, L / 2, 0);
  ctx.closePath();
  ctx.fillStyle = sideShade(ctx, W * 0.84, p.body, p.dark);
  ctx.fill();
  ink(ctx);
  ctx.save();
  ctx.clip();
  // Cream belt line around the waist.
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = Math.max(0.1, W * 0.035);
  ctx.beginPath();
  ctx.ellipse(-L * 0.02, 0, L * 0.47, ew * 0.9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // Front door seam + handle (the whole nose opens).
  ctx.strokeStyle = 'rgba(20,50,45,0.6)';
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.ellipse(L * 0.2, 0, L * 0.25, ew * 0.75, 0, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  ctx.fillStyle = p.accent;
  ctx.fillRect(L * 0.4, -W * 0.08, L * 0.02, W * 0.16);
  // Huge bubble canopy: most of the car.
  const bx = -L * 0.02;
  const brx = L * 0.32;
  const bry = ew * 0.78;
  const bg = ctx.createRadialGradient(bx + brx * 0.35, -bry * 0.35, 0.05, bx, 0, Math.max(brx, bry));
  bg.addColorStop(0, '#5d7a94');
  bg.addColorStop(0.45, '#1a2737');
  bg.addColorStop(1, '#0a0f16');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(bx, 0, brx, bry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = Math.max(0.08, W * 0.025);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  // Canopy frame hoop and seats glimpsed through.
  ctx.fillStyle = 'rgba(127,211,199,0.18)';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(-L * 0.06, s * bry * 0.38, brx * 0.32, bry * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,246,224,0.55)';
  ctx.lineWidth = Math.max(0.06, W * 0.018);
  ctx.beginPath();
  line(ctx, bx - brx * 0.25, -bry * 0.97, bx - brx * 0.25, bry * 0.97);
  ctx.stroke();
  // Specular glints.
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(bx + brx * 0.4, -bry * 0.45, brx * 0.22, bry * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(bx + brx * 0.6, -bry * 0.1, brx * 0.06, bry * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  // Round headlight pods (unlit) and a tiny rear bumper.
  for (const s of [-1, 1]) {
    ctx.fillStyle = p.dark;
    ctx.beginPath();
    ctx.arc(L * 0.38, s * ew * 0.62, Math.min(W, L) * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8dee6';
    ctx.beginPath();
    ctx.arc(L * 0.385, s * ew * 0.62, Math.min(W, L) * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#d9d4c4';
  rr(ctx, -L / 2, -W * 0.16, L * 0.03, W * 0.32, 0.08);
  ctx.fill();
};

// ---------------------------------------------------------------- stockcar
const stockcar: BodyDraw = (ctx, g, p) => {
  const { L, W } = g;
  rr(ctx, -L / 2, -W / 2, L, W, Math.min(W * 0.14, L * 0.08));
  ctx.fillStyle = sideShade(ctx, W, p.body, p.dark);
  ctx.fill();
  ink(ctx);
  ctx.save();
  ctx.clip();
  // Blue accent: hood block and lower flank band.
  ctx.fillStyle = p.accent;
  ctx.fillRect(L * 0.22, -W * 0.22, L * 0.28, W * 0.44);
  for (const s of [-1, 1]) ctx.fillRect(-L / 2, s > 0 ? W * 0.44 : -W / 2, L, W * 0.06);
  // Plain "sponsor" blocks (no names).
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(L * 0.28, -W * 0.14, L * 0.12, W * 0.28);
  ctx.fillStyle = '#e8322b';
  ctx.fillRect(L * 0.3, -W * 0.08, L * 0.08, W * 0.16);
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(-L * 0.46, -W * 0.18, L * 0.1, W * 0.36);
  ctx.fillStyle = '#1b1b1b';
  ctx.fillRect(-L * 0.44, -W * 0.1, L * 0.06, W * 0.2);
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#f4f4f4';
    ctx.fillRect(L * 0.3, s > 0 ? W * 0.33 : -W * 0.43, L * 0.12, W * 0.1);
    ctx.fillStyle = '#e8322b';
    ctx.fillRect(-L * 0.38, s > 0 ? W * 0.33 : -W * 0.43, L * 0.1, W * 0.1);
  }
  spine(ctx, -L / 2, L / 2, W * 0.42, 0.3);
  ctx.restore();
  // Hood pins + cowl.
  ctx.fillStyle = '#d6d6d6';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(L * 0.45, s * W * 0.28, Math.min(W, L) * 0.025, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grille.
  ctx.fillStyle = '#141414';
  rr(ctx, L / 2 - L * 0.025, -W * 0.3, L * 0.02, W * 0.6, 0.05);
  ctx.fill();
  // Glasshouse: windscreen, roof, rear window.
  const wf = L * 0.2;
  const rf = L * 0.1;
  const rb = -L * 0.16;
  const wb = -L * 0.26;
  ctx.fillStyle = glass(ctx, wf, wb);
  ctx.beginPath();
  ctx.moveTo(wf, -W * 0.33);
  ctx.lineTo(wf, W * 0.33);
  ctx.lineTo(wb, W * 0.33);
  ctx.lineTo(wb, -W * 0.33);
  ctx.closePath();
  ctx.fill();
  // Window-net hint on the driver side (left).
  ctx.strokeStyle = 'rgba(200,200,200,0.35)';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (let i = 1; i < 4; i++) {
    const x = rf + ((rb - rf) * i) / 4;
    line(ctx, x, -W * 0.44, x, -W * 0.36);
  }
  ctx.stroke();
  // Roof panel.
  rr(ctx, rb, -W * 0.34, rf - rb, W * 0.68, W * 0.06);
  ctx.fillStyle = sideShade(ctx, W * 0.68, p.body, p.dark);
  ctx.fill();
  ink(ctx, 0.08);
  // Roof number "42", rotated to read across the car.
  const rcx = (rf + rb) / 2;
  const rw = Math.min((rf - rb) * 0.85, W * 0.36);
  ctx.fillStyle = '#ffffff';
  rr(ctx, rcx - rw / 2, -W * 0.28, rw, W * 0.56, 0.1);
  ctx.fill();
  ctx.save();
  ctx.translate(rcx, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = p.accent;
  font(ctx, Math.min(rw * 0.95, W * 0.3), 900);
  ctx.fillText('42', 0, rw * 0.04);
  ctx.restore();
  // Windscreen glare.
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  line(ctx, wf - L * 0.02, -W * 0.25, rf + L * 0.01, W * 0.05);
  ctx.stroke();
  // Door numbers on both flanks.
  const dh = W * 0.14;
  const dw = Math.max(L * 0.13, dh * 1.7);
  for (const s of [-1, 1]) {
    const dy = s * W * 0.405;
    ctx.fillStyle = '#ffffff';
    rr(ctx, -L * 0.03 - dw / 2, dy - dh / 2, dw, dh, 0.08);
    ctx.fill();
    ctx.fillStyle = p.accent;
    font(ctx, dh * 0.9, 900);
    ctx.fillText('42', -L * 0.03, dy + dh * 0.05);
  }
  // Roof spoiler bar across the rear edge.
  ctx.fillStyle = '#16181c';
  rr(ctx, -L / 2 + L * 0.005, -W * 0.46, L * 0.035, W * 0.92, 0.06);
  ctx.fill();
  ctx.fillStyle = p.accent;
  for (const s of [-1, 1]) ctx.fillRect(-L / 2 + L * 0.005, s > 0 ? W * 0.46 - W * 0.04 : -W * 0.46, L * 0.035, W * 0.04);
  // Fuel filler.
  ctx.fillStyle = '#2a2a2a';
  ctx.beginPath();
  ctx.arc(-L * 0.36, -W * 0.44, Math.min(W, L) * 0.03, 0, Math.PI * 2);
  ctx.fill();
};

// ---------------------------------------------------------------- jetcar
const jetcar: BodyDraw = (ctx, g, p) => {
  const { L, W, hx, hy } = g;
  // Outrigger wheel fairings on struts (the tyres sit under these).
  const pl = g.tl * 1.4;
  const pw = Math.min(g.tw * 1.1, W * 0.22);
  ctx.strokeStyle = p.dark;
  ctx.lineWidth = Math.max(0.12, W * 0.04);
  ctx.beginPath();
  for (const x of [hx, -hx]) line(ctx, x, -hy, x, hy);
  ctx.stroke();
  for (const x of [hx, -hx]) {
    for (const s of [-1, 1]) {
      const py = s * Math.min(hy, W / 2 - pw / 2);
      const x0 = Math.max(x - pl / 2, -L / 2);
      const x1 = Math.min(x + pl / 2, L / 2);
      ctx.beginPath();
      ctx.moveTo(x1, py);
      ctx.quadraticCurveTo(x1 - pl * 0.2, py - pw / 2, (x0 + x1) / 2, py - pw / 2);
      ctx.quadraticCurveTo(x0, py - pw / 2, x0, py);
      ctx.quadraticCurveTo(x0, py + pw / 2, (x0 + x1) / 2, py + pw / 2);
      ctx.quadraticCurveTo(x1 - pl * 0.2, py + pw / 2, x1, py);
      ctx.closePath();
      ctx.fillStyle = sideShade(ctx, W, p.body, p.dark);
      ctx.fill();
      ink(ctx, 0.12);
      ctx.fillStyle = p.accent;
      ctx.fillRect(x0 + pl * 0.15, py - pw * 0.08, pl * 0.5, pw * 0.16);
    }
  }
  // Nose canards.
  ctx.fillStyle = p.dark;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.36, s * W * 0.06);
    ctx.lineTo(L * 0.3, s * W * 0.24);
    ctx.lineTo(L * 0.26, s * W * 0.24);
    ctx.lineTo(L * 0.27, s * W * 0.06);
    ctx.closePath();
    ctx.fill();
    ink(ctx, 0.08);
  }
  // Needle body.
  const bw = W * 0.17;
  ctx.beginPath();
  ctx.moveTo(L / 2, 0);
  ctx.quadraticCurveTo(L * 0.25, -bw * 0.8, 0, -bw);
  ctx.lineTo(-L * 0.4, -bw * 0.9);
  ctx.lineTo(-L / 2 + L * 0.02, -bw * 0.8);
  ctx.lineTo(-L / 2 + L * 0.02, bw * 0.8);
  ctx.lineTo(-L * 0.4, bw * 0.9);
  ctx.lineTo(0, bw);
  ctx.quadraticCurveTo(L * 0.25, bw * 0.8, L / 2, 0);
  ctx.closePath();
  ctx.fillStyle = sideShade(ctx, bw * 2, p.body, p.dark);
  ctx.fill();
  ink(ctx);
  ctx.save();
  ctx.clip();
  // Accent nose cone and panel lines.
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.moveTo(L / 2, 0);
  ctx.lineTo(L * 0.38, -bw);
  ctx.lineTo(L * 0.36, -bw);
  ctx.lineTo(L * 0.36, bw);
  ctx.lineTo(L * 0.38, bw);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,54,0.5)';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  for (const f of [0.1, -0.12, -0.3]) line(ctx, L * f, -bw, L * f, bw);
  ctx.stroke();
  spine(ctx, -L / 2, L / 2, bw * 1.6, 0.45);
  ctx.restore();
  // Side air intakes.
  ctx.fillStyle = '#101218';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.02, s * bw * 0.95);
    ctx.lineTo(-L * 0.12, s * bw * 0.92);
    ctx.lineTo(-L * 0.12, s * bw * 0.6);
    ctx.closePath();
    ctx.fill();
  }
  // Tiny cockpit canopy near the front.
  const kx = L * 0.2;
  ctx.fillStyle = glass(ctx, kx + L * 0.06, kx - L * 0.06);
  ctx.beginPath();
  ctx.ellipse(kx, 0, L * 0.06, bw * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.08);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(kx + L * 0.02, -bw * 0.2, L * 0.02, bw * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Jet nozzle at the tail: dark ring with orange inner glow (solid fills).
  const nr = Math.min(bw * 0.85, L * 0.06);
  const nx = -L / 2 + nr;
  ctx.fillStyle = '#1a1c22';
  ctx.beginPath();
  ctx.arc(nx, 0, nr, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.08);
  ctx.fillStyle = '#ff5a1f';
  ctx.beginPath();
  ctx.arc(nx, 0, nr * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc24a';
  ctx.beginPath();
  ctx.arc(nx, 0, nr * 0.38, 0, Math.PI * 2);
  ctx.fill();
  // Tall tail fin: a thin blade down the centre at the rear.
  const fw = Math.max(0.1, W * 0.03);
  ctx.fillStyle = p.dark;
  ctx.beginPath();
  ctx.moveTo(-L * 0.08, 0);
  ctx.lineTo(-L * 0.2, -fw / 2);
  ctx.lineTo(nx + nr * 0.6, -fw / 2);
  ctx.lineTo(nx + nr * 0.6, fw / 2);
  ctx.lineTo(-L * 0.2, fw / 2);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 0.06);
  ctx.fillStyle = p.accent;
  ctx.fillRect(-L * 0.36, -fw * 0.25, L * 0.1, fw * 0.5);
};

export const BODIES: Record<string, BodyDraw> = { van, wedge, lemans, bubble, stockcar, jetcar };

export const PAINTS: Record<string, Paint> = {
  van: { body: '#e8e2d4', dark: '#8c8576', accent: '#ff7a1a' },
  wedge: { body: '#15161f', dark: '#07080d', accent: '#00f0ff' },
  lemans: { body: '#f0f0f0', dark: '#8a8f99', accent: '#ff2d55' },
  bubble: { body: '#7fd3c7', dark: '#3a7f75', accent: '#fff6e0' },
  stockcar: { body: '#ffb800', dark: '#a36f00', accent: '#1446d8' },
  jetcar: { body: '#c8ccd6', dark: '#5d6372', accent: '#ff5a1f' },
};
