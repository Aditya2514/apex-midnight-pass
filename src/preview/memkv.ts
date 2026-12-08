// In-memory implementation of the game's Redis-like store (preview only).
import type { KV, ZMember } from '../shared/game';

export class MemKV implements KV {
  private s = new Map<string, string>();
  private h = new Map<string, Map<string, string>>();
  private z = new Map<string, Map<string, number>>();

  async get(k: string) {
    return this.s.get(k) ?? null;
  }
  async set(k: string, v: string) {
    this.s.set(k, v);
    return 'OK';
  }
  async del(k: string) {
    this.s.delete(k);
    this.h.delete(k);
    this.z.delete(k);
    return 1;
  }
  async expire(_k: string, _seconds: number) {
    return 1;
  }
  async incrBy(k: string, n: number) {
    const v = Number(this.s.get(k) ?? 0) + n;
    this.s.set(k, String(v));
    return v;
  }
  private hash(k: string) {
    let m = this.h.get(k);
    if (!m) {
      m = new Map();
      this.h.set(k, m);
    }
    return m;
  }
  async hGet(k: string, f: string) {
    return this.h.get(k)?.get(f) ?? null;
  }
  async hSet(k: string, values: Record<string, string>) {
    const m = this.hash(k);
    for (const [f, v] of Object.entries(values)) m.set(f, v);
    return Object.keys(values).length;
  }
  async hGetAll(k: string) {
    const m = this.h.get(k);
    return m ? Object.fromEntries(m) : {};
  }
  async hDel(k: string, fields: string[]) {
    const m = this.h.get(k);
    for (const f of fields) m?.delete(f);
    return fields.length;
  }
  async hIncrBy(k: string, f: string, n: number) {
    const m = this.hash(k);
    const v = Number(m.get(f) ?? 0) + n;
    m.set(f, String(v));
    return v;
  }
  private zset(k: string) {
    let m = this.z.get(k);
    if (!m) {
      m = new Map();
      this.z.set(k, m);
    }
    return m;
  }
  async zAdd(k: string, ...members: ZMember[]) {
    const m = this.zset(k);
    for (const x of members) m.set(x.member, x.score);
    return members.length;
  }
  async zScore(k: string, member: string) {
    return this.z.get(k)?.get(member) ?? null;
  }
  private sorted(k: string): ZMember[] {
    const m = this.z.get(k);
    if (!m) return [];
    return [...m.entries()].map(([member, score]) => ({ member, score })).sort((a, b) => a.score - b.score || (a.member < b.member ? -1 : 1));
  }
  async zRank(k: string, member: string) {
    const i = this.sorted(k).findIndex((x) => x.member === member);
    return i < 0 ? null : i;
  }
  async zCard(k: string) {
    return this.z.get(k)?.size ?? 0;
  }
  async zRange(k: string, start: number, stop: number, opts: { by: 'rank'; reverse?: boolean }) {
    const all = this.sorted(k);
    if (opts.reverse) all.reverse();
    return all.slice(start, stop + 1);
  }
  async zIncrBy(k: string, member: string, n: number) {
    const m = this.zset(k);
    const v = (m.get(member) ?? 0) + n;
    m.set(member, v);
    return v;
  }
}
