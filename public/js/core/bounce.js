// La mécanique centrale : le joueur choisit la direction du rebond,
// et paie l'écart avec le rebond naturel en vitesse.

import { ARENA_SIZE, BASE_SPEED, MIN_LEAVE_DOT, SLOW_CURVE, SLOW_MAX } from './config.js';
import { clamp, dot, normalize, reflect } from './math.js';

/** Facteur de vitesse selon l'angle (radians) entre rebond naturel et rebond choisi. */
export const speedFactor = (angle) => 1 - SLOW_MAX * (angle / Math.PI) ** SLOW_CURVE;

/** Direction vers la cible, corrigée pour s'éloigner de la surface. */
function aimAwayFrom(point, target, normal) {
  const dir = normalize({ x: target.x - point.x, y: target.y - point.y });
  if (!dir) return null;
  const d = dot(dir, normal);
  if (d >= MIN_LEAVE_DOT) return dir;
  return normalize({ x: dir.x + (MIN_LEAVE_DOT - d) * normal.x, y: dir.y + (MIN_LEAVE_DOT - d) * normal.y });
}

/**
 * Calcule un rebond sans rien modifier.
 * @param velocity {x,y} vitesse actuelle
 * @param point    {x,y} point d'impact (centre de la boule)
 * @param normal   {x,y} normale unitaire de la surface, orientée vers la boule
 * @param input    {target:{x,y}, minFactor?} | null
 * @returns {natural, dir, factor}
 */
export function planBounce(velocity, point, normal, input) {
  const natural = reflect(normalize(velocity) ?? normal, normal);
  const keep = { natural, dir: natural, factor: 1 };
  if (!input?.target) return keep;

  const dir = aimAwayFrom(point, input.target, normal);
  if (!dir) return keep;

  const factor = speedFactor(Math.acos(clamp(dot(dir, natural), -1, 1)));
  if (factor < (input.minFactor ?? 0)) return keep;
  return { natural, dir, factor };
}

/** Applique le rebond à la boule. Renvoie le facteur, ou null si la boule s'éloignait déjà. */
export function applyBounce(ball, normal, input) {
  if (ball.vx * normal.x + ball.vy * normal.y >= 0) return null;
  const { dir, factor } = planBounce({ x: ball.vx, y: ball.vy }, ball, normal, input);
  ball.speedFactor = factor;
  const speed = (ball.baseSpeed ?? BASE_SPEED) * factor;
  ball.vx = dir.x * speed;
  ball.vy = dir.y * speed;
  return factor;
}

/** Prochain mur touché en ligne droite : {point, normal} ou null. Sert à l'aperçu. */
export function nextWallImpact(ball) {
  const lo = ball.r, hi = ARENA_SIZE - ball.r;
  const options = [];
  if (ball.vx < 0) options.push([(lo - ball.x) / ball.vx, { x: 1, y: 0 }]);
  if (ball.vx > 0) options.push([(hi - ball.x) / ball.vx, { x: -1, y: 0 }]);
  if (ball.vy < 0) options.push([(lo - ball.y) / ball.vy, { x: 0, y: 1 }]);
  if (ball.vy > 0) options.push([(hi - ball.y) / ball.vy, { x: 0, y: -1 }]);
  if (!options.length) return null;
  const [t, normal] = options.reduce((a, b) => (b[0] < a[0] ? b : a));
  return { point: { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t }, normal };
}
