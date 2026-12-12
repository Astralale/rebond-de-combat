// Menus, barres de vie, attente et écran de fin (tout le HTML autour du canvas).

import { WEAPONS, WEAPON_KINDS } from '../core/weapons.js';
import { ROOM_CODE } from '../core/protocol.js';

const $ = (id) => document.getElementById(id);

/**
 * @param actions { playAi(settings), createRoom(settings), joinRoom(settings, code), leave(), rematch() }
 */
export function createUI(actions) {
  const settings = { mine: 'lame', theirs: 'marteau', smartAi: false, mode: 'ai' };

  const el = {
    menu: $('menu'), wait: $('wait'), end: $('end'),
    mine: $('mine'), theirs: $('theirs'), level: $('lvl'), mode: $('mode'), desc: $('mdesc'),
    paneAi: $('pane-ai'), paneOnline: $('pane-online'), netMessage: $('netmsg'), code: $('code'),
    waitTitle: $('wt'), waitText: $('wd'),
    endTitle: $('et'), endText: $('ed2'), again: $('again'),
    sides: [
      { dot: $('pd'), name: $('pn'), bar: $('ph'), stat: $('ps') },
      { dot: $('ed'), name: $('en'), bar: $('eh'), stat: $('es') },
    ],
  };
  const overlays = [el.menu, el.wait, el.end];
  const show = (overlay) => overlays.forEach((o) => { o.hidden = o !== overlay; });

  const pickButton = (group, value, pressed, content) =>
    `<button type="button" class="pk" data-group="${group}" data-value="${value}" aria-pressed="${pressed}">${content}</button>`;

  function renderMenu() {
    for (const group of ['mine', 'theirs']) {
      el[group].innerHTML = WEAPON_KINDS.map((k) =>
        pickButton(group, k, settings[group] === k, `<b style="background:${WEAPONS[k].color}"></b>${WEAPONS[k].name}`)).join('');
    }
    el.level.innerHTML = [['Non', false], ['Oui', true]]
      .map(([label, v]) => pickButton('smartAi', v, settings.smartAi === v, label)).join('');
    el.mode.innerHTML = [['Contre l’IA', 'ai'], ['En ligne', 'online']]
      .map(([label, v]) => pickButton('mode', v, settings.mode === v, label)).join('');
    el.desc.textContent = WEAPONS[settings.mine].desc;
    el.paneAi.hidden = settings.mode !== 'ai';
    el.paneOnline.hidden = settings.mode !== 'online';
  }

  el.menu.addEventListener('click', (e) => {
    const btn = e.target.closest('.pk');
    if (!btn) return;
    const { group, value } = btn.dataset;
    settings[group] = group === 'smartAi' ? value === 'true' : value;
    renderMenu();
  });
  $('go').addEventListener('click', () => actions.playAi(settings));
  $('create').addEventListener('click', () => actions.createRoom(settings));
  $('join').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = el.code.value.trim().toUpperCase();
    if (!ROOM_CODE.test(code)) { el.netMessage.textContent = 'Le code fait 5 caractères (lettres et chiffres).'; return; }
    actions.joinRoom(settings, code);
  });
  $('cancel').addEventListener('click', actions.leave);
  $('back').addEventListener('click', actions.leave);
  el.again.addEventListener('click', actions.rematch);
  renderMenu();

  return {
    showMenu(message = '') { el.netMessage.textContent = message; show(el.menu); },
    hideOverlays() { show(null); },

    showWaiting(title, text, bigCode = false) {
      el.waitTitle.textContent = title;
      el.waitTitle.className = bigCode ? 'big-code' : '';
      el.waitText.textContent = text;
      show(el.wait);
    },

    setupHud(view, labels) {
      view.balls.forEach((b, i) => {
        const { color, name } = WEAPONS[b.kind], side = el.sides[i];
        side.dot.style.background = side.bar.style.background = color;
        side.name.textContent = i === 0 ? `${labels[0]} · ${name}` : `${name} · ${labels[1]}`;
      });
    },

    updateHud(view) {
      view.balls.forEach((b, i) => {
        const side = el.sides[i];
        side.bar.style.width = `${b.hp}%`;
        side.stat.textContent = `${WEAPONS[b.kind].stat(b)} · Vitesse ${Math.round(b.speedFactor * 100)}%`;
      });
    },

    showEnd(view, player) {
      const me = view.balls[player], foe = view.balls[1 - player];
      const won = view.winner === player;
      el.endTitle.textContent = won ? 'Victoire !' : 'Défaite…';
      el.endText.textContent = won
        ? `Ta boule ${WEAPONS[me.kind].name} l'emporte avec ${Math.ceil(me.hp)} PV restants.`
        : `${WEAPONS[foe.kind].name} gagne avec ${Math.ceil(foe.hp)} PV. Vise moins large pour garder ta vitesse.`;
      el.again.textContent = 'Revanche';
      el.again.disabled = false;
      show(el.end);
    },

    /** Revanche en ligne : demandée par nous, ou par l'adversaire. */
    rematchPending(byOpponent) {
      el.again.textContent = byOpponent ? 'Accepter la revanche' : 'En attente…';
      el.again.disabled = !byOpponent;
    },
  };
}
