import { useEffect, useRef } from 'react';
import type { RunResult } from '../../shared/apex';
import type { EngineerProfile } from '../../shared/api';
import type { Corner } from '../race/world';

/** Per corner: time lost to the Engineer, minimum speeds, and how often your speed sawtoothed (weaving). */
export type CornerLoss = { label: string; loss: number; yourMin: number; engMin: number; dips: number };

/** Count separate slow-downs of at least 1.2 m/s between progress a and b: one is braking, three or more is a weaving line. */
const dipsIn = (prog: number[], v: number[], a: number, b: number): number => {
  let dips = 0;
  let peak = -Infinity;
  let falling = false;
  for (let i = 0; i < prog.length; i++) {
    const s = prog[i] ?? 0;
    if (s < a) continue;
    if (s > b) break;
    const x = v[i] ?? 0;
    if (x > peak) {
      peak = x;
      falling = false;
    } else if (!falling && peak - x >= 1.2) {
      dips++;
      falling = true;
    } else if (falling && x > (v[i - 1] ?? x)) {
      peak = x;
      falling = false;
    }
  }
  return dips;
};

const tAt = (prog: number[], t: number[], s: number): number => {
  if (prog.length === 0) return 0;
  if (s <= (prog[0] ?? 0)) return t[0] ?? 0;
  let lo = 0;
  let hi = prog.length - 1;
  if (s >= (prog[hi] ?? 0)) return t[hi] ?? 0;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((prog[mid] ?? 0) <= s) lo = mid;
    else hi = mid;
  }
  const a = prog[lo] ?? 0;
  const b = prog[hi] ?? a;
  const u = b > a ? (s - a) / (b - a) : 0;
  return (t[lo] ?? 0) + ((t[hi] ?? 0) - (t[lo] ?? 0)) * u;
};

const minIn = (prog: number[], v: number[], a: number, b: number): number => {
  let m = Infinity;
  for (let i = 0; i < prog.length; i++) {
    const s = prog[i] ?? 0;
    if (s >= a && s <= b) m = Math.min(m, v[i] ?? Infinity);
  }
  return Number.isFinite(m) ? m : 0;
};

/** Where did the time go? Per-corner loss against the Engineer. */
export const cornerLosses = (you: RunResult, eng: EngineerProfile, corners: Corner[]): CornerLoss[] => {
  const reach = you.progress[you.progress.length - 1] ?? 0;
  const out: CornerLoss[] = [];
  for (const c of corners) {
    const a = Math.max(0, c.from - 24);
    const b = c.to + 26;
    if (b > reach) continue;
    const yours = tAt(you.progress, you.t, b) - tAt(you.progress, you.t, a);
    const theirs = tAt(eng.s, eng.t, b) - tAt(eng.s, eng.t, a);
    out.push({
      label: c.label,
      loss: yours - theirs,
      yourMin: minIn(you.progress, you.v, c.from, c.to) * 3.6,
      engMin: minIn(eng.s, eng.v, c.from, c.to) * 3.6,
      dips: dipsIn(you.progress, you.v, a, b),
    });
  }
  return out;
};

export const Telemetry = ({
  you,
  eng,
  best,
  corners,
  length,
  focus,
}: {
  you: RunResult;
  eng: EngineerProfile;
  best: RunResult | null;
  corners: Corner[];
  length: number;
  focus: string | null;
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = r.width;
      const H = r.height;
      const pad = { l: 30, r: 8, t: 8, b: 16 };
      const vMax = Math.max(...eng.v, ...you.v, 1) * 3.6 * 1.08;
      const X = (s: number) => pad.l + (s / length) * (W - pad.l - pad.r);
      const Y = (kmh: number) => H - pad.b - (kmh / vMax) * (H - pad.t - pad.b);
      ctx.clearRect(0, 0, W, H);
      // corner bands
      ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const c of corners) {
        const isFocus = c.label === focus;
        ctx.fillStyle = isFocus ? 'rgba(255,90,60,0.16)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(X(c.from), pad.t, Math.max(2, X(c.to) - X(c.from)), H - pad.t - pad.b);
        ctx.fillStyle = isFocus ? '#ff9a85' : 'rgba(200,215,230,0.45)';
        ctx.fillText(c.label, (X(c.from) + X(c.to)) / 2, H - 4);
      }
      // grid
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.fillStyle = 'rgba(200,215,230,0.5)';
      ctx.textAlign = 'right';
      for (const k of [50, 100, 150, 200, 250]) {
        if (k > vMax) break;
        ctx.beginPath();
        ctx.moveTo(pad.l, Y(k));
        ctx.lineTo(W - pad.r, Y(k));
        ctx.stroke();
        ctx.fillText(String(k), pad.l - 4, Y(k) + 3);
      }
      const line = (prog: number[], v: number[], color: string, width: number, dash: number[]) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(dash);
        ctx.beginPath();
        prog.forEach((s, i) => {
          const x = X(s);
          const y = Y((v[i] ?? 0) * 3.6);
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      };
      line(eng.s, eng.v, 'rgba(255,215,90,0.9)', 1.5, [4, 3]);
      if (best) line(best.progress, best.v, 'rgba(200,170,255,0.7)', 1.2, [2, 2]);
      line(you.progress, you.v, '#4dd8ff', 2, []);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [you, eng, best, corners, length, focus]);
  return (
    <div>
      <canvas ref={ref} style={{ width: '100%', height: 120, display: 'block' }} aria-label="Speed trace: you against the Engineer" role="img" />
      <div className="flex gap-3 text-[11px] mt-1" style={{ color: 'var(--muted)' }}>
        <span>
          <span style={{ color: '#4dd8ff' }}>━</span> You
        </span>
        <span>
          <span style={{ color: 'rgba(255,215,90,0.9)' }}>┅</span> Engineer
        </span>
        {best && (
          <span>
            <span style={{ color: 'rgba(200,170,255,0.9)' }}>┈</span> Your best
          </span>
        )}
        <span className="ml-auto">speed km/h</span>
      </div>
    </div>
  );
};
