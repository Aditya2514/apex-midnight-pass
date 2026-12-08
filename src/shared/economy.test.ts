// Economy audit: a 30-day simulation with a controllable clock. A random player
// races, crashes, skips days, practises, races community tracks and buys and
// equips liveries, often in parallel. An independent model of the rules
// predicts every coin; the server must agree with it to the coin, every day.
// Run with: npx tsx --test src/shared/economy.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './game';
import type { Who } from './game';
import { MemKV } from '../preview/memkv';
import { addDays, encodeLine, engineerLine, planForDay, resample, trackName } from './apex';
import type { Pt } from './apex';
import { COINS, LIVERIES, TIER_ORDER } from './garage';
import { encodeCenter } from './views';

/** Deterministic PRNG so a failure can be replayed. */
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const START = Date.UTC(2026, 11, 2, 12); // day 2 of the game, noon UTC
const DAY = 24 * 3600 * 1000;

const lerpLine = (a: Pt[], b: Pt[], t: number): number[] => {
  const n = 220;
  const ra = resample(a, Math.max(1, lengthOf(a) / n));
  const rb = resample(b, Math.max(1, lengthOf(b) / n));
  const m = Math.min(ra.length, rb.length);
  const out: Pt[] = [];
  for (let i = 0; i < m; i++) {
    const p = ra[i]!;
    const q = rb[i]!;
    out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  }
  out[out.length - 1] = ra[ra.length - 1]!;
  return encodeLine(out);
};
const lengthOf = (p: Pt[]) => p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1]!.x, q.y - p[i - 1]!.y) : 0), 0);

for (const seed of [1, 7, 42]) {
  test(`30 days of a random player: the server's coins match an independent model exactly (seed ${seed})`, async () => {
    const r = rng(seed);
    let clock = START;
    const kv = new MemKV();
    const g = new Game(kv, () => clock);
    const me: Who = { userId: `t2_p${seed}`, username: `p${seed}` };

    // Independent model of the rules.
    let earned = 0;
    let spent = 0;
    let welcomed = false;
    let streak = 0;
    let lastStreakDay = '';
    let apexEver = false;
    const owned = new Set<string>(['stock']);
    const seen: Record<string, number> = {};
    const bump = (k: string) => (seen[k] = (seen[k] ?? 0) + 1);

    for (let d = 0; d < 30; d++) {
      clock = START + d * DAY + Math.floor(r() * 10) * 3600 * 1000;
      const today = g.today();
      const key = `daily:${today}`;
      if (r() < 0.15) continue; // skipped a day: the streak breaks

      const l = (await g.load(key))!;
      const eng = engineerLine(l.track, l.cond, 900).line;
      const paidToday = new Set<string>();
      const runs = 1 + Math.floor(r() * 6); // up to 6: the 6th must be refused
      for (let i = 0; i < runs; i++) {
        const kind = r();
        let line: unknown;
        if (kind < 0.12) line = encodeLine([l.track.center[0]!, { x: 0, y: 0 }, l.track.center[l.track.center.length - 1]!]); // crash
        else if (kind < 0.18) line = 'garbage';
        else line = lerpLine(l.track.center, eng, 0.55 + r() * 0.5); // between the middle of the road and the Engineer

        // Sometimes fire a buy and an equip at the same moment as the run.
        const pick = LIVERIES[Math.floor(r() * LIVERIES.length)]!;
        const parallel = r() < 0.35;
        const [res, buy, eq] = await Promise.all([
          g.run(key, line, me),
          parallel ? g.buy(pick.id, me) : Promise.resolve(null),
          parallel && r() < 0.5 ? g.equip(LIVERIES[Math.floor(r() * LIVERIES.length)]!.id, me) : Promise.resolve(null),
        ]);
        assert.ok(res);
        // Model the payout of this run.
        if (res.accepted && res.result.ok) {
          if (lastStreakDay !== today) {
            streak = lastStreakDay === addDays(today, -1) ? streak + 1 : 1;
            lastStreakDay = today;
          }
          let expect = 0;
          if (!paidToday.has('race')) {
            paidToday.add('race');
            if (!welcomed) {
              welcomed = true;
              expect += COINS.welcome;
            }
            expect += COINS.firstRace + Math.min(COINS.streakCap, streak * COINS.perStreakDay);
          }
          const m = res.result.medal;
          const top = m && m !== 'finish' ? TIER_ORDER.indexOf(m) : -1;
          for (let t = 0; t <= top; t++) {
            const tier = TIER_ORDER[t]!;
            if (!paidToday.has(tier)) {
              paidToday.add(tier);
              expect += COINS.medal[tier];
            }
          }
          bump(`medal:${m}`);
          if (m === 'apex') apexEver = true;
          assert.equal(res.reward?.total ?? 0, expect, `day ${d} run ${i}: reward ${JSON.stringify(res.reward)}`);
          earned += expect;
        } else {
          bump(res.accepted ? 'crash' : `refused:${(res.reason ?? '').slice(0, 18)}`);
          assert.equal(res.reward, undefined, `day ${d} run ${i}: rejected or crashed runs pay nothing`);
        }
        if (parallel) bump('parallel-ops');
        if (buy?.ok && pick.price > 0) {
          spent += pick.price;
          owned.add(pick.id);
        }
        void eq;
      }
      // A deliberate buy attempt at the end of each day.
      const want = LIVERIES[Math.floor(r() * LIVERIES.length)]!;
      const b = await g.buy(want.id, me);
      bump(b.ok ? 'buy-ok' : `buy-no:${b.message.slice(0, 14)}`);
      if (b.ok && want.price > 0) {
        spent += want.price;
        owned.add(want.id);
      }
      // Practice on yesterday and a community track: both pay nothing.
      const yKey = `daily:${addDays(today, -1)}`;
      const yl = await g.load(yKey);
      if (yl) {
        const pr = await g.run(yKey, encodeLine(resample(yl.track.center, 2)), me);
        assert.equal(pr?.reward, undefined, 'practice pays nothing');
      }

      const w = (await g.wallet(me))!;
      assert.equal(w.coins, earned - spent, `day ${d}: coins`);
      assert.ok(w.coins >= 0);
      assert.deepEqual(new Set(w.owned), owned, `day ${d}: owned`);
      assert.equal(w.apexEver, apexEver, `day ${d}: apexEver`);
      assert.ok(w.owned.includes(w.equipped), 'equipped is always owned');
      bump('days');
      const me2 = await g.me(l.view, me);
      assert.ok(me2.tries <= 5, 'never more than 5 tries');
    }
    console.log(`seed ${seed}: earned ${earned}, spent ${spent}, owned ${[...owned].join(',')}`, JSON.stringify(seen));
  });
}

