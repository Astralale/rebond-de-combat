// Simulation d'un combat. Module PUR : pas de DOM, pas de Math.random, pas d'horloge.
// Même état + mêmes entrées => même résultat. C'est ce qui permettra le jeu en ligne
// (le serveur ou l'hôte peut faire tourner exactement ce code) et les tests sous Node.
//
// stepMatch() renvoie une liste d'événements ({type:'hit'|'clash'|'bounce'|'shot'|'ko', ...})
// que l'affichage et le son consomment, sans que la simulation les connaisse.

import {
  ARENA_SIZE, ARROW_SPEED, BALL_RADIUS, BASE_SPEED, CLASH_COOLDOWN, HIT_COOLDOWN,
  MAX_HP, VOLLEY_INTERVAL, VOLLEY_SPREAD,
} from './config.js';
import { WEAPONS } from './weapons.js';
import { TAU, distToSegment, segmentsCross } from './math.js';
import { createRng } from './rng.js';
import { applyBounce } from './bounce.js';

function createBall(kind, x, y, spinDir, rng) {
  const w = WEAPONS[kind];
  const heading = rng() * TAU;
  return {
    kind, x, y, r: BALL_RADIUS,
    vx: Math.cos(heading) * BASE_SPEED, vy: Math.sin(heading) * BASE_SPEED,
    speedFactor: 1, hp: MAX_HP,
    angle: rng() * TAU, spinDir,
    spin: w.spin, length: w.length, damage: w.damage,
    hits: 0, arrows: 1, volleyTimer: 1,
    hitCooldown: 0, clashCooldown: 0,
  };
}

/** @param kinds [string, string]  @param seed entier */
export function createMatch(kinds, seed) {
  const rng = createRng(seed);
  return {
    seed, time: 0, winner: null, arrows: [],
    balls: [
      createBall(kinds[0], ARENA_SIZE * 0.25, ARENA_SIZE * 0.75, 1, rng),
      createBall(kinds[1], ARENA_SIZE * 0.75, ARENA_SIZE * 0.25, -1, rng),
    ],
  };
}

/** Segments des lames d'une boule : [{angle, a:{x,y}, b:{x,y}}]. */
export function bladesOf(ball) {
  const n = WEAPONS[ball.kind].blades, out = [];
  for (let i = 0; i < n; i++) {
    const angle = ball.angle + (i * TAU) / n, c = Math.cos(angle), s = Math.sin(angle);
    out.push({
      angle,
      a: { x: ball.x + c * ball.r * 0.8, y: ball.y + s * ball.r * 0.8 },
      b: { x: ball.x + c * (ball.r + ball.length), y: ball.y + s * (ball.r + ball.length) },
    });
  }
  return out;
}

// ---------- étapes ----------

function bounceOff(match, i, normal, inputs, events) {
  const factor = applyBounce(match.balls[i], normal, inputs[i]);
  if (factor !== null) events.push({ type: 'bounce', ball: i, factor });
}

function moveAndHitWalls(match, inputs, events) {
  match.balls.forEach((b, i) => {
    const lo = b.r, hi = ARENA_SIZE - b.r;
    if (b.x < lo) { b.x = lo; bounceOff(match, i, { x: 1, y: 0 }, inputs, events); }
    if (b.x > hi) { b.x = hi; bounceOff(match, i, { x: -1, y: 0 }, inputs, events); }
    if (b.y < lo) { b.y = lo; bounceOff(match, i, { x: 0, y: 1 }, inputs, events); }
    if (b.y > hi) { b.y = hi; bounceOff(match, i, { x: 0, y: -1 }, inputs, events); }
  });
}

function collideBalls(match, inputs, events) {
  const [p, q] = match.balls;
  const dx = q.x - p.x, dy = q.y - p.y, dist = Math.hypot(dx, dy) || 1, min = p.r + q.r;
  if (dist >= min) return;
  const nx = dx / dist, ny = dy / dist, push = (min - dist) / 2;
  p.x -= nx * push; p.y -= ny * push; q.x += nx * push; q.y += ny * push;
  bounceOff(match, 0, { x: -nx, y: -ny }, inputs, events);
  bounceOff(match, 1, { x: nx, y: ny }, inputs, events);
}

