// Reliability audit: fuzzing, a full year of tracks, determinism, invariants, day rollover.
// Run with: npx tsx --test src/shared/reliability.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CARS,
  LAUNCH_DAY,
  MAX_TRIES,
  addDays,
  checkTrack,
  decodeLine,
  encodeLine,
  engineerLine,
  medalFor,
  medalTimes,
  mulberry32,
  planForDay,
  assistPoint,
  fitLine,
  isGeneratedName,
  quantize,
  resample,
  runLine,
} from './apex';
import type { Pt, RunResult, Track } from './apex';
import { Game } from './game';
import type { Who } from './game';
import { MemKV } from '../preview/memkv';
import { encodeCenter, trackFromView } from './views';
import type { TrackView } from './api';

const finite = (xs: number[]) => xs.every((x) => Number.isFinite(x));

const checkRun = (r: RunResult, track: Track, label: string) => {
  for (const [name, arr] of [['v', r.v], ['t', r.t], ['ax', r.ax], ['ay', r.ay], ['grip', r.grip], ['progress', r.progress]] as const) {
    assert.ok(finite(arr), `${label}: ${name} finite`);
  }
  assert.ok(Number.isFinite(r.time) && r.time >= 0, `${label}: time ${r.time}`);
  for (let i = 1; i < r.t.length; i++) assert.ok((r.t[i] ?? 0) >= (r.t[i - 1] ?? 0), `${label}: time runs forward`);
  assert.ok(r.v.every((v) => v >= 0), `${label}: no negative speed`);
  assert.ok(r.grip.every((g) => g >= 0 && g <= 1.0001), `${label}: grip within the friction circle`);
  for (const p of r.path) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `${label}: path finite`);
  if (r.ok) {
    assert.ok(r.time > 0, `${label}: ok run takes time`);
    assert.ok((r.progress[r.progress.length - 1] ?? 0) >= track.length - 1, `${label}: ok run reaches the flag`);
  }
};

test('a year of daily tracks: all generate, none use the emergency layout, all pass the raceability check', () => {
  const issues: string[] = [];
  for (let i = 0; i < 366; i++) {
    const day = addDays(LAUNCH_DAY, i);
    const p = planForDay(day);
    if (p.track.fallback) issues.push(`${day} fallback`);
    const why = checkTrack(p.track);
    if (why) issues.push(`${day} ${why}`);
    // The wire round-trip keeps the track valid and the same length.
    const t2 = trackFromView({ center: encodeCenter(p.track), width: p.track.width } as TrackView);
    if (Math.abs(t2.length - p.track.length) > 1.5) issues.push(`${day} round-trip length ${p.track.length} → ${t2.length}`);
    // The centre line always finishes: no day is impossible.
    // Drawn like a player: auto-extended a few units past the flag.
    const c = resample(t2.center, 2);
    const e = c[c.length - 1]!;
    const q = c[c.length - 3]!;
    const r = runLine(t2, [...c, { x: e.x + (e.x - q.x) * 2, y: e.y + (e.y - q.y) * 2 }], p.conditions);
    if (!r.ok) issues.push(`${day} centre line fails (${r.reason})`);
    checkRun(r, t2, day);
  }
  assert.deepEqual(issues, []);
});

test('track names and numbers are unique and stable', () => {
  const names = new Set<string>();
  for (let i = 0; i < 120; i++) {
    const d = addDays(LAUNCH_DAY, i);
    const a = planForDay(d);
    const b = planForDay(d);
    assert.equal(a.name, b.name);
    assert.equal(a.number, i + 1);
    assert.deepEqual(encodeCenter(a.track), encodeCenter(b.track));
    names.add(a.name);
  }
  assert.equal(names.size, 120, `only ${names.size} distinct names in 120 days`);
  const year = new Set(Array.from({ length: 300 }, (_, i) => planForDay(addDays(LAUNCH_DAY, i)).name));
  assert.equal(year.size, 300, 'no repeats in 300 days');
  for (const n of year) assert.ok(isGeneratedName(n), n);
});

