// Labels and signs of the world view (split out of world-experience.tsx on 29.11.2026, behaviour unchanged).
import { CircleHelp, Eye, History, Lightbulb, ListChecks, StickyNote, Waypoints, type LucideIcon } from "lucide-react";

export function discoveryLabel(value: string) {
  const labels: Record<string, string> = { hidden: "Verborgen", rumored: "Gerücht", known: "Bekannt", visited: "Besucht", investigated: "Untersucht" };
  return labels[value] ?? "Bekannt";
}

/** Each kind of Erkenntnis gets its own sign and accent (CSS: [data-kind]); unknown kinds read as Erkenntnis. */
export const noteKindIcons: Record<string, LucideIcon> = { note: StickyNote, suspicion: Eye, insight: Lightbulb, question: CircleHelp, task: ListChecks, memory: History, theory: Waypoints };
export function noteKindIcon(kind: string) { return noteKindIcons[kind] ?? Lightbulb; }
export function noteKindLabel(kind: string) {
  const labels: Record<string, string> = { note: "Hinweis", suspicion: "Verdacht", insight: "Erkenntnis", question: "Frage", task: "Aufgabe", memory: "Erinnerung", theory: "Theorie" };
  return labels[kind] ?? "Erkenntnis";
}

export function stateLabel(value: string) {
  const labels: Record<string, string> = { active: "Aktiv", changed: "Verändert", inaccessible: "Nicht zugänglich", destroyed: "Zerstört", abandoned: "Verlassen" };
  return labels[value] ?? "Unbekannt";
}
