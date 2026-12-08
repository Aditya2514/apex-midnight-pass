// Apex game logic, written once against a Redis-like store so the Devvit
// server (real Redis) and the browser preview (in-memory) behave identically.
import {
  MAX_TRIES,
  addDays,
  checkTrack,
  dayNumber,
  decodeLine,
  encodeLine,
  engineerLine,
  isGeneratedName,
  makeTrack,
  medalFor,
  planForDay,
  runLine,
  todayUTC,
} from './apex';
import type { CarId, Conditions, Difficulty, Medal, Pt, Track } from './apex';
import type {
  ArchiveResponse,
  BoardStats,
  BuildRequest,
  BuildResponse,
  CommunityEntry,
  CommunityResponse,
  EngineerProfile,
  GhostLine,
  LikeResponse,
  MyDay,
  RunResponse,
  SplashResponse,
  StateResponse,
  Streak,
  TrackResponse,
  TrackView,
  TryResult,
  Unlock,
  Wallet,
  Reward,
  GarageResponse,
} from './api';
import { COINS, LIVERIES, TIER_ORDER, isLiveryId, liveryById } from './garage';
import { shareComment } from './share';
import { encodeCenter, previewOf, profileOf, trackFromView } from './views';

export type ZMember = { member: string; score: number };

/** The subset of Devvit's Redis client the game uses. */
export interface KV {
  get(key: string): Promise<string | undefined | null>;
  set(key: string, value: string): Promise<unknown>;
  incrBy(key: string, n: number): Promise<number>;
  hGet(key: string, field: string): Promise<string | undefined | null>;
  hSet(key: string, values: Record<string, string>): Promise<unknown>;
  hGetAll(key: string): Promise<Record<string, string> | undefined | null>;
  hDel(key: string, fields: string[]): Promise<unknown>;
  hIncrBy(key: string, field: string, n: number): Promise<number>;
  zAdd(key: string, ...members: ZMember[]): Promise<unknown>;
  zScore(key: string, member: string): Promise<number | undefined | null>;
  zRank(key: string, member: string): Promise<number | undefined | null>;
  zCard(key: string): Promise<number>;
  zRange(key: string, start: number, stop: number, opts: { by: 'rank'; reverse?: boolean }): Promise<ZMember[]>;
  zIncrBy(key: string, member: string, n: number): Promise<number>;
  del(key: string): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
}

export type Who = { userId?: string | undefined; username?: string | null | undefined };

export const MAX_BUILDS_PER_DAY = 3;
/** Daily payout flags only need to outlive the day. */
const PAID_TTL_SECONDS = 3 * 24 * 3600;
export const BUILD_WIDTH = 42;

const K = {
  eng: (key: string) => `eng:${key}`,
  trk: (id: string) => `trk:${id}`,
  trkSeq: 'trk:seq',
  trkDay: (day: string) => `trk:day:${day}`,
  liked: (id: string) => `trk:liked:${id}`,
  built: (day: string, uid: string) => `built:${day}:${uid}`,
  tries: (key: string) => `tries:${key}`,
  lock: (key: string, uid: string) => `lock:${key}:${uid}`,
  commented: (key: string, uid: string) => `commented:${key}:${uid}`,
  best: (key: string) => `best:${key}`,
  hist: (key: string, uid: string) => `hist:${key}:${uid}`,
  lb: (key: string) => `lb:${key}`,
  medals: (key: string) => `medals:${key}`,
  names: 'names',
  ids: 'ids',
  streak: (uid: string) => `streak:${uid}`,
  featured: (day: string) => `featured:${day}`,
  wallet: (uid: string) => `wallet:${uid}`,
  paid: (day: string, uid: string) => `paid:${day}:${uid}`,
};

type Loaded = { view: TrackView; track: Track; cond: Conditions; author?: string; authorId?: string };
type Eng = { time: number; line: number[]; profile: EngineerProfile };
type Best = { time: number; medal: Medal; line: number[] };

