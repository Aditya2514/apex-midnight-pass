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
 * - The hand is a cone below the fingertip that leans to the right, as for a right
 *   hand (most players): narrow on the left, widening fast to the bottom-right.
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
      const inHand = dy > 0 && dx > -(22 * dpr + dy * 0.3) && dx < 22 * dpr + dy * 0.9;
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
export const loupeCovered = (c: Rect, pen: { x: number; y: number }, dpr: number): boolean => {
  const side = 22 * dpr;
  const below = 52 * dpr;
  const above = 22 * dpr;
  const tipOn = pen.x > c.x - side && pen.x < c.x + c.w + side && pen.y > c.y - above && pen.y < c.y + c.w + below;
  return tipOn || loupeHidden(c, pen, dpr) > 0.12;
};

/**
 * Keep the current corner while it is clear (no flicker); otherwise take the
 * first clear one of: top corner away from the finger, the other top corner,
 * bottom-left (clear of a right hand), bottom-right. If none is fully clear,
 * take the one the finger and hand hide least.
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
  if (current && !loupeCovered(cs[current], pen, dpr)) return current;
  const away: Corner = pen.x > cw / 2 ? 'tl' : 'tr';
  const order: Corner[] = [away, away === 'tl' ? 'tr' : 'tl', 'bl', 'br'];
  const clear = order.find((k) => !loupeCovered(cs[k], pen, dpr));
  if (clear) return clear;
  let best: Corner = away;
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
