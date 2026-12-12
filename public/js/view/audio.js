// Petits sons synthétisés (aucun fichier audio à charger).
// Le navigateur exige un geste de l'utilisateur avant de jouer du son : voir unlock().

const SOUNDS = {
  hit: () => [140 + Math.random() * 60, 0.09, 0.1, 'sawtooth'],
  clash: () => [900, 0.05, 0.05, 'square'],
  shot: () => [700, 0.03, 0.03, 'triangle'],
  ko: () => [90, 0.4, 0.12, 'sawtooth'],
};

export function createAudio() {
  let ctx = null;

  function tone(freq, duration, volume, type) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + duration);
  }

  return {
    /** À appeler depuis un clic. */
    unlock() {
      try {
        ctx ??= new (window.AudioContext || window.webkitAudioContext)();
        ctx.resume();
      } catch { ctx = null; }
    },
    /** @param localBall index de la boule du joueur (seuls ses rebonds font un son) */
    play(events, localBall) {
      if (!ctx) return;
      for (const e of events) {
        if (e.type === 'bounce') { if (e.ball === localBall) tone(220 + e.factor * 300, 0.04, 0.04, 'triangle'); }
        else if (SOUNDS[e.type]) tone(...SOUNDS[e.type]());
      }
    },
  };
}