const parse = <T,>(raw: string | null | undefined): T | null => {
  if (!raw) return null;
  try {
    const v: T = JSON.parse(raw);
    return v;
  } catch {
    return null;
  }
};

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Tracks a server instance keeps decoded in memory (least recently used go first). */
export const CACHE_LIMIT = 48;
/** Seconds before a stuck per-player lock frees itself. */
const LOCK_SECONDS = 20;
/** Liked state is a per-user counter: odd means liked. Counting keeps rapid taps consistent. */
const isLiked = (v: string | null | undefined) => Number(v ?? 0) % 2 === 1;

export class Game {
  private kv: KV;
  private now: () => number;
  private cache = new Map<string, Loaded>();

  constructor(kv: KV, now: () => number = Date.now) {
    this.kv = kv;
    this.now = now;
  }

  today(): string {
    return todayUTC(this.now());
  }

  // -------------------------------------------------------------------------
  // Tracks and the Engineer
  // -------------------------------------------------------------------------
  private async engineer(key: string, track: Track, cond: Conditions): Promise<Eng> {
    const hit = parse<Eng>(await this.kv.get(K.eng(key)));
    if (hit) return hit;
    const e = engineerLine(track, cond);
    const run = runLine(track, e.line, cond);
    const eng: Eng = { time: run.time, line: encodeLine(e.line), profile: profileOf(run) };
    await this.kv.set(K.eng(key), JSON.stringify(eng));
    return eng;
  }

  async load(key: string): Promise<Loaded | null> {
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    let loaded: Loaded | null = null;
    if (key.startsWith('daily:')) {
      const day = key.slice(6);
      if (!isDay(day) || day > this.today() || dayNumber(day) < 1) return null;
      const plan = planForDay(day);
      const center = encodeCenter(plan.track);
      // Round-trip through the wire format so every client and the server race the identical track.
      const track = trackFromView({ center, width: plan.track.width } as TrackView);
      const eng = await this.engineer(key, track, plan.conditions);
      loaded = {
        track,
        cond: plan.conditions,
        view: {
          key,
          kind: 'daily',
          day,
          number: plan.number,
          name: plan.name,
          difficulty: plan.difficulty,
          conditions: plan.conditions,
          width: plan.track.width,
          center,
          engineer: eng.profile,
        },
      };
    } else if (key.startsWith('t:')) {
      const id = key.slice(2);
      const h = await this.kv.hGetAll(K.trk(id));
      if (!h || !h.center) return null;
      const center = parse<number[]>(h.center) ?? [];
      const width = Number(h.width ?? BUILD_WIDTH);
      const cond: Conditions = { car: (h.car as CarId) ?? 'gt', wet: h.wet === '1' };
      const track = trackFromView({ center, width } as TrackView);
      const eng = await this.engineer(key, track, cond);
      const likes = Number((await this.kv.zScore(K.trkDay(h.day ?? ''), id)) ?? 0);
      loaded = {
        track,
        cond,
        ...(h.author ? { author: h.author } : {}),
        ...(h.authorId ? { authorId: h.authorId } : {}),
        view: {
          key,
          kind: 'community',
          day: h.day ?? this.today(),
          number: dayNumber(h.day ?? this.today()),
          name: h.name ?? 'Community track',
          difficulty: 'Community',
          conditions: cond,
          width,
          center,
          ...(h.author ? { author: h.author } : {}),
          likes,
          engineer: eng.profile,
        },
      };
    }
    if (loaded) {
      this.cache.set(key, loaded);
      while (this.cache.size > CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value as string);
    }
    return loaded;
  }

  // -------------------------------------------------------------------------
  // Players
  // -------------------------------------------------------------------------
  private isPractice(view: TrackView): boolean {
    return view.kind === 'daily' && view.day !== this.today();
  }

