// Garage: cosmetic car bodies bought with coins. A body changes how your car looks,
// never how it drives: the day's physics car, medal times and leaderboards are unaffected.
import type { Medal } from './apex';

export type LiveryId =
  | 'stock'
  | 'midnight'
  | 'bubble'
  | 'sakura'
  | 'van'
  | 'lime'
  | 'rally'
  | 'pickup'
  | 'chrome'
  | 'drift'
  | 'muscle'
  | 'taxi'
  | 'stockcar'
  | 'police'
  | 'lemans'
  | 'formula'
  | 'wedge'
  | 'goldleaf'
  | 'jetcar';

export type Livery = {
  id: LiveryId;
  name: string;
  blurb: string;
  price: number;
  /** Must have earned an Apex medal at least once to buy it. */
  needsApex?: boolean;
};

/** Cheapest first. 'stock' is the day's own race car (kart, GT or prototype). */
export const LIVERIES: Livery[] = [
  { id: 'stock', name: 'Factory', blurb: "Today's race car", price: 0 },
  { id: 'midnight', name: 'Midnight Coupe', blurb: 'Low, sleek fastback', price: 60 },
  { id: 'bubble', name: 'Bubble Car', blurb: 'Tiny, round, unstoppable', price: 70 },
  { id: 'sakura', name: 'Sakura Kei', blurb: 'Boxy little city car', price: 80 },
  { id: 'van', name: 'Night Courier', blurb: 'Deliveries, flat out', price: 90 },
  { id: 'lime', name: 'Dune Buggy', blurb: 'Roll cage, no roof', price: 100 },
  { id: 'rally', name: 'Rally Hatch', blurb: 'Light pod and mud flaps', price: 120 },
  { id: 'pickup', name: 'Pickup Truck', blurb: 'Crate in the back', price: 140 },
  { id: 'chrome', name: 'Chrome Roadster', blurb: 'Fifties open-top', price: 150 },
  { id: 'drift', name: 'Drift Coupe', blurb: 'Wide body, big wing', price: 160 },
  { id: 'muscle', name: "Muscle '69", blurb: 'Long hood, twin stripes', price: 180 },
  { id: 'taxi', name: 'Tokyo Taxi', blurb: 'Late-night fare', price: 200 },
  { id: 'stockcar', name: 'Stock Car', blurb: 'Number 42, oval-ready', price: 220 },
  { id: 'police', name: 'Interceptor', blurb: 'Light bar and push bar', price: 250 },
  { id: 'lemans', name: 'Endurance Proto', blurb: 'Shark fin, 24-hour look', price: 280 },
  { id: 'formula', name: 'Open-Wheeler', blurb: 'Wings, halo, bare wheels', price: 300 },
  { id: 'wedge', name: 'Neon Wedge', blurb: 'All angles, all glow', price: 350 },
  { id: 'goldleaf', name: 'Gold Leaf', blurb: 'Hypercar for Apex drivers', price: 400, needsApex: true },
  { id: 'jetcar', name: 'Jet Car', blurb: 'Land-speed streamliner', price: 450 },
];

export const liveryById = (id: string | null | undefined): Livery =>
  LIVERIES.find((l) => l.id === id) ?? (LIVERIES[0] as Livery);

export const isLiveryId = (id: unknown): id is LiveryId => typeof id === 'string' && LIVERIES.some((l) => l.id === id);

/** Coins, all awarded by the server for runs it verified itself. Only today's daily race pays. */
export const COINS = {
  /** Once ever, on your first recorded race: enough for a first car on day one. */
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