function dealDamage(match, from, to, amount, at, events) {
  const attacker = match.balls[from], victim = match.balls[to];
  victim.hp = Math.max(0, victim.hp - amount);
  attacker.hits++;
  WEAPONS[attacker.kind].onHit(attacker);
  events.push({ type: 'hit', attacker: from, victim: to, damage: amount, x: at.x, y: at.y });
  if (victim.hp === 0 && match.winner === null) {
    match.winner = from;
    events.push({ type: 'ko', ball: to, x: victim.x, y: victim.y });
  }
}

function resolveClashes(match, blades, events) {
  const [p, q] = match.balls;
  if (p.clashCooldown > 0 || q.clashCooldown > 0) return;
  for (const s of blades[0]) for (const t of blades[1]) {
    if (!segmentsCross(s.a, s.b, t.a, t.b)) continue;
    p.spinDir *= -1; q.spinDir *= -1;
    p.clashCooldown = q.clashCooldown = CLASH_COOLDOWN;
    events.push({ type: 'clash', x: (s.b.x + t.b.x) / 2, y: (s.b.y + t.b.y) / 2 });
    return;
  }
}

function resolveMeleeHits(match, blades, events) {
  for (const [from, to] of [[0, 1], [1, 0]]) {
    const a = match.balls[from], v = match.balls[to], w = WEAPONS[a.kind];
    if (w.ranged || a.hitCooldown > 0) continue;
    const blade = blades[from].find((s) => distToSegment(v, s.a, s.b) < v.r + w.thickness);
    if (!blade) continue;
    a.hitCooldown = HIT_COOLDOWN;
    dealDamage(match, from, to, a.damage, { x: (v.x + blade.b.x) / 2, y: (v.y + blade.b.y) / 2 }, events);
    if (w.knockback) {
      const kx = v.x - a.x, ky = v.y - a.y, k = Math.hypot(kx, ky) || 1;
      v.speedFactor = 1; v.vx = (kx / k) * BASE_SPEED; v.vy = (ky / k) * BASE_SPEED;
    }
  }
}

function fireVolleys(match, dt, events) {
  match.balls.forEach((b, i) => {
    if (!WEAPONS[b.kind].ranged || (b.volleyTimer -= dt) > 0) return;
    b.volleyTimer = VOLLEY_INTERVAL;
    for (let k = 0; k < b.arrows; k++) {
      const a = b.angle + (k - (b.arrows - 1) / 2) * VOLLEY_SPREAD;
      match.arrows.push({
        owner: i,
        x: b.x + Math.cos(a) * (b.r + 14), y: b.y + Math.sin(a) * (b.r + 14),
        vx: Math.cos(a) * ARROW_SPEED, vy: Math.sin(a) * ARROW_SPEED,
      });
    }
    events.push({ type: 'shot', ball: i });
  });
}

function moveArrows(match, blades, dt, events) {
  match.arrows = match.arrows.filter((ar) => {
    ar.x += ar.vx * dt; ar.y += ar.vy * dt;
    if (ar.x < 0 || ar.y < 0 || ar.x > ARENA_SIZE || ar.y > ARENA_SIZE) return false;
    const target = 1 - ar.owner, v = match.balls[target], w = WEAPONS[v.kind];
    if (!w.ranged && blades[target].some((s) => distToSegment(ar, s.a, s.b) < w.thickness + 4)) {
      events.push({ type: 'parry', x: ar.x, y: ar.y });
      return false;
    }
    if (Math.hypot(ar.x - v.x, ar.y - v.y) < v.r) {
      dealDamage(match, ar.owner, target, match.balls[ar.owner].damage, ar, events);
      return false;
    }
    return true;
  });
}

/**
 * Avance le combat de dt secondes.
 * @param inputs [input0, input1] : {target:{x,y}, minFactor?} | null pour chaque boule
 * @returns événements produits pendant ce pas
 */
export function stepMatch(match, inputs, dt) {
  const events = [];
  if (match.winner !== null) return events;
  match.time += dt;

  for (const b of match.balls) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.angle += b.spin * b.spinDir * dt;
    b.hitCooldown -= dt; b.clashCooldown -= dt;
  }
  moveAndHitWalls(match, inputs, events);
  collideBalls(match, inputs, events);
  fireVolleys(match, dt, events);

  const blades = match.balls.map(bladesOf);
  resolveClashes(match, blades, events);
  resolveMeleeHits(match, blades, events);
  moveArrows(match, blades, dt, events);
  return events;
}