  async me(view: TrackView, who: Who): Promise<MyDay> {
    const practice = this.isPractice(view);
    if (!who.userId) return { tries: 0, maxTries: MAX_TRIES, best: null, bestMedal: null, history: [], practice };
    const [tries, best, hist] = await Promise.all([
      this.kv.hGet(K.tries(view.key), who.userId),
      this.kv.hGet(K.best(view.key), who.userId),
      this.kv.get(K.hist(view.key, who.userId)),
    ]);
    const b = parse<Best>(best);
    return {
      tries: Number(tries ?? 0),
      maxTries: MAX_TRIES,
      best: b?.time ?? null,
      bestMedal: b?.medal ?? null,
      history: parse<TryResult[]>(hist) ?? [],
      practice,
    };
  }

  async stats(key: string, who: Who): Promise<BoardStats> {
    const [racers, top, rank, medalsRaw] = await Promise.all([
      this.kv.zCard(K.lb(key)),
      this.kv.zRange(K.lb(key), 0, 9, { by: 'rank' }),
      who.userId ? this.kv.zRank(K.lb(key), who.userId) : Promise.resolve(null),
      this.kv.hGetAll(K.medals(key)),
    ]);
    const names = await Promise.all(top.map((r) => this.kv.hGet(K.names, r.member)));
    const loaded = await this.load(key);
    const eng = loaded?.view.engineer.time ?? 0;
    const medals: Record<Medal, number> = { apex: 0, gold: 0, silver: 0, bronze: 0, finish: 0 };
    for (const [m, n] of Object.entries(medalsRaw ?? {})) {
      if (m in medals) medals[m as Medal] = Number(n);
    }
    return {
      racers,
      top: top.map((r, i) => ({
        rank: i + 1,
        username: names[i] ?? 'racer',
        time: r.score / 1000,
        medal: medalFor(r.score / 1000, eng),
        me: r.member === who.userId,
      })),
      myRank: rank === null || rank === undefined ? null : rank + 1,
      medals,
    };
  }

  async streak(who: Who): Promise<Streak> {
    if (!who.userId) return { current: 0, best: 0, days: 0, flairOn: false };
    const h = await this.kv.hGetAll(K.streak(who.userId));
    const today = this.today();
    const last = h?.last ?? '';
    const alive = last === today || last === addDays(today, -1);
    return {
      current: alive ? Number(h?.current ?? 0) : 0,
      best: Number(h?.best ?? 0),
      days: Number(h?.days ?? 0),
      flairOn: h?.flair === '1',
    };
  }

  async setFlairPref(who: Who, on: boolean): Promise<void> {
    if (!who.userId) return;
    await this.kv.hSet(K.streak(who.userId), { flair: on ? '1' : '0' });
  }

  private async bumpStreak(uid: string) {
    const today = this.today();
    const h = await this.kv.hGetAll(K.streak(uid));
    const last = h?.last ?? '';
    if (last === today) return;
    const current = last === addDays(today, -1) ? Number(h?.current ?? 0) + 1 : 1;
    await this.kv.hSet(K.streak(uid), {
      last: today,
      current: String(current),
      best: String(Math.max(current, Number(h?.best ?? 0))),
      days: String(Number(h?.days ?? 0) + 1),
    });
  }

  private async unlock(view: TrackView, me: MyDay): Promise<Unlock | null> {
    if (!me.practice && me.tries < me.maxTries) return null;
    const eng = parse<Eng>(await this.kv.get(K.eng(view.key)));
    const top = await this.kv.zRange(K.lb(view.key), 0, 2, { by: 'rank' });
    const ghosts: GhostLine[] = [];
    for (const r of top) {
      const [b, name] = await Promise.all([this.kv.hGet(K.best(view.key), r.member), this.kv.hGet(K.names, r.member)]);
      const best = parse<Best>(b);
      if (best) ghosts.push({ username: name ?? 'racer', time: best.time, line: best.line });
    }
    return { engineerLine: eng?.line ?? [], ghosts };
  }

