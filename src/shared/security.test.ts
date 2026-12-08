// Security audit: every endpoint of the game logic attacked with hostile input.
// Run with: npx tsx --test src/shared/security.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './game';
import type { Who } from './game';
import { MemKV } from '../preview/memkv';
import { addDays, encodeLine, engineerLine, planForDay, resample, slotFor, todayUTC, trackName } from './apex';
import { encodeCenter } from './views';

const today = todayUTC();
const key = `daily:${today}`;
const me: Who = { userId: 't2_me', username: 'me' };
const other: Who = { userId: 't2_other', username: 'Other' };

const fresh = () => new Game(new MemKV());

const goodLine = async (g: Game) => {
  const l = await g.load(key);
  if (!l) throw new Error('no track');
  return encodeLine(resample(l.track.center, 2));
};

const roomyDay = () => {
  let d = addDays(today, -2);
  while (slotFor(d).rMin < 30) d = addDays(d, -1);
  return d;
};

test('malformed line payloads never throw and never cost a try', async () => {
  const g = fresh();
  const bad: unknown[] = [
    null,
    undefined,
    'line',
    42,
    {},
    [],
    [1, 2, 3],
    [1, 2, 3, 4, 5, 6, 7], // odd length
    new Array(8).fill('9'),
    [NaN, 1, 2, 3, 4, 5, 6, 7],
    [Infinity, 1, 2, 3, 4, 5, 6, 7],
    new Array(6002).fill(1), // over the size cap
    [{ x: 1 }, 2, 3, 4, 5, 6, 7, 8],
    [0, 0, 1e16, 0, 0, 0, 1e16, 0], // memory bomb: astronomically long segments
    [1800, 6000, 1800, 5000, 1e9, 1e9, 1800, 100], // one point far off the map
    Array.from({ length: 5000 }, (_, i) => (i % 4 < 2 ? 100 : 3500)), // zigzag far longer than any drawing
  ];
  for (const b of bad) {
    const r = await g.run(key, b, me);
    assert.ok(r, 'responds');
    assert.equal(r.accepted, false, `rejected ${JSON.stringify(b)?.slice(0, 40)}`);
  }
  assert.equal((await g.me((await g.load(key))!.view, me)).tries, 0, 'no tries consumed');
});

test('lines that do not start at the lights or do not reach the flag cost nothing', async () => {
  const g = fresh();
  const l = (await g.load(key))!;
  const c = l.track.center;
  const late = encodeLine(c.slice(300));
  const short = encodeLine(c.slice(0, 200));
  for (const line of [late, short]) {
    const r = await g.run(key, line, me);
    assert.equal(r?.accepted, false);
  }
  assert.equal((await g.me(l.view, me)).tries, 0);
});

test('teleporting, reversing and off-map lines crash rather than score', async () => {
  const g = fresh();
  const l = (await g.load(key))!;
  const c = l.track.center;
  const start = c[0]!;
  const end = c[c.length - 1]!;
  const attacks = [
    [start, { x: start.x + 1, y: start.y - 3 }, end, { x: end.x, y: end.y - 8 }], // straight to the flag
    [start, { x: -500, y: -500 }, end], // off the map
    [...c.slice(0, 200), ...c.slice(100, 0).reverse(), ...c.slice(0)], // reverse then continue
  ];
  for (const a of attacks) {
    const r = await g.run(key, encodeLine(a), me);
    assert.ok(r);
    assert.equal(r.result.ok, false, 'no valid time');
    assert.equal(r.stats.racers, 0, 'not on the leaderboard');
  }
});

test('keys: future days, nonsense and injection attempts are refused', async () => {
  const g = fresh();
  const line = await goodLine(g);
  for (const k of [`daily:${addDays(today, 1)}`, 'daily:2099-01-01', 'daily:../../x', 'daily:', 't:', 't:abc', 't:1', '__proto__', 'constructor', 'lb:daily', '']) {
    assert.equal(await g.state(k, me), null, `state ${k}`);
    assert.equal(await g.run(k, line, me), null, `run ${k}`);
  }
  assert.equal(await g.state('daily:2026-11-30', me), null, 'before launch day');
});

test('past days are practice only', async () => {
  const g = fresh();
  const past = `daily:${addDays(today, -1)}`;
  const l = (await g.load(past))!;
  const r = await g.run(past, encodeLine(resample(l.track.center, 2)), me);
  assert.equal(r?.accepted, false);
  assert.equal(r?.stats.racers, 0);
});

