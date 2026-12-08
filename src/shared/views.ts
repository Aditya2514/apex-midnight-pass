// Helpers shared by the server and the client for turning engine data into
// compact API payloads and back.
import { decodeLine, makeTrack, runLine } from './apex';
import type { Conditions, Pt, RunResult, Track } from './apex';
import type { EngineerProfile, TrackView } from './api';

/** Compact pace profile of a run (every 3rd sample). */
export const profileOf = (r: RunResult): EngineerProfile => {
  const s: number[] = [];
  const t: number[] = [];
  const v: number[] = [];
  for (let i = 0; i < r.path.length; i += 3) {
    s.push(Math.round((r.progress[i] ?? 0) * 10) / 10);
    t.push(Math.round((r.t[i] ?? 0) * 1000) / 1000);
    v.push(Math.round((r.v[i] ?? 0) * 10) / 10);
  }
  const last = r.path.length - 1;
  s.push(Math.round((r.progress[last] ?? 0) * 10) / 10);
  t.push(Math.round((r.t[last] ?? 0) * 1000) / 1000);
  v.push(Math.round((r.v[last] ?? 0) * 10) / 10);
  return { time: r.time, s, t, v };
};

/** A RunResult-shaped object from a profile, for live deltas when the line itself is hidden. */
export const profileRun = (p: EngineerProfile): RunResult => ({
  ok: true,
  path: [],
  v: p.v,
  t: p.t,
  ax: [],
  ay: [],
  grip: [],
  progress: p.s,
  time: p.time,
});

export const trackFromView = (v: TrackView): Track => {
  const pts = decodeLine(v.center) ?? [];
  return makeTrack(pts, v.width);
};

export const encodeCenter = (t: Track): number[] => {
  const out: number[] = [];
  for (let i = 0; i < t.center.length; i += 2) {
    const p = t.center[i] as Pt;
    out.push(Math.round(p.x * 10), Math.round(p.y * 10));
  }
  const last = t.center[t.center.length - 1] as Pt;
  out.push(Math.round(last.x * 10), Math.round(last.y * 10));
  return out;
};

/** Decimated outline for thumbnails. */
export const previewOf = (t: Track, every = 8): number[] => {
  const out: number[] = [];
  for (let i = 0; i < t.center.length; i += every) {
    const p = t.center[i] as Pt;
    out.push(Math.round(p.x), Math.round(p.y));
  }
  const last = t.center[t.center.length - 1] as Pt;
  out.push(Math.round(last.x), Math.round(last.y));
  return out;
};

export const runEncoded = (track: Track, line: number[], cond: Conditions): RunResult | null => {
  const pts = decodeLine(line);
  return pts ? runLine(track, pts, cond) : null;
};