test('community tracks never pay, even your own easy one', async () => {
  let clock = START;
  const g = new Game(new MemKV(), () => clock);
  const me: Who = { userId: 't2_builder', username: 'builder' };
  const today = g.today();
  const built = await g.build({ center: encodeCenter(planForDay(addDays(today, -3)).track), car: 'kart', wet: false, name: trackName('easy') }, me);
  assert.equal(built.type, 'built', JSON.stringify(built).slice(0, 120));
  if (built.type !== 'built') return;
  const key = `t:${built.id}`;
  const l = (await g.load(key))!;
  for (let i = 0; i < 5; i++) {
    const r = await g.run(key, encodeLine(engineerLine(l.track, l.cond, 900).line), me);
    assert.equal(r?.reward, undefined);
  }
  assert.equal((await g.wallet(me))!.coins, 0);
  clock += DAY;
});

test('a day rolls over at midnight UTC: payouts reset, the streak continues', async () => {
  let clock = Date.UTC(2026, 11, 3, 23, 59, 0);
  const g = new Game(new MemKV(), () => clock);
  const me: Who = { userId: 't2_night', username: 'night' };
  const k1 = `daily:${g.today()}`;
  const l1 = (await g.load(k1))!;
  const a = await g.run(k1, encodeLine(resample(l1.track.center, 2)), me);
  assert.equal(a?.reward?.total, COINS.welcome + COINS.firstRace + COINS.perStreakDay);
  clock += 2 * 60 * 1000; // 00:01 the next day
  const k2 = `daily:${g.today()}`;
  assert.notEqual(k1, k2);
  // Yesterday's race is now practice: no coins.
  const late = await g.run(k1, encodeLine(resample(l1.track.center, 2)), me);
  assert.equal(late?.reward, undefined);
  const l2 = (await g.load(k2))!;
  const b = await g.run(k2, encodeLine(resample(l2.track.center, 2)), me);
  assert.equal(b?.reward?.total, COINS.firstRace + 2 * COINS.perStreakDay, 'day 2 of the streak');
});

test('corrupted or hostile wallet values never break the wallet or mint coins', async () => {
  const kv = new MemKV();
  const g = new Game(kv);
  const me: Who = { userId: 't2_x', username: 'x' };
  for (const coins of ['abc', '-50', '1e309', 'NaN', '', '  ']) {
    await kv.hSet(`wallet:${me.userId}`, { coins });
    const w = (await g.wallet(me))!;
    assert.ok(Number.isFinite(w.coins) && w.coins >= 0, `coins ${JSON.stringify(coins)} -> ${w.coins}`);
  }
  await kv.hSet(`wallet:${me.userId}`, { coins: '-50' });
  assert.equal((await g.buy('midnight', me)).ok, false, 'cannot buy from a negative balance');
  for (const id of [null, undefined, 42, {}, [], 'stock ', 'STOCK', '__proto__', 'constructor', 'own:sakura']) {
    const b = await g.buy(id, me);
    const e = await g.equip(id, me);
    assert.equal(b.ok && id !== 'stock', false, `buy ${String(id)}`);
    assert.equal(e.ok, false, `equip ${String(id)}`);
  }
});

test('many players buying at once never see each other’s coins', async () => {
  const kv = new MemKV();
  const g = new Game(kv);
  const ps = Array.from({ length: 20 }, (_, i) => ({ userId: `t2_m${i}`, username: `m${i}` }));
  await Promise.all(ps.map((p, i) => kv.hSet(`wallet:${p.userId}`, { coins: String(60 + i * 10) })));
  await Promise.all(ps.flatMap((p) => [g.buy('midnight', p), g.buy('sakura', p), g.buy('lime', p)]));
  for (const [i, p] of ps.entries()) {
    const w = (await g.wallet(p))!;
    const prices: Record<string, number> = { midnight: 60, sakura: 80, lime: 100 };
    const spent = w.owned.reduce((s, o) => s + (prices[o] ?? 0), 0);
    assert.equal(w.coins, 60 + i * 10 - spent, `player ${i}`);
    assert.ok(w.coins >= 0);
  }
});