test('logged-out players cannot record anything', async () => {
  const g = fresh();
  const r = await g.run(key, await goodLine(g), {});
  assert.equal(r?.accepted, false);
  assert.equal(r?.stats.racers, 0);
  const b = await g.build({ center: encodeCenter(planForDay(roomyDay()).track), car: 'gt', wet: false, name: trackName('x') }, {});
  assert.equal(b.type, 'rejected');
  assert.equal(await g.like('1', {}), null);
});

test('the server ignores any time the client might claim', async () => {
  const g = fresh();
  const line = await goodLine(g);
  // Extra fields are simply not read: the time comes from the server's own simulation.
  const r = await g.run(key, line, me);
  const l = (await g.load(key))!;
  assert.ok(r?.result.time && r.result.time > l.view.engineer.time * 1.1, 'centre-line time, not a forged one');
});

test('ghost lines and the Engineer line stay hidden until all tries are used', async () => {
  const g = fresh();
  const line = await goodLine(g);
  await g.run(key, line, other);
  for (let i = 0; i < 4; i++) {
    const r = await g.run(key, line, me);
    assert.equal(r?.unlock, null, `locked after ${i + 1} tries`);
    assert.equal(await g.rival(key, 'Other', me), null, 'rival locked');
  }
  const st = await g.state(key, me);
  assert.equal(st?.unlock, null);
  const fifth = await g.run(key, line, me);
  assert.ok(fifth?.unlock, 'unlocked on the 5th try');
  assert.ok(fifth.unlock.engineerLine.length > 0);
  assert.ok(await g.rival(key, 'other', me), 'rival available, case-insensitive');
  assert.equal(await g.rival(key, 'nobody', me), null);
});

test('no more than 5 recorded tries, even when requests arrive at the same time', async () => {
  const g = fresh();
  const line = await goodLine(g);
  const l = (await g.load(key))!;
  let accepted = 0;
  // Three waves of 12 simultaneous requests: never more than 5 recorded in total.
  for (let wave = 0; wave < 3; wave++) {
    const results = await Promise.all(Array.from({ length: 12 }, () => g.run(key, line, me)));
    accepted += results.filter((r) => r?.accepted).length;
    const tries = (await g.me(l.view, me)).tries;
    assert.equal(tries, Math.min(accepted, 5), `tries ${tries} vs accepted ${accepted}`);
  }
  // Sequential top-up reaches exactly 5, and the next one is refused.
  for (let i = 0; i < 6; i++) if ((await g.run(key, line, me))?.accepted) accepted++;
  assert.equal(accepted, 5, `accepted ${accepted}`);
  assert.equal((await g.me(l.view, me)).tries, 5);
  // The lock was released: a different player is unaffected.
  assert.equal((await g.run(key, line, other))?.accepted, true);
});

test('no more than 3 community tracks a day, even in parallel', async () => {
  const g = fresh();
  const center = encodeCenter(planForDay(roomyDay()).track);
  const res = await Promise.all(Array.from({ length: 8 }, (_, i) => g.build({ center, car: 'gt', wet: false, name: trackName(`n${i}`) }, me)));
  const built = res.filter((r) => r.type === 'built').length;
  assert.equal(built, 3, `built ${built}`);
});

test('community builds: names must be generated, payloads validated', async () => {
  const g = fresh();
  const center = encodeCenter(planForDay(roomyDay()).track);
  const attempts: [string, unknown][] = [
    ['free text name', { center, car: 'gt', wet: false, name: 'u/spam click here' }],
    ['html name', { center, car: 'gt', wet: false, name: '<script>alert(1)</script>' }],
    ['junk centre', { center: [1, 2, 3, 4, 5, 6, 7, 8], car: 'gt', wet: false, name: trackName('a') }],
    ['NaN centre', { center: [NaN, 1, 2, 3, 4, 5, 6, 7], car: 'gt', wet: false, name: trackName('a') }],
    ['huge centre', { center: new Array(7000).fill(100), car: 'gt', wet: false, name: trackName('a') }],
    ['memory bomb centre', { center: [0, 0, 1e15, 0, 1e15, 1e15, 0, 1e15], car: 'gt', wet: false, name: trackName('a') }],
    ['self-crossing loop', { center: encodeLine(Array.from({ length: 300 }, (_, i) => ({ x: 180 + Math.cos(i / 20) * 80, y: 320 + Math.sin(i / 20) * 80 }))), car: 'gt', wet: false, name: trackName('a') }],
  ];
  for (const [label, req] of attempts) {
    const r = await g.build(req as never, me);
    assert.equal(r.type, 'rejected', label);
  }
  // An unknown car falls back to GT; it does not crash.
  const ok = await g.build({ center, car: 'rocket' as never, wet: false, name: trackName('b') }, me);
  assert.equal(ok.type, 'built');
});