  // -------------------------------------------------------------------------
  // Coins and garage
  // -------------------------------------------------------------------------
  async wallet(who: Who): Promise<Wallet | null> {
    if (!who.userId) return null;
    const h = (await this.kv.hGetAll(K.wallet(who.userId))) ?? {};
    const owned = LIVERIES.filter((l) => l.price === 0 || Number(h[`own:${l.id}`] ?? 0) > 0).map((l) => l.id);
    const eq = h.equipped && owned.includes(h.equipped as never) ? h.equipped : 'stock';
    const n = Number(h.coins ?? 0);
    const coins = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    return { coins, owned, equipped: eq, apexEver: h.apexEver === '1' };
  }

  /** Claim a once-a-day payout. Atomic, so parallel runs cannot pay it twice. */
  private async claim(day: string, uid: string, what: string): Promise<boolean> {
    const k = K.paid(day, uid);
    const n = await this.kv.hIncrBy(k, what, 1);
    await this.kv.expire(k, PAID_TTL_SECONDS);
    return n === 1;
  }

  /** Pay coins for a run the server just verified and recorded. Only today's daily race pays. */
  private async payRun(l: Loaded, uid: string, result: TryResult): Promise<Reward | undefined> {
    const today = this.today();
    if (l.view.kind !== 'daily' || l.view.day !== today || !result.ok) return undefined;
    const items: { label: string; coins: number }[] = [];
    if (await this.claim(today, uid, 'race')) {
      if ((await this.kv.hIncrBy(K.wallet(uid), 'welcomed', 1)) === 1) items.push({ label: 'Welcome bonus', coins: COINS.welcome });
      items.push({ label: 'First race today', coins: COINS.firstRace });
      const st = await this.kv.hGetAll(K.streak(uid));
      const days = Number(st?.current ?? 0);
      const bonus = Math.min(COINS.streakCap, days * COINS.perStreakDay);
      if (bonus > 0) items.push({ label: `${days}-day streak`, coins: bonus });
    }
    const top = result.medal && result.medal !== 'finish' ? TIER_ORDER.indexOf(result.medal) : -1;
    for (let i = 0; i <= top; i++) {
      const tier = TIER_ORDER[i];
      if (tier && (await this.claim(today, uid, tier))) {
        items.push({ label: `${tier[0]?.toUpperCase()}${tier.slice(1)} today`, coins: COINS.medal[tier] });
      }
    }
    if (result.medal === 'apex') await this.kv.hSet(K.wallet(uid), { apexEver: '1' });
    const total = items.reduce((a, b) => a + b.coins, 0);
    if (total <= 0) return undefined;
    await this.kv.hIncrBy(K.wallet(uid), 'coins', total);
    return { total, items };
  }

  /** Buy a livery. Ownership is claimed and coins are spent atomically; either is rolled back on failure. */
  async buy(id: unknown, who: Who): Promise<GarageResponse> {
    const uid = who.userId;
    if (!uid) return { type: 'garage', ok: false, message: 'Log in to use the garage.', wallet: null };
    if (!isLiveryId(id)) return { type: 'garage', ok: false, message: 'Unknown livery.', wallet: await this.wallet(who) };
    const lv = liveryById(id);
    const wk = K.wallet(uid);
    if (lv.price === 0) return { type: 'garage', ok: true, message: `${lv.name} is free.`, wallet: await this.wallet(who) };
    if (lv.needsApex && (await this.kv.hGet(wk, 'apexEver')) !== '1') {
      return { type: 'garage', ok: false, message: 'Earn an Apex medal first.', wallet: await this.wallet(who) };
    }
    const own = await this.kv.hIncrBy(wk, `own:${id}`, 1);
    if (own !== 1) {
      await this.kv.hIncrBy(wk, `own:${id}`, -1);
      return { type: 'garage', ok: false, message: `You already own ${lv.name}.`, wallet: await this.wallet(who) };
    }
    const left = await this.kv.hIncrBy(wk, 'coins', -lv.price);
    if (left < 0) {
      await this.kv.hIncrBy(wk, 'coins', lv.price);
      await this.kv.hIncrBy(wk, `own:${id}`, -1);
      return { type: 'garage', ok: false, message: `Not enough coins: ${lv.name} costs ${lv.price}.`, wallet: await this.wallet(who) };
    }
    await this.kv.hSet(wk, { equipped: id });
    return { type: 'garage', ok: true, message: `${lv.name} is yours.`, wallet: await this.wallet(who) };
  }

