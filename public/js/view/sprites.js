// Sprites pixel art des armes, peints rectangle par rectangle dans de petits
// canvas hors écran, mis en cache, puis affichés agrandis sans lissage.
// Chaque sprite pointe vers +x et est centré verticalement.

export const PIXEL = 3; // taille d'un pixel du sprite, en unités monde

const PALETTE = {
  k: '#1b1426', // contour
  b: '#8a5a2b', // bois
  d: '#5e3b1a', // bois sombre
  g: '#f5c542', // or
  s: '#f4f7fb', // acier clair
  m: '#a9b4c6', // acier moyen
  n: '#6d7789', // acier sombre
  w: '#efe6d2', // corde
  v: '#2f7d32', // tige
  l: '#7ed957', // feuille
};

const cache = new Map();

/** Crée (ou reprend du cache) un sprite w×h peint par paint(rect, w, h). 'c' = couleur de la boule. */
function sprite(name, w, h, color, paint) {
  const key = `${name}|${w}|${color}`;
  if (!cache.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d');
    const rect = (x, y, rw, rh, ch) => { g.fillStyle = ch === 'c' ? color : PALETTE[ch]; g.fillRect(x, y, rw, rh); };
    paint(rect, w, h);
    cache.set(key, { canvas, w, h });
  }
  return cache.get(key);
}

