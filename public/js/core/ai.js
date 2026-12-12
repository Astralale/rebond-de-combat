// Contrôleur de l'IA. Il produit une entrée, exactement comme le ferait un joueur :
// la simulation ne fait pas la différence entre un humain, l'IA ou un joueur distant.

import { AI_MIN_FACTOR } from './config.js';

const JITTER = 40; // imprécision de visée, en unités monde

export function createAiController(rng = Math.random) {
  let offset = { x: 0, y: 0 };
  let timer = 0;
  return function aiInput(match, self, dt) {
    if ((timer -= dt) <= 0) {
      timer = 0.5;
      offset = { x: (rng() - 0.5) * 2 * JITTER, y: (rng() - 0.5) * 2 * JITTER };
    }
    const foe = match.balls[1 - self];
    return { target: { x: foe.x + offset.x, y: foe.y + offset.y }, minFactor: AI_MIN_FACTOR };
  };
}
