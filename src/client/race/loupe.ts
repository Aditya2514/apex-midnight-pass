// Where the AHEAD window goes while drawing. On a phone the hand lies *below*
// the fingertip, so the window avoids the fingertip and the band under it.
export type Corner = 'tl' | 'tr' | 'bl' | 'br';
export type Rect = { x: number; y: number; w: number };

export const loupeCorners = (cw: number, ch: number, W: number, dpr: number): Record<Corner, Rect> => {
  const m = 8 * dpr;
  return {
    tl: { x: m, y: m, w: W },
    tr: { x: cw - W - m, y: m, w: W },
    bl: { x: m, y: ch - W - 64 * dpr, w: W },
    br: { x: cw - W - m, y: ch - W - 64 * dpr, w: W },
  };
};

/**
 * How much of the window the finger and hand hide (0..1), sampled on an 8×8 grid.
 * - The finger pad is an ellipse centred a little *above* the touch point: a real
 *   finger covers more screen beyond the spot it registers (about 50 px up).
 * - The hand is a band running diagonally down-right from the fingertip, as for a
 *   right hand (most players): the area straight below-left of the finger stays free.
 */
export const loupeHidden = (c: Rect, pen: { x: number; y: number }, dpr: number): number => {
  const ax = 38 * dpr;
  const ay = 42 * dpr;
  const up = 12 * dpr;
  let hidden = 0;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const px = c.x + ((i + 0.5) / 8) * c.w;
      const py = c.y + ((j + 0.5) / 8) * c.w;
      const dx = px - pen.x;
      const dy = py - pen.y;
      const ex = dx / ax;
      const ey = (dy + up) / ay;
      const onPad = ex * ex + ey * ey < 1;
      // A right index finger runs diagonally down-right from the tip, then the palm.
      const inHand = dy > 0 && dx > -22 * dpr + dy * 0.55 && dx < 22 * dpr + dy * 1.1;
      if (onPad || inHand) hidden++;
    }
  }
  return hidden / 64;
};

/**
 * Covered: the finger is on or right at the edge of the window (it reaches about
 * 50 px above the touch point, so the margin is larger below the window than
 * elsewhere), or the hand hides a meaningful part of it.
 */
export const loupeCovered = (c: Rect, pen: { x: number; y: number }, dpr: number, tolerance = 0.12): boolean => {
  const side = 22 * dpr;
  const below = 52 * dpr;
  const above = 22 * dpr;
  const tipOn = pen.x > c.x - side && pen.x < c.x + c.w + side && pen.y > c.y - above && pen.y < c.y + c.w + below;
  return tipOn || loupeHidden(c, pen, dpr) > tolerance;
};

/** Where the window goes for each quarter of the screen the finger is in. */
export const LOUPE_FOR_QUARTER: Record<Corner, Corner> = { tl: 'bl', tr: 'tl', bl: 'tr', br: 'tl' };

/**
 * Pick the window's corner from the quarter of the screen the finger is in
 * (see LOUPE_FOR_QUARTER). To avoid flicker it only switches once the finger is
 * clearly inside a quarter, and it always leaves a corner the finger or hand
 * covers. If the preferred corner is covered, the next clear one is used; if
 * none is fully clear, the least hidden.
 */
export const chooseLoupeCorner = (
  pen: { x: number; y: number },
  cw: number,
  ch: number,
  W: number,
  dpr: number,
  current: Corner | ''
): Corner => {
  const cs = loupeCorners(cw, ch, W, dpr);
  const left = pen.x < cw / 2;
  const topHalf = pen.y < ch / 2;
  const quarter: Corner = topHalf ? (left ? 'tl' : 'tr') : left ? 'bl' : 'br';
  const preferred = LOUPE_FOR_QUARTER[quarter];
  /** The preferred corner is kept unless the finger is on it or the hand hides over a third of it. */
  const PREFERRED_TOLERANCE = 0.34;
  const prefBlocked = loupeCovered(cs[preferred], pen, dpr, PREFERRED_TOLERANCE);
  const margin = 24 * dpr;
  const clearlyInside = Math.abs(pen.x - cw / 2) > margin && Math.abs(pen.y - ch / 2) > margin;
  if (current && !loupeCovered(cs[current], pen, dpr)) {
    if (current === preferred || !clearlyInside || prefBlocked) return current;
    return preferred;
  }
  if (current === preferred && !prefBlocked) return current;
  if (!prefBlocked) return preferred;
  const awayTop: Corner = left ? 'tr' : 'tl';
  const otherTop: Corner = left ? 'tl' : 'tr';
  const order = ([preferred, awayTop, 'bl', otherTop, 'br'] as Corner[]).filter((k, i, a) => a.indexOf(k) === i);
  const clear = order.find((k) => !loupeCovered(cs[k], pen, dpr));
  if (clear) return clear;
  let best: Corner = preferred;
  let least = Infinity;
  for (const k of order) {
    const h = loupeHidden(cs[k], pen, dpr);
    if (h < least - 1e-9) {
      least = h;
      best = k;
    }
  }
  return best;
};