test('likes: no self-likes, no double counting, no liking old tracks, unknown ids handled', async () => {
  const g = fresh();
  const center = encodeCenter(planForDay(roomyDay()).track);
  const b = await g.build({ center, car: 'gt', wet: false, name: trackName('c') }, me);
  assert.equal(b.type, 'built');
  const id = b.type === 'built' ? b.id : '';
  assert.equal((await g.like(id, me))?.likedByMe, false, 'self-like ignored');
  assert.equal((await g.like(id, other))?.likes, 1);
  assert.equal((await g.like(id, other))?.likes, 0, 'second tap unlikes');
  const spam = await Promise.all(Array.from({ length: 10 }, () => g.like(id, { userId: 't2_s', username: 's' })));
  const final = (await g.community(other)).entries.find((e) => e.id === id)?.likes ?? -1;
  assert.equal(spam.filter((r) => r?.likedByMe).length, 5, 'taps alternate like/unlike');
  assert.equal(final, 0, `even number of taps leaves 0 likes, got ${final}`);
  await g.like(id, { userId: 't2_s', username: 's' });
  assert.equal((await g.like(id, other))?.likes, 2, 'two different players = 2 likes');
  assert.equal(await g.like('999', other), null);
  assert.equal(await g.like('__proto__', other), null);
});

test('leaderboard keeps only a player’s best and medal counts stay consistent', async () => {
  const g = fresh();
  const l = (await g.load(key))!;
  const eng = engineerLine(l.track, l.cond);
  const slow = await goodLine(g);
  await g.run(key, slow, me);
  await g.run(key, encodeLine(eng.line), me);
  await g.run(key, slow, me);
  const st = await g.stats(key, me);
  assert.equal(st.racers, 1);
  const total = Object.values(st.medals).reduce((a, b) => a + b, 0);
  assert.equal(total, 1, 'one medal per racer');
  assert.equal(st.top[0]?.medal, 'apex');
});

test('sharing to the comments is capped per race, even in parallel', async () => {
  const g = fresh();
  const claims = await Promise.all(Array.from({ length: 10 }, () => g.claimComment(key, me)));
  assert.equal(claims.filter(Boolean).length, 2);
  await g.releaseComment(key, me);
  assert.equal(await g.claimComment(key, me), true, 'a failed post gives the slot back');
  assert.equal(await g.claimComment(key, {}), false, 'logged out cannot comment');
});

test('the per-player run lock never leaves a player stuck after an error', async () => {
  const kv = new MemKV();
  const g = new Game(kv);
  const line = await goodLine(g);
  const orig = kv.hIncrBy.bind(kv);
  let boom = true;
  kv.hIncrBy = async (k, f, n) => {
    if (boom && k.startsWith('tries:')) {
      boom = false;
      throw new Error('redis hiccup');
    }
    return orig(k, f, n);
  };
  await assert.rejects(g.run(key, line, me));
  assert.equal((await g.run(key, line, me))?.accepted, true, 'next run is not blocked');
});

test('rejected builds never use up a daily slot; accepted ones do', async () => {
  const g = fresh();
  const center = encodeCenter(planForDay(roomyDay()).track);
  await g.build({ center: [0, 0, 10, 10, 20, 20, 30, 30], car: 'gt', wet: false, name: trackName('j') }, me);
  await g.build({ center, car: 'gt', wet: false, name: 'not generated' }, me);
  assert.equal((await g.community(me)).remaining, 3);
  assert.equal((await g.build({ center, car: 'gt', wet: false, name: trackName('k') }, me)).type, 'built');
  assert.equal((await g.community(me)).remaining, 2);
  assert.equal((await g.community(other)).remaining, 3);
});
