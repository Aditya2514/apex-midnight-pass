// Every cosmetic body, by garage id. 'stock' is not here: it is the day's own car.
import type { BodyDraw, Paint } from './kit';
import * as a from './a';
import * as b from './b';
import * as c from './c';

export const BODIES: Record<string, BodyDraw> = { ...a.BODIES, ...b.BODIES, ...c.BODIES };
export const PAINTS: Record<string, Paint> = { ...a.PAINTS, ...b.PAINTS, ...c.PAINTS };
