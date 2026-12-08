// Shared comments: varied enough not to look templated, and always true.
// Run with: npx tsx --test src/shared/share.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareComment } from './share';
import type { ShareFacts } from './share';
import type { Medal } from './apex';

const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const players = (n: number): ShareFacts[] => {
  const r = rng(9);
  const medals: Medal[] = ['finish', 'bronze', 'silver', 'gold', 'apex'];
  return Array.from({ length: n }, (_, i) => {
    const medal = medals[Math.floor(r() * medals.length)] as Medal;
    const gap = medal === 'apex' && r() < 0.3 ? -r() * 0.2 : 0.05 + r() * 3;
    const best = 12 + gap;
    const tries = 1 + Math.floor(r() * 5);
    return {
      seed: `t2_user${i}|daily:2026-12-09`,
      best,
      medal,
      gap,
      tries,
      maxTries: 5,
      firstTime: tries > 1 && r() < 0.8 ? best + r() * 2 : null,
      rank: 1 + Math.floor(r() * 40),
      racers: 40,
      community: false,
    };
  });
};

test('300 players in one thread: comments are distinct and openings varied', () => {
  const ps = players(300);
  const texts = ps.map(shareComment);
  const distinct = new Set(texts).size;
  assert.ok(distinct >= 297, `only ${distinct}/300 distinct`);
  // Strip the numbers: how often does the same sentence shape repeat?
  const shapes = texts.map((t) => t.replace(/[0-9.−-]+s?/g, '#').replace(/#\d*/g, '#'));
  const counts = new Map<string, number>();
  for (const sh of shapes) counts.set(sh, (counts.get(sh) ?? 0) + 1);
  const top = Math.max(...counts.values());
  console.log(`distinct texts ${distinct}/300; distinct shapes ${counts.size}; most common shape used ${top} times (${((top / 300) * 100).toFixed(1)}%)`);
  assert.ok(counts.size >= 60, `only ${counts.size} sentence shapes`);
  assert.ok(top / 300 <= 0.06, 'no single shape covers more than 6% of comments');
  for (const t of texts.slice(0, 6)) console.log('  e.g. ' + t);
});

test('every comment is true to the facts', () => {
  for (const f of players(500)) {
    const t = shareComment(f);
    if (/Beat the Engineer|faster than the Engineer|Engineer missed/.test(t)) assert.ok(f.gap <= 0, t);
    if (f.gap > 0) assert.ok(!/under its line|−/.test(t), t);
    if (/Shaved|quicker than where I started|Went from/.test(t)) assert.ok(f.firstTime !== null && f.firstTime > f.best, t);
    const m = t.match(/#(\d+) (?:of|out of) (\d+)/);
    if (m) assert.equal(Number(m[1]), f.rank, t);
    if (f.medal === 'finish') assert.ok(!/\b(Gold|Silver|Bronze|Apex) medal|good for (Gold|Silver|Bronze)|^(Gold|Silver|Bronze)/.test(t), t);
    else if (f.gap > 0) assert.ok(t.includes({ apex: 'Apex', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' }[f.medal as 'gold']), `medal missing: ${t}`);
    const left = t.match(/(\d) tr(?:y|ies) left/);
    if (left) assert.equal(Number(left[1]), f.maxTries - f.tries, t);
    assert.ok(t.length <= 220, `too long: ${t.length}`);
    assert.ok(!/https?:|www\.|u\/|r\/|\*\*/.test(t), `no links, mentions or markdown: ${t}`);
  }
});

test('the same player improving gets a different comment; the same facts give the same comment', () => {
  const base = players(1)[0]!;
  const again = shareComment({ ...base });
  assert.equal(shareComment(base), again, 'deterministic');
  const better = shareComment({ ...base, best: base.best - 0.4, gap: base.gap - 0.4, tries: Math.min(5, base.tries + 1) });
  assert.notEqual(better, again);
});