const PAINTERS = {
  lame: (reach, color) => sprite('lame', 23, 9, color, (R) => {
    R(0, 2, 3, 5, 'k'); R(1, 3, 1, 3, 'c');                          // pommeau
    R(2, 3, 5, 3, 'k'); R(3, 4, 4, 1, 'b');                          // poignée
    R(6, 0, 3, 9, 'k'); R(7, 1, 1, 7, 'g');                          // garde
    R(9, 2, 12, 5, 'k'); R(9, 3, 12, 3, 's'); R(9, 5, 12, 1, 'm'); R(10, 4, 10, 1, 'n'); // lame
    R(21, 3, 1, 3, 'k'); R(21, 4, 1, 1, 's'); R(22, 4, 1, 1, 'k');   // pointe
  }),
  dagues: (reach, color) => sprite('dagues', 15, 7, color, (R) => {
    R(0, 2, 5, 3, 'k'); R(1, 3, 3, 1, 'b'); R(0, 3, 1, 1, 'c');
    R(5, 0, 2, 7, 'k'); R(5, 1, 1, 5, 'g');
    R(7, 2, 6, 3, 'k'); R(7, 3, 6, 1, 's'); R(8, 3, 4, 1, 'm'); R(8, 3, 1, 1, 's');
    R(13, 3, 2, 1, 'k');
  }),
  marteau: (reach, color) => sprite('marteau', 22, 13, color, (R) => {
    R(0, 5, 15, 3, 'k'); R(1, 6, 13, 1, 'b'); R(4, 6, 1, 1, 'd'); R(8, 6, 1, 1, 'd');
    R(13, 0, 9, 13, 'k'); R(14, 1, 7, 11, 'n'); R(14, 1, 7, 2, 'm'); R(15, 1, 2, 1, 's');
    R(14, 5, 7, 3, 'c'); R(14, 10, 7, 1, 'k');
  }),
  // La lance s'allonge : son sprite est repeint à la bonne longueur (et mis en cache).
  lance: (reach, color) => sprite('lance', Math.max(16, Math.round(reach / PIXEL)), 7, color, (R, w) => {
    R(0, 2, w - 6, 3, 'k'); R(0, 3, w - 6, 1, 'b');
    for (let x = 3; x < w - 8; x += 5) R(x, 3, 1, 1, 'd');
    R(w - 10, 1, 3, 5, 'k'); R(w - 9, 2, 1, 3, 'c');
    for (let i = 0; i < 7; i++) {
      const half = 3 - Math.floor(i / 2), x = w - 7 + i;
      R(x, 3 - half, 1, 2 * half + 1, 'k');
      if (half > 0) R(x, 4 - half, 1, 2 * half - 1, i < 3 ? 's' : 'm');
    }
  }),
  ressort: (reach, color) => sprite('ressort', 16, 9, color, (R) => {
    R(0, 3, 16, 3, 'k'); R(0, 4, 16, 1, 'm');                        // tige
    for (let x = 3; x <= 11; x += 2) { R(x, 1, 2, 7, 'k'); R(x, 2, 1, 5, 'c'); } // spires
    R(13, 0, 3, 9, 'k'); R(14, 1, 1, 7, 's');                        // tampon
  }),
  // Le fouet est fin et souple : une ondulation d'un pixel, peinte à sa longueur.
  fouet: (reach, color) => sprite('fouet', Math.max(12, Math.round(reach / PIXEL)), 5, color, (R, w) => {
    R(0, 1, 6, 3, 'k'); R(1, 2, 5, 1, 'd'); R(0, 2, 1, 1, 'c');     // manche
    for (let x = 6; x < w - 3; x++) R(x, 2 + Math.round(Math.sin(x * 0.55)), 1, 1, 'd');
    R(w - 3, 1, 3, 3, 'k'); R(w - 2, 2, 1, 1, 'c');                  // mèche
  }),
  cristal: (reach, color) => sprite('cristal', 10, 11, color, (R) => {
    R(0, 4, 5, 3, 'k'); R(1, 5, 4, 1, 'b');                          // baguette
    [1, 2, 4, 2, 1].forEach((h, i) => { R(5 + i, 5 - h, 1, 2 * h + 1, 'k'); if (h > 1) R(5 + i, 6 - h, 1, 2 * h - 1, i === 1 ? 's' : 'c'); });
  }),
  fronde: (reach, color) => sprite('fronde', 16, 11, color, (R) => {
    R(0, 4, 7, 3, 'k'); R(1, 5, 6, 1, 'b');                          // manche
    R(7, 1, 2, 9, 'k'); R(7, 2, 1, 7, 'b');                          // fourche
    R(9, 0, 3, 2, 'k'); R(9, 9, 3, 2, 'k');
    R(12, 1, 1, 9, 'd');                                             // élastique
    R(13, 3, 3, 5, 'k'); R(14, 4, 1, 3, 'c');                        // pierre
  }),
  lierre: (reach, color) => sprite('lierre', 13, 9, color, (R) => {
    for (let x = 0; x < 12; x++) R(x, 3 + Math.round(Math.sin(x * 0.7)), 1, 2, 'v');
    R(3, 0, 2, 2, 'l'); R(4, 1, 1, 1, 'v'); R(7, 6, 2, 2, 'l');      // feuilles
    R(6, 2, 1, 1, 'k'); R(9, 6, 1, 1, 'k'); R(2, 6, 1, 1, 'k');      // épines
    R(11, 2, 2, 3, 'l'); R(12, 3, 1, 1, 'c');                        // bourgeon
  }),
  arc: (reach, color) => sprite('arc', 9, 19, color, (R) => {
    R(0, 1, 1, 17, 'w');
    for (let y = 0; y < 19; y++) {
      const x = Math.round(1 + 5.5 * Math.sqrt(Math.max(0, 1 - ((y - 9) / 9.5) ** 2)));
      R(x, y, 2, 1, 'b'); R(x + 2, y, 1, 1, 'k');
    }
    R(5, 8, 2, 3, 'c'); R(0, 0, 2, 1, 'k'); R(0, 18, 2, 1, 'k');
  }),
};

export const weaponSprite = (kind, reach, color) => PAINTERS[kind](reach, color);

export const arrowSprite = (color) => sprite('fleche', 11, 5, color, (R) => {
  R(0, 1, 3, 3, 'c'); R(0, 2, 9, 1, 'b'); R(8, 1, 2, 3, 'k'); R(10, 2, 1, 1, 'k'); R(8, 2, 2, 1, 'm');
});

export const shardSprite = (color) => sprite('eclat', 7, 5, color, (R) => {
  R(0, 2, 7, 1, 'k'); R(1, 1, 5, 3, 'k'); R(3, 0, 1, 5, 'k'); R(2, 2, 3, 1, 'c'); R(3, 1, 1, 3, 'c'); R(3, 2, 1, 1, 's');
});

/** Dessine un sprite dans le repère courant (déjà translaté/tourné), à partir de x0. */
export function blit(ctx, spr, x0) {
  ctx.drawImage(spr.canvas, x0, (-spr.h * PIXEL) / 2, spr.w * PIXEL, spr.h * PIXEL);
}
