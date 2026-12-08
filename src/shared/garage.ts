// Garage: cosmetic liveries bought with coins. Liveries change how a car looks,
// never how it drives: physics, medal times and leaderboards are unaffected.
import type { Medal } from './apex';

export type LiveryId = 'stock' | 'midnight' | 'sakura' | 'lime' | 'chrome' | 'taxi' | 'police' | 'goldleaf';

export type Livery = {
  id: LiveryId;
  name: string;
  blurb: string;
  price: number;
  /** Body colour, its shaded side, and the stripe/wing accent. Absent for 'stock' (each car's factory paint). */
  paint?: { body: string; dark: string; accent: string };
  /** Must have earned an Apex medal at least once to buy it. */
  needsApex?: boolean;
};

export const LIVERIES: Livery[] = [
  { id: 'stock', name: 'Factory', blurb: "Each car's own paint", price: 0 },
  { id: 'midnight', name: 'Midnight', blurb: 'Navy with amber stripes', price: 60, paint: { body: '#1d2846', dark: '#0a0f1f', accent: '#ffb74d' } },
  { id: 'sakura', name: 'Sakura', blurb: 'Cherry-blossom pink', price: 80, paint: { body: '#ff9ec7', dark: '#b4527f', accent: '#fff4f8' } },
  { id: 'lime', name: 'Neon Lime', blurb: 'Seen from orbit', price: 100, paint: { body: '#c6ff3d', dark: '#6a9410', accent: '#111316' } },
  { id: 'chrome', name: 'Chrome', blurb: 'Mirror finish', price: 150, paint: { body: '#dde4ec', dark: '#5a6470', accent: '#8b95a3' } },
  { id: 'taxi', name: 'Tokyo Taxi', blurb: 'Yellow cab, late-night fare', price: 200, paint: { body: '#ffd21f', dark: '#a98200', accent: '#16181c' } },
  { id: 'police', name: 'Interceptor', blurb: 'Black and white, blue stripe', price: 250, paint: { body: '#f2f4f8', dark: '#15181e', accent: '#2a5cff' } },
  { id: 'goldleaf', name: 'Gold Leaf', blurb: 'For Apex drivers only', price: 400, needsApex: true, paint: { body: '#ffcf4d', dark: '#9a6a10', accent: '#1a1206' } },
];

export const liveryById = (id: string | null | undefined): Livery =>
  LIVERIES.find((l) => l.id === id) ?? (LIVERIES[0] as Livery);

export const isLiveryId = (id: unknown): id is LiveryId => typeof id === 'string' && LIVERIES.some((l) => l.id === id);

/** Coins, all awarded by the server for runs it verified itself. Only today's daily race pays. */
export const COINS = {
  /** Once ever, on your first recorded race: enough for a first livery on day one. */
  welcome: 50,
  /** First recorded run of the day. */
  firstRace: 10,
  /** Per streak day, on the first run of the day. */
  perStreakDay: 2,
  streakCap: 20,
  /** First time today you reach each tier. Reaching a tier also pays any lower tier not yet paid. */
  medal: { bronze: 5, silver: 10, gold: 20, apex: 40 } satisfies Record<Exclude<Medal, 'finish'>, number>,
} as const;

/** Medal tiers from lowest to highest. */
export const TIER_ORDER = ['bronze', 'silver', 'gold', 'apex'] as const;
