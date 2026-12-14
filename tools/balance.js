// Outil d'équilibrage : fait s'affronter toutes les paires de boules en simulation
// (sans visée, les deux camps, plusieurs graines) et affiche les taux de victoire.
//   node tools/balance.js [combats par ordre, défaut 20]
import { FIXED_DT } from '../public/js/core/config.js';
import { createMatch, stepMatch } from '../public/js/core/match.js';
import { WEAPON_KINDS } from '../public/js/core/weapons.js';

const N = Number(process.argv[2] ?? 20);
const MAX_TIME = 240;
const wins = Object.fromEntries(WEAPON_KINDS.map((k) => [k, {}]));
const durations = [];
let draws = 0;

for (const a of WEAPON_KINDS) for (const b of WEAPON_KINDS) {
  if (a >= b) continue;
  let aw = 0, games = 0;
  for (let s = 0; s < N; s++) for (const flip of [false, true]) {
    const kinds = flip ? [b, a] : [a, b];
    const m = createMatch(kinds, s * 7919 + (flip ? 1 : 0));
    while (m.winner === null && m.time < MAX_TIME) stepMatch(m, [null, null], FIXED_DT);
    games++;
    durations.push(m.time);
    if (m.winner === null) { draws++; aw += 0.5; continue; }
    if (kinds[m.winner] === a) aw++;
  }
  wins[a][b] = aw / games; wins[b][a] = 1 - aw / games;
}

const pct = (v) => `${Math.round(v * 100)}`.padStart(4);
console.log('ligne = victoires de la boule contre la colonne (%)');
console.log(''.padEnd(9) + WEAPON_KINDS.map((k) => k.slice(0, 4).padStart(5)).join('') + '  moyenne');
for (const a of WEAPON_KINDS) {
  const row = WEAPON_KINDS.map((b) => (a === b ? '    -' : ` ${pct(wins[a][b])}`)).join('');
  const avg = WEAPON_KINDS.filter((b) => b !== a).reduce((s, b) => s + wins[a][b], 0) / (WEAPON_KINDS.length - 1);
  console.log(a.padEnd(9) + row + '   ' + pct(avg));
}
const outside = WEAPON_KINDS.flatMap((a) => WEAPON_KINDS.filter((b) => a < b && Math.abs(wins[a][b] - 0.5) > 0.15).map((b) => `${a}/${b} ${pct(wins[a][b])}`));
durations.sort((x, y) => x - y);
console.log(`\nduels hors 35-65 % : ${outside.length}  ${outside.join(', ')}`);
console.log(`durée médiane ${Math.round(durations[durations.length >> 1])} s, nuls (>${MAX_TIME} s) ${draws}`);
