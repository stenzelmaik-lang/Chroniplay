"use client";
import { useEffect, useRef, useState, type RefObject } from "react";

/** Elements the spatial navigation can land on. Text fields are excluded so arrows keep their usual meaning there. */
const NAV_SELECTOR = "[data-nav]:not([disabled]),button:not([disabled]),a[href],summary";

export type InputMode = "keyboard" | "gamepad" | "pointer";

export function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

function visible(el: HTMLElement) {
  if (el.closest("[hidden],[inert],[aria-hidden=true]")) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

const DIRS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** Pick the nearest candidate in a direction, favouring elements aligned with the current one. */
export function nextInDirection(from: DOMRect, candidates: { el: HTMLElement; rect: DOMRect }[], key: string) {
  const dir = DIRS[key];
  if (!dir) return undefined;
  const [dx, dy] = dir, cx = from.left + from.width / 2, cy = from.top + from.height / 2;
  let best: HTMLElement | undefined, bestScore = Infinity;
  for (const { el, rect } of candidates) {
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const along = (x - cx) * dx + (y - cy) * dy;
    if (along <= 4) continue;
    const across = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx);
    const score = along + across * 2.2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

/**
 * Arrow-key navigation between buttons and tiles inside a screen, like a game menu.
 * Enter/Space activate natively; nothing here changes data.
 */
export function useSpatialNav(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (!DIRS[event.key] || event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
      if (document.querySelector("[role=dialog]") && !root.contains(document.querySelector("[role=dialog]"))) return;
      const active = document.activeElement as HTMLElement | null;
      const candidates = Array.from(root.querySelectorAll<HTMLElement>(NAV_SELECTOR)).filter(el => el !== active && visible(el)).map(el => ({ el, rect: el.getBoundingClientRect() }));
      if (!candidates.length) return;
      let target: HTMLElement | undefined;
      if (!active || !root.contains(active)) target = candidates.find(c => c.el.matches("[data-nav]"))?.el ?? candidates[0].el;
      else target = nextInDirection(active.getBoundingClientRect(), candidates, event.key);
      if (!target) return;
      event.preventDefault();
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    root.addEventListener("keydown", onKey);
    const onDocKey = (event: KeyboardEvent) => { if (DIRS[event.key] && (document.activeElement === document.body || !document.activeElement)) onKey(event); };
    document.addEventListener("keydown", onDocKey);
    return () => { root.removeEventListener("keydown", onKey); document.removeEventListener("keydown", onDocKey); };
  }, [ref, enabled]);
}

export type Hotkeys = Record<string, (event: KeyboardEvent) => void>;

/** Single-key shortcuts. Ignored while typing, with modifiers, or while a dialog of another screen is open. */
export function useHotkeys(map: Hotkeys, enabled = true) {
  const latest = useRef(map);
  useEffect(() => { latest.current = map; });
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const handler = latest.current[key];
      if (!handler) return;
      if (key !== "Escape" && isTyping(event.target)) return;
      if (key !== "Escape" && document.querySelector("[role=dialog]")) return;
      event.preventDefault();
      handler(event);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [enabled]);
}

/** Standard gamepad layout → keys. A clicks the focused element, B is Escape, shoulders switch tabs. */
const PAD_KEYS: Record<number, string> = { 0: "Enter", 1: "Escape", 2: "x", 3: "y", 4: "q", 5: "e", 8: "Escape", 9: "Enter", 12: "ArrowUp", 13: "ArrowDown", 14: "ArrowLeft", 15: "ArrowRight" };

function press(key: string) {
  const target = (document.activeElement as HTMLElement | null) ?? document.body;
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  const proceed = target.dispatchEvent(event);
  if (proceed && key === "Enter" && target !== document.body && !isTyping(target)) target.click();
}

/** Tracks the last input device and translates a connected gamepad into keyboard presses. */
export function useGameInput(): InputMode {
  const [mode, setMode] = useState<InputMode>("pointer");
  useEffect(() => {
    const kb = (e: KeyboardEvent) => { if (e.isTrusted && (DIRS[e.key] || e.key === "Tab" || e.key.length === 1)) setMode("keyboard"); };
    const ptr = () => setMode("pointer");
    document.addEventListener("keydown", kb);
    document.addEventListener("pointerdown", ptr);
    let frame = 0, last: boolean[] = [], repeatAt = 0, stickKey = "";
    const loop = (now: number) => {
      const pad = Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
      if (pad) {
        const pressed = pad.buttons.map(b => b.pressed);
        pressed.forEach((down, i) => { if (down && !last[i] && PAD_KEYS[i]) { setMode("gamepad"); press(PAD_KEYS[i]); } });
        last = pressed;
        const [ax = 0, ay = 0] = pad.axes;
        const key = Math.abs(ax) > Math.abs(ay) ? (ax > .55 ? "ArrowRight" : ax < -.55 ? "ArrowLeft" : "") : (ay > .55 ? "ArrowDown" : ay < -.55 ? "ArrowUp" : "");
        if (key && (key !== stickKey || now > repeatAt)) { setMode("gamepad"); press(key); repeatAt = now + (key === stickKey ? 140 : 380); }
        stickKey = key;
      }
      frame = requestAnimationFrame(loop);
    };
    const start = () => { if (!frame) frame = requestAnimationFrame(loop); };
    window.addEventListener("gamepadconnected", start);
    if (Array.from(navigator.getGamepads?.() ?? []).some(Boolean)) start();
    return () => { document.removeEventListener("keydown", kb); document.removeEventListener("pointerdown", ptr); window.removeEventListener("gamepadconnected", start); cancelAnimationFrame(frame); };
  }, []);
  return mode;
}
