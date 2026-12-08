import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { addDays, todayUTC } from '../../shared/apex';
import { postDaily, postFeatured } from '../core/apex';

export const menu = new Hono();

const link = (id: string) => `https://reddit.com/r/${context.subredditName}/comments/${id}`;

menu.post('/post-daily', async (c) => {
  try {
    const id = await postDaily(todayUTC(), true);
    return c.json<UiResponse>({ navigateTo: link(id) });
  } catch (error) {
    console.error(`post-daily failed: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create the daily race' }, 400);
  }
});

menu.post('/post-gp', async (c) => {
  try {
    const id = await postFeatured();
    if (!id) return c.json<UiResponse>({ showToast: 'No community tracks from yesterday yet' });
    return c.json<UiResponse>({ navigateTo: link(id) });
  } catch (error) {
    console.error(`post-gp failed: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create the Grand Prix post' }, 400);
  }
});

/** Demo helper: post the last few dailies so visitors see a living week. */
menu.post('/post-backfill', async (c) => {
  try {
    const today = todayUTC();
    for (let i = 3; i >= 1; i--) await postDaily(addDays(today, -i));
    const id = await postDaily(today);
    return c.json<UiResponse>({ showToast: 'Posted the last 3 days and today', navigateTo: link(id) });
  } catch (error) {
    console.error(`backfill failed: ${error}`);
    return c.json<UiResponse>({ showToast: 'Backfill failed' }, 400);
  }
});
