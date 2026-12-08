// Shared drawing kit for car bodies. Top-down, world units (1 unit = 0.5 m).
// Cars point along +x (nose at +L/2); +y is the car's right-hand side.

export type Paint = { body: string; dark: string; accent: string };

/** The physics car's footprint the body must fit, and where its tyres are drawn (underneath the body). */
export type Geo = {
  /** Body length and width. */
  L: number;
  W: number;
  /** Wheel centres are at (±hx, ±hy). */
  hx: number;
  hy: number;
  /** Tyre length (along x) and width (along y). */
  tl: number;
  tw: number;
};

/** Draws one car body into ctx, centred on (0,0), nose towards +x. */
export type BodyDraw = (ctx: CanvasRenderingContext2D, g: Geo, p: Paint) => void;

export const rr = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.lineTo(x + w - q, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + q);
  ctx.lineTo(x + w, y + h - q);
  ctx.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
  ctx.lineTo(x + q, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - q);
  ctx.lineTo(x, y + q);
  ctx.quadraticCurveTo(x, y, x + q, y);
  ctx.closePath();
};

/** Cel shading across the car's width: hard-edged shadow bands, no gradients. */
export const sideShade = (ctx: CanvasRenderingContext2D, wid: number, base: string, dark: string) => {
  const g = ctx.createLinearGradient(0, -wid / 2, 0, wid / 2);
  g.addColorStop(0, dark);
  g.addColorStop(0.17, dark);
  g.addColorStop(0.17, base);
  g.addColorStop(0.83, base);
  g.addColorStop(0.83, dark);
  g.addColorStop(1, dark);
  return g;
};

/** A crisp specular stripe along the roof line (anime highlight). */
export const spine = (ctx: CanvasRenderingContext2D, x0: number, x1: number, w: number, a = 0.45) => {
  ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`;
  ctx.fillRect(x0, -w * 0.62, x1 - x0, w * 0.2);
};

export const INK = '#05060c';


/** Tinted cabin glass: a dark gradient from the windscreen (front, +x) back. */
export const glass = (ctx: CanvasRenderingContext2D, x0: number, x1: number) => {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, '#2b3a4d');
  g.addColorStop(0.45, '#0e141c');
  g.addColorStop(1, '#1a2533');
  return g;
};
