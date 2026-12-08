import { Hono } from 'hono';
import { todayUTC } from '../../shared/apex';
import { postDaily, postFeatured } from '../core/apex';

export const scheduler = new Hono();

/** 00:05 UTC: today's race, then yesterday's most-liked community track as the Grand Prix. */
scheduler.post('/daily', async (c) => {
  const day = todayUTC();
  // Each post on its own: a failed daily must not cost the community its Grand Prix, or the reverse.
  const [daily, gp] = await Promise.allSettled([postDaily(day), postFeatured()]);
  const show = (r: PromiseSettledResult<string | null>) => (r.status === 'fulfilled' ? (r.value ?? 'none') : `FAILED ${String(r.reason)}`);
  console.log(`daily ${day}: ${show(daily)}; grand prix: ${show(gp)}`);
  const ok = daily.status === 'fulfilled' && gp.status === 'fulfilled';
  return c.json({ status: ok ? 'ok' : 'error' }, ok ? 200 : 500);
});
