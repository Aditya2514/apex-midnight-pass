// The AHEAD window must never sit under the fingertip or the hand below it.
// Run with: npx tsx --test src/shared/loupe.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseLoupeCorner, loupeCorners, loupeCovered } from '../client/race/loupe';
import type { Corner } from '../client/race/loupe';

// Canvas sizes in device pixels (CSS size × DPR) for common phones in the game layout.
const PHONES = [
  { name: 'iPhone SE', w: 320, h: 420, dpr: 2 },
  { name: 'iPhone 14', w: 390, h: 560, dpr: 3 },
  { name: 'Pixel 7', w: 412, h: 600, dpr: 2.6 },
  { name: 'small Android', w: 360, h: 470, dpr: 2 },
];

test('every fingertip position: never under the finger, never under the hand when a clear corner exists', () => {
  let positions = 0;
  let forced = 0;
  for (const ph of PHONES) {
    const cw = ph.w * ph.dpr;
    const ch = ph.h * ph.dpr;
    const W = Math.min(190, ph.w * 0.46) * ph.dpr;
    const cs = loupeCorners(cw, ch, W, ph.dpr);
    for (let x = 0; x <= cw; x += 6 * ph.dpr) {
      for (let y = 0; y <= ch; y += 6 * ph.dpr) {
        positions++;
        const pen = { x, y };
        const k = chooseLoupeCorner(pen, cw, ch, W, ph.dpr, '');
        const anyClear = (Object.keys(cs) as Corner[]).some((c) => !loupeCovered(cs[c], pen, ph.dpr));
        if (anyClear) assert.ok(!loupeCovered(cs[k], pen, ph.dpr), `${ph.name} finger at ${x / ph.dpr},${y / ph.dpr} -> ${k}`);
        else forced++;
        // Bottom-right only when nothing else is clear.
        if (k === 'br') assert.ok((['tl', 'tr', 'bl'] as Corner[]).every((c) => loupeCovered(cs[c], pen, ph.dpr)));
      }
    }
  }
  console.log(`${positions} fingertip positions on ${PHONES.length} phones; no clear corner at ${forced} (${((forced / positions) * 100).toFixed(1)}%)`);
  assert.ok(forced / positions < 0.03, 'almost everywhere has a clear corner');
});

test('drawing a real stroke: the window stays put unless the finger reaches it (no flicker)', () => {
  const ph = PHONES[1]!;
  const cw = ph.w * ph.dpr;
  const ch = ph.h * ph.dpr;
  const W = Math.min(190, ph.w * 0.46) * ph.dpr;
  // A stroke from the bottom-left start up the middle to the top-right finish.
  let k: Corner | '' = '';
  let moves = 0;
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const pen = { x: cw * (0.15 + 0.7 * t + 0.1 * Math.sin(t * 9)), y: ch * (0.9 - 0.8 * t) };
    const next = chooseLoupeCorner(pen, cw, ch, W, ph.dpr, k);
    if (k && next !== k) moves++;
    k = next;
    assert.ok(!loupeCovered(loupeCorners(cw, ch, W, ph.dpr)[k], pen, ph.dpr), `covered at step ${i}`);
  }
  console.log(`corner changes over a full stroke: ${moves}`);
  assert.ok(moves <= 4, `window moved ${moves} times`);
});
