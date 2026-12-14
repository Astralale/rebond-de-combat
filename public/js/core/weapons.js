// Catalogue des boules. Ajouter une boule = ajouter une entrée ici + un sprite.
// onHit(ball) est appelé à chaque coup porté : c'est la montée en puissance.

export const WEAPONS = {
  lame: {
    name: 'Lame', color: '#ff4d5e',
    desc: 'Une épée qui tourne autour de la boule. +1 dégât à chaque coup porté.',
    spin: 3.4, length: 64, thickness: 5, damage: 3, blades: 1,
    onHit: (b) => { b.damage += 1; },
    stat: (b) => `Dégâts ${b.damage}`,
  },
  lance: {
    name: 'Lance', color: '#2f9bff',
    desc: 'Très longue portée. À chaque coup : +5 de portée et +0,5 dégât (la lame gagne +1).',
    spin: 2.5, length: 72, thickness: 4, damage: 4, blades: 1,
    // Gagne en portée ET en dégâts, mais ses dégâts montent deux fois moins vite que la lame.
    onHit: (b) => {
      b.length = Math.min(130, b.length + 5);
      b.damage = Math.round((b.damage + 0.5) * 10) / 10;
    },
    stat: (b) => `Portée ${Math.round(b.length)} · Dégâts ${b.damage.toLocaleString('fr-FR')}`,
  },
  dagues: {
    name: 'Dagues', color: '#f5b51c',
    desc: 'Deux lames courtes et rapides. Elles tournent plus vite à chaque coup.',
    spin: 5.2, length: 40, thickness: 4, damage: 2, blades: 2,
    onHit: (b) => { b.spin = Math.min(18, b.spin + 0.8); },
    stat: (b) => `Rotation ${b.spin.toFixed(1)}`,
  },
  marteau: {
    name: 'Marteau', color: '#a46bff',
    desc: 'Lent et lourd : projette l’adversaire. +2 dégâts à chaque coup.',
    spin: 1.9, length: 61, thickness: 14, damage: 7, blades: 1, knockback: true,
    onHit: (b) => { b.damage += 2; b.spin += 0.12; },
    stat: (b) => `Dégâts ${b.damage}`,
  },
  arc: {
    name: 'Arc', color: '#22c08a',
    desc: 'Tire des salves de flèches. Une flèche de plus toutes les deux touches.',
    spin: 2.1, length: 26, thickness: 4, damage: 2, blades: 1, ranged: true,
    onHit: (b) => { b.arrows = Math.min(9, 1 + Math.floor(b.hits / 2)); },
    stat: (b) => `Flèches ${b.arrows}`,
  },
};

export const WEAPON_KINDS = Object.keys(WEAPONS);
