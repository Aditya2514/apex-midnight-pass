// Coins and garage audit: payouts can't be farmed, spends can't go negative,
// parallel requests can't double-pay or double-spend.
// Run with: npx tsx --test src/shared/coins.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './game';
import type { Who } from './game';
import { MemKV } from '../preview/memkv';
import { addDays, encodeLine, engineerLine, resample, todayUTC } from './apex';
import { COINS } from './garage';

const today = todayUTC();
const key = `daily:${today}`;
const me: Who = { userId: 't2_me', username: 'me' };

const setup = async () => {
  const kv = new MemKV();
  const g = new Game(kv);
  const l = (await g.load(key))!;
  return { kv, g, l, centre: encodeLine(resample(l.track.center, 2)) };
};

let engCache: number[] | null = null;
const engLine = async (g: Game) => {
  if (engCache) return engCache;
  const l = (await g.load(key))!;
  engCache = encodeLine(engineerLine(l.track, l.cond).line);
  return engCache;
};

test('first race pays once a day, and the medal tiers pay once each', async () => {
  const { g, centre } = await setup();
  const r1 = await g.run(key, centre, me);
  assert.ok(r1?.accepted);
  const labels = r1.reward?.items.map((i) => i.label) ?? [];
  assert.deepEqual(labels.slice(0, 2), ['Welcome bonus', 'First race today']);
  const afterFirst = r1.wallet!.coins;
  assert.ok(afterFirst >= COINS.welcome + COINS.firstRace);
  // The same slow line again pays nothing.
  const r2 = await g.run(key, centre, me);
  assert.equal(r2?.reward, undefined);
  assert.equal(r2!.wallet!.coins, afterFirst);
  // A medal line pays its tier and every lower tier not yet paid, exactly once.
  const eng = await engLine(g);
  const r3 = await g.run(key, eng, me);
  assert.ok(r3?.accepted && r3.result.medal && r3.result.medal !== 'finish', `medal: ${r3?.result.medal}`);
  const tiers = r3.reward?.items.map((i) => i.label) ?? [];
  assert.ok(tiers.includes('Bronze today'), JSON.stringify(tiers));
  const r4 = await g.run(key, eng, me);
  assert.equal(r4?.reward, undefined, 'same medal again pays nothing');
});

test('parallel runs cannot double-pay the daily payouts', async () => {
  const { g } = await setup();
  const eng = await engLine(g);
  const both = await Promise.all([g.run(key, eng, me), g.run(key, eng, me), g.run(key, eng, me)]);
  const paid = both.filter((r) => r?.reward).length;
  assert.ok(paid <= 1, `paid ${paid} times`);
  const w = await g.wallet(me);
  const settled = await g.run(key, eng, me);
  assert.equal(settled!.wallet!.coins, w!.coins, 'nothing more after the first payout');
});

test('crashes, past days, practice and logged-out runs pay nothing', async () => {
  const { g, l } = await setup();
  const crash = encodeLine([l.track.center[0]!, { x: 0, y: 0 }, l.track.center[l.track.center.length - 1]!]);
  const c = await g.run(key, crash, me);
  assert.equal(c?.reward, undefined);
  const past = `daily:${addDays(today, -1)}`;
  const pl = (await g.load(past))!;
  const p = await g.run(past, encodeLine(resample(pl.track.center, 2)), me);
  assert.equal(p?.reward, undefined);
  const anon = await g.run(key, encodeLine(resample(l.track.center, 2)), {});
  assert.equal(anon?.reward, undefined);
  assert.equal(anon?.wallet, null);
  assert.equal((await g.wallet(me))!.coins, 0);
});

test('buying: never below zero, never twice, unknown ids refused', async () => {
  const { kv, g } = await setup();
  await kv.hSet(`wallet:${me.userId}`, { coins: '100' });
  assert.equal((await g.buy('rocket', me)).ok, false);
  assert.equal((await g.buy({ id: 'sakura' }, me)).ok, false);
  assert.equal((await g.buy('chrome', me)).ok, false, '150 costs more than 100');
  assert.equal((await g.wallet(me))!.coins, 100, 'refunded');
  const ok = await g.buy('sakura', me);
  assert.ok(ok.ok);
  assert.equal(ok.wallet!.coins, 20);
  assert.equal(ok.wallet!.equipped, 'sakura', 'a new livery is equipped');
  assert.equal((await g.buy('sakura', me)).ok, false, 'already owned');
  assert.equal((await g.wallet(me))!.coins, 20);
});

test('parallel buys cannot overspend or double-buy', async () => {
  const { kv, g } = await setup();
  await kv.hSet(`wallet:${me.userId}`, { coins: '160' });
  // 160 coins: two 80s fit, a third must fail; and the same item can't be bought twice.
  const rs = await Promise.all([g.buy('sakura', me), g.buy('sakura', me), g.buy('midnight', me), g.buy('lime', me)]);
  const w = (await g.wallet(me))!;
  assert.ok(w.coins >= 0, `coins ${w.coins}`);
  const spent = 160 - w.coins;
  const bought = w.owned.filter((o) => o !== 'stock');
  const prices: Record<string, number> = { sakura: 80, midnight: 60, lime: 100 };
  assert.equal(spent, bought.reduce((a, b) => a + (prices[b] ?? 0), 0), 'coins spent match what is owned');
  assert.equal(rs.filter((r) => r.ok && r.message.startsWith('Sakura')).length <= 1, true);
});

test('Gold Leaf needs an Apex; equip needs ownership; logged-out has no garage', async () => {
  const { kv, g } = await setup();
  await kv.hSet(`wallet:${me.userId}`, { coins: '1000' });
  assert.equal((await g.buy('goldleaf', me)).ok, false);
  assert.equal((await g.equip('police', me)).ok, false, 'not owned');
  assert.equal((await g.equip('stock', me)).ok, true, 'factory paint is free');
  await kv.hSet(`wallet:${me.userId}`, { apexEver: '1' });
  assert.equal((await g.buy('goldleaf', me)).ok, true);
  assert.equal((await g.equip('goldleaf', me)).wallet!.equipped, 'goldleaf');
  assert.equal((await g.buy('sakura', {})).ok, false);
  assert.equal(await g.wallet({}), null);
});

test('a tampered equipped value falls back to factory paint', async () => {
  const { kv, g } = await setup();
  await kv.hSet(`wallet:${me.userId}`, { equipped: 'goldleaf' });
  assert.equal((await g.wallet(me))!.equipped, 'stock');
});

test('the welcome bonus is paid once ever, not once a day', async () => {
  const { kv, g, centre } = await setup();
  await kv.hSet(`wallet:${me.userId}`, { welcomed: '1' });
  const r = await g.run(key, centre, me);
  assert.ok(!r?.reward?.items.some((i) => i.label === 'Welcome bonus'));
});
