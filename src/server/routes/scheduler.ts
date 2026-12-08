import { Hono } from 'hono';
import { todayUTC } from '../../shared/apex';
import { postDaily, postFeatured } from '../core/apex';

export const scheduler = new Hono();

/** 00:05 UTC: today's race, then yesterday's most-liked community track as the Grand Prix. */
scheduler.post('/daily', async (c) => {
  const day = todayUTC();
  try {
    const daily = await postDaily(day);
    const gp = await postFeatured();
    console.log(`daily ${day}: ${daily}; grand prix: ${gp ?? 'none'}`);
    return c.json({ status: 'ok' });
  } catch (error) {
    console.error(`scheduled post failed: ${error}`);
    return c.json({ status: 'error' }, 500);
  }
});
