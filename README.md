# Rebond de combat

Combat de boules armées dans une arène. Le joueur vise avec la souris la direction de son
prochain rebond ; plus il s'écarte du rebond naturel, plus sa boule repart lentement.

Côté navigateur : aucune dépendance, aucune compilation, HTML + CSS + modules JavaScript natifs (~50 Ko).
Côté serveur : un Worker Cloudflare avec un Durable Object par salle.

## Lancer

```
npm install      # une fois : installe wrangler (outil Cloudflare)
npm run dev      # jeu + serveur en local : http://localhost:8787
npm test         # tests (simulation, protocole, interpolation), sous Node >= 20
npm run deploy   # mise en ligne sur ton compte Cloudflare
```

Si `npm run dev` échoue avec `SQLITE_CANTOPEN` (chemin de dossier trop long sous Windows) :
`npx wrangler dev --persist-to C:/tmp/wrangler`.

## Architecture

```
public/                     ce que le navigateur charge (servi tel quel par Cloudflare)
  index.html, css/style.css
  js/main.js                relie une session à l'affichage, au son et à l'UI
  js/core/                  SIMULATION PURE — ni DOM, ni Math.random, ni horloge
    config.js               constantes de réglage
    weapons.js              catalogue des boules
    math.js, rng.js         géométrie 2D, aléatoire à graine
    bounce.js               la mécanique de rebond visé
    match.js                createMatch / stepMatch -> événements
    ai.js                   l'IA produit une entrée comme un joueur
    protocol.js             messages réseau, encodage de l'état, validation
  js/session/
    local.js                combat simulé dans le navigateur (IA, démo)
    online.js               combat simulé par le serveur, reçu par WebSocket
  js/net/snapshots.js       tampon d'interpolation (affichage fluide à partir de 20 états/s)
  js/view/                  renderer, sprites pixel art, effets, son, souris, UI
worker/
  index.js                  Worker : /ws/<CODE> -> salle, le reste -> public/
  room.js                   Durable Object « Room » : une instance par salle
wrangler.jsonc              configuration Cloudflare
tests/                      tests unitaires
```

Règles qui tiennent l'ensemble :

1. **`core/` ne dépend de rien d'extérieur.** Le même code tourne dans le navigateur, sous Node
   (tests) et sur Cloudflare (serveur de jeu).
2. **La simulation est déterministe** (graine + pas fixe `FIXED_DT`).
3. **Entrées -> simulation -> événements.** Joueur, IA ou joueur distant fournissent la même entrée
   `{target}` ; la simulation émet des événements que l'affichage et le son consomment.
4. **Une session, deux implémentations.** `main.js` parle à une session locale ou en ligne via la
   même interface (`update`, `view`, `input`, `player`…).

## Le mode en ligne

Modèle **serveur autoritaire** :

```
navigateur A --{aim}-->  ┐                         ┌--{state, events}--> navigateur A
                         ├─ Durable Object "Room" ─┤
navigateur B --{aim}-->  ┘   stepMatch x6 / 50 ms  └--{state, events}--> navigateur B
```

- Les clients n'envoient que leur visée (≤ 30 messages/s, seulement si elle change).
- La salle simule 6 pas de 1/120 s toutes les 50 ms et diffuse l'état (~550 octets, 20 fois/s).
- Chaque client affiche le passé avec 100 ms de retard, en interpolant entre deux états :
  le mouvement est fluide malgré seulement 20 états/s et la gigue du réseau.
- Le serveur valide tout message (`parseClientMessage`) et limite le débit par joueur :
  un client modifié ne peut ni tricher sur les dégâts ni saturer la salle.

Protocole détaillé : en-tête de `public/js/core/protocol.js`.

## Déploiement continu

- **Tests** : GitHub Actions (`.github/workflows/ci.yml`) les lance à chaque push et pull request.
- **Production** : Cloudflare Workers Builds est relié au dépôt GitHub. À chaque push sur `main`,
  Cloudflare récupère le code, exécute la commande de build `npm ci && npm test`, puis
  `npx wrangler deploy`. Si un test échoue, le build échoue et la production ne change pas.

Aucun jeton API n'est stocké dans GitHub : l'accès passe par l'application GitHub de Cloudflare,
autorisée une fois sur ce seul dépôt. Historique et journaux des builds : tableau de bord
Cloudflare, Workers & Pages, rebond-de-combat, onglet Deployments.

## La mécanique de rebond

- Rebond naturel : `r = d − 2(d·n)n`
- Direction voulue : vers la cible, corrigée pour que `dir·n ≥ 0,2`
- Vitesse : `facteur = 1 − 0,75 × (angle / π)^0,85`, appliqué jusqu'au rebond suivant

## Ajouter une boule

1. Une entrée dans `public/js/core/weapons.js` : stats, `onHit`, `stat`, et au besoin les crochets
   `init`, `onBounce`, `strikeDamage`, `update` (effet continu) ou `ranged` (projectiles).
2. Un peintre de sprite dans `public/js/view/sprites.js`.
3. Vérifier l'équilibre : `node tools/balance.js` fait s'affronter toutes les paires (sans visée,
   les deux côtés, plusieurs graines) et liste les duels hors de 35-65 % de victoires.

Les dix boules se rangent en quatre familles de montée en puissance : gain fixe à chaque coup
(lame, lance, dagues, marteau, ressort, fouet), boule de neige par projectile (arc, cristal),
gain multiplicatif (fronde) et gain continu avec le temps (lierre).
