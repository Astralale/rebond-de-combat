// Tests de la simulation (aucun navigateur nécessaire) : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FIXED_DT, BASE_SPEED } from '../public/js/core/config.js';
import { planBounce, applyBounce, speedFactor } from '../public/js/core/bounce.js';
import { createMatch, stepMatch } from '../public/js/core/match.js';
import { WEAPONS, WEAPON_KINDS } from '../public/js/core/weapons.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('sans visée, le rebond est un reflet parfait à 100 %', () => {
  // boule qui descend en diagonale et touche le sol (normale vers le haut)
  const plan = planBounce({ x: 1, y: 1 }, { x: 100, y: 400 }, { x: 0, y: -1 }, null);
  close(plan.natural.x, Math.SQRT1_2);
  close(plan.natural.y, -Math.SQRT1_2);
  assert.equal(plan.factor, 1);
});

test('viser exactement le rebond naturel ne coûte rien', () => {
  const plan = planBounce({ x: 1, y: 1 }, { x: 100, y: 400 }, { x: 0, y: -1 }, { target: { x: 200, y: 300 } });
  close(plan.factor, 1, 1e-6);
});

test('plus on dévie, plus on ralentit', () => {
  assert.equal(speedFactor(0), 1);
  assert.ok(speedFactor(Math.PI / 4) > speedFactor(Math.PI / 2));
  close(speedFactor(Math.PI), 0.25);
});

test('on ne peut pas viser dans le mur', () => {
  const plan = planBounce({ x: 0, y: 1 }, { x: 100, y: 400 }, { x: 0, y: -1 }, { target: { x: 100, y: 500 } });
  assert.ok(plan.dir.y < 0, 'la boule doit repartir vers le haut');
});

test("minFactor : l'IA refuse un rebond trop coûteux", () => {
  const plan = planBounce({ x: 1, y: 1 }, { x: 100, y: 400 }, { x: 0, y: -1 }, { target: { x: 0, y: 300 }, minFactor: 0.99 });
  assert.equal(plan.factor, 1);
});

test('applyBounce règle la vitesse sur la trajectoire choisie', () => {
  const ball = { x: 100, y: 400, vx: BASE_SPEED, vy: BASE_SPEED, speedFactor: 1 };
  const f = applyBounce(ball, { x: 0, y: -1 }, { target: { x: 0, y: 300 } });
  close(Math.hypot(ball.vx, ball.vy), BASE_SPEED * f, 1e-6);
  assert.equal(ball.speedFactor, f);
  assert.equal(applyBounce(ball, { x: 0, y: -1 }, null), null, 'déjà en train de repartir');
});

function play(kinds, seed, maxSeconds = 600) {
  const match = createMatch(kinds, seed);
  const steps = maxSeconds / FIXED_DT;
  for (let i = 0; i < steps && match.winner === null; i++) stepMatch(match, [null, null], FIXED_DT);
  return match;
}

test('chaque duel finit par un vainqueur', () => {
  for (const a of WEAPON_KINDS) for (const b of WEAPON_KINDS) {
    const m = play([a, b], 42);
    assert.notEqual(m.winner, null, `${a} contre ${b} ne finit pas`);
  }
});

test('déterminisme : même graine, même combat', () => {
  const a = play(['lame', 'arc'], 1234), b = play(['lame', 'arc'], 1234);
  assert.equal(a.winner, b.winner);
  assert.equal(a.time, b.time);
  assert.deepEqual(a.balls.map((x) => x.hp), b.balls.map((x) => x.hp));
});

test('la lance gagne portée et dégâts, mais moins de dégâts que la lame', () => {
  const lame = { damage: WEAPONS.lame.damage, length: WEAPONS.lame.length, hits: 0 };
  const lance = { damage: WEAPONS.lance.damage, length: WEAPONS.lance.length, hits: 0 };
  for (let i = 0; i < 10; i++) { WEAPONS.lame.onHit(lame); WEAPONS.lance.onHit(lance); }
  assert.equal(lame.damage - WEAPONS.lame.damage, 10);
  assert.equal(lance.damage - WEAPONS.lance.damage, 5);
  assert.ok(lance.length > WEAPONS.lance.length);
});
