// Dessin d'une frame. Lit l'état du combat, ne le modifie jamais.

import { ARENA_SIZE } from '../core/config.js';
import { WEAPONS } from '../core/weapons.js';
import { TAU } from '../core/math.js';
import { bladesOf } from '../core/match.js';
import { nextWallImpact, planBounce } from '../core/bounce.js';
import { arrowSprite, blit, shardSprite, weaponSprite } from './sprites.js';

const INK = '#1b1426', FLOOR = '#f1ebdd', GRID = '#e2d9c6', RING = '#d8cdb5';
const VINE = '#2f7d32', LEAF = '#7ed957';
const PROJECTILES = { fleche: { sprite: arrowSprite, x0: -24 }, eclat: { sprite: shardSprite, x0: -10 } };
const TRAIL_LENGTH = 14;
const FONT = '"Lilita One", sans-serif';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const trails = [[], []];

  function arena() {
    ctx.fillStyle = FLOOR;
    ctx.fillRect(-20, -20, ARENA_SIZE + 40, ARENA_SIZE + 40);
    ctx.strokeStyle = GRID; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 40; i < ARENA_SIZE; i += 40) {
      ctx.moveTo(i, 0); ctx.lineTo(i, ARENA_SIZE);
      ctx.moveTo(0, i); ctx.lineTo(ARENA_SIZE, i);
    }
    ctx.stroke();
    ctx.strokeStyle = RING; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ARENA_SIZE / 2, ARENA_SIZE / 2, 55, 0, TAU); ctx.stroke();
  }

  function outlinedText(text, x, y, size, fill, outline) {
    ctx.font = `${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = outline; ctx.strokeText(text, x, y);
    ctx.fillStyle = fill; ctx.fillText(text, x, y);
  }

  /** Aperçu du prochain rebond : trajet actuel, rebond naturel, rebond choisi et % de vitesse. */
  function bouncePreview(ball, input) {
    const impact = nextWallImpact(ball);
    if (!impact) return;
    const { point: p, normal: n } = impact;
    const plan = planBounce({ x: ball.vx, y: ball.vy }, p, n, input);
    const color = `hsl(${Math.round(plan.factor * 120 - 20)},85%,45%)`;
    const reach = 60 + 110 * plan.factor;

    ctx.lineWidth = 2; ctx.setLineDash([3, 7]); ctx.strokeStyle = `${INK}55`;
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y); ctx.lineTo(p.x, p.y);
    ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + plan.natural.x * 130, p.y + plan.natural.y * 130);
    ctx.stroke(); ctx.setLineDash([]);

    ctx.strokeStyle = color; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + plan.dir.x * reach, p.y + plan.dir.y * reach); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, TAU); ctx.fill();

    const lx = Math.min(ARENA_SIZE - 30, Math.max(30, p.x + n.x * 34));
    const ly = Math.min(ARENA_SIZE - 20, Math.max(20, p.y + n.y * 34));
    outlinedText(`${Math.round(plan.factor * 100)}%`, lx, ly, 18, color, FLOOR);
  }

  function projectiles(match) {
    for (const p of match.projectiles) {
      const look = PROJECTILES[p.sprite];
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx));
      blit(ctx, look.sprite(WEAPONS[match.balls[p.owner].kind].color), look.x0);
      ctx.restore();
    }
  }

  /** Traînée de ronces du lierre : tige, épines et feuilles en carrés de pixels. */
  function vines(b) {
    if (!b.vines?.length) return;
    ctx.strokeStyle = VINE; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath();
    b.vines.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    b.vines.forEach((p, k) => {
      if (k % 3) return;
      ctx.fillStyle = k % 2 ? LEAF : INK;
      const o = k % 6 ? 4 : -4;
      ctx.fillRect(Math.round(p.x + o) - 2, Math.round(p.y - o) - 2, 4, 4);
    });
  }

  /** Charge du ressort : un carré par point de charge, en arc au-dessus de la boule. */
  function chargePips(b, color) {
    for (let k = 0; k < (b.charge ?? 0); k++) {
      const a = -Math.PI / 2 + (k - (b.charge - 1) / 2) * 0.35;
      const x = b.x + Math.cos(a) * (b.r + 11), y = b.y + Math.sin(a) * (b.r + 11);
      ctx.fillStyle = INK; ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = color; ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  function ball(b, i, flash, isPlayer) {
    const { color } = WEAPONS[b.kind];
    const trail = trails[i];
    trail.forEach(([x, y], k) => {
      const t = k / trail.length;
      ctx.globalAlpha = t * 0.18; ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, b.r * (0.5 + t * 0.5), 0, TAU); ctx.fill();
    });
    ctx.globalAlpha = 1;

    for (const blade of bladesOf(b)) {
      const x0 = b.kind === 'arc' ? b.r - 3 : b.r * 0.8;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(blade.angle);
      blit(ctx, weaponSprite(b.kind, b.r + b.length - x0, color), x0);
      ctx.restore();
    }

    ctx.fillStyle = flash > 0 ? '#fff' : color;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.arc(b.x - 8, b.y - 9, 7, 0, TAU); ctx.fill();
    ctx.font = `22px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = INK; ctx.fillText(Math.ceil(b.hp), b.x, b.y + 1);
    chargePips(b, color);
    if (isPlayer) {
      ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 6, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  function effects(fx) {
    for (const p of fx.particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2); ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
    }
    for (const t of fx.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      outlinedText(t.text, t.x, t.y, 24, t.color, INK);
    }
    ctx.globalAlpha = 1;
  }

  function crosshair({ x, y }) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, TAU);
    ctx.moveTo(x - 16, y); ctx.lineTo(x + 16, y);
    ctx.moveTo(x, y - 16); ctx.lineTo(x, y + 16);
    ctx.stroke();
  }

  return {
    resetTrails() { trails.forEach((t) => (t.length = 0)); },

    /**
     * @param view {match, fx, player: index de la boule locale ou null, input: entrée locale}
     */
    draw({ match, fx, player, input }) {
      match.balls.forEach((b, i) => {
        trails[i].push([b.x, b.y]);
        if (trails[i].length > TRAIL_LENGTH) trails[i].shift();
      });

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (fx.shake > 0) ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
      arena();
      const me = player === null ? null : match.balls[player];
      if (me && me.hp > 0 && match.winner === null) bouncePreview(me, input);
      match.balls.forEach((b) => { if (b.hp > 0) vines(b); });
      projectiles(match);
      match.balls.forEach((b, i) => { if (b.hp > 0) ball(b, i, fx.flash[i], i === player); });
      effects(fx);
      if (player !== null && input?.target) crosshair(input.target);
      ctx.restore();
    },
  };
}
