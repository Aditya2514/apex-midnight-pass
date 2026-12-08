import { Hono } from 'hono';
import { todayUTC } from '../../shared/apex';
import { postDaily, postFeatured } from '../core/apex';

export const scheduler = new Hono();

// Two separate jobs, 30 minutes apart (see devvit.json): two posts in the same second
// from a new subreddit look like a spam burst to Reddit, and a failure in one job
// can never block the other.

/** 00:05 UTC: today's race. */
scheduler.post('/daily', async (c) => {
  const day = todayUTC();
  try {
    const id = await postDaily(day);
    console.log(`daily ${day}: ${id}`);
    return c.json({ status: 'ok' });
  } catch (error) {
    console.error(`daily ${day} failed: ${String(error)}`);
    return c.json({ status: 'error' }, 500);
  }
});

/** 00:35 UTC: yesterday's most-liked community track as the Grand Prix (if there is one). */
scheduler.post('/gp', async (c) => {
  try {
    const id = await postFeatured();
    console.log(`grand prix: ${id ?? 'none'}`);
    return c.json({ status: 'ok' });
  } catch (error) {
    console.error(`grand prix failed: ${String(error)}`);
    return c.json({ status: 'error' }, 500);
  }
});