test('fuzz: 3,000 hostile and random lines never throw and never produce NaN', () => {
  const rng = mulberry32(1234);
  const plan = planForDay('2026-12-05');
  const t = trackFromView({ center: encodeCenter(plan.track), width: plan.track.width } as TrackView);
  const c = t.center;
  const gens: ((i: number) => Pt[])[] = [
    () => Array.from({ length: 2 + Math.floor(rng() * 400) }, () => ({ x: rng() * 400 - 20, y: rng() * 700 - 30 })), // scribble
    () => {
      const amp = rng() * 30;
      return c.filter((_, i) => i % 3 === 0).map((p) => ({ x: p.x + (rng() - 0.5) * amp, y: p.y + (rng() - 0.5) * amp })); // shaky hand
    },
    () => Array.from({ length: 50 }, () => ({ ...(c[0] as Pt) })), // all one point
    () => [c[0] as Pt, c[0] as Pt, c[c.length - 1] as Pt], // jump
    () => c.slice(0, Math.floor(rng() * c.length)), // stops early
    () => [...c.slice(0, 300).filter((_, i) => i % 2 === 0), ...c.slice(0, 300).reverse().filter((_, i) => i % 2 === 0)], // U-turn
    () => c.map((p) => ({ x: p.x * 1e6, y: p.y })), // absurd values
    () => {
      const off = (rng() - 0.5) * t.width * 0.9;
      return c.filter((_, i) => i % 2 === 0).map((p, i, a) => {
        const q = a[Math.min(a.length - 1, i + 1)] as Pt;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const l = Math.hypot(dx, dy) || 1;
        return { x: p.x - (dy / l) * off, y: p.y + (dx / l) * off };
      }); // offset parallel line
    },
  ];
  let ok = 0;
  for (let i = 0; i < 3000; i++) {
    const g = gens[i % gens.length]!;
    const raw = quantize(g(i));
    const enc = encodeLine(raw);
    const dec = decodeLine(enc);
    if (!dec) continue; // rejected before simulation
    for (const cond of [plan.conditions, { car: 'kart' as const, wet: true }, { car: 'proto' as const, wet: false }]) {
      const r = runLine(t, dec, cond);
      checkRun(r, t, `gen ${i % gens.length} #${i}`);
      if (r.ok) ok++;
    }
  }
  assert.ok(ok > 50, `some fuzz lines finish (${ok})`);
});

test('physics invariants: no car beats its top speed and wet is always slower', () => {
  const plan = planForDay('2026-12-03');
  const t = trackFromView({ center: encodeCenter(plan.track), width: plan.track.width } as TrackView);
  const line = resample(t.center, 2);
  for (const car of ['kart', 'gt', 'proto'] as const) {
    const dry = runLine(t, line, { car, wet: false });
    const wet = runLine(t, line, { car, wet: true });
    assert.ok(dry.ok && wet.ok);
    assert.ok(wet.time > dry.time, `${car} wet slower`);
    const c = CARS[car];
    // Top speed where power = drag: P = 0.5 ρ CdA v³ (plus rolling resistance, ignored here: an upper bound).
    const vmax = Math.cbrt((2 * c.power) / (1.225 * c.cda));
    assert.ok(Math.max(...dry.v) <= vmax * 1.001, `${car} ${Math.max(...dry.v)} ≤ ${vmax}`);
  }
});

test('the client and the server get the same time for the same drawing', () => {
  const rng = mulberry32(99);
  for (const day of ['2026-12-01', '2026-12-04', '2026-12-06']) {
    const plan = planForDay(day);
    const center = encodeCenter(plan.track);
    const serverTrack = trackFromView({ center, width: plan.track.width } as TrackView);
    // The client builds its track from the JSON it received.
    const clientTrack = trackFromView(JSON.parse(JSON.stringify({ center, width: plan.track.width })) as TrackView);
    const eng = engineerLine(serverTrack, plan.conditions, 1500).line;
    for (let k = 0; k < 20; k++) {
      const drawn = eng.map((p) => ({ x: p.x + (rng() - 0.5) * 3, y: p.y + (rng() - 0.5) * 3 }));
      const raw = quantize(drawn); // what Race.tsx simulates locally
      const local = runLine(clientTrack, raw, plan.conditions);
      const wire = JSON.parse(JSON.stringify(encodeLine(raw))) as unknown;
      const server = runLine(serverTrack, decodeLine(wire)!, plan.conditions);
      assert.equal(local.ok, server.ok);
      assert.equal(local.time, server.time, `${day} #${k}`);
      assert.equal(local.reason, server.reason);
    }
  }
});

