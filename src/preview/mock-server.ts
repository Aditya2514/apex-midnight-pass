// The preview runs the real game logic (shared/game.ts) against an in-memory
// store. A handful of simulated racers are seeded so boards are not empty.
import { Game } from '../shared/game';
import type { Who } from '../shared/game';
import { MemKV } from './memkv';
import { addDays, encodeLine, engineerLine, mulberry32, planForDay, resample, slotFor, todayUTC, trackName } from '../shared/apex';
import { encodeCenter } from '../shared/views';

const kv = new MemKV();
const game = new Game(kv);
const ME: Who = { userId: 't2_preview', username: 'you' };
const today = todayUTC();
const home = `daily:${today}`;
const RIVALS = ['late_apex_larry', 'trailbrake', 'kerb_hopper', 'downforce_dee', 'pitlane_pete', 'slipangle', 'heeltoe', 'gravel_trap', 'hairpin_hana', 'touge_tomo'];

const seed = (async () => {
  const rng = mulberry32(20261206);
  // Simulated racers on today's race: the Engineer's line with human wobble.
  const l = await game.load(home);
  if (l) {
    const eng = engineerLine(l.track, l.cond);
    for (let i = 0; i < RIVALS.length; i++) {
      const who: Who = { userId: `t2_sim${i}`, username: RIVALS[i] };
      const jitter = 0.8 + i * 0.75 + rng() * 0.5; // a spread of skill levels
      const tries = 1 + Math.floor(rng() * 3);
      for (let t = 0; t < tries; t++) {
        const pts = resample(eng.line, 4).map((q, k) => ({
          x: q.x + (rng() - 0.5) * 2 * jitter + Math.sin(k / (2 + rng())) * jitter * 0.6,
          y: q.y + (rng() - 0.5) * 2 * jitter,
        }));
        await game.run(home, encodeLine(pts), who);
      }
    }
  }
  // Two community tracks from yesterday (one becomes today's Grand Prix) and one from today.
  const mk = async (who: Who, day: string, car: 'kart' | 'gt' | 'proto', wet: boolean) => {
    const plan = planForDay(day);
    return game.build({ center: encodeCenter(plan.track), car, wet, name: trackName(day + who.username) }, who);
  };
  // Past days whose roads are wide enough for the builder's road width.
  const roomy: string[] = [];
  for (let i = 2; roomy.length < 3 && i < 40; i++) {
    const d = addDays(today, -i);
    if (slotFor(d).rMin >= 30) roomy.push(d);
  }
  const realNow = Date.now;
  // Build "yesterday" tracks by shifting the game's clock.
  const yGame = new Game(kv, () => realNow() - 86400000);
  await yGame.build({ center: encodeCenter(planForDay(roomy[0] ?? addDays(today, -9)).track), car: 'kart', wet: false, name: trackName('a') }, { userId: 't2_sim1', username: RIVALS[1] });
  await yGame.build({ center: encodeCenter(planForDay(roomy[1] ?? addDays(today, -12)).track), car: 'proto', wet: true, name: trackName('b') }, { userId: 't2_sim4', username: RIVALS[4] });
  for (let i = 0; i < 6; i++) await yGame.like('1', { userId: `t2_sim${i + 2}` });
  for (let i = 0; i < 2; i++) await yGame.like('2', { userId: `t2_sim${i + 5}` });
  await game.pickFeatured();
  await mk({ userId: 't2_sim7', username: RIVALS[7] }, roomy[2] ?? addDays(today, -15), 'gt', false);
})();

const route = async (method: string, url: URL, body: Record<string, unknown>): Promise<unknown> => {
  await seed;
  const p = url.pathname;
  const q = url.searchParams;
  switch (p) {
    case '/api/state':
      return game.state(home, ME);
    case '/api/splash':
      return game.splash(home, ME);
    case '/api/track':
      return game.track(q.get('key') ?? home, ME);
    case '/api/run':
      return game.run(String(body.key), body.line, ME);
    case '/api/archive':
      return game.archive(ME);
    case '/api/community':
      return game.community(ME);
    case '/api/community/build':
      return game.build(body as never, ME);
    case '/api/community/like':
      return game.like(String(body.id), ME);
    case '/api/garage/buy':
      return game.buy(body.id, ME);
    case '/api/garage/equip':
      return game.equip(body.id, ME);
    case '/api/rival':
      return { type: 'rival', ghost: await game.rival(q.get('key') ?? home, q.get('user') ?? '', ME) };
    case '/api/flair':
      await game.setFlairPref(ME, body.on === true);
      return { type: 'ok', message: body.on === true ? 'On Reddit your streak now shows as flair' : 'Flair removed' };
    case '/api/comment':
      return { type: 'ok', message: `On Reddit this posts: ${((await game.shareText(String(body.key), ME)) ?? '').replace(/\*\*/g, '')}`.slice(0, 140) };
    default:
      throw new Error(`no route ${method} ${p}`);
  }
};

const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  // Test hook (preview only): window.__failApi = { '/api/state': 2 } makes the next 2 calls to that path fail.
  const hooks = window as unknown as { __failApi?: Record<string, number>; __delayApi?: Record<string, number>; __apiCalls?: Record<string, number> };
  const fails = hooks.__failApi;
  const path = String(input instanceof Request ? input.url : input).replace(/^https?:\/\/[^/]+/, '').split('?')[0] ?? '';
  // Test hooks (preview only): count calls per path, and optionally delay them.
  hooks.__apiCalls = hooks.__apiCalls ?? {};
  hooks.__apiCalls[path] = (hooks.__apiCalls[path] ?? 0) + 1;
  const delay = hooks.__delayApi?.[path] ?? 0;
  if (delay > 0) await new Promise((r) => setTimeout(r, delay));
  if (fails && (fails[path] ?? 0) > 0) {
    fails[path] = (fails[path] ?? 0) - 1;
    throw new TypeError('Failed to fetch (preview test hook)');
  }
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://preview.local');
  if (!url.pathname.startsWith('/api/')) return realFetch(input, init);
  try {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const data = await route(init?.method ?? 'GET', url, body);
    if (data === null) return new Response(JSON.stringify({ type: 'error', message: 'not found' }), { status: 404 });
    return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ type: 'error', message: String(err) }), { status: 500 });
  }
};
