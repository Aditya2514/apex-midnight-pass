// Randomized hostile traffic against every API route, through the real Hono app
// and a fake Devvit runtime. Afterwards the game's invariants must still hold.
// Run with: npm run test:server
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { context, redis, setUser } from '@devvit/web/server';
import { api } from '../../src/server/routes/api';
import { addDays, encodeLine, resample, todayUTC } from '../../src/shared/apex';
import { game } from '../../src/server/core/apex';

const app = new Hono();
app.route('/api', api);

const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const r = rng(20261209);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;

const today = todayUTC();
const KEYS = [
  `daily:${today}`, `daily:${addDays(today, -1)}`, `daily:${addDays(today, 1)}`, 'daily:2026-13-45', 'daily:', 'daily:2026-12-08\u0000',
  't:1', 't:-1', 't:1e9', 't:abc', '__proto__', 'constructor', '', 'x'.repeat(5000), '../../etc/passwd', 'daily:2026-12-08 OR 1=1',
];
const NASTY: unknown[] = [
  null, undefined, true, 0, -1, 1e308, Number.NaN, '', ' ', '\u0000', '<script>alert(1)</script>', '${7*7}', '{{7*7}}', "'; DROP TABLE x;--",
  'é😀‮', 'x'.repeat(100000), [], [1, 2, 3], Array.from({ length: 5000 }, (_, i) => i), [Number.NaN, Infinity, -Infinity],
  {}, { __proto__: { polluted: true } }, { constructor: { prototype: { polluted: true } } }, { a: { b: { c: { d: { e: {} } } } } },
];
const USERS: { id?: string; name?: string }[] = [
  {}, { id: 't2_a', name: 'alice' }, { id: 't2_b', name: 'bob' }, { id: 't2_c', name: 'c'.repeat(300) }, { id: 't2_<x>', name: '<img src=x>' },
  { id: '__proto__', name: 'proto' }, { id: 't2_' + 'z'.repeat(2000), name: 'long' },
];

let centre: number[] = [];
const bodyFor = (path: string): unknown => {
  const roll = r();
  if (roll < 0.15) return pick(NASTY);
  switch (path) {
    case '/api/run':
      return { key: r() < 0.7 ? `daily:${today}` : pick(KEYS), line: r() < 0.5 ? centre : pick(NASTY) };
    case '/api/garage/buy':
    case '/api/garage/equip':
      return { id: r() < 0.5 ? pick(['midnight', 'sakura', 'jetcar', 'goldleaf', 'stock']) : pick(NASTY) };
    case '/api/community/build':
      return { center: r() < 0.3 ? centre : pick(NASTY), car: pick(['gt', 'kart', 'proto', 'tank', NASTY[10]]), wet: pick([true, false, 'yes']), name: pick(NASTY) };
    case '/api/community/like':
      return { id: pick(['1', '2', '-1', '999999', ...NASTY.slice(0, 8)]) };
    case '/api/flair':
      return { on: pick([true, false, 'true', 1, null]) };
    case '/api/comment':
      return { key: pick(KEYS) };
    default:
      return {};
  }
};

const POSTS = ['/api/run', '/api/garage/buy', '/api/garage/equip', '/api/community/build', '/api/community/like', '/api/flair', '/api/comment'];
const GETS = () => [
  '/api/state', '/api/splash', '/api/archive', '/api/community',
  `/api/track?key=${encodeURIComponent(pick(KEYS))}`, `/api/rival?key=${encodeURIComponent(pick(KEYS))}&user=${encodeURIComponent(String(pick(NASTY)))}`,
];

test('1,500 hostile requests: never a server error, never slow, invariants intact', async () => {
  centre = encodeLine(resample((await game.load(`daily:${today}`))!.track.center, 2));
  context.postId = 't3_fuzz';
  const statuses = new Map<number, number>();
  let slowest = 0;
  const failures: string[] = [];
  for (let batch = 0; batch < 75; batch++) {
    const u = pick(USERS);
    setUser(u.id, u.name);
    context.postData = pick([{ kind: 'daily', day: today }, { kind: 'daily', day: addDays(today, -2) }, { kind: 'community', trackId: '1' }, null, { day: '2099-01-01' }]);
    // 20 requests at once from the same identity (parallel abuse).
    await Promise.all(
      Array.from({ length: 20 }, async () => {
        const isPost = r() < 0.6;
        const path = isPost ? pick(POSTS) : pick(GETS());
        const b = isPost ? bodyFor(path) : undefined;
        let raw: string | undefined;
        if (isPost) {
          try {
            raw = r() < 0.05 ? '{"broken": ' : JSON.stringify(b ?? null);
          } catch {
            raw = 'null';
          }
        }
        const t0 = performance.now();
        const res = await app.request(path, isPost ? { method: 'POST', body: raw, headers: { 'content-type': 'application/json' } } : undefined);
        const ms = performance.now() - t0;
        slowest = Math.max(slowest, ms);
        statuses.set(res.status, (statuses.get(res.status) ?? 0) + 1);
        if (res.status >= 500) failures.push(`${res.status} ${path} ${String(raw).slice(0, 80)} -> ${(await res.text()).slice(0, 120)}`);
      })
    );
  }
  console.log('status counts:', JSON.stringify(Object.fromEntries(statuses)), `slowest ${slowest.toFixed(0)} ms`);
  assert.deepEqual(failures, [], failures.slice(0, 5).join('\n'));
  assert.ok(slowest < 8000, `slowest request ${slowest.toFixed(0)} ms`);

  // Invariants after the storm.
  assert.equal(({} as Record<string, unknown>).polluted, undefined, 'no prototype pollution');
  for (const u of USERS) {
    if (!u.id) continue;
    setUser(u.id, u.name);
    const s = await app.request('/api/state');
    assert.equal(s.status, 200, `state still loads for ${u.id.slice(0, 20)}`);
    const st = (await s.json()) as { me: { tries: number }; wallet: { coins: number } | null };
    assert.ok(st.me.tries <= 5, `tries ${st.me.tries} for ${u.id.slice(0, 20)}`);
    assert.ok(st.wallet === null || (Number.isFinite(st.wallet.coins) && st.wallet.coins >= 0), `coins for ${u.id.slice(0, 20)}`);
  }
  const lock = await redis.get(`lock:t2_a`);
  assert.ok(lock === undefined || lock === null || Number(lock) <= 1, 'no player left locked');
});
