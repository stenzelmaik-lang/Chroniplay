"use client";
/**
 * Klänge der Nachtgeschäfte, live erzeugt mit WebAudio (keine Audiodateien, keine Kosten).
 * Stumm schalten merkt sich der Browser. Ohne Nutzergeste spielt nichts.
 */
const KEY = 'cp.nachtgeschaefte.ton';
let ctx: AudioContext | null = null;
export const soundOn = () => typeof localStorage === 'undefined' || localStorage.getItem(KEY) !== 'aus';
export const setSound = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'an' : 'aus'); } catch { /* privat */ } };

function audio() {
  if (!soundOn() || typeof window === 'undefined') return null;
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); return ctx; } catch { return null; }
}
function noise(a: AudioContext, seconds: number) {
  const b = a.createBuffer(1, Math.max(1, a.sampleRate * seconds), a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = b; return s;
}
function env(a: AudioContext, at: number, peak: number, attack: number, decay: number) {
  const g = a.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(.0001, at + attack + decay); return g;
}
function click(a: AudioContext, at: number, freq: number, vol: number, q = 8) {
  const n = noise(a, .08), f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = env(a, at, vol, .002, .06); n.connect(f).connect(g).connect(a.destination); n.start(at); n.stop(at + .1);
}
function tone(a: AudioContext, at: number, freq: number, vol: number, decay: number, type: OscillatorType = 'sine', slide = 0) {
  const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, at); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), at + decay);
  const g = env(a, at, vol, .005, decay); o.connect(g).connect(a.destination); o.start(at); o.stop(at + decay + .05);
}

export const sfx = {
  /** Würfel klappern in der Schale. */
  dice(count: number) { const a = audio(); if (!a) return; const t = a.currentTime; for (let i = 0; i < Math.min(28, 6 + count * 3); i++) click(a, t + i * (.03 + Math.random() * .05) + Math.random() * .02, 1800 + Math.random() * 2600, .18 * (1 - i / 32), 4); },
  /** Wachs bricht, Papier raschelt. */
  seal() { const a = audio(); if (!a) return; const t = a.currentTime; click(a, t, 900, .5, 2); click(a, t + .03, 2400, .3, 3);
    const n = noise(a, .5), f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.setValueAtTime(1500, t + .1); f.frequency.linearRampToValueAtTime(5000, t + .5); const g = env(a, t + .08, .08, .1, .35); n.connect(f).connect(g).connect(a.destination); n.start(t + .08); },
  paper() { const a = audio(); if (!a) return; const t = a.currentTime, n = noise(a, .4), f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(3000, t); f.frequency.linearRampToValueAtTime(1200, t + .35); const g = env(a, t, .07, .05, .3); n.connect(f).connect(g).connect(a.destination); n.start(t); },
  /** Treffer gegen dich: dumpfer Schlag. */
  hurt() { const a = audio(); if (!a) return; const t = a.currentTime; tone(a, t, 120, .6, .35, 'sine', .4); click(a, t, 400, .4, 1); },
  /** Dein Treffer: kurzer, heller Schlag. */
  strike() { const a = audio(); if (!a) return; const t = a.currentTime; tone(a, t, 220, .35, .18, 'triangle', .5); click(a, t, 1600, .35, 2); },
  miss() { const a = audio(); if (!a) return; const t = a.currentTime, n = noise(a, .3), f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2400, t + .2); const g = env(a, t, .12, .02, .2); n.connect(f).connect(g).connect(a.destination); n.start(t); },
  /** Erfolg: zwei warme Töne. Patzer: tiefer, fallender Ton. */
  success() { const a = audio(); if (!a) return; const t = a.currentTime; tone(a, t, 523, .14, .5); tone(a, t + .09, 784, .12, .7); },
  botch() { const a = audio(); if (!a) return; const t = a.currentTime; tone(a, t, 180, .3, .9, 'sawtooth', .5); },
  /** Münzen klimpern aufs Konto. */
  coins(n = 6) { const a = audio(); if (!a) return; const t = a.currentTime; for (let i = 0; i < n; i++) { const at = t + i * .07 + Math.random() * .03; tone(a, at, 2200 + Math.random() * 1400, .08, .25, 'triangle'); tone(a, at, 5200 + Math.random() * 800, .03, .12); } },
  stamp() { const a = audio(); if (!a) return; const t = a.currentTime; tone(a, t, 90, .5, .25, 'sine', .6); click(a, t, 300, .5, 1); },
};
