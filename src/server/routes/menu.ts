import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { todayUTC } from '../../shared/apex';
import { postDaily, postFeatured } from '../core/apex';

export const menu = new Hono();

const link = (id: string) => `https://reddit.com/r/${context.subredditName}/comments/${id}`;

menu.post('/post-daily', async (c) => {
  try {
    // Never a duplicate: if today's race is already up, this just opens it.
    // (Several posts in quick succession from a new account look like spam to Reddit.)
    const id = await postDaily(todayUTC());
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