  async equip(id: unknown, who: Who): Promise<GarageResponse> {
    if (!who.userId) return { type: 'garage', ok: false, message: 'Log in to use the garage.', wallet: null };
    const w = await this.wallet(who);
    if (!isLiveryId(id) || !w?.owned.includes(id)) {
      return { type: 'garage', ok: false, message: 'Buy that livery first.', wallet: w };
    }
    await this.kv.hSet(K.wallet(who.userId), { equipped: id });
    return { type: 'garage', ok: true, message: `${liveryById(id).name} equipped.`, wallet: await this.wallet(who) };
  }

  // -------------------------------------------------------------------------
  // Endpoints
  // -------------------------------------------------------------------------
  async state(key: string, who: Who): Promise<StateResponse | null> {
    const l = await this.load(key);
    if (!l) return null;
    const me = await this.me(l.view, who);
    const [stats, streak, unlock, wallet] = await Promise.all([
      this.stats(key, who),
      this.streak(who),
      this.unlock(l.view, me),
      this.wallet(who),
    ]);
    return { type: 'state', today: this.today(), username: who.username ?? null, track: l.view, me, stats, streak, unlock, wallet };
  }

  async track(key: string, who: Who): Promise<TrackResponse | null> {
    const l = await this.load(key);
    if (!l) return null;
    const me = await this.me(l.view, who);
    const [stats, unlock] = await Promise.all([this.stats(key, who), this.unlock(l.view, me)]);
    return { type: 'track', track: l.view, me, stats, unlock };
  }

  async splash(key: string, who: Who): Promise<SplashResponse | null> {
    const l = await this.load(key);
    if (!l) return null;
    const [me, racers, streak] = await Promise.all([this.me(l.view, who), this.kv.zCard(K.lb(key)), this.streak(who)]);
    return {
      type: 'splash',
      today: this.today(),
      name: l.view.name,
      number: l.view.number,
      kind: l.view.kind,
      difficulty: l.view.difficulty,
      conditions: l.view.conditions,
      center: l.view.center,
      width: l.view.width,
      ...(l.author ? { author: l.author } : {}),
      racers,
      best: me.best,
      medal: me.bestMedal,
      tries: me.tries,
      maxTries: me.maxTries,
      streak: streak.current,
      engineerTime: l.view.engineer.time,
    };
  }

  /** Verify a line by re-running the physics, then record the try. */
  async run(key: string, rawLine: unknown, who: Who): Promise<RunResponse | null> {
    const l = await this.load(key);
    if (!l) return null;
    const uid = who.userId;
    const fail = async (reason: string, result: TryResult): Promise<RunResponse> => {
      const me = await this.me(l.view, who);
      return {
        type: 'run',
        accepted: false,
        reason,
        result,
        me,
        stats: await this.stats(key, who),
        streak: await this.streak(who),
        unlock: await this.unlock(l.view, me),
        improved: false,
        wallet: await this.wallet(who),
      };
    };
    const pts = decodeLine(rawLine);
    if (!pts) return fail('That line could not be read.', { ok: false, time: null, medal: null });
    const r = runLine(l.track, pts, l.cond);
    const eng = l.view.engineer.time;
    const result: TryResult = r.ok
      ? { ok: true, time: Math.round(r.time * 1000) / 1000, medal: medalFor(r.time, eng) }
      : { ok: false, time: null, reason: r.reason ?? 'off', medal: null };
    if (!uid) return fail('Log in to save your times.', result);
    if (this.isPractice(l.view)) return fail('Past days are practice: runs are not recorded.', result);
    // Only lines that start at the lights and reach the flag or crash cost a try.
    if (r.reason === 'start' || r.reason === 'finish') return fail('Draw from the start lights to the flag first.', result);
    // One recorded run per player per race at a time, so parallel requests cannot
    // overspend tries or interleave best-time updates.
    const lock = K.lock(key, uid);
    const holders = await this.kv.incrBy(lock, 1);
    await this.kv.expire(lock, LOCK_SECONDS);
    if (holders !== 1) return fail('Your last run is still being checked.', result);
    try {
      return await this.record(key, l, uid, who, pts, result, fail);
    } finally {
      await this.kv.del(lock);
    }
  }

