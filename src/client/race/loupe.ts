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
 * How much of the window the finger and hand hide (0..1). The fingertip is a disc;
 * the hand is a cone below it that widens with distance (a finger is narrow, the
 * palm and wrist further down are wide). Sampled on an 8×8 grid.
 */
export const loupeHidden = (c: Rect, pen: { x: number; y: number }, dpr: number): number => {
  const tip = 34 * dpr;
  let hidden = 0;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const px = c.x + ((i + 0.5) / 8) * c.w;
      const py = c.y + ((j + 0.5) / 8) * c.w;
      const dx = px - pen.x;
      const dy = py - pen.y;
      const onTip = dx * dx + dy * dy < tip * tip;
      const inHand = dy > -6 * dpr && Math.abs(dx) < 26 * dpr + dy * 0.55;
      if (onTip || inHand) hidden++;
    }
  }
  return hidden / 64;
};

/** Covered: the fingertip is on it, or the hand hides a meaningful part of it. */
export const loupeCovered = (c: Rect, pen: { x: number; y: number }, dpr: number): boolean => {
  const pad = 16 * dpr;
  const tipOn = pen.x > c.x - pad && pen.x < c.x + c.w + pad && pen.y > c.y - pad && pen.y < c.y + c.w + pad;
  return tipOn || loupeHidden(c, pen, dpr) > 0.2;
};

/**
 * Keep the current corner while it is clear (no flicker); otherwise take the
 * first clear one of: top corner away from the finger, the other top corner,
 * bottom-left (clear of a right hand), bottom-right.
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
  return order.find((k) => !loupeCovered(cs[k], pen, dpr)) ?? away;
};
