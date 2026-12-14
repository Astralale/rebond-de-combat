// Tests du protocole réseau et de l'interpolation : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ARENA_SIZE, FIXED_DT } from '../public/js/core/config.js';
import { createMatch, stepMatch } from '../public/js/core/match.js';
import {
  ROOM_CODE, STEPS_PER_TICK, encodeState, newRoomCode, parseClientMessage,
} from '../public/js/core/protocol.js';
import { createSnapshotBuffer } from '../public/js/net/snapshots.js';

test('les codes de salle générés sont valides', () => {
  for (let i = 0; i < 200; i++) assert.match(newRoomCode(), ROOM_CODE);
});

test('un pas serveur = 1/20 s de simulation', () => {
  assert.equal(STEPS_PER_TICK * FIXED_DT * 20, 1);
});

test('messages client valides', () => {
  assert.deepEqual(parseClientMessage('{"t":"join","kind":"arc"}'), { t: 'join', kind: 'arc' });
  assert.deepEqual(parseClientMessage('{"t":"aim","x":10,"y":20}'), { t: 'aim', target: { x: 10, y: 20 } });
  assert.deepEqual(parseClientMessage('{"t":"aim","x":null}'), { t: 'aim', target: null });
  assert.deepEqual(parseClientMessage('{"t":"rematch"}'), { t: 'rematch' });
});

test('messages client invalides ou hostiles rejetés', () => {
  for (const raw of [
    'pas du json', '{}', '{"t":"join","kind":"bazooka"}', '{"t":"join","kind":"toString"}',
    '{"t":"aim","x":"1","y":2}', '{"t":"aim","x":1e999,"y":2}', '{"t":"admin"}', 'x'.repeat(500), 42,
  ]) assert.equal(parseClientMessage(raw), null, String(raw).slice(0, 30));
});

test('une visée hors de l\'arène est ramenée dedans', () => {
  assert.deepEqual(parseClientMessage('{"t":"aim","x":-50,"y":99999}').target, { x: 0, y: ARENA_SIZE });
});

test('l\'état encodé passe par JSON sans perte de structure', () => {
  const m = createMatch(['lame', 'arc'], 7);
  for (let i = 0; i < 300; i++) stepMatch(m, [null, null], FIXED_DT);
  const s = JSON.parse(JSON.stringify(encodeState(m)));
  assert.equal(s.balls.length, 2);
  assert.equal(s.balls[1].kind, 'arc');
  assert.ok(JSON.stringify(s).length < 2000, 'un état doit rester petit');
});

test('interpolation : position à mi-chemin entre deux états', () => {
  const buf = createSnapshotBuffer();
  const state = (time, x) => ({ time, winner: null, projectiles: [], balls: [{ x, y: 0, angle: 0 }, { x: 0, y: 0, angle: 0 }] });
  buf.reset(state(0, 0));
  buf.push(state(0.05, 10), [], 100.05);  // horloge locale = serveur + 100 s
  buf.push(state(0.10, 20), [{ type: 'hit', t: 0.1 }], 100.10);
  // affichage avec 0,1 s de retard : à l'heure locale 100.175, on montre t = 0.075
  const { view, events } = buf.sample(100.175);
  assert.ok(Math.abs(view.balls[0].x - 15) < 1e-6);
  assert.equal(events.length, 0, 'le coup à t = 0.1 n\'est pas encore affiché');
  assert.equal(buf.sample(100.2).events.length, 1);
});
