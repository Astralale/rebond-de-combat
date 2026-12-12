// Session locale : la simulation tourne dans le navigateur (contre l'IA, ou démo du menu).

import { FIXED_DT } from '../core/config.js';
import { createMatch, stepMatch } from '../core/match.js';
import { createAiController } from '../core/ai.js';

const newSeed = () => (Math.random() * 2 ** 32) >>> 0;

/**
 * @param kinds    [boule du joueur, boule adverse]
 * @param pointer  source de visée du joueur, ou null (démo)
 * @param smartAi  l'adversaire vise-t-il ses rebonds ?
 */
export function createLocalSession({ kinds, pointer = null, smartAi = false }) {
  const match = createMatch(kinds, newSeed());
  const ai = smartAi ? createAiController() : null;
  let accumulator = 0;

  return {
    player: pointer ? 0 : null,
    labels: ['Toi', 'IA'],
    canFreeze: true,   // le gel d'impact peut arrêter la simulation locale

    /** Avance la simulation par pas fixes ; renvoie les événements produits. */
    update(dt) {
      const events = [];
      accumulator += dt;
      while (accumulator >= FIXED_DT) {
        accumulator -= FIXED_DT;
        const inputs = [pointer?.input() ?? null, ai ? ai(match, 1, FIXED_DT) : null];
        events.push(...stepMatch(match, inputs, FIXED_DT));
      }
      return events;
    },

    view: () => match,
    input: () => pointer?.input() ?? null,
    dispose() {},
  };
}
