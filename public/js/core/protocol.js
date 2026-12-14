// Protocole réseau, partagé par le client (navigateur) et le serveur (Cloudflare).
// Messages JSON sur une WebSocket. Le serveur fait autorité : il fait tourner la
// simulation, les clients n'envoient que leur visée.
//
// Client -> serveur
//   { t: 'join',    kind }          choix de la boule, juste après la connexion
//   { t: 'aim',     x, y }          cible visée (x = null : pas de visée)
//   { t: 'rematch' }                demande de revanche
// Serveur -> client
//   { t: 'welcome', you }           index de ta boule (0 ou 1)
//   { t: 'waiting' }                en attente du second joueur
//   { t: 'start',   state }         nouveau combat, état initial
//   { t: 'state',   state, events } état courant + événements depuis le dernier envoi
//   { t: 'rematch-wanted' }         l'adversaire veut sa revanche
//   { t: 'left' }                   l'adversaire est parti
//   { t: 'full' }                   salle déjà pleine

import { ARENA_SIZE, FIXED_DT } from './config.js';
import { WEAPONS } from './weapons.js';

export const TICK_RATE = 20;                                   // envois d'état par seconde
export const STEPS_PER_TICK = Math.round(1 / TICK_RATE / FIXED_DT);
export const START_DELAY_MS = 1200;                            // pause avant le premier pas
export const MAX_MESSAGES_PER_SECOND = 60;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';     // sans O/0 ni I/1
export const ROOM_CODE = /^[A-Z2-9]{5}$/;

export function newRoomCode(rng = Math.random) {
  let code = '';
  for (let i = 0; i < 5; i++) code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  return code;
}

const round = (v) => Math.round(v * 100) / 100;

/** Copie sérialisable et arrondie : nombres arrondis, listes de points {x, y} comprises. */
function compact(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number') out[k] = round(v);
    else if (Array.isArray(v)) out[k] = v.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    else out[k] = v;
  }
  return out;
}

/** État compact et sérialisable d'un combat. */
export function encodeState(match) {
  return {
    time: round(match.time),
    winner: match.winner,
    balls: match.balls.map(compact),
    projectiles: match.projectiles.map(compact),
  };
}

/** Événements datés (champ t = temps de simulation) et arrondis. */
export function encodeEvents(events, time) {
  return events.map((e) => ({ ...e, t: round(time), ...('x' in e ? { x: round(e.x), y: round(e.y) } : {}) }));
}

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clampArena = (v) => Math.max(0, Math.min(ARENA_SIZE, v));

/** Valide un message reçu d'un client. Renvoie un message propre, ou null s'il est invalide. */
export function parseClientMessage(raw) {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  let msg;
  try { msg = JSON.parse(raw); } catch { return null; }
  switch (msg?.t) {
    case 'join':
      return Object.hasOwn(WEAPONS, msg.kind) ? { t: 'join', kind: msg.kind } : null;
    case 'aim':
      if (msg.x === null) return { t: 'aim', target: null };
      return finite(msg.x) && finite(msg.y) ? { t: 'aim', target: { x: clampArena(msg.x), y: clampArena(msg.y) } } : null;
    case 'rematch':
      return { t: 'rematch' };
    default:
      return null;
  }
}
