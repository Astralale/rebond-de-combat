// Une salle de combat = un Durable Object.
// Cloudflare garantit qu'il n'existe qu'une seule instance par code de salle :
// les deux joueurs parlent donc au même objet, qui fait tourner LA simulation
// (le même js/core/ que le navigateur) et diffuse l'état 20 fois par seconde.

import { DurableObject } from 'cloudflare:workers';
import { FIXED_DT } from '../public/js/core/config.js';
import { createMatch, stepMatch } from '../public/js/core/match.js';
import {
  MAX_MESSAGES_PER_SECOND, START_DELAY_MS, STEPS_PER_TICK, TICK_RATE,
  encodeEvents, encodeState, parseClientMessage,
} from '../public/js/core/protocol.js';

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.players = [null, null];  // { socket, kind, target, wantsRematch, budget }
    this.match = null;
    this.timer = null;
  }

  async fetch() {
    const [client, socket] = Object.values(new WebSocketPair());
    socket.accept();

    const slot = this.players.indexOf(null);
    if (slot === -1) {
      socket.send(JSON.stringify({ t: 'full' }));
      socket.close(1008, 'Salle pleine');
      return new Response(null, { status: 101, webSocket: client });
    }

    const player = { socket, kind: null, target: null, wantsRematch: false, budget: { count: 0, since: Date.now() } };
    this.players[slot] = player;
    socket.addEventListener('message', (e) => this.onMessage(player, slot, e.data));
    socket.addEventListener('close', () => this.onLeave(player, slot));
    socket.addEventListener('error', () => this.onLeave(player, slot));
    this.send(player, { t: 'welcome', you: slot });
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---------- messages ----------

  onMessage(player, slot, raw) {
    if (!this.withinBudget(player)) return;
    const msg = parseClientMessage(raw);
    if (!msg) return;

    if (msg.t === 'join' && !player.kind) {
      player.kind = msg.kind;
      if (this.ready()) this.startMatch();
      else this.send(player, { t: 'waiting' });
    } else if (msg.t === 'aim') {
      player.target = msg.target;
    } else if (msg.t === 'rematch' && this.match && this.match.winner !== null) {
      player.wantsRematch = true;
      const other = this.players[1 - slot];
      if (other?.wantsRematch) this.startMatch();
      else if (other) this.send(other, { t: 'rematch-wanted' });
    }
  }

  onLeave(player, slot) {
    if (this.players[slot] !== player) return;  // déjà traité
    this.players[slot] = null;
    this.stopLoop();
    this.match = null;
    for (const p of this.players) {
      if (!p) continue;
      p.kind = null;       // le joueur restant repasse par 'join' s'il veut rejouer
      p.wantsRematch = false;
      this.send(p, { t: 'left' });
    }
  }

  /** Limite simple : au plus MAX_MESSAGES_PER_SECOND messages par joueur. */
  withinBudget(player) {
    const now = Date.now(), b = player.budget;
    if (now - b.since >= 1000) { b.since = now; b.count = 0; }
    return ++b.count <= MAX_MESSAGES_PER_SECOND;
  }

  // ---------- combat ----------

  ready() { return this.players.every((p) => p?.kind); }

  startMatch() {
    this.stopLoop();
    for (const p of this.players) { p.wantsRematch = false; p.target = null; }
    this.match = createMatch(this.players.map((p) => p.kind), newSeed());
    this.broadcast({ t: 'start', state: encodeState(this.match) });
    this.timer = setTimeout(() => {
      this.timer = setInterval(() => this.tick(), 1000 / TICK_RATE);
    }, START_DELAY_MS);
  }

  tick() {
    if (!this.match) return;
    const events = [];
    for (let i = 0; i < STEPS_PER_TICK && this.match.winner === null; i++) {
      const inputs = this.players.map((p) => (p?.target ? { target: p.target } : null));
      events.push(...encodeEvents(stepMatch(this.match, inputs, FIXED_DT), this.match.time));
    }
    this.broadcast({ t: 'state', state: encodeState(this.match), events });
    if (this.match.winner !== null) this.stopLoop();
  }

  stopLoop() {
    clearTimeout(this.timer);
    clearInterval(this.timer);
    this.timer = null;
  }

  // ---------- envoi ----------

  send(player, msg) {
    try { player.socket.send(JSON.stringify(msg)); } catch { /* socket déjà fermée */ }
  }

  broadcast(msg) {
    const data = JSON.stringify(msg);
    for (const p of this.players) {
      try { p?.socket.send(data); } catch { /* idem */ }
    }
  }
}
