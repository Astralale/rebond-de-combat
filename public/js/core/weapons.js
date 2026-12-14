// Catalogue des boules. Ajouter une boule = ajouter une entrée ici + un sprite (view/sprites.js).
//
// Chaque arme décrit sa forme et sa MONTÉE EN PUISSANCE. Quatre familles :
//   1. gain fixe à chaque coup           (lame, lance, dagues, marteau, ressort, fouet)
//   2. boule de neige par projectile     (arc, cristal)
//   3. gain multiplicatif à chaque coup  (fronde)
//   4. gain continu avec le temps        (lierre)
//
// Champs :
//   spin, length, thickness, damage, blades   forme et dégâts de départ de l'arme qui tourne
//   hitCooldown?          délai entre deux touches (défaut : config.HIT_COOLDOWN)
//   knockback?            projette l'adversaire à chaque coup
//   ranged?               { interval, speed, spread, sprite, count(b), bounces(b) } : tire au lieu de frapper
//                         (un projectile rebondit sur les murs et les parades tant qu'il a des rebonds)
//   init?(b)              état propre à la boule (compteurs...)
//   onHit(b, victim)      après chaque coup porté (arme, projectile ou ronces)
//   onBounce?(b, factor)  après chaque rebond de la boule (factor = vitesse gardée)
//   strikeDamage?(b)      dégâts d'un coup d'arme (défaut : b.damage)
//   update?(b, dt, ctx)   effet continu ; ctx = { foe, hurt(amount, at) }
//   stat(b)               texte affiché sous la barre de vie

import { BASE_SPEED } from './config.js';
import { distToSegment } from './math.js';

const r1 = (v) => Math.round(v * 10) / 10;
const fr = (v) => r1(v).toLocaleString('fr-FR');

