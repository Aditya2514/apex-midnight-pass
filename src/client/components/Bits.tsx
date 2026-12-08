import { CARS, MEDAL_RATIOS } from '../../shared/apex';
import type { Conditions, Medal } from '../../shared/apex';
import { IconRain } from './Icons';

export const MEDAL_NAME: Record<Medal, string> = {
  apex: 'Apex',
  gold: 'Gold',
  silver: 'Silver',
  bronze: 'Bronze',
  finish: 'Finished',
};

export const MedalBadge = ({ medal, size = 18 }: { medal: Medal | null; size?: number }) =>
  medal ? (
    <span
      className={`medal medal-${medal}`}
      style={{ width: size, height: size, fontSize: size * 0.5 }}
      aria-label={`${MEDAL_NAME[medal]} medal`}
      title={`${MEDAL_NAME[medal]} medal`}
    >
      {medal === 'finish' ? '✓' : MEDAL_NAME[medal][0]}
    </span>
  ) : null;

export const ConditionsPills = ({ c }: { c: Conditions }) => (
  <>
    <span className="pill pill-car" style={{ color: CARS[c.car].color }}>
      {CARS[c.car].name}
    </span>
    {c.wet && (
      <span className="pill wet">
        <IconRain size={12} /> Wet
      </span>
    )}
  </>
);

export const Tries = ({ used, max }: { used: number; max: number }) => (
  <span className="tries" aria-label={`${used} of ${max} tries used`}>
    {Array.from({ length: max }, (_, i) => (
      <i key={i} className={i < used ? 'used' : ''} />
    ))}
  </span>
);

/** SVG outline of a track from flat [x,y,...] in world units (scale given). */
export const TrackThumb = ({
  pts,
  width,
  size,
  scale = 1,
  glow = false,
}: {
  pts: number[];
  width: number;
  size: number;
  scale?: number;
  glow?: boolean;
}) => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < pts.length; i += 2) {
    xs.push((pts[i] ?? 0) / scale);
    ys.push((pts[i + 1] ?? 0) / scale);
  }
  if (xs.length < 2) return null;
  const minX = Math.min(...xs) - width;
  const maxX = Math.max(...xs) + width;
  const minY = Math.min(...ys) - width;
  const maxY = Math.max(...ys) + width;
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${(ys[i] ?? 0).toFixed(1)}`).join(' ');
  const vb = `${minX} ${minY} ${maxX - minX} ${maxY - minY}`;
  const aspect = (maxX - minX) / (maxY - minY);
  const w = aspect >= 1 ? size : size * aspect;
  const h = aspect >= 1 ? size / aspect : size;
  return (
    <svg width={w} height={h} viewBox={vb} aria-hidden="true" style={glow ? { filter: 'drop-shadow(0 0 6px rgba(255,181,71,0.45))' } : undefined}>
      <path d={d} fill="none" stroke="#2b3038" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="rgba(255,181,71,0.85)" strokeWidth={Math.max(2, width * 0.12)} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={xs[0]} cy={ys[0]} r={width * 0.3} fill="#4dffa0" />
      <circle cx={xs[xs.length - 1]} cy={ys[ys.length - 1]} r={width * 0.3} fill="#f4f4f4" />
    </svg>
  );
};

export const MedalLadder = ({ engineer }: { engineer: number }) => (
  <div className="grid grid-cols-4 gap-1.5 text-center">
    {(['apex', 'gold', 'silver', 'bronze'] as const).map((m) => (
      <div key={m} className="panel py-1.5 flex flex-col items-center gap-0.5">
        <MedalBadge medal={m} size={16} />
        <span className="mono text-[12px] font-bold">{(engineer * MEDAL_RATIOS[m]).toFixed(2)}</span>
      </div>
    ))}
  </div>
);
