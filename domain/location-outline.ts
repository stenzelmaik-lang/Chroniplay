// Pure rules for the flat location outline in the Orte-Werkstatt (no UI, no database).
// The stored model stays hierarchical (Hauptort → Bereich → Raum, Erkenntnisse daneben).
// The outline only presents it as one ordered, numbered list without collapsible levels.

export type OutlineLevel = "location" | "area" | "room" | "information";
export type OutlineNode = {
  id: string;
  parentId: string | null;
  level: OutlineLevel;
  position: number;
  title: string;
  lifecycle?: string;
};
export type OutlineRow<T extends OutlineNode = OutlineNode> = {
  node: T;
  /** "1", "2", "2.1" … for Bereiche and Räume; "" for Hauptort and Erkenntnisse. */
  number: string;
  /** Title of the entry an Erkenntnis or Raum belongs to, for context without nesting. */
  parentTitle: string;
  /** Ids of the siblings in display order, used for moving up and down. */
  siblings: string[];
  index: number;
};
export type LocationOutline<T extends OutlineNode = OutlineNode> = {
  root: T | null;
  sections: OutlineRow<T>[];
  insights: OutlineRow<T>[];
  /** Entries whose parent is missing in the loaded list (never hidden, shown at the end). */
  detached: T[];
};

const active = (node: OutlineNode) => !node.lifecycle || node.lifecycle === "active";
export const compareOutline = (left: OutlineNode, right: OutlineNode) =>
  left.position - right.position || left.title.localeCompare(right.title, "de-DE") || left.id.localeCompare(right.id);

/** Builds the flat, numbered outline of one Hauptort. Inactive entries are left out. */
export function buildLocationOutline<T extends OutlineNode>(nodes: readonly T[]): LocationOutline<T> {
  const visible = nodes.filter(active);
  const children = (parentId: string, level: OutlineLevel) =>
    visible.filter(node => node.parentId === parentId && node.level === level).sort(compareOutline);
  const root = visible.find(node => node.level === "location" && !node.parentId) ?? visible.find(node => node.level === "location") ?? null;
  const sections: OutlineRow<T>[] = [];
  const placed = new Set<string>();
  if (root) {
    placed.add(root.id);
    const areas = children(root.id, "area");
    areas.forEach((area, areaIndex) => {
      placed.add(area.id);
      sections.push({ node: area, number: String(areaIndex + 1), parentTitle: root.title, siblings: areas.map(item => item.id), index: areaIndex });
      const rooms = children(area.id, "room");
      rooms.forEach((room, roomIndex) => {
        placed.add(room.id);
        sections.push({ node: room, number: `${areaIndex + 1}.${roomIndex + 1}`, parentTitle: area.title, siblings: rooms.map(item => item.id), index: roomIndex });
      });
    });
  }
  // Erkenntnisse grouped by their owner in outline order (Hauptort first, then Bereiche/Räume).
  const owners = [root, ...sections.map(row => row.node)].filter((node): node is T => Boolean(node));
  const insights: OutlineRow<T>[] = [];
  for (const owner of owners) {
    const list = children(owner.id, "information");
    list.forEach((info, index) => {
      placed.add(info.id);
      insights.push({ node: info, number: "", parentTitle: owner.title, siblings: list.map(item => item.id), index });
    });
  }
  const detached = visible.filter(node => !placed.has(node.id) && node.level !== "location").sort(compareOutline);
  return { root, sections, insights, detached };
}

/**
 * New sibling order after moving `movingId` directly before `beforeId` (or to the end when null).
 * Unknown ids leave the order unchanged.
 */
export function reorderedIds(order: readonly string[], movingId: string, beforeId: string | null): string[] {
  if (!order.includes(movingId) || movingId === beforeId) return [...order];
  if (beforeId !== null && !order.includes(beforeId)) return [...order];
  const rest = order.filter(id => id !== movingId);
  const at = beforeId === null ? rest.length : rest.indexOf(beforeId);
  rest.splice(at, 0, movingId);
  return rest;
}

/** The sibling id to send as `beforeId` for a one-step move up (-1) or down (+1). */
export function stepTarget(order: readonly string[], movingId: string, step: -1 | 1): { beforeId: string | null } | null {
  const index = order.indexOf(movingId);
  if (index < 0) return null;
  const next = index + step;
  if (next < 0 || next >= order.length) return null;
  if (step === -1) return { beforeId: order[next] };
  return { beforeId: order[next + 1] ?? null };
}

/** Dense positions 0..n-1 for the new order; only rows whose position changes are returned. */
export function positionChanges(rows: readonly { id: string; position: number }[], order: readonly string[]) {
  const current = new Map(rows.map(row => [row.id, row.position]));
  return order.flatMap((id, position) => (current.get(id) === position ? [] : [{ id, position }]));
}

/** Which parent level a dragged entry may be dropped onto (moving it there). */
export function allowedParentLevel(level: OutlineLevel): OutlineLevel[] {
  if (level === "area") return ["location"];
  if (level === "room") return ["area"];
  if (level === "information") return ["location", "area", "room"];
  return [];
}

/** Ids of an entry and everything below it, to describe what a deletion affects. */
export function subtreeIds(nodes: readonly OutlineNode[], id: string): string[] {
  const ids = [id];
  for (let i = 0; i < ids.length; i++) for (const node of nodes) if (node.parentId === ids[i] && !ids.includes(node.id)) ids.push(node.id);
  return ids;
}
