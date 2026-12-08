import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { CARS, WORLD, checkTrack, makeTrack, resample, smooth, trackName } from '../../shared/apex';
import type { CarId, Pt, Track, TrackIssue } from '../../shared/apex';
import type { BuildRequest } from '../../shared/api';
import { encodeCenter } from '../../shared/views';
import { IconRain, IconTrash } from '../components/Icons';

export const BUILD_WIDTH = 42;

const ISSUE: Record<TrackIssue, string> = {
  bounds: 'Keep the road inside the map',
  overlap: 'The road touches itself. Leave a gap',
  tight: 'A corner is too tight for the road. Widen it',
  short: 'Too short. Keep drawing',
  long: 'Too long. Start again shorter',
};

const toTrack = (raw: Pt[]): Track | null => {
  if (raw.length < 4) return null;
  return makeTrack(smooth(resample(raw, 2), 10, 4), BUILD_WIDTH);
};

export const Builder = ({
  remaining,
  busy,
  onPublish,
  onCancel,
}: {
  remaining: number;
  busy: boolean;
  onPublish: (req: BuildRequest) => void;
  onCancel: () => void;
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [raw, setRaw] = useState<Pt[]>([]);
  const [car, setCar] = useState<CarId>('gt');
  const [wet, setWet] = useState(false);
  const [seed, setSeed] = useState(() => String(Math.floor(Math.random() * 1e9)));
  const name = useMemo(() => trackName(seed), [seed]);
  const track = useMemo(() => toTrack(raw), [raw]);
  const issue = track ? checkTrack(track) : null;
  const drawing = useRef(false);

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
      const s = Math.min((r.width - 12) / WORLD.w, (r.height - 12) / WORLD.h);
      const ox = (r.width - WORLD.w * s) / 2;
      const oy = (r.height - WORLD.h * s) / 2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#080a16';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
      // The city you are laying a street circuit through
      ctx.fillStyle = '#0e1124';
      ctx.fillRect(0, 0, WORLD.w, WORLD.h);
      let seed = 11;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const roofs = ['#171c36', '#1b2140', '#1f2544'];
      for (let gy = 4; gy < WORLD.h; gy += 34) {
        for (let gx = 4; gx < WORLD.w; gx += 34) {
          const w = 22 + rnd() * 6;
          const h = 22 + rnd() * 6;
          ctx.fillStyle = roofs[Math.floor(rnd() * roofs.length)] as string;
          ctx.fillRect(gx, gy, w, h);
          if (rnd() < 0.25) {
            ctx.strokeStyle = rnd() < 0.5 ? 'rgba(255,63,164,0.35)' : 'rgba(63,240,255,0.3)';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(gx + 2, gy + 2, w - 4, h - 4);
          }
        }
      }
      ctx.strokeStyle = 'rgba(150,170,255,0.06)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let x = 0; x <= WORLD.w; x += 40) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD.h);
      }
      for (let y = 0; y <= WORLD.h; y += 40) {
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD.w, y);
      }
      ctx.stroke();
      const t = track;
      if (t) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        t.center.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.strokeStyle = '#05060c';
        ctx.lineWidth = BUILD_WIDTH + 6;
        ctx.stroke();
        ctx.strokeStyle = issue ? '#4a2622' : '#2a2e3d';
        ctx.lineWidth = BUILD_WIDTH;
        ctx.stroke();
        ctx.strokeStyle = issue ? '#5a2c27' : '#30354a';
        ctx.lineWidth = BUILD_WIDTH * 0.46;
        ctx.stroke();
        ctx.strokeStyle = issue ? 'rgba(255,90,60,0.8)' : 'rgba(255,181,71,0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        t.center.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);
        const a = t.center[0] as Pt;
        const b = t.center[t.center.length - 1] as Pt;
        ctx.fillStyle = '#4dffa0';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4f4f4';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (raw.length > 0) {
        ctx.strokeStyle = 'rgba(255,181,71,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        raw.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [track, raw, issue]);

  const toWorld = (e: ReactPointerEvent<HTMLCanvasElement>): Pt => {
    const cv = e.currentTarget;
    const r = cv.getBoundingClientRect();
    const s = Math.min((r.width - 12) / WORLD.w, (r.height - 12) / WORLD.h);
    const ox = (r.width - WORLD.w * s) / 2;
    const oy = (r.height - WORLD.h * s) / 2;
    return { x: (e.clientX - r.left - ox) / s, y: (e.clientY - r.top - oy) / s };
  };

  const len = track ? Math.round(track.length * 0.5) : 0;
  const ready = track !== null && issue === null;

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 pt-2 pb-2 flex items-center gap-2 flex-wrap">
        <span className="font-black italic">{name}</span>
        <button type="button" className="btn btn-quiet" style={{ minHeight: 30, padding: '2px 8px' }} onClick={() => setSeed(String(Math.floor(Math.random() * 1e9)))}>
          New name
        </button>
        <span className="ml-auto text-[12px]" style={{ color: 'var(--muted)' }}>
          {remaining} left today
        </span>
      </div>
      <div className="px-3 pb-2 flex items-center gap-1.5 flex-wrap">
        {(Object.keys(CARS) as CarId[]).map((id) => (
          <button
            type="button"
            key={id}
            className="pill"
            aria-pressed={car === id}
            onClick={() => setCar(id)}
            style={{ cursor: 'pointer', minHeight: 30, borderColor: car === id ? CARS[id].color : undefined, color: car === id ? CARS[id].color : 'var(--muted)' }}
          >
            {CARS[id].name}
          </button>
        ))}
        <button type="button" className={`pill ${wet ? 'wet' : ''}`} aria-pressed={wet} onClick={() => setWet((w) => !w)} style={{ cursor: 'pointer', minHeight: 30, color: wet ? undefined : 'var(--muted)' }}>
          <IconRain size={12} /> {wet ? 'Wet' : 'Dry'}
        </button>
      </div>
      <div className="flex-1 relative min-h-0">
        <canvas
          ref={ref}
          className="race"
          aria-label="Track builder. Draw a road from start to finish."
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = true;
            setRaw([toWorld(e)]);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const q = toWorld(e);
            setRaw((r) => {
              const last = r[r.length - 1];
              if (last && Math.hypot(q.x - last.x, q.y - last.y) < 2) return r;
              return [...r, q];
            });
          }}
          onPointerUp={() => {
            drawing.current = false;
          }}
        />
        <div className={`hint-bar ${raw.length < 2 ? '' : issue ? 'warn' : 'ok'}`}>
          {raw.length < 2 ? 'Draw a road in one stroke: start → finish' : issue ? ISSUE[issue] : `Raceable · ${len} m`}
        </div>
      </div>
      <div className="flex items-center gap-2 px-3 py-2.5" style={{ borderTop: '1px solid var(--line)' }}>
        <button type="button" className="btn btn-ghost" onClick={() => setRaw([])} aria-label="Clear track" disabled={raw.length === 0}>
          <IconTrash />
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-go flex-1"
          disabled={!ready || busy || remaining === 0}
          onClick={() => track && onPublish({ center: encodeCenter(track), car, wet, name })}
        >
          {busy ? 'The Engineer is testing…' : 'Publish track'}
        </button>
      </div>
    </div>
  );
};
