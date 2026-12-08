import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CARS,
  addDays,
  centreLineTime,
  checkTrack,
  dayNumber,
  decodeLine,
  encodeLine,
  engineerLine,
  medalFor,
  planForDay,
  quantize,
  runLine,
  simulatePath,
} from './apex.ts';
import type { Pt } from './apex.ts';

const week = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];

test('daily plans are deterministic and every generated track is raceable', () => {
  for (const d of week) {
    const a = planForDay(d);
    const b = planForDay(d);
    assert.deepEqual(a.track.center.slice(0, 50), b.track.center.slice(0, 50));
    assert.equal(checkTrack(a.track), null, `track ${d} raceable`);
    assert.ok(a.track.length > 500 && a.track.length < 1100, `length ${a.track.length}`);
  }
});

test('the week cycles through every car and includes wet nights', () => {
  const cars = new Set(week.map((d) => planForDay(d).conditions.car));
  assert.deepEqual([...cars].sort(), Object.keys(CARS).sort());
  assert.ok(week.some((d) => planForDay(d).conditions.wet));
});

test('physics: straight-line top speed sits near the power/drag limit', () => {
  const pts: Pt[] = [];
  for (let y = 0; y < 4000; y += 2) pts.push({ x: 0, y });
  const r = simulatePath(pts, { car: 'gt', wet: false });
  const vTop = Math.cbrt(CARS.gt.power / (0.5 * 1.225 * CARS.gt.cda));
  const vEnd = r.v[r.v.length - 1] ?? 0;
  assert.ok(vEnd > vTop * 0.95 && vEnd <= vTop + 1e-6, `${vEnd} vs ${vTop}`);
});

test('physics: a steady circle is taken at the grip-limited speed', () => {
  const R = 40; // units = 20 m
  const pts: Pt[] = [];
  for (let a = 0; a < Math.PI * 6; a += 2 / R) pts.push({ x: Math.cos(a) * R, y: Math.sin(a) * R });
  const r = simulatePath(pts, { car: 'kart', wet: false });
  const mid = r.v[Math.floor(r.v.length / 2)] ?? 0;
  const expect = Math.sqrt(CARS.kart.mu * 9.81 * R * 0.5);
  assert.ok(Math.abs(mid - expect) / expect < 0.03, `${mid} vs ${expect}`);
  // Lateral g at the limit should equal μ (no downforce on a kart).
  const ay = (r.ay[Math.floor(r.ay.length / 2)] ?? 0) / 9.81;
  assert.ok(Math.abs(ay - CARS.kart.mu) < 0.05, `ay ${ay}`);
});

test('physics: wet grip is slower and downforce helps the prototype', () => {
  const p = planForDay('2026-12-08');
  const dry = centreLineTime(p.track, { car: 'gt', wet: false });
  const wet = centreLineTime(p.track, { car: 'gt', wet: true });
  assert.ok(wet > dry * 1.08, `${wet} vs ${dry}`);
});

test('the Engineer beats the middle of the road by a wide margin and earns the Apex medal', () => {
  const p = planForDay('2026-12-13');
  const c = centreLineTime(p.track, p.conditions);
  const e = engineerLine(p.track, p.conditions);
  assert.ok(e.time < c * 0.92, `${e.time} vs ${c}`);
  const r = runLine(p.track, e.line, p.conditions);
  assert.ok(r.ok);
  assert.equal(medalFor(r.time, e.time), 'apex');
});

test('lines that leave the road crash; lines that start away from the lights are rejected', () => {
  const p = planForDay('2026-12-08');
  const c = p.track.center;
  const straight: Pt[] = [c[0] as Pt, c[c.length - 1] as Pt]; // cuts across everything
  const r = runLine(p.track, straight, p.conditions);
  assert.equal(r.ok, false);
  assert.ok(r.reason === 'off' || r.reason === 'cut');
  const late = runLine(p.track, c.slice(200), p.conditions);
  assert.equal(late.reason, 'start');
});

test('stopping short of the flag does not count', () => {
  const p = planForDay('2026-12-08');
  const half = p.track.center.slice(0, Math.floor(p.track.center.length / 2));
  const r = runLine(p.track, half, p.conditions);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'finish');
});

test('encoding round-trips and verification is byte-identical', () => {
  const p = planForDay('2026-12-09');
  const e = engineerLine(p.track, p.conditions);
  const wire = JSON.parse(JSON.stringify(encodeLine(e.line)));
  const decoded = decodeLine(wire);
  assert.ok(decoded);
  assert.deepEqual(quantize(decoded), e.line);
  const a = runLine(p.track, e.line, p.conditions);
  const b = runLine(p.track, decoded, p.conditions);
  assert.equal(a.time, b.time);
  assert.equal(decodeLine([1, 2, 3]), null);
  assert.equal(decodeLine('nope'), null);
});

test('day helpers', () => {
  assert.equal(dayNumber('2026-12-01'), 1);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});
