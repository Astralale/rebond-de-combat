// Tampon d'interpolation.
// Le serveur envoie l'état 20 fois par seconde : afficher chaque état tel quel donnerait
// un mouvement saccadé. On affiche donc le passé, avec un léger retard (DELAY), en
// interpolant entre les deux états reçus qui encadrent cet instant.
// Les événements (coups, parades...) sont rejoués au moment où l'affichage les atteint.

const DELAY = 0.1;         // secondes de retard d'affichage (2 envois du serveur)
const MAX_SNAPSHOTS = 30;

const lerp = (a, b, k) => a + (b - a) * k;

export function createSnapshotBuffer() {
  let snapshots = [];
  let pending = [];
  let offset = null;       // horloge locale - horloge du serveur, en secondes

  function interpolate(a, b, t) {
    const k = b.time > a.time ? Math.min(1, Math.max(0, (t - a.time) / (b.time - a.time))) : 0;
    return {
      time: t,
      winner: a.winner,
      balls: a.balls.map((ba, i) => {
        const bb = b.balls[i];
        return { ...ba, x: lerp(ba.x, bb.x, k), y: lerp(ba.y, bb.y, k), angle: lerp(ba.angle, bb.angle, k) };
      }),
      // Les projectiles vont en ligne droite : on prolonge leur trajectoire depuis l'état a.
      projectiles: a.projectiles.map((p) => ({ ...p, x: p.x + p.vx * (t - a.time), y: p.y + p.vy * (t - a.time) })),
    };
  }

  return {
    reset(initialState) {
      snapshots = initialState ? [initialState] : [];
      pending = [];
      offset = null;
    },

    /** @param now horloge locale en secondes */
    push(state, events, now) {
      // La plus petite différence observée correspond au paquet le plus rapide :
      // c'est la meilleure estimation du décalage d'horloge. On la laisse remonter
      // très lentement pour suivre une éventuelle dérive.
      const estimate = now - state.time;
      offset = offset === null ? estimate : Math.min(estimate, offset + 0.001);
      snapshots.push(state);
      if (snapshots.length > MAX_SNAPSHOTS) snapshots.shift();
      pending.push(...events);
    },

    /** Renvoie { view, events } à afficher à l'instant local now. */
    sample(now) {
      if (!snapshots.length) return { view: null, events: [] };
      const t = offset === null ? snapshots[0].time : now - offset - DELAY;

      let i = snapshots.length - 1;
      while (i > 0 && snapshots[i].time > t) i--;
      const a = snapshots[i], b = snapshots[Math.min(i + 1, snapshots.length - 1)];

      const due = pending.filter((e) => e.t <= t);
      pending = pending.filter((e) => e.t > t);
      return { view: interpolate(a, b, Math.max(t, a.time)), events: due };
    },
  };
}
