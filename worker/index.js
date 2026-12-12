// Point d'entrée du Worker Cloudflare.
//   /ws/<CODE>  -> WebSocket vers la salle <CODE> (un Durable Object par salle)
//   le reste    -> fichiers du jeu (dossier public/, servis par Cloudflare)

import { ROOM_CODE } from '../public/js/core/protocol.js';

export { Room } from './room.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const match = pathname.match(/^\/ws\/([^/]+)$/);
    if (!match) return env.ASSETS.fetch(request);

    const code = match[1].toUpperCase();
    if (!ROOM_CODE.test(code)) return new Response('Code de salle invalide', { status: 400 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket attendu', { status: 426 });

    // idFromName : le même code mène toujours au même objet, où qu'il soit dans le monde.
    const room = env.ROOMS.get(env.ROOMS.idFromName(code));
    return room.fetch(request);
  },
};
