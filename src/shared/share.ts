// The comment a player can post about their own run. Written from that player's
// actual race (medal, tries, improvement, rank) and worded differently for each
// player and run, so a thread never fills up with identical, bot-looking comments.
import type { Medal } from './apex';

export type ShareFacts = {
  /** Stable per player and race, e.g. the user id plus the race key. */
  seed: string;
  best: number;
  medal: Medal;
  /** Best minus the Engineer's time (negative = beat the Engineer). */
  gap: number;
  tries: number;
  maxTries: number;
  /** Time of the first finished try, if different from the best. */
  firstTime: number | null;
  rank: number | null;
  racers: number;
  community: boolean;
};

/** FNV-1a: a small, stable string hash. */
const hash = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
};

const MEDAL_WORD: Record<Medal, string> = { apex: 'Apex', gold: 'Gold', silver: 'Silver', bronze: 'Bronze', finish: 'a clean finish' };

/** Pick one entry, differently per part, from the same seed. */
const pick = <T,>(seed: number, salt: number, xs: readonly T[]): T => xs[((seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0) % xs.length] as T;

export const shareComment = (f: ShareFacts): string => {
  const s = hash(`${f.seed}|${f.best.toFixed(3)}|${f.tries}`);
  const t = `${f.best.toFixed(3)}s`;
  const m = MEDAL_WORD[f.medal];
  const gapAbs = Math.abs(f.gap).toFixed(3);
  const triesWord = f.tries === 1 ? 'first try' : `try ${f.tries}`;
  const medalled = f.medal !== 'finish';
  const beat = f.gap <= 0;

  // 1. The headline: what happened, in one of several voices.
  const headline = beat
    ? pick(s, 1, [
        `Beat the Engineer! ${t}, ${gapAbs}s under its line.`,
        `${t}: that's ${gapAbs}s faster than the Engineer. Didn't think it could be done.`,
        `Found a line the Engineer missed: ${t} (−${gapAbs}s).`,
      ])
    : medalled
      ? pick(s, 2, [
          `${m} with ${t}.`,
          `${t}, good for ${m}.`,
          `Got ${m} on ${triesWord}: ${t}.`,
          `${m}! ${t} after ${f.tries} of ${f.maxTries} tries.`,
          `Took ${m} tonight with a ${t}.`,
          `${t} and a ${m} medal.`,
        ])
      : pick(s, 3, [
          `${t}, no medal yet.`,
          `Finished in ${t}. Still hunting a medal.`,
          `${t} on ${triesWord}. Bronze is close.`,
          `Clean lap, ${t}. The medals are further than they look.`,
        ]);

  // 2. One personal detail, chosen from the facts that are actually true.
  const details: string[] = [];
  if (f.firstTime !== null && f.firstTime - f.best > 0.05) {
    const d = (f.firstTime - f.best).toFixed(3);
    details.push(
      pick(s, 4, [
        `Shaved ${d}s off my first attempt.`,
        `${d}s quicker than where I started.`,
        `Went from ${f.firstTime.toFixed(3)}s to ${t}.`,
      ])
    );
  }
  if (f.rank !== null && f.racers > 1) {
    details.push(
      pick(s, 5, [
        `Currently #${f.rank} of ${f.racers}.`,
        `That's #${f.rank} out of ${f.racers} racers so far.`,
        `Sitting #${f.rank} on the board.`,
      ])
    );
  }
  if (!beat) details.push(pick(s, 6, [`${gapAbs}s off the Engineer.`, `The Engineer is still ${gapAbs}s ahead.`, `${gapAbs}s to find on the Engineer.`]));
  const detail = details.length ? pick(s, 8, details) : '';

  // 3. Sometimes a sign-off, sometimes nothing (identical endings are what make comments look templated).
  const left = f.maxTries - f.tries;
  const closers = [
    '',
    '',
    left > 0 ? `${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Out of tries for today.',
    f.community ? 'Nice track, builder.' : 'See you on tomorrow’s grid.',
    beat || f.medal === 'apex' ? 'Your move.' : 'Anyone got a better line through the last corner?',
  ];
  const closer = pick(s, 7, closers);

  return [headline, detail, closer].filter(Boolean).join(' ');
};
