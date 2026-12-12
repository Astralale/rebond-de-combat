// Session en ligne : le serveur fait tourner la simulation.
// Ce navigateur envoie sa visée et affiche les états reçus, interpolés.
// Même interface que la session locale, pour que main.js ne voie pas la différence.

import { createSnapshotBuffer } from '../net/snapshots.js';

const AIM_INTERVAL = 1 / 30;   // au plus 30 envois de visée par seconde
const AIM_EPSILON = 0.5;       // ignore les mouvements de moins d'une demi-unité

const now = () => performance.now() / 1000;

/**
 * @param room    code de salle
 * @param kind    boule choisie
 * @param pointer source de visée
 * @param on      { waiting(), start(), rematchWanted(), left(), full(), error(message) }
 */
export function createOnlineSession({ room, kind, pointer, on }) {
  const buffer = createSnapshotBuffer();
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${scheme}://${location.host}/ws/${room}`);
  let you = null;
  let view = null;
  let lastAim = null;
  let aimClock = 0;
  let closedByUs = false;

  const send = (msg) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg)); };

  const handlers = {
    welcome(msg) { you = msg.you; send({ t: 'join', kind }); },
    waiting() { on.waiting(); },
    start(msg) { buffer.reset(msg.state); view = msg.state; lastAim = null; on.start(); },
    state(msg) { buffer.push(msg.state, msg.events, now()); },
    'rematch-wanted'() { on.rematchWanted(); },
    left() { view = null; on.left(); send({ t: 'join', kind }); },
    full() { on.full(); },
  };

  socket.addEventListener('message', (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    handlers[msg.t]?.(msg);
  });
  socket.addEventListener('close', () => { if (!closedByUs) on.error('Connexion au serveur perdue.'); });
  socket.addEventListener('error', () => on.error('Impossible de joindre le serveur de jeu.'));

  function sendAim(dt) {
    if ((aimClock -= dt) > 0) return;
    const target = pointer.input()?.target ?? null;
    const same = target && lastAim
      ? Math.abs(target.x - lastAim.x) < AIM_EPSILON && Math.abs(target.y - lastAim.y) < AIM_EPSILON
      : target === lastAim;
    if (same) return;
    aimClock = AIM_INTERVAL;
    lastAim = target;
    send(target ? { t: 'aim', x: Math.round(target.x * 10) / 10, y: Math.round(target.y * 10) / 10 } : { t: 'aim', x: null });
  }

  return {
    get player() { return you; },
    get labels() { return you === 1 ? ['Adversaire', 'Toi'] : ['Toi', 'Adversaire']; },
    canFreeze: false,   // on ne peut pas mettre le serveur en pause

    update(dt) {
      sendAim(dt);
      const sample = buffer.sample(now());
      if (sample.view) view = sample.view;
      return sample.events;
    },

    view: () => view,
    input: () => pointer.input(),
    rematch() { send({ t: 'rematch' }); },
    dispose() { closedByUs = true; socket.close(); },
  };
}