test('medal ladder is monotonic and matches the shown target times', () => {
  const eng = 30;
  const order = ['apex', 'gold', 'silver', 'bronze', 'finish'];
  let last = 0;
  for (let t = 25; t < 60; t += 0.01) {
    const m = order.indexOf(medalFor(t, eng));
    assert.ok(m >= last, `medal never improves as time gets slower (${t})`);
    last = m;
  }
  const tt = medalTimes(eng);
  assert.equal(medalFor(tt.apex, eng), 'apex');
  assert.equal(medalFor(tt.gold, eng), 'gold');
  assert.equal(medalFor(tt.bronze + 0.001, eng), 'finish');
});

test('leaderboard and medal tally stay consistent over 400 random runs from 40 players', async () => {
  const g = new Game(new MemKV());
  const key = `daily:${g.today()}`;
  const l = (await g.load(key))!;
  const eng = engineerLine(l.track, l.cond, 2500).line;
  const rng = mulberry32(7);
  const best = new Map<string, number>();
  for (let i = 0; i < 400; i++) {
    const u = Math.floor(rng() * 40);
    const who: Who = { userId: `t2_${u}`, username: `p${u}` };
    const shake = rng() * 9;
    const drawn = eng.map((p) => ({ x: p.x + (rng() - 0.5) * shake, y: p.y + (rng() - 0.5) * shake }));
    const r = await g.run(key, encodeLine(quantize(drawn)), who);
    if (r?.accepted && r.result.ok && r.result.time !== null) {
      best.set(who.userId!, Math.min(best.get(who.userId!) ?? Infinity, r.result.time));
    }
  }
  const st = await g.stats(key, {});
  assert.equal(st.racers, best.size, 'one leaderboard entry per finisher');
  const tally = Object.values(st.medals).reduce((a, b) => a + b, 0);
  assert.equal(tally, best.size, 'medal tally = racers');
  const expect: Record<string, number> = {};
  for (const t of best.values()) {
    const m = medalFor(t, l.view.engineer.time);
    expect[m] = (expect[m] ?? 0) + 1;
  }
  for (const [m, n] of Object.entries(st.medals)) assert.equal(n, expect[m] ?? 0, `${m} count`);
  const times = st.top.map((e) => e.time);
  assert.deepEqual([...times].sort((a, b) => a - b), times, 'top list sorted');
  assert.equal(st.top[0]?.time, Math.min(...best.values()));
  for (let u = 0; u < 40; u++) {
    const me = await g.me(l.view, { userId: `t2_${u}`, username: `p${u}` });
    assert.ok(me.tries <= MAX_TRIES);
  }
});

test('day rollover: yesterday becomes practice, streaks count consecutive days only', async () => {
  let now = Date.parse('2026-12-03T23:59:30Z');
  const g = new Game(new MemKV(), () => now);
  const who: Who = { userId: 't2_r', username: 'r' };
  const finish = async (key: string) => {
    const l = (await g.load(key))!;
    return g.run(key, encodeLine(quantize(engineerLine(l.track, l.cond, 1200).line)), who);
  };
  const d3 = 'daily:2026-12-03';
  assert.equal((await finish(d3))?.streak.current, 1);
  now = Date.parse('2026-12-04T00:00:05Z');
  // A run on the old post after midnight is practice and does not count.
  const late = await finish(d3);
  assert.equal(late?.accepted, false);
  assert.equal(await g.state('daily:2026-12-05', who), null, 'tomorrow is not visible yet');
  assert.equal((await finish('daily:2026-12-04'))?.streak.current, 2);
  now = Date.parse('2026-12-06T12:00:00Z'); // skipped the 5th
  const st = await g.streak(who);
  assert.equal(st.current, 0, 'a missed day breaks the shown streak');
  assert.equal(st.best, 2);
  assert.equal((await finish('daily:2026-12-06'))?.streak.current, 1);
});

test('the track cache is bounded', async () => {
  const g = new Game(new MemKV(), () => Date.parse('2027-06-01T12:00:00Z'));
  for (let i = 0; i < 70; i++) await g.load(`daily:${addDays('2027-06-01', -i)}`);
  const size = (g as unknown as { cache: Map<string, unknown> }).cache.size;
  assert.ok(size <= 48, `cache ${size}`);
});

