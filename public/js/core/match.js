// Simulation d'un combat. Module PUR : pas de DOM, pas de Math.random, pas d'horloge.
// Même état + mêmes entrées => même résultat. Le même code tourne dans le navigateur,
// sous Node (tests) et sur le serveur Cloudflare (jeu en ligne).
//
// stepMatch() renvoie une liste d'événements ({type:'hit'|'clash'|'bounce'|'shot'|'parry'|'ko', ...})
// que l'affichage et le son consomment, sans que la simulation les connaisse.
// Le comportement propre à chaque boule vit dans weapons.js (crochets init, onHit, onBounce...).

import {
  ARENA_SIZE, BALL_RADIUS, BASE_SPEED, CLASH_COOLDOWN, HIT_COOLDOWN, MAX_HP,
} from './config.js';
import { WEAPONS } from './weapons.js';
import { TAU, distToSegment, segmentsCross } from './math.js';
import { createRng } from './rng.js';
import { applyBounce } from './bounce.js';

const FIRST_SHOT_DELAY = 1;

function createBall(kind, x, y, spinDir, rng) {
  const w = WEAPONS[kind];
  const heading = rng() * TAU;
  const ball = {
    kind, x, y, r: BALL_RADIUS,
    vx: Math.cos(heading) * BASE_SPEED, vy: Math.sin(heading) * BASE_SPEED,
    baseSpeed: BASE_SPEED, speedFactor: 1, hp: MAX_HP,
    angle: rng() * TAU, spinDir,
    spin: w.spin, length: w.length, damage: w.damage,
    hits: 0, volleyTimer: FIRST_SHOT_DELAY,
    hitCooldown: 0, clashCooldown: 0,
  };
  w.init?.(ball);
  return ball;
}

/** @param kinds [string, string]  @param seed entier */
export function createMatch(kinds, seed) {
  const rng = createRng(seed);
  return {
    seed, time: 0, winner: null, projectiles: [],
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
  const ball = match.balls[i];
  const factor = applyBounce(ball, normal, inputs[i]);
  if (factor === null) return;
  WEAPONS[ball.kind].onBounce?.(ball, factor);
  events.push({ type: 'bounce', ball: i, factor });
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
  if (match.winner !== null) return;
  const attacker = match.balls[from], victim = match.balls[to];
  victim.hp = Math.max(0, Math.round((victim.hp - amount) * 10) / 10);
  attacker.hits++;
  WEAPONS[attacker.kind].onHit(attacker, victim);
  events.push({ type: 'hit', attacker: from, victim: to, damage: amount, x: at.x, y: at.y });
  if (victim.hp === 0) {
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
    a.hitCooldown = w.hitCooldown ?? HIT_COOLDOWN;
    const amount = w.strikeDamage ? w.strikeDamage(a) : a.damage;
    dealDamage(match, from, to, amount, { x: (v.x + blade.b.x) / 2, y: (v.y + blade.b.y) / 2 }, events);
    if (w.knockback) {
      const kx = v.x - a.x, ky = v.y - a.y, k = Math.hypot(kx, ky) || 1;
      v.speedFactor = 1; v.vx = (kx / k) * v.baseSpeed; v.vy = (ky / k) * v.baseSpeed;
    }
  }
}

function fireVolleys(match, dt, events) {
  match.balls.forEach((b, i) => {
    const shot = WEAPONS[b.kind].ranged;
    if (!shot || (b.volleyTimer -= dt) > 0) return;
    b.volleyTimer = shot.interval;
    const count = shot.count(b), bounces = shot.bounces(b);
    for (let k = 0; k < count; k++) {
      const a = b.angle + (k - (count - 1) / 2) * shot.spread;
      match.projectiles.push({
        owner: i, sprite: shot.sprite, bounces, damage: b.damage,
        x: b.x + Math.cos(a) * (b.r + 14), y: b.y + Math.sin(a) * (b.r + 14),
        vx: Math.cos(a) * shot.speed, vy: Math.sin(a) * shot.speed,
      });
    }
    events.push({ type: 'shot', ball: i });
  });
}

/** Un projectile qui sort de l'arène rebondit s'il lui reste des rebonds, sinon disparaît. */
function keepInArena(p) {
  let hit = false;
  if (p.x < 0 || p.x > ARENA_SIZE) { p.vx = -p.vx; p.x = Math.max(0, Math.min(ARENA_SIZE, p.x)); hit = true; }
  if (p.y < 0 || p.y > ARENA_SIZE) { p.vy = -p.vy; p.y = Math.max(0, Math.min(ARENA_SIZE, p.y)); hit = true; }
  if (!hit) return true;
  return p.bounces-- > 0;
}

function moveProjectiles(match, blades, dt, events) {
  match.projectiles = match.projectiles.filter((p) => {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (!keepInArena(p)) return false;
    const target = 1 - p.owner, v = match.balls[target], w = WEAPONS[v.kind];
    // Paré par une arme : le projectile repart en arrière s'il lui reste des rebonds, sinon il se brise.
    if (!w.ranged && blades[target].some((s) => distToSegment(p, s.a, s.b) < w.thickness + 1)) {
      events.push({ type: 'parry', x: p.x, y: p.y });
      if (p.bounces-- <= 0) return false;
      p.vx = -p.vx; p.vy = -p.vy;
      p.x += p.vx * dt * 2; p.y += p.vy * dt * 2;
      return true;
    }
    if (Math.hypot(p.x - v.x, p.y - v.y) < v.r) {
      dealDamage(match, p.owner, target, p.damage, p, events);
      return false;
    }
    return true;
  });
}

function runContinuousEffects(match, dt, events) {
  match.balls.forEach((b, i) => {
    const update = WEAPONS[b.kind].update;
    if (!update) return;
    update(b, dt, {
      foe: match.balls[1 - i],
      hurt: (amount, at) => dealDamage(match, i, 1 - i, amount, at, events),
    });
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
  moveProjectiles(match, blades, dt, events);
  runContinuousEffects(match, dt, events);
  return events;
}
