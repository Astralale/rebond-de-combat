// Réglages du jeu. Toutes les valeurs « magiques » vivent ici.

export const ARENA_SIZE = 440;          // côté de l'arène (unités monde)
export const BALL_RADIUS = 26;
export const MAX_HP = 100;
export const BASE_SPEED = 300;          // unités / seconde
export const FIXED_DT = 1 / 120;        // pas de simulation fixe (s)

export const HIT_COOLDOWN = 0.4;        // délai entre deux touches d'une même arme
export const CLASH_COOLDOWN = 0.25;     // délai entre deux parades

export const ARROW_SPEED = 560;
export const VOLLEY_INTERVAL = 1.15;
export const VOLLEY_SPREAD = 0.18;      // radians entre deux flèches d'une salve

// Mécanique de rebond : facteur = 1 - SLOW_MAX * (angle / π) ^ SLOW_CURVE
export const SLOW_MAX = 0.75;
export const SLOW_CURVE = 0.85;
export const MIN_LEAVE_DOT = 0.2;       // la boule doit s'éloigner de la surface

export const AI_MIN_FACTOR = 0.55;      // l'IA refuse un rebond qui la ralentit trop
