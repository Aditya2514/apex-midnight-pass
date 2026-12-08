// A fake @devvit/web/server: in-memory Redis, a recording Reddit stub, a switchable context.
import { MemKV } from '../../src/preview/memkv';

const mem = new MemKV();
export const redis: any = new Proxy({}, {
  get: (_t, k: string) => {
    if (k === '__reset') return () => { (mem as any).reset?.(); };
    if (k === 'zRange') return async (key: string, a: number, b: number, o: any) => mem.zRange(key, a, b, o);
    const f = (mem as any)[k];
    if (typeof f !== 'function') throw new Error(`fake redis: ${k} not supported`);
    return f.bind(mem);
  },
});
export const context: any = { userId: undefined, subredditName: 'ApexMidnightPass', postId: undefined, postData: undefined };
export const calls: any[] = [];
export const fail: Record<string, Error | undefined> = {};
const usernames = new Map<string, string>();
export const setUser = (id?: string, name?: string) => { context.userId = id; if (id && name) usernames.set(id, name); };
let seq = 0;
export const reddit: any = {
  getCurrentUsername: async () => (context.userId ? usernames.get(context.userId) ?? 'anon' : undefined),
  submitCustomPost: async (o: any) => { if (fail.post) throw fail.post; calls.push(['post', o.title, o.postData]); return { id: `t3_${++seq}` }; },
  submitComment: async (o: any) => { if (fail.comment) throw fail.comment; calls.push(['comment', o.id, o.text, o.runAs]); return { id: `t1_${++seq}` }; },
  setUserFlair: async (o: any) => { if (fail.flair) throw fail.flair; calls.push(['flair', o.username, o.text]); },
  removeUserFlair: async (s: string, u: string) => { calls.push(['unflair', u]); },
};
export const createServer = () => null;
export const getServerPort = () => 0;
