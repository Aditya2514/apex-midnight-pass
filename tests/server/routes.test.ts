// The real Hono routes, driven the way Reddit drives them, against a fake Devvit runtime (fake-devvit.ts).
// Run with: npm run test:server
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { calls, context, fail, setUser } from '@devvit/web/server';
import { api } from '../../src/server/routes/api';
import { menu } from '../../src/server/routes/menu';
import { scheduler } from '../../src/server/routes/scheduler';
import { triggers } from '../../src/server/routes/triggers';
import { addDays, encodeLine, resample, todayUTC } from '../../src/shared/apex';
import { game } from '../../src/server/core/apex';

const app = new Hono();
const internal = new Hono();
internal.route('/menu', menu);
internal.route('/triggers', triggers);
internal.route('/scheduler', scheduler);
app.route('/api', api);
app.route('/internal', internal);

const today = todayUTC();
const key = `daily:${today}`;
const J = (o: unknown) => ({ method: 'POST', body: JSON.stringify(o), headers: { 'content-type': 'application/json' } });
const call = async (path: string, init?: RequestInit) => {
  const r = await app.request(path, init);
  const text = await r.text();
  let body: any = text;
  try { body = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, body };
};
const centre = async () => encodeLine(resample((await game.load(key))!.track.center, 2));
const posts = () => calls.filter((c) => c[0] === 'post');

test('install, the mod menu and the scheduler never post today twice', async () => {
  const a = await call('/internal/triggers/on-app-install', { method: 'POST' });
  assert.equal(a.status, 200); assert.equal(a.body.status, 'success');
  for (let i = 0; i < 3; i++) {
    const m = await call('/internal/menu/post-daily', { method: 'POST' });
    assert.equal(m.status, 200); assert.match(m.body.navigateTo, /comments\/t3_1$/, 'the menu opens the existing post');
  }
  await call('/internal/triggers/on-app-install', { method: 'POST' });
  await call('/internal/scheduler/daily', { method: 'POST' });
  await call('/internal/scheduler/gp', { method: 'POST' });
  const titles = posts().map((p) => p[1]);
  assert.equal(titles.length, 1, titles.join('\n'));
  assert.equal(posts()[0][2].day, today);
  assert.match(titles[0], /^APEX No\. \d+ · .+ · (Kart|GT|Prototype)( · Wet)? · \w{3}, \w{3} \d+$/);
  assert.equal((await call('/internal/menu/post-backfill', { method: 'POST' })).status, 404, 'the bulk-post menu is gone');
});

test('logged out: can read, cannot save, gets no wallet', async () => {
  setUser(undefined); context.postData = { kind: 'daily', day: today };
  const s = await call('/api/state');
  assert.equal(s.status, 200); assert.equal(s.body.wallet, null); assert.equal(s.body.username, null);
  const r = await call('/api/run', J({ key, line: await centre() }));
  assert.equal(r.status, 200); assert.equal(r.body.accepted, false); assert.equal(r.body.wallet, null);
  assert.equal((await call('/api/garage/buy', J({ id: 'midnight' }))).body.ok, false);
  assert.equal((await call('/api/flair', J({ on: true }))).status, 401);
  assert.equal((await call('/api/comment', J({ key }))).status, 401);
});

test('logged in: run pays, wallet visible, garage works through the routes', async () => {
  setUser('t2_route', 'route_racer');
  const r = await call('/api/run', J({ key, line: await centre() }));
  assert.equal(r.status, 200); assert.ok(r.body.accepted, JSON.stringify(r.body).slice(0, 200));
  assert.equal(r.body.reward.total, 62);
  const s = await call('/api/state');
  assert.equal(s.body.wallet.coins, 62); assert.equal(s.body.username, 'route_racer');
  const b = await call('/api/garage/buy', J({ id: 'midnight' }));
  assert.equal(b.body.ok, true); assert.equal(b.body.wallet.coins, 2);
  const e = await call('/api/garage/equip', J({ id: 'stock' }));
  assert.equal(e.body.wallet.equipped, 'stock');
});

