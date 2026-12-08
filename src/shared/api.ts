import type { CarId, Conditions, Difficulty, Medal } from './apex';

/** Stored in each Reddit post so a post always opens the same race. */
export type ApexPostData = {
  kind: 'daily' | 'community';
  day: string;
  trackId?: string;
};

/** The Engineer's pace profile: shown from the first try (for the live delta and telemetry). */
export type EngineerProfile = {
  time: number;
  /** Along-track progress (units) and the Engineer's time / speed there, sampled every ~6 units. */
  s: number[];
  t: number[];
  v: number[];
};

export type TrackView = {
  /** 'daily:YYYY-MM-DD' or 't:<id>' — the scoreboard key. */
  key: string;
  kind: 'daily' | 'community';
  day: string;
  number: number;
  name: string;
  difficulty: Difficulty | 'Community';
  conditions: Conditions;
  width: number;
  /** Encoded centre line (x10 integers, flat). */
  center: number[];
  author?: string;
  likes?: number;
  engineer: EngineerProfile;
};

export type TryResult = {
  ok: boolean;
  time: number | null;
  reason?: string;
  medal: Medal | null;
};

export type MyDay = {
  tries: number;
  maxTries: number;
  best: number | null;
  bestMedal: Medal | null;
  history: TryResult[];
  /** Practice mode: past days are not recorded. */
  practice: boolean;
};

export type LeaderRow = { rank: number; username: string; time: number; medal: Medal; me: boolean };

export type BoardStats = {
  racers: number;
  top: LeaderRow[];
  myRank: number | null;
  medals: Record<Medal, number>;
};

export type Streak = { current: number; best: number; days: number; flairOn: boolean };

export type GhostLine = { username: string; time: number; line: number[] };

/** Coins and cosmetic liveries. Coins are awarded only by the server, for runs it verified. */
export type Wallet = { coins: number; owned: string[]; equipped: string; apexEver: boolean };

/** What one run paid out, for the result screen. */
export type Reward = { total: number; items: { label: string; coins: number }[] };

export type GarageRequest = { id: string };
export type GarageResponse = { type: 'garage'; ok: boolean; message: string; wallet: Wallet | null };

export type Unlock = {
  engineerLine: number[];
  ghosts: GhostLine[];
};

export type StateResponse = {
  type: 'state';
  today: string;
  username: string | null;
  track: TrackView;
  me: MyDay;
  stats: BoardStats;
  streak: Streak;
  unlock: Unlock | null;
  wallet: Wallet | null;
};

export type RunRequest = { key: string; line: number[] };

export type RunResponse = {
  type: 'run';
  accepted: boolean;
  reason?: string;
  result: TryResult;
  me: MyDay;
  stats: BoardStats;
  streak: Streak;
  unlock: Unlock | null;
  improved: boolean;
  wallet: Wallet | null;
  /** Coins this run earned (present only when it earned some). */
  reward?: Reward;
};

export type TrackResponse = {
  type: 'track';
  track: TrackView;
  me: MyDay;
  stats: BoardStats;
  unlock: Unlock | null;
};

export type ArchiveEntry = {
  key: string;
  day: string;
  number: number;
  name: string;
  difficulty: Difficulty;
  car: CarId;
  wet: boolean;
  best: number | null;
  medal: Medal | null;
  racers: number;
};

export type ArchiveResponse = { type: 'archive'; today: string; days: ArchiveEntry[] };

export type CommunityEntry = {
  id: string;
  name: string;
  author: string;
  day: string;
  conditions: Conditions;
  /** Decimated centre line for thumbnails. */
  preview: number[];
  width: number;
  likes: number;
  racers: number;
  likedByMe: boolean;
  mine: boolean;
  myMedal: Medal | null;
};

export type CommunityResponse = {
  type: 'community';
  today: string;
  remaining: number;
  entries: CommunityEntry[];
  featured: CommunityEntry | null;
};

export type BuildRequest = { center: number[]; car: CarId; wet: boolean; name: string };

export type BuildResponse =
  | { type: 'built'; id: string; engineerTime: number }
  | { type: 'rejected'; reason: string };

export type LikeResponse = { type: 'like'; likes: number; likedByMe: boolean };

export type RivalResponse = { type: 'rival'; ghost: GhostLine | null };

export type SimpleResponse = { type: 'ok'; message: string } | { type: 'error'; message: string };

export type SplashResponse = {
  type: 'splash';
  today: string;
  name: string;
  number: number;
  kind: 'daily' | 'community';
  difficulty: Difficulty | 'Community';
  conditions: Conditions;
  center: number[];
  width: number;
  author?: string;
  racers: number;
  best: number | null;
  medal: Medal | null;
  tries: number;
  maxTries: number;
  streak: number;
  engineerTime: number;
};
