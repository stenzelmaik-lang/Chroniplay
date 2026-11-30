import { z } from 'zod';

/** Netzplan (30.11.2026): where the SL placed the scenes of one book (or of one evening without a book) in the
 * interactive plot network. Only positions live here; connections stay in the scenes (board.links), new nodes are
 * normal scene ideas. A separate SL-only record, so a rollback loses nothing but the arrangement. */
export const layoutLimits = { nodes: 400, coordinate: 20000 } as const;
const coordinate = z.number().int().min(-layoutLimits.coordinate).max(layoutLimits.coordinate);
export const layoutPointSchema = z.object({ x: coordinate, y: coordinate }).strict();
const nodeId = z.string().regex(/^[A-Za-z0-9:_-]{1,100}$/, 'Ungültige Szenen-ID im Netzplan.');
export const layoutNodesSchema = z.record(nodeId, layoutPointSchema)
  .refine(nodes => Object.keys(nodes).length <= layoutLimits.nodes, `Ein Netzplan fasst höchstens ${layoutLimits.nodes} Szenen.`);
export type LayoutPoint = z.infer<typeof layoutPointSchema>;
export type LayoutNodes = z.infer<typeof layoutNodesSchema>;
export type BoardLayout = { scope: string; version: number; nodes: LayoutNodes };

const scope = z.string().regex(/^[A-Za-z0-9:_-]{1,100}$/, 'Ungültiger Bereich für den Netzplan.');
/** Saves the whole plan. version 0 = first save of this scope; afterwards compare-and-set on the stored version. */
export const layoutCommandSchema = z.object({
  action: z.literal('save'),
  scope,
  version: z.number().int().min(0),
  nodes: layoutNodesSchema,
}).strict();
export type LayoutCommand = z.infer<typeof layoutCommandSchema>;

/** Id of the plan record of a scope, so every book or evening has exactly one. */
export const layoutId = (scopeId: string) => 'layout-' + scopeId;

/** Snaps a dragged position to a calm grid and keeps it inside the allowed range. */
export function snapPoint(x: number, y: number, grid = 8): LayoutPoint {
  const clamp = (v: number) => Math.max(-layoutLimits.coordinate, Math.min(layoutLimits.coordinate, Math.round(v / grid) * grid));
  return { x: clamp(x), y: clamp(y) };
}

/** Keeps only positions of scenes that still exist in the view, plus the changed ones, so the plan cannot grow forever. */
export function pruneLayout(nodes: LayoutNodes, keep: Iterable<string>, changed: LayoutNodes = {}): LayoutNodes {
  const wanted = new Set(keep), out: LayoutNodes = {};
  for (const [id, point] of Object.entries(nodes)) if (wanted.has(id)) out[id] = point;
  for (const [id, point] of Object.entries(changed)) out[id] = point;
  return out;
}
