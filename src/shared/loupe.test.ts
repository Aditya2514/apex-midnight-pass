// The AHEAD window must never sit under the fingertip or the hand below it.
// Run with: npx tsx --test src/shared/loupe.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOUPE_FOR_QUARTER, chooseLoupeCorner, loupeCorners, loupeCovered, loupeHidden } from '../client/race/loupe';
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
        if (anyClear) assert.ok(!loupeCovered(cs[k], pen, ph.dpr, 0.34), `${ph.name} finger at ${x / ph.dpr},${y / ph.dpr} -> ${k}`);
        else {
          forced++;
          // Nothing fully clear: it must be the least hidden corner.
          const least = Math.min(...(Object.keys(cs) as Corner[]).map((c) => loupeHidden(cs[c], pen, ph.dpr)));
          assert.ok(loupeHidden(cs[k], pen, ph.dpr) <= least + 1e-9, `${ph.name} ${x},${y}: not the least hidden`);
        }
        // Bottom-right is never preferred by the table, so only as a last resort.
        if (k === 'br' && anyClear) assert.ok((['tl', 'tr', 'bl'] as Corner[]).every((c) => loupeCovered(cs[c], pen, ph.dpr)));
      }
    }
  }
  console.log(`${positions} fingertip positions on ${PHONES.length} phones; no clear corner at ${forced} (${((forced / positions) * 100).toFixed(1)}%)`);
  assert.ok(forced / positions < 0.06, 'almost everywhere has a clear corner');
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
    const cs = loupeCorners(cw, ch, W, ph.dpr);
    const anyClear = (Object.keys(cs) as Corner[]).some((c) => !loupeCovered(cs[c], pen, ph.dpr));
    if (anyClear) assert.ok(!loupeCovered(cs[k], pen, ph.dpr, 0.34), `covered at step ${i}`);
    else assert.ok(loupeHidden(cs[k], pen, ph.dpr) <= 0.34, `step ${i}: ${Math.round(loupeHidden(cs[k], pen, ph.dpr) * 100)}% hidden`);
  }
  console.log(`corner changes over a full stroke: ${moves}`);
  assert.ok(moves <= 4, `window moved ${moves} times`);
});

test('the reported case: drawing right along the road just under the window moves it away first', () => {
  const ph = PHONES[1]!; // iPhone-size layout, like the screenshot
  const cw = ph.w * ph.dpr;
  const ch = ph.h * ph.dpr;
  const W = Math.min(190, ph.w * 0.46) * ph.dpr;
  const cs = loupeCorners(cw, ch, W, ph.dpr);
  const tr = cs.tr;
  // The glowing end sits just left of and below the top-right window; the road then runs right, under it.
  let k: Corner = 'tr';
  for (const gapCss of [6, 20, 34, 48]) {
    k = 'tr';
    for (let xCss = (tr.x / ph.dpr) - 30; xCss <= ph.w - 10; xCss += 4) {
      const pen = { x: xCss * ph.dpr, y: tr.y + tr.w + gapCss * ph.dpr };
      k = chooseLoupeCorner(pen, cw, ch, W, ph.dpr, k);
      const pad = loupeHidden(cs[k], pen, ph.dpr);
      // Once the finger is actually under the window, the window must have moved.
      if (xCss >= tr.x / ph.dpr + 4) assert.notEqual(k, 'tr', `finger ${gapCss}px under the window at x=${xCss.toFixed(0)} but window stayed top-right`);
      assert.ok(pad <= 0.34, `window ${k} is ${Math.round(pad * 100)}% hidden at x=${xCss.toFixed(0)}`);
    }
  }
});

test('the four-quarter rule: TL finger -> BL window, TR -> TL, BL -> TR, BR -> TL', () => {
  assert.deepEqual(LOUPE_FOR_QUARTER, { tl: 'bl', tr: 'tl', bl: 'tr', br: 'tl' });
  for (const ph of PHONES) {
    const cw = ph.w * ph.dpr;
    const ch = ph.h * ph.dpr;
    const W = Math.min(190, ph.w * 0.46) * ph.dpr;
    const counts: Record<string, [number, number]> = { tl: [0, 0], tr: [0, 0], bl: [0, 0], br: [0, 0] };
    for (let x = 30; x < ph.w - 10; x += 8) {
      for (let y = 15; y < ph.h - 10; y += 8) {
        if (Math.abs(x - ph.w / 2) < 30 || Math.abs(y - ph.h / 2) < 30) continue; // clearly inside a quarter
        const q = (y < ph.h / 2 ? 't' : 'b') + (x < ph.w / 2 ? 'l' : 'r');
        const k = chooseLoupeCorner({ x: x * ph.dpr, y: y * ph.dpr }, cw, ch, W, ph.dpr, '');
        const c = counts[q]!;
        c[1]++;
        if (k === LOUPE_FOR_QUARTER[q as Corner]) c[0]++;
      }
    }
    const pct = (q: string) => Math.round((counts[q]![0] / counts[q]![1]) * 100);
    console.log(`${ph.name.padEnd(14)} finger TL→BL ${pct('tl')}%  TR→TL ${pct('tr')}%  BL→TR ${pct('bl')}%  BR→TL ${pct('br')}%`);
    for (const q of ['tr', 'bl', 'br']) assert.ok(pct(q) >= 95, `${ph.name} ${q}: ${pct(q)}%`);
    assert.ok(pct('tl') >= 70, `${ph.name} tl: ${pct('tl')}%`);
  }
});
