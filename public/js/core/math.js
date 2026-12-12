// Petites fonctions de géométrie 2D. Les vecteurs sont des objets {x, y}.

export const TAU = Math.PI * 2;

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const dot = (a, b) => a.x * b.x + a.y * b.y;

export function normalize(v) {
  const len = Math.hypot(v.x, v.y);
  return len < 1e-9 ? null : { x: v.x / len, y: v.y / len };
}

/** Reflet d'une direction d sur une surface de normale n : d - 2(d·n)n */
export function reflect(d, n) {
  const k = 2 * dot(d, n);
  return { x: d.x - k * n.x, y: d.y - k * n.y };
}

/** Distance d'un point p au segment [a, b]. */
export function distToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

/** Vrai si les segments [a1, b1] et [a2, b2] se croisent. */
export function segmentsCross(a1, b1, a2, b2) {
  return side(a1, b1, a2) !== side(a1, b1, b2) && side(a2, b2, a1) !== side(a2, b2, b1);
}
