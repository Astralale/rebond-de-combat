// Effets visuels purement décoratifs (particules, chiffres, tremblement, gel d'impact).
// Ils réagissent aux événements de la simulation et n'influencent jamais le combat.

import { TAU } from '../core/math.js';
import { WEAPONS } from '../core/weapons.js';

const SPARK = '#fff6c8';

export function createEffects() {
  const fx = { particles: [], texts: [], shake: 0, hitstop: 0, flash: [0, 0] };

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random());
      fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.3, color, size: 2 + Math.random() * 3 });
    }
  }

  const handlers = {
    hit(e, match) {
      const color = WEAPONS[match.balls[e.attacker].kind].color;
      fx.flash[e.victim] = 0.15;
      fx.texts.push({ x: e.x, y: e.y, text: `-${e.damage.toLocaleString('fr-FR')}`, life: 0.9, color });
      burst(e.x, e.y, color, 10 + e.damage * 2, 260);
      fx.hitstop = Math.min(0.12, 0.04 + e.damage * 0.008);
      fx.shake = Math.min(14, 4 + e.damage);
    },
    clash(e) { burst(e.x, e.y, SPARK, 8, 320); fx.hitstop = 0.03; },
    parry(e) { burst(e.x, e.y, SPARK, 5, 200); },
    ko(e, match) { burst(e.x, e.y, WEAPONS[match.balls[e.ball].kind].color, 50, 420); },
  };

  fx.reset = () => { fx.particles = []; fx.texts = []; fx.shake = fx.hitstop = 0; fx.flash = [0, 0]; };
  fx.consume = (events, match) => events.forEach((e) => handlers[e.type]?.(e, match));
  fx.update = (dt) => {
    for (const p of fx.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
    for (const t of fx.texts) { t.y -= 40 * dt; t.life -= dt; }
    fx.particles = fx.particles.filter((p) => p.life > 0);
    fx.texts = fx.texts.filter((t) => t.life > 0);
    fx.shake = Math.max(0, fx.shake - 40 * dt);
    fx.hitstop = Math.max(0, fx.hitstop - dt);
    fx.flash = fx.flash.map((f) => f - dt);
  };
  return fx;
}
