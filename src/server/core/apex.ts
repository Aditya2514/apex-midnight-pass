// Devvit glue: Redis adapter, who-is-asking, which race this post is, and posting.
import { context, redis, reddit } from '@devvit/web/server';
import { CARS, planForDay, todayUTC } from '../../shared/apex';
import type { ApexPostData } from '../../shared/api';
import { Game } from '../../shared/game';
import type { KV, Who, ZMember } from '../../shared/game';

const kv: KV = {
  get: (k) => redis.get(k),
  set: (k, v) => redis.set(k, v),
  incrBy: (k, n) => redis.incrBy(k, n),
  hGet: (k, f) => redis.hGet(k, f),
  hSet: (k, values) => redis.hSet(k, values),
  hGetAll: (k) => redis.hGetAll(k),
  hDel: (k, fields) => redis.hDel(k, fields),
  hIncrBy: (k, f, n) => redis.hIncrBy(k, f, n),
  zAdd: (k, ...members: ZMember[]) => redis.zAdd(k, ...members),
  zScore: (k, m) => redis.zScore(k, m),
  zRank: (k, m) => redis.zRank(k, m),
  zCard: (k) => redis.zCard(k),
  zRange: async (k, start, stop, opts) => (await redis.zRange(k, start, stop, opts)).map((r) => ({ member: r.member, score: r.score })),
  zIncrBy: (k, m, n) => redis.zIncrBy(k, m, n),
  del: (k) => redis.del(k),
  expire: (k, s) => redis.expire(k, s),
};

/** One Game per server instance: it caches tracks and Engineer results. */
export const game = new Game(kv);

export const who = async (): Promise<Who> => {
  const id: unknown = context.userId;
  // Only trust well-formed values: a Reddit user id (t2_…) and a text username.
  if (typeof id !== 'string' || !/^t2_[a-z0-9]{1,20}$/i.test(id)) return { userId: undefined, username: null };
  const name: unknown = await reddit.getCurrentUsername().catch(() => undefined);
  return { userId: id, username: typeof name === 'string' && name.length > 0 && name.length <= 40 ? name : null };
};

/** The race this post shows. Defaults to today's daily; never a future day. */
export const postKey = (): string => {
  const pd = context.postData;
  const today = todayUTC();
  if (pd && pd.kind === 'community' && typeof pd.trackId === 'string' && /^\d+$/.test(pd.trackId)) return `t:${pd.trackId}`;
  const day = pd && typeof pd.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(pd.day) ? pd.day : today;
  return `daily:${day > today ? today : day}`;
};

const shortDate = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export const postDaily = async (day: string, force = false): Promise<string> => {
  const flag = `post:daily:${day}`;
  const existing = await redis.get(flag);
  if (existing && !force) return existing;
  const plan = planForDay(day);
  // Warm the Engineer so the first player does not wait for it.
  await game.load(`daily:${day}`);
  const data: ApexPostData = { kind: 'daily', day };
  const car = CARS[plan.conditions.car].name;
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: `APEX No. ${plan.number} · ${plan.name} · ${car}${plan.conditions.wet ? ' · Wet' : ''} · ${shortDate(day)}`,
    entry: 'default',
    postData: data,
    textFallback: { text: `APEX: Midnight Pass No. ${plan.number}. Draw the racing line, real physics decides. Play on new Reddit or the app.` },
  });
  await redis.set(flag, post.id);
  return post.id;
};

export const postFeatured = async (): Promise<string | null> => {
  const day = todayUTC();
  const flag = `post:gp:${day}`;
  const existing = await redis.get(flag);
  if (existing) return existing;
  const pick = await game.pickFeatured();
  if (!pick) return null;
  await game.load(`t:${pick.id}`);
  const data: ApexPostData = { kind: 'community', day, trackId: pick.id };
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: `Community Grand Prix · ${pick.name} · built by u/${pick.author}`,
    entry: 'default',
    postData: data,
    textFallback: { text: `A community-built APEX track by u/${pick.author}. Play on new Reddit or the app.` },
  });
  await redis.set(flag, post.id);
  return post.id;
};

export const applyFlair = async (current: number) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return;
  await reddit.setUserFlair({
    subredditName: context.subredditName,
    username,
    text: current > 0 ? `APEX streak: ${current} day${current === 1 ? '' : 's'}` : 'APEX racer',
    backgroundColor: '#ffb547',
    textColor: 'dark',
  });
};

export const removeFlair = async () => {
  const username = await reddit.getCurrentUsername();
  if (username) await reddit.removeUserFlair(context.subredditName, username);
};
