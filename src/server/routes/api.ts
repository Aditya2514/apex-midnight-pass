import { Hono } from 'hono';
import type { Context as HonoContext } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type { BuildRequest, SimpleResponse } from '../../shared/api';
import { applyFlair, game, postKey, removeFlair, who } from '../core/apex';

export const api = new Hono();

const fail = (c: HonoContext, message: string, status: 400 | 401 | 404 | 500 = 400) =>
  c.json<SimpleResponse>({ type: 'error', message }, status);

const body = async (c: HonoContext): Promise<Record<string, unknown>> => {
  try {
    const b: unknown = await c.req.json();
    return typeof b === 'object' && b !== null ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

api.get('/splash', async (c) => {
  const r = await game.splash(postKey(), await who());
  return r ? c.json(r) : fail(c, 'Race not found', 404);
});

api.get('/state', async (c) => {
  const r = await game.state(postKey(), await who());
  return r ? c.json(r) : fail(c, 'Race not found', 404);
});

api.get('/track', async (c) => {
  const r = await game.track(c.req.query('key') ?? postKey(), await who());
  return r ? c.json(r) : fail(c, 'Race not found', 404);
});

api.post('/run', async (c) => {
  const b = await body(c);
  if (typeof b.key !== 'string') return fail(c, 'Missing race');
  const me = await who();
  const r = await game.run(b.key, b.line, me);
  if (!r) return fail(c, 'Race not found', 404);
  // Keep streak flair current for people who opted in.
  if (r.accepted && r.streak.flairOn) await applyFlair(r.streak.current).catch(() => undefined);
  return c.json(r);
});

api.get('/archive', async (c) => c.json(await game.archive(await who())));

api.get('/community', async (c) => c.json(await game.community(await who())));

api.post('/community/build', async (c) => {
  const b = await body(c);
  const req: BuildRequest = {
    center: Array.isArray(b.center) ? b.center.filter((n): n is number => typeof n === 'number') : [],
    car: b.car === 'kart' || b.car === 'proto' ? b.car : 'gt',
    wet: b.wet === true,
    name: typeof b.name === 'string' ? b.name : '',
  };
  return c.json(await game.build(req, await who()));
});

api.post('/community/like', async (c) => {
  const b = await body(c);
  if (typeof b.id !== 'string') return fail(c, 'Missing track');
  const r = await game.like(b.id, await who());
  return r ? c.json(r) : fail(c, 'Log in to like tracks.', 401);
});

api.post('/garage/buy', async (c) => {
  const b = await body(c);
  return c.json(await game.buy(b.id, await who()));
});

api.post('/garage/equip', async (c) => {
  const b = await body(c);
  return c.json(await game.equip(b.id, await who()));
});

api.get('/rival', async (c) => {
  const ghost = await game.rival(c.req.query('key') ?? postKey(), c.req.query('user') ?? '', await who());
  return c.json({ type: 'rival', ghost });
});

api.post('/flair', async (c) => {
  const b = await body(c);
  const me = await who();
  if (!me.userId) return fail(c, 'Log in first.', 401);
  const on = b.on === true;
  try {
    await game.setFlairPref(me, on);
    if (on) await applyFlair((await game.streak(me)).current);
    else await removeFlair();
    return c.json<SimpleResponse>({ type: 'ok', message: on ? 'Streak flair on' : 'Flair removed' });
  } catch (err) {
    console.error('flair failed', err);
    return fail(c, 'Could not update flair here.');
  }
});

api.post('/comment', async (c) => {
  const b = await body(c);
  const me = await who();
  const { postId } = context;
  if (!me.userId) return fail(c, 'Log in first.', 401);
  if (!postId || typeof b.key !== 'string') return fail(c, 'Missing post');
  const text = await game.shareText(b.key, me);
  if (!text) return fail(c, 'Finish a run first!');
  if (!(await game.claimComment(b.key, me))) return fail(c, 'You have already shared this race.');
  try {
    await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    return c.json<SimpleResponse>({ type: 'ok', message: 'Posted to the comments' });
  } catch (err) {
    await game.releaseComment(b.key, me);
    console.error('comment failed', err);
    return fail(c, 'Could not post the comment.', 500);
  }
});
