// Point d'entrée : relie une « session » (locale ou en ligne) à l'affichage, au son et à l'UI.
//
// Une session expose toujours la même interface :
//   update(dt) -> événements    view() -> état à afficher    input() -> visée locale
//   player (index de la boule locale, ou null)    labels    canFreeze    dispose()
// main.js ne sait donc pas si le combat tourne ici ou sur le serveur.

import { newRoomCode } from './core/protocol.js';
import { createLocalSession } from './session/local.js';
import { createOnlineSession } from './session/online.js';
import { createRenderer } from './view/renderer.js';
import { createEffects } from './view/effects.js';
import { createAudio } from './view/audio.js';
import { createPointer } from './view/pointer.js';
import { createUI } from './view/ui.js';

const MAX_FRAME = 0.1;   // au-delà (onglet en arrière-plan), on ne rattrape pas
const KO_DELAY = 1;      // secondes d'animation avant l'écran de fin
const DEMO_KINDS = ['lame', 'marteau'];

const canvas = document.getElementById('cv');
const renderer = createRenderer(canvas);
const fx = createEffects();
const audio = createAudio();
const pointer = createPointer(canvas);

// mode : 'menu' (démo en fond) | 'waiting' | 'play' | 'over'
const game = { mode: 'menu', session: createLocalSession({ kinds: DEMO_KINDS }), online: false, koTimer: 0 };

function setSession(session, online) {
  game.session.dispose();
  game.session = session;
  game.online = online;
}

function beginMatch() {
  game.mode = 'play';
  game.koTimer = KO_DELAY;
  fx.reset();
  renderer.resetTrails();
  ui.hideOverlays();
  ui.setupHud(game.session.view(), game.session.labels);
}

function backToMenu(message) {
  setSession(createLocalSession({ kinds: DEMO_KINDS }), false);
  game.mode = 'menu';
  ui.showMenu(message);
}

function goOnline(settings, room, created) {
  audio.unlock();
  game.mode = 'waiting';
  ui.showWaiting(room, created ? 'Donne ce code à ton adversaire. Le combat démarre dès qu’il arrive.' : 'Connexion à la salle…', true);
  setSession(createOnlineSession({
    room, kind: settings.mine, pointer,
    on: {
      waiting: () => ui.showWaiting(room, 'En attente d’un adversaire… Donne-lui ce code.', true),
      start: beginMatch,
      rematchWanted: () => ui.rematchPending(true),
      left: () => { game.mode = 'waiting'; ui.showWaiting(room, 'Ton adversaire est parti. En attente d’un nouveau joueur…', true); },
      full: () => backToMenu('Cette salle est déjà pleine.'),
      error: (msg) => { if (game.online) backToMenu(msg); },
    },
  }), true);
}

function playAi(settings) {
  audio.unlock();
  game.lastSettings = settings;
  setSession(createLocalSession({ kinds: [settings.mine, settings.theirs], pointer, smartAi: settings.smartAi }), false);
  beginMatch();
}

function rematch() {
  if (!game.online) return playAi(game.lastSettings);
  game.session.rematch();
  ui.rematchPending(false);
}

const ui = createUI({
  playAi,
  rematch,
  createRoom: (settings) => goOnline(settings, newRoomCode(), true),
  joinRoom: (settings, code) => goOnline(settings, code, false),
  leave: () => backToMenu(),
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  const { session } = game;

  const frozen = session.canFreeze && fx.hitstop > 0;
  const events = frozen ? [] : session.update(dt);
  const view = session.view();
  if (view) fx.consume(events, view);
  if (game.mode === 'play') audio.play(events, session.player);
  fx.update(dt);

  // La démo du menu recommence quand un combat se termine.
  if (game.mode === 'menu' && view.winner !== null) game.session = createLocalSession({ kinds: DEMO_KINDS });

  if (game.mode === 'play' && view) {
    ui.updateHud(view);
    if (view.winner !== null && (game.koTimer -= dt) <= 0) {
      game.mode = 'over';
      ui.showEnd(view, session.player);
    }
  }

  if (view) {
    const playing = game.mode === 'play' && session.player !== null;
    renderer.draw({ match: view, fx, player: playing ? session.player : null, input: playing ? session.input() : null });
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