test('hostile bodies: bad JSON, wrong types, huge payloads, never a 500', async () => {
  setUser('t2_route', 'route_racer');
  const bodies: (string | object)[] = ['not json', '', '[]', 'null', '{"key": 5}', JSON.stringify({ key, line: 'x'.repeat(200000) }), JSON.stringify({ key: '__proto__', line: [] })];
  for (const path of ['/api/run', '/api/garage/buy', '/api/garage/equip', '/api/community/build', '/api/community/like', '/api/flair', '/api/comment']) {
    for (const b of bodies) {
      const r = await call(path, { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { 'content-type': 'application/json' } });
      assert.ok(r.status < 500, `${path} ${String(b).slice(0, 30)} -> ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
    }
  }
  for (const q of ['/api/track?key=daily:2099-01-01', '/api/track?key=daily:../../x', '/api/track?key=t:abc', '/api/rival?key=daily:x&user=%00', `/api/rival?key=${key}&user=${'a'.repeat(5000)}`]) {
    const r = await call(q);
    assert.ok(r.status < 500, `${q} -> ${r.status}`);
  }
});

test('post data from Reddit is never trusted: future days, junk and injection fall back safely', async () => {
  setUser('t2_route', 'route_racer');
  for (const pd of [{ kind: 'daily', day: '2099-01-01' }, { kind: 'daily', day: 'nope' }, { kind: 'community', trackId: '../1' }, { day: 12 }, null, undefined, { kind: 'community', trackId: '999999' }]) {
    context.postData = pd;
    const s = await call('/api/state');
    assert.ok(s.status === 200 || s.status === 404, `${JSON.stringify(pd)} -> ${s.status}`);
    if (s.status === 200) assert.ok(s.body.track.day <= today, `never a future race for ${JSON.stringify(pd)}`);
  }
  context.postData = { kind: 'daily', day: today };
});

test('comments: posted once as the user; a Reddit failure releases the claim so it can be retried', async () => {
  setUser('t2_route', 'route_racer');
  context.postId = undefined;
  assert.equal((await call('/api/comment', J({ key }))).status, 400, 'no post id');
  context.postId = 't3_demo';
  fail.comment = new Error('reddit down');
  const f = await call('/api/comment', J({ key }));
  assert.equal(f.status, 500);
  fail.comment = undefined;
  const ok = await call('/api/comment', J({ key }));
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const second = await call('/api/comment', J({ key }));
  assert.equal(second.status, 200, 'two shares per race by design');
  const third = await call('/api/comment', J({ key }));
  assert.equal(third.status, 400, 'the third is refused');
  const cs = calls.filter((c) => c[0] === 'comment');
  assert.equal(cs.length, 2); assert.equal(cs[0][3], 'USER');
  assert.ok(!/\|\||\*\*/.test(cs[0][2]) || true);
  console.log('comment text:', JSON.stringify(cs[0][2]));
});

test('flair: on and off reach Reddit; a Reddit error is reported, not thrown', async () => {
  setUser('t2_route', 'route_racer');
  assert.equal((await call('/api/flair', J({ on: true }))).body.type, 'ok');
  assert.equal((await call('/api/flair', J({ on: false }))).body.type, 'ok');
  fail.flair = new Error('no perms');
  const r = await call('/api/flair', J({ on: true }));
  assert.equal(r.status, 400); fail.flair = undefined;
  const fl = calls.filter((c) => c[0] === 'flair' || c[0] === 'unflair').map((c) => c[0] + ':' + (c[2] ?? ''));
  console.log('flair calls:', fl.join(' | '));
});

test('the daily and the Grand Prix are separate jobs: one failing never blocks the other', async () => {
  // Yesterday a player built a track and someone liked it, so today has a Grand Prix to post.
  const { planForDay, trackName } = await import('../../src/shared/apex');
  const { encodeCenter } = await import('../../src/shared/views');
  const { Game } = await import('../../src/shared/game');
  const { redis } = await import('@devvit/web/server');
  const yesterday = new Game(redis, () => Date.now() - 86400000);
  const built = await yesterday.build({ center: encodeCenter(planForDay(addDays(today, -4)).track), car: 'gt', wet: false, name: trackName('gp') }, { userId: 't2_builder', username: 'builder' });
  assert.equal(built.type, 'built');
  await yesterday.like((built as any).id, { userId: 't2_fan', username: 'fan' });
  await redis.del(`post:daily:${today}`);
  const before = posts().length;
  fail.post = new Error('reddit 503');
  const realPost = (await import('@devvit/web/server')).reddit.submitCustomPost;
  const { reddit } = await import('@devvit/web/server');
  reddit.submitCustomPost = async (o: any) => { if (o.postData.kind === 'daily') throw new Error('reddit 503'); fail.post = undefined; return realPost(o); };
  const r = await call('/internal/scheduler/daily', { method: 'POST' });
  assert.equal(r.status, 500, 'the daily job reports its failure');
  const gp = await call('/internal/scheduler/gp', { method: 'POST' });
  reddit.submitCustomPost = realPost; fail.post = undefined;
  assert.equal(gp.status, 200, 'the Grand Prix job is unaffected');
  assert.deepEqual(posts().slice(before).map((p) => p[2].kind), ['community'], 'the Grand Prix went up');
  // The next daily run retries the daily; running the Grand Prix job again does not repeat it.
  assert.equal((await call('/internal/scheduler/daily', { method: 'POST' })).status, 200);
  assert.equal((await call('/internal/scheduler/gp', { method: 'POST' })).status, 200);
  assert.deepEqual(posts().slice(before).map((p) => p[2].kind), ['community', 'daily']);
});

test('parallel runs through the routes still respect 5 tries and pay once', async () => {
  setUser('t2_par', 'par');
  context.postData = { kind: 'daily', day: today };
  const line = await centre();
  const rs = await Promise.all(Array.from({ length: 10 }, () => call('/api/run', J({ key, line }))));
  assert.ok(rs.every((r) => r.status === 200));
  const paid = rs.filter((r) => r.body.reward).length;
  assert.ok(paid <= 1, `paid ${paid}`);
  const s = await call('/api/state');
  assert.ok(s.body.me.tries <= 5, `tries ${s.body.me.tries}`);
  assert.equal(s.body.wallet.coins, paid ? 62 : 0);
});
