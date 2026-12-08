"use client";
import type { InputMode } from "./use-game-controls";
import ui from "./game-ui.module.css";

export type KeyHint = { keys: string[]; pad?: string; label: string };

const PAD_GLYPH: Record<string, string> = { A: "A", B: "B", X: "X", Y: "Y", LB: "LB", RB: "RB", DPAD: "✚" };

/** Game-style control legend. Shown only after keyboard or gamepad input, never on touch. */
export function KeyHints({ hints, mode }: { hints: KeyHint[]; mode: InputMode }) {
  if (mode === "pointer") return null;
  return <aside className={ui.hints} aria-label="Steuerung" data-mode={mode}>
    {hints.filter(h => mode === "keyboard" || h.pad).map(h => <span key={h.label} className={ui.hint}>
      {mode === "gamepad" ? <kbd className={ui.pad} data-pad={h.pad}>{PAD_GLYPH[h.pad!] ?? h.pad}</kbd> : h.keys.map(k => <kbd key={k} className={ui.key}>{k}</kbd>)}
      <span>{h.label}</span>
    </span>)}
  </aside>;
}
