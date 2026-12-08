// Small fallbacks for older in-app browsers. The Reddit iOS app uses the phone's
// own WebKit, and CanvasRenderingContext2D.roundRect only arrived in Safari 16.
type Radii = number | DOMPointInit | (number | DOMPointInit)[];

const firstRadius = (r: Radii | undefined): number => {
  const v = Array.isArray(r) ? r[0] : r;
  if (typeof v === 'number') return v;
  return typeof v?.x === 'number' ? v.x : 0;
};

if (typeof CanvasRenderingContext2D !== 'undefined' && !('roundRect' in CanvasRenderingContext2D.prototype)) {
  (CanvasRenderingContext2D.prototype as unknown as { roundRect: unknown }).roundRect = function (
    this: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radii?: Radii
  ) {
    const r = Math.max(0, Math.min(firstRadius(radii), Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.arcTo(x + w, y, x + w, y + r, r);
    this.lineTo(x + w, y + h - r);
    this.arcTo(x + w, y + h, x + w - r, y + h, r);
    this.lineTo(x + r, y + h);
    this.arcTo(x, y + h, x, y + h - r, r);
    this.lineTo(x, y + r);
    this.arcTo(x, y, x + r, y, r);
    this.closePath();
  };
}

export {};