  private async record(
    key: string,
    l: Loaded,
    uid: string,
    who: Who,
    pts: Pt[],
    result: TryResult,
    fail: (reason: string, result: TryResult) => Promise<RunResponse>,
  ): Promise<RunResponse> {
    // Reserve the try atomically, and hand it back if that went over the limit.
    const n = await this.kv.hIncrBy(K.tries(key), uid, 1);
    if (n > MAX_TRIES) {
      await this.kv.hIncrBy(K.tries(key), uid, -1);
      return fail('All 5 tries used. Practice runs are free.', result);
    }
    if (who.username) await this.kv.hSet(K.names, { [uid]: who.username });
    if (who.username) await this.kv.hSet(K.ids, { [who.username.toLowerCase()]: uid });
    const hist = parse<TryResult[]>(await this.kv.get(K.hist(key, uid))) ?? [];
    hist.push(result);
    await this.kv.set(K.hist(key, uid), JSON.stringify(hist.slice(-MAX_TRIES)));

    let improved = false;
    if (result.ok && result.time !== null && result.medal) {
      const prev = parse<Best>(await this.kv.hGet(K.best(key), uid));
      if (!prev || result.time < prev.time) {
        improved = true;
        const best: Best = { time: result.time, medal: result.medal, line: encodeLine(pts) };
        await this.kv.hSet(K.best(key), { [uid]: JSON.stringify(best) });
        await this.kv.zAdd(K.lb(key), { member: uid, score: Math.round(result.time * 1000) });
        if (prev?.medal !== result.medal) {
          if (prev) await this.kv.hIncrBy(K.medals(key), prev.medal, -1);
          await this.kv.hIncrBy(K.medals(key), result.medal, 1);
        }
      }
      if (l.view.kind === 'daily' && l.view.day === this.today()) await this.bumpStreak(uid);
    }
    const reward = await this.payRun(l, uid, result);
    const me = await this.me(l.view, who);
    return {
      type: 'run',
      accepted: true,
      result,
      me,
      stats: await this.stats(key, who),
      streak: await this.streak(who),
      unlock: await this.unlock(l.view, me),
      improved,
      wallet: await this.wallet(who),
      ...(reward ? { reward } : {}),
    };
  }

  async rival(key: string, target: string, who: Who): Promise<GhostLine | null> {
    const l = await this.load(key);
    if (!l) return null;
    const me = await this.me(l.view, who);
    if (!me.practice && me.tries < me.maxTries) return null;
    const uid = await this.kv.hGet(K.ids, target.toLowerCase());
    if (!uid) return null;
    const best = parse<Best>(await this.kv.hGet(K.best(key), uid));
    return best ? { username: target, time: best.time, line: best.line } : null;
  }

