// Transforme la souris / le doigt en une entrée de jeu : {target:{x,y}} ou null.

import { ARENA_SIZE } from '../core/config.js';

export function createPointer(canvas) {
  let target = null;

  function track(e) {
    const r = canvas.getBoundingClientRect();
    target = {
      x: ((e.clientX - r.left) / r.width) * ARENA_SIZE,
      y: ((e.clientY - r.top) / r.height) * ARENA_SIZE,
    };
  }

  canvas.addEventListener('pointermove', track);
  canvas.addEventListener('pointerdown', track);
  // Au doigt, on garde la dernière visée quand le doigt se lève.
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') target = null; });

  return { input: () => (target ? { target } : null) };
}