test('fitLine: every drawing a finger can make is accepted by the server unchanged', () => {
  const rng = mulberry32(5);
  const plan = planForDay('2026-12-02');
  const t = trackFromView({ center: encodeCenter(plan.track), width: plan.track.width } as TrackView);
  const shapes: Pt[][] = [
    resample(t.center, 1.2), // normal careful drawing
    Array.from({ length: 9000 }, (_, i) => ({ x: 180 + Math.sin(i) * 8, y: 600 - i * 0.06 })), // very dense wiggle
    Array.from({ length: 4000 }, () => ({ x: rng() * 360, y: rng() * 640 })), // endless scribble
    [{ x: -5000, y: 3 }, { x: 9000, y: 9000 }, { x: 4, y: 4 }, { x: 5, y: 5 }], // dragged far outside the canvas
  ];
  for (const sh of shapes) {
    const f = fitLine(sh);
    const dec = decodeLine(encodeLine(f));
    assert.ok(dec, `accepted (${sh.length} points)`);
    assert.deepEqual(runLine(t, dec, plan.conditions).time, runLine(t, f, plan.conditions).time);
  }
  // A normal drawing is not altered beyond rounding.
  assert.deepEqual(fitLine(shapes[0]!), quantize(shapes[0]!));
});

test('edge assist: sloppy finger lines that overshoot the edges finish instead of crashing', () => {
  const rng = mulberry32(21);
  let plainOk = 0;
  let assistOk = 0;
  let apex = 0;
  let total = 0;
  for (let d = 0; d < 7; d++) {
    const plan = planForDay(addDays(LAUNCH_DAY, d * 4));
    const t = trackFromView({ center: encodeCenter(plan.track), width: plan.track.width } as TrackView);
    const eng = engineerLine(t, plan.conditions, 900);
    for (let k = 0; k < 5; k++) {
      const drift = 1 + rng() * 4;
      const over = 2 + rng() * 7;
      const ph = rng() * 9;
      const fq = 0.03 + rng() * 0.05;
      let hint = -1;
      const finger = eng.line.map((q, i) => {
        const pr = assistPoint(t, q, hint); // only for the projection
        hint = pr.i;
        const c = t.center[pr.i] as Pt;
        const dx = q.x - c.x;
        const dy = q.y - c.y;
        const l = Math.hypot(dx, dy) || 1;
        const o = Math.sin(i * fq + ph) * drift + (Math.hypot(dx, dy) > t.width / 2 - 6 ? over : 0);
        return { x: q.x + (dx / l) * o, y: q.y + (dy / l) * o };
      });
      total++;
      for (const assisted of [false, true]) {
        const raw: Pt[] = [finger[0] as Pt];
        let h = -1;
        for (const f of finger.slice(1)) {
          let pt = f;
          if (assisted) {
            const r = assistPoint(t, f, h);
            h = r.i;
            pt = r.p;
          }
          const last = raw[raw.length - 1] as Pt;
          if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.2) raw.push(pt);
        }
        const res = runLine(t, decodeLine(encodeLine(fitLine(raw)))!, plan.conditions);
        if (res.ok && assisted) {
          assistOk++;
          if (medalFor(res.time, eng.time) === 'apex') apex++;
        }
        if (res.ok && !assisted) plainOk++;
      }
    }
  }
  assert.ok(assistOk >= total * 0.93, `assisted finishes ${assistOk}/${total}`);
  assert.ok(assistOk > plainOk * 2, `assist helps (${plainOk} -> ${assistOk})`);
  assert.equal(apex, 0, 'the assist alone never earns Apex: the skill ceiling is intact');
});

test('edge assist is a pure function and leaves points inside the road untouched', () => {
  const plan = planForDay('2026-12-06');
  const t = trackFromView({ center: encodeCenter(plan.track), width: plan.track.width } as TrackView);
  for (let i = 0; i < t.center.length; i += 7) {
    const c = t.center[i] as Pt;
    const r = assistPoint(t, c, -1);
    assert.deepEqual(r.p, c, 'centre points unchanged');
    assert.equal(r.clamped, false);
    const far = { x: c.x + 500, y: c.y + 500 };
    const a = assistPoint(t, far, i);
    const b = assistPoint(t, far, i);
    assert.deepEqual(a, b, 'deterministic');
  }
});