  async archive(who: Who): Promise<ArchiveResponse> {
    const today = this.today();
    const days: ArchiveResponse['days'] = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(today, -i);
      if (dayNumber(day) < 1) break;
      const key = `daily:${day}`;
      const plan = planForDay(day);
      const [best, racers] = await Promise.all([who.userId ? this.kv.hGet(K.best(key), who.userId) : Promise.resolve(null), this.kv.zCard(K.lb(key))]);
      const b = parse<Best>(best);
      days.push({
        key,
        day,
        number: plan.number,
        name: plan.name,
        difficulty: plan.difficulty as Difficulty,
        car: plan.conditions.car,
        wet: plan.conditions.wet,
        best: b?.time ?? null,
        medal: b?.medal ?? null,
        racers,
      });
    }
    return { type: 'archive', today, days };
  }

  // -------------------------------------------------------------------------
  // Community tracks
  // -------------------------------------------------------------------------
  private async entry(id: string, who: Who): Promise<CommunityEntry | null> {
    const h = await this.kv.hGetAll(K.trk(id));
    if (!h || !h.center) return null;
    const center = parse<number[]>(h.center) ?? [];
    const width = Number(h.width ?? BUILD_WIDTH);
    const track = trackFromView({ center, width } as TrackView);
    const key = `t:${id}`;
    const [likes, racers, liked, best] = await Promise.all([
      this.kv.zScore(K.trkDay(h.day ?? ''), id),
      this.kv.zCard(K.lb(key)),
      who.userId ? this.kv.hGet(K.liked(id), who.userId) : Promise.resolve(null),
      who.userId ? this.kv.hGet(K.best(key), who.userId) : Promise.resolve(null),
    ]);
    return {
      id,
      name: h.name ?? 'Community track',
      author: h.author ?? 'racer',
      day: h.day ?? '',
      conditions: { car: (h.car as CarId) ?? 'gt', wet: h.wet === '1' },
      preview: previewOf(track),
      width,
      likes: Number(likes ?? 0),
      racers,
      likedByMe: isLiked(liked),
      mine: Boolean(who.userId && h.authorId === who.userId),
      myMedal: parse<Best>(best)?.medal ?? null,
    };
  }

  async community(who: Who): Promise<CommunityResponse> {
    const today = this.today();
    const ids = [
      ...(await this.kv.zRange(K.trkDay(today), 0, 24, { by: 'rank', reverse: true })),
      ...(await this.kv.zRange(K.trkDay(addDays(today, -1)), 0, 9, { by: 'rank', reverse: true })),
    ];
    const fid = await this.kv.get(K.featured(today));
    const entries: CommunityEntry[] = [];
    for (const r of ids) {
      if (r.member === fid) continue;
      const e = await this.entry(r.member, who);
      if (e) entries.push(e);
    }
    const featured = fid ? await this.entry(fid, who) : null;
    const made = who.userId ? Number((await this.kv.get(K.built(today, who.userId))) ?? 0) : 0;
    return { type: 'community', today, remaining: Math.max(0, MAX_BUILDS_PER_DAY - made), entries, featured };
  }

  async build(req: BuildRequest, who: Who): Promise<BuildResponse> {
    if (!who.userId || !who.username) return { type: 'rejected', reason: 'Log in to publish a track.' };
    const today = this.today();
    const limitMsg = `You can publish ${MAX_BUILDS_PER_DAY} tracks a day.`;
    const made = Number((await this.kv.get(K.built(today, who.userId))) ?? 0);
    if (made >= MAX_BUILDS_PER_DAY) return { type: 'rejected', reason: limitMsg };
    if (!isGeneratedName(req.name)) return { type: 'rejected', reason: 'Pick a generated track name.' };
    const car: CarId = req.car === 'kart' || req.car === 'proto' ? req.car : 'gt';
    const pts = decodeLine(req.center);
    if (!pts) return { type: 'rejected', reason: 'That track could not be read.' };
    const track = makeTrack(pts, BUILD_WIDTH);
    const issue = checkTrack(track);
    if (issue) return { type: 'rejected', reason: `That road is not raceable (${issue}).` };
    const center = encodeCenter(track);
    // Reserve the build atomically; parallel requests cannot pass the daily limit.
    const builtKey = K.built(today, who.userId);
    const slot = await this.kv.incrBy(builtKey, 1);
    if (slot > MAX_BUILDS_PER_DAY) {
      await this.kv.incrBy(builtKey, -1);
      return { type: 'rejected', reason: limitMsg };
    }
    await this.kv.expire(builtKey, 3 * 86400);
    const id = String(await this.kv.incrBy(K.trkSeq, 1));
    await this.kv.hSet(K.trk(id), {
      center: JSON.stringify(center),
      width: String(BUILD_WIDTH),
      car,
      wet: req.wet ? '1' : '0',
      name: req.name,
      author: who.username,
      authorId: who.userId,
      day: today,
    });
    await this.kv.zAdd(K.trkDay(today), { member: id, score: 0 });
    const l = await this.load(`t:${id}`);
    return { type: 'built', id, engineerTime: l?.view.engineer.time ?? 0 };
  }

  async like(id: string, who: Who): Promise<LikeResponse | null> {
    if (!who.userId) return null;
    const h = await this.kv.hGetAll(K.trk(id));
    if (!h || !h.day) return null;
    if (h.authorId === who.userId || h.day !== this.today()) {
      return { type: 'like', likes: Number((await this.kv.zScore(K.trkDay(h.day), id)) ?? 0), likedByMe: false };
    }
    // Each tap flips the player's counter atomically; the like count follows the flip,
    // so however many taps race each other the total stays at 0 or 1 per player.
    const flips = await this.kv.hIncrBy(K.liked(id), who.userId, 1);
    const likedNow = flips % 2 === 1;
    const likes = await this.kv.zIncrBy(K.trkDay(h.day), id, likedNow ? 1 : -1);
    return { type: 'like', likes: Math.max(0, likes), likedByMe: likedNow };
  }

  /** Yesterday's most-liked track becomes today's Community Grand Prix. */
  async pickFeatured(): Promise<{ id: string; name: string; author: string } | null> {
    const today = this.today();
    const done = await this.kv.get(K.featured(today));
    const pick = async (id: string) => {
      const h = await this.kv.hGetAll(K.trk(id));
      return h ? { id, name: h.name ?? 'Community track', author: h.author ?? 'racer' } : null;
    };
    if (done) return pick(done);
    const top = await this.kv.zRange(K.trkDay(addDays(today, -1)), 0, 0, { by: 'rank', reverse: true });
    const first = top[0];
    if (!first) return null;
    await this.kv.set(K.featured(today), first.member);
    return pick(first.member);
  }

  /** Result comments are limited to two per player per race, so the button cannot spam a thread. */
  async claimComment(key: string, who: Who): Promise<boolean> {
    if (!who.userId) return false;
    const k = K.commented(key, who.userId);
    const n = await this.kv.incrBy(k, 1);
    await this.kv.expire(k, 3 * 86400);
    if (n > 2) {
      await this.kv.incrBy(k, -1);
      return false;
    }
    return true;
  }

  /** Hands a comment slot back when Reddit refused the comment. */
  async releaseComment(key: string, who: Who): Promise<void> {
    if (who.userId) await this.kv.incrBy(K.commented(key, who.userId), -1);
  }

  /** Spoiler-free result line for a comment, built from the verified best. */
  async shareText(key: string, who: Who): Promise<string | null> {
    const l = await this.load(key);
    if (!l || !who.userId) return null;
    const [me, st] = await Promise.all([this.me(l.view, who), this.stats(key, who)]);
    if (me.best === null || !me.bestMedal) return null;
    const first = me.history.find((h) => h.ok && h.time !== null)?.time ?? null;
    return shareComment({
      seed: `${who.userId}|${key}`,
      best: me.best,
      medal: me.bestMedal,
      gap: me.best - l.view.engineer.time,
      tries: me.tries,
      maxTries: me.maxTries,
      firstTime: first,
      rank: st.myRank,
      racers: st.racers,
      community: l.view.kind !== 'daily',
    });
  }
}

export const isDailyKey = (key: string) => key.startsWith('daily:');
export const dailyKey = (day: string) => `daily:${day}`;
export { todayUTC };
