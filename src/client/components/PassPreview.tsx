// Feed-card animation: tonight's pass in the race's anime style, with a car
// lapping the centre line (never the Engineer's line: no spoilers). The road
// is drawn once into a cached layer; each frame only adds the car, its
// headlights and trail. It pauses off-screen and stays still for reduced motion.
import { useEffect, useRef } from 'react';

type P = { x: number; y: number };

const INK = '#05060c';

export const PassPreview = ({ pts, width, size = 210 }: { pts: number[]; width: number; size?: number }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const path: P[] = [];
    for (let i = 0; i + 1 < pts.length; i += 2) path.push({ x: (pts[i] ?? 0) / 10, y: (pts[i + 1] ?? 0) / 10 });
    if (path.length < 4) return;

    // Fit the track into the canvas.
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of path) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    const m = width * 0.9;
    x0 -= m;
    y0 -= m;
    x1 += m;
    y1 += m;
    const aspect = (x1 - x0) / (y1 - y0);
    const cssW = aspect >= 1 ? size : Math.round(size * aspect);
    const cssH = aspect >= 1 ? Math.round(size / aspect) : size;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    cv.style.width = `${cssW}px`;
    cv.style.height = `${cssH}px`;
    const s = (cssW * dpr) / (x1 - x0);
    const tf = () => ctx.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);

    // Arc length and a plausible speed profile: slower where the road bends.
    const n = path.length;
    const seg: number[] = [0];
    for (let i = 1; i < n; i++) seg.push((seg[i - 1] ?? 0) + Math.hypot((path[i] as P).x - (path[i - 1] as P).x, (path[i] as P).y - (path[i - 1] as P).y));
    const bend: number[] = path.map((_, i) => {
      const a = path[Math.max(0, i - 3)] as P;
      const b = path[i] as P;
      const c = path[Math.min(n - 1, i + 3)] as P;
      const h1 = Math.atan2(b.y - a.y, b.x - a.x);
      const h2 = Math.atan2(c.y - b.y, c.x - b.x);
      let d = Math.abs(h2 - h1);
      if (d > Math.PI) d = Math.PI * 2 - d;
      return d;
    });
    // Time at each point: dt = ds / v, with v falling in corners.
    const tAt: number[] = [0];
    for (let i = 1; i < n; i++) {
      const v = 1 / (1 + (bend[i] ?? 0) * 9);
      tAt.push((tAt[i - 1] ?? 0) + ((seg[i] ?? 0) - (seg[i - 1] ?? 0)) / v);
    }
    const lapT = tAt[n - 1] ?? 1;
    const DRIVE = 4.6; // seconds per lap
    const HOLD = 1.3; // pause at the flag

    // Static layer: the pass in the race's palette.
    const layer = document.createElement('canvas');
    layer.width = cv.width;
    layer.height = cv.height;
    const lc = layer.getContext('2d');
    if (lc) {
      lc.fillStyle = '#0d1122';
      lc.fillRect(0, 0, layer.width, layer.height);
      lc.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
      // Neon city blocks off the road, and floodlights along it
      let seed = Math.round(path[0]!.x * 31 + path[0]!.y * 17) || 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const neon = ['#ff3fa4', '#3ff0ff', '#ffb547', '#9d7bff'];
      const roofs = ['#1c2140', '#222848', '#272d50'];
      const clearOfRoad = (x: number, y: number, m: number) => {
        for (let q = 0; q < n; q += 3) if (Math.hypot((path[q] as P).x - x, (path[q] as P).y - y) < m) return false;
        return true;
      };
      const cell = 26;
      for (let gy = y0; gy < y1; gy += cell) {
        for (let gx = x0; gx < x1; gx += cell) {
          const bw = cell - 5 - rnd() * 6;
          const bh = cell - 5 - rnd() * 6;
          const bx = gx + 2;
          const by = gy + 2;
          const m = width * 0.5 + 8;
          if (![[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh], [bx + bw / 2, by + bh / 2]].every(([x, y]) => clearOfRoad(x as number, y as number, m))) continue;
          lc.fillStyle = roofs[Math.floor(rnd() * roofs.length)] as string;
          lc.fillRect(bx, by, bw, bh);
          lc.strokeStyle = INK;
          lc.lineWidth = 1;
          lc.strokeRect(bx, by, bw, bh);
          if (rnd() < 0.4) {
            lc.strokeStyle = neon[Math.floor(rnd() * neon.length)] as string;
            lc.lineWidth = 0.9;
            lc.strokeRect(bx + 2, by + 2, bw - 4, bh - 4);
          }
        }
      }
      for (let q = 6; q < n; q += 40) {
        const a = path[Math.max(0, q - 1)] as P;
        const b = path[Math.min(n - 1, q + 1)] as P;
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const side = (q / 40) % 2 < 1 ? 1 : -1;
        const fx = (path[q] as P).x - ((b.y - a.y) / l) * (width * 0.5 + 6) * side;
        const fy = (path[q] as P).y + ((b.x - a.x) / l) * (width * 0.5 + 6) * side;
        lc.fillStyle = 'rgba(255,248,225,0.25)';
        lc.beginPath();
        lc.arc(fx, fy, 5, 0, Math.PI * 2);
        lc.fill();
        lc.fillStyle = '#fffbe9';
        lc.fillRect(fx - 1.6, fy - 1.6, 3.2, 3.2);
      }
      const road = () => {
        lc.beginPath();
        path.forEach((p, i) => (i ? lc.lineTo(p.x, p.y) : lc.moveTo(p.x, p.y)));
      };
      lc.lineJoin = 'round';
      lc.lineCap = 'round';
      road();
      lc.strokeStyle = INK;
      lc.lineWidth = width + 8;
      lc.stroke();
      lc.strokeStyle = '#2a2e3d';
      lc.lineWidth = width;
      lc.stroke();
      lc.strokeStyle = '#30354a';
      lc.lineWidth = width * 0.46;
      lc.stroke();
      lc.strokeStyle = 'rgba(207,213,226,0.8)';
      lc.lineWidth = width + 3;
      lc.globalCompositeOperation = 'destination-over';
      lc.stroke();
      lc.globalCompositeOperation = 'source-over';
      // Start (green) and the chequered flag
      const a = path[0] as P;
      const z = path[n - 1] as P;
      lc.fillStyle = '#4dffa0';
      lc.beginPath();
      lc.arc(a.x, a.y, width * 0.28, 0, Math.PI * 2);
      lc.fill();
      const cs = width * 0.22;
      for (let r = -2; r < 2; r++)
        for (let c = -2; c < 2; c++) {
          lc.fillStyle = (r + c) % 2 === 0 ? '#f4f4f4' : '#111';
          lc.fillRect(z.x + c * cs, z.y + r * cs, cs, cs);
        }
      // Night vignette
      lc.setTransform(1, 0, 0, 1, 0, 0);
      const g = lc.createRadialGradient(layer.width / 2, layer.height / 2, Math.min(layer.width, layer.height) * 0.25, layer.width / 2, layer.height / 2, Math.max(layer.width, layer.height) * 0.7);
      g.addColorStop(0, 'rgba(5,6,24,0)');
      g.addColorStop(1, 'rgba(5,6,24,0.55)');
      lc.fillStyle = g;
      lc.fillRect(0, 0, layer.width, layer.height);
    }

    const posAt = (t: number) => {
      const target = Math.max(0, Math.min(1, t)) * lapT;
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if ((tAt[mid] ?? 0) < target) lo = mid;
        else hi = mid;
      }
      const a = path[lo] as P;
      const b = path[hi] as P;
      const span = (tAt[hi] ?? 0) - (tAt[lo] ?? 0) || 1;
      const u = (target - (tAt[lo] ?? 0)) / span;
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, h: Math.atan2(b.y - a.y, b.x - a.x), i: lo };
    };

    const draw = (clock: number) => {
      const cyc = clock % (DRIVE + HOLD);
      const u = Math.min(1, cyc / DRIVE);
      const p = posAt(u);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(layer, 0, 0);
      tf();
      // Trail: the last stretch of road behind the car, glowing amber
      const from = Math.max(0, p.i - 70);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,181,71,0.9)';
      ctx.lineWidth = Math.max(1.6, width * 0.1);
      ctx.beginPath();
      for (let i = from; i <= p.i; i++) {
        const q = path[i] as P;
        if (i === from) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      }
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      // Headlight cone in two hard cel bands
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.h);
      const L = width * 0.62;
      for (const [reach, alpha] of [
        [width * 2.4, 0.13],
        [width * 1.5, 0.16],
      ] as const) {
        ctx.fillStyle = `rgba(255,244,214,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(L * 0.5, -L * 0.25);
        ctx.lineTo(L * 0.5 + reach, -reach * 0.42);
        ctx.lineTo(L * 0.5 + reach, reach * 0.42);
        ctx.lineTo(L * 0.5, L * 0.25);
        ctx.closePath();
        ctx.fill();
      }
      // The car: an ink-outlined wedge in the GT's white and blue
      ctx.fillStyle = INK;
      ctx.fillRect(-L * 0.6, -L * 0.36, L * 1.2, L * 0.72);
      ctx.fillStyle = '#e9eef4';
      ctx.fillRect(-L * 0.5, -L * 0.27, L, L * 0.54);
      ctx.fillStyle = '#1d6fe0';
      ctx.fillRect(-L * 0.5, -L * 0.07, L, L * 0.14);
      ctx.restore();
      // Flag flash when the car arrives
      if (cyc > DRIVE) {
        const k = 1 - (cyc - DRIVE) / HOLD;
        const z = path[n - 1] as P;
        ctx.strokeStyle = `rgba(255,236,190,${k})`;
        ctx.lineWidth = Math.max(1, width * 0.08);
        const r = width * (0.6 + (1 - k) * 1.6);
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(z.x + Math.cos(ang) * r * 0.55, z.y + Math.sin(ang) * r * 0.55);
          ctx.lineTo(z.x + Math.cos(ang) * r, z.y + Math.sin(ang) * r);
          ctx.stroke();
        }
      }
    };

    const reducedMotion = (() => {
      try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch {
        return false;
      }
    })();
    if (reducedMotion) {
      draw(DRIVE * 0.35);
      return;
    }

    let raf = 0;
    let visible = true;
    let last = performance.now();
    let clock = 0;
    let acc = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (visible && !document.hidden) {
        clock += dt;
        acc += dt;
        // 30 fps is plenty for a feed card and halves its cost.
        if (acc >= 1 / 31) {
          acc = 0;
          draw(clock);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    draw(0);
    raf = requestAnimationFrame(tick);
    let io: IntersectionObserver | null = null;
    try {
      io = new IntersectionObserver((es) => {
        visible = es.some((e) => e.isIntersecting);
      });
      io.observe(cv);
    } catch {
      io = null;
    }
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
    };
  }, [pts, width, size]);

  return <canvas ref={ref} aria-hidden="true" style={{ borderRadius: 14, boxShadow: '0 0 0 2px #05060c, 0 0 24px rgba(255,155,61,0.18)' }} />;
};
