import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { todayUTC } from '../../shared/apex';
import { postDaily } from '../core/apex';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const id = await postDaily(todayUTC());
    return c.json<TriggerResponse>({ status: 'success', message: `Daily race posted: ${id}` });
  } catch (error) {
    console.error(`install failed: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});