export const WEAPONS = {
  // ---------- 1. gain fixe à chaque coup ----------
  lame: {
    name: 'Lame', color: '#ff4d5e',
    desc: 'Une épée qui tourne autour de la boule. +1 dégât à chaque coup porté.',
    spin: 3.4, length: 64, thickness: 5, damage: 2.5, blades: 1,
    onHit: (b) => { b.damage += 1; },
    stat: (b) => `Dégâts ${fr(b.damage)}`,
  },
  lance: {
    name: 'Lance', color: '#2f9bff',
    desc: 'Très longue portée. À chaque coup : +5 de portée et +0,5 dégât (la lame gagne +1).',
    spin: 2.5, length: 64, thickness: 4, damage: 3, blades: 1,
    onHit: (b) => { b.length = Math.min(130, b.length + 5); b.damage = r1(b.damage + 0.5); },
    stat: (b) => `Portée ${Math.round(b.length)} · Dégâts ${fr(b.damage)}`,
  },
  dagues: {
    name: 'Dagues', color: '#f5b51c',
    desc: 'Deux lames courtes qui frappent vite. Elles tournent plus vite à chaque coup.',
    spin: 5.2, length: 40, thickness: 3, damage: 2.7, blades: 2, hitCooldown: 0.22,
    onHit: (b) => { b.spin = Math.min(18, b.spin + 0.8); },
    stat: (b) => `Rotation ${fr(b.spin)}`,
  },
  marteau: {
    name: 'Marteau', color: '#a46bff',
    desc: 'Lent et lourd : projette l’adversaire. +1 dégât à chaque coup.',
    spin: 1.9, length: 61, thickness: 10, damage: 2.5, blades: 1, knockback: true, hitCooldown: 0.8,
    onHit: (b) => { b.damage += 1; b.spin += 0.05; },
    stat: (b) => `Dégâts ${fr(b.damage)}`,
  },
  ressort: {
    name: 'Ressort', color: '#ff7ab6',
    desc: 'Chaque rebond gardé au-dessus de 80 % de vitesse charge +1 dégât pour le prochain coup.',
    spin: 3, length: 42, thickness: 6, damage: 4.5, blades: 1,
    init: (b) => { b.charge = 0; },
    onBounce: (b, factor) => { if (factor >= 0.8) b.charge = Math.min(8, b.charge + 1); },
    strikeDamage: (b) => b.damage + b.charge,
    onHit: (b) => { b.charge = 0; },
    stat: (b) => `Charge +${b.charge}`,
  },
  fouet: {
    name: 'Fouet', color: '#c26a2e',
    desc: 'Très long et fin. +0,5 dégât par coup, et l’adversaire perd 10 % de vitesse jusqu’à son prochain rebond.',
    spin: 2.8, length: 92, thickness: 3, damage: 3, blades: 1,
    onHit: (b, victim) => {
      b.damage = r1(b.damage + 0.5);
      victim.speedFactor = Math.round(victim.speedFactor * 90) / 100;
      victim.vx *= 0.9; victim.vy *= 0.9;
    },
    stat: (b) => `Dégâts ${fr(b.damage)}`,
  },

  // ---------- 2. boule de neige : chaque projectile qui touche renforce les suivants ----------
  arc: {
    name: 'Arc', color: '#22c08a',
    desc: 'Tire des salves de flèches. Chaque flèche qui touche ajoute une flèche aux salves suivantes.',
    spin: 2.1, length: 26, thickness: 4, damage: 3.5, blades: 1,
    ranged: { interval: 0.8, speed: 560, spread: 0.14, sprite: 'fleche', count: (b) => b.arrows, bounces: () => 0 },
    init: (b) => { b.arrows = 1; },
    onHit: (b) => { b.arrows = Math.min(12, b.arrows + 1); },
    stat: (b) => `Flèches ${b.arrows}`,
  },
  cristal: {
    name: 'Cristal', color: '#39d5e6',
    desc: 'Lance des éclats qui rebondissent sur les murs. Un éclat paré rebondit s’il lui reste des rebonds ; chaque éclat qui touche ajoute +0,25 rebond.',
    spin: 2.4, length: 24, thickness: 4, damage: 3, blades: 1,
    ranged: { interval: 0.7, speed: 380, spread: 0, sprite: 'eclat', count: () => 1, bounces: (b) => Math.floor(b.bounces) },
    init: (b) => { b.bounces = 1; },
    onHit: (b) => { b.bounces = Math.min(12, b.bounces + 0.25); },
    stat: (b) => `Rebonds ${Math.floor(b.bounces)}`,
  },

  // ---------- 3. multiplicatif ----------
  fronde: {
    name: 'Fronde', color: '#7d8da1',
    desc: 'Chaque coup multiplie sa vitesse par 1,06 (jusqu’à ×2). Elle frappe d’autant plus fort qu’elle va vite.',
    spin: 3, length: 50, thickness: 7, damage: 5.5, blades: 1,
    onHit: (b) => {
      const k = Math.min(BASE_SPEED * 2, b.baseSpeed * 1.1) / b.baseSpeed;
      b.baseSpeed *= k; b.vx *= k; b.vy *= k;
    },
    strikeDamage: (b) => r1(b.damage * Math.hypot(b.vx, b.vy) / BASE_SPEED),
    stat: (b) => `Vitesse ×${(b.baseSpeed / BASE_SPEED).toFixed(2).replace('.', ',')}`,
  },

  // ---------- 4. continu ----------
  lierre: {
    name: 'Lierre', color: '#5cb85c',
    desc: 'Laisse une traînée de ronces qui blesse au contact. La traînée s’allonge tout au long du combat.',
    spin: 2.5, length: 34, thickness: 5, damage: 2, blades: 1,
    init: (b) => { b.vines = []; b.vineLength = 4; b.vineTimer = 0; b.thornCooldown = 0; },
    onHit: () => {},
    update(b, dt, { foe, hurt }) {
      b.vineLength = Math.min(90, b.vineLength + dt * 0.7);
      if ((b.vineTimer -= dt) <= 0) {
        b.vineTimer = 0.08;
        b.vines.push({ x: b.x, y: b.y });
      }
      while (b.vines.length > Math.floor(b.vineLength)) b.vines.shift();
      if ((b.thornCooldown -= dt) > 0) return;
      // Les derniers points, collés à la boule, ne piquent pas.
      for (let i = 0; i < b.vines.length - 4; i++) {
        const p = b.vines[i], q = b.vines[i + 1];
        if (distToSegment(foe, p, q) < foe.r + 5) {
          b.thornCooldown = 0.45;
          hurt(1.2, p);
          return;
        }
      }
    },
    stat: (b) => `Ronces ${Math.floor(b.vineLength)}`,
  },
};

export const WEAPON_KINDS = Object.keys(WEAPONS);
