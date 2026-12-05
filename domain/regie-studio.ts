/**
 * Presentation only: how the Live-Regie is laid out. No game state lives here.
 *
 * Live-Regie 3.0 (Konzept A): three zones and a live strip.
 *  - left: the evening (order, start, skip, spontaneous scene) and who is at the table,
 *  - middle: the scene to read (one tab at a time, the text never gives way to a tool),
 *  - right: everything that can be played out, grouped by the moment of play, not by file type.
 * The live strip on top shows what the players currently see and hear, with withdraw.
 */
export const regieReadAreas = ['narration','atmosphere','dialogue','interactions','secrets','locations'] as const;

export const regiePlayGroups = [
  {id:'scene', title:'Für diese Szene', key:'1', areas:['prepared']},
  {id:'material', title:'Material', key:'M', areas:['Szenenmaterial','images','pdfs','handouts','whispers','recordings','video','material']},
  {id:'figures', title:'NPCs', key:'N', areas:['npcs','figures']},
  {id:'pager', title:'Pager', key:'P', areas:['pager','Pager · spontan']},
  {id:'mood', title:'Stimmung', key:'S', areas:['moods','backdrop','effects','music','sound']},
  {id:'checks', title:'Proben', key:'W', areas:['checks']},
  {id:'players', title:'Spieler', key:'C', areas:['players','vitals']},
] as const;
export type RegiePlayGroup = typeof regiePlayGroups[number]['id'];

/** Former tile and area ids, so saved preferences and the table drawer's remembered tab still land somewhere sensible. */
const legacyAreas:Record<string,string>={
  'Bilder · Polaroids':'images','Dokumente · PDF':'pdfs','Handout-Akten':'handouts','Tonaufnahmen · Kassette':'recordings',
  'Video · Röhrenbildschirm':'video','Hintergrundmusik':'music','Hintergrund':'backdrop',
  // Merged into one reading tab each.
  notes:'secrets', consequences:'secrets', milestones:'locations',
  // The live strip replaced the table overview; the evening moved to the left zone.
  table:'narration', evening:'narration',
};
export const regieTileId=(id:string)=>legacyAreas[id]||id;

export const regieAreaLabels:Record<string,string> = {
  narration:'Erzählung', atmosphere:'Atmosphäre', dialogue:'Dialoge', interactions:'Interaktionen',
  secrets:'Geheimnisse & Notizen', locations:'Orte & Meilensteine',
  prepared:'Für diese Szene',
  Szenenmaterial:'Zu dieser Szene', material:'Aus dem Fundus', images:'Bilder', pdfs:'Dokumente', handouts:'Handout-Akten',
  whispers:'Visionen & Briefe', recordings:'Tonaufnahmen', video:'Video',
  npcs:'NPCs der Szene', figures:'Standardfiguren & Würfel',
  pager:'Pager vorbereitet', 'Pager · spontan':'Spontan senden',
  moods:'Stimmungen', backdrop:'Hintergrund', effects:'Effekte', music:'Hintergrundmusik', sound:'Ambiente',
  checks:'Proben', players:'Spieler & Charaktere', vitals:'Zustände',
};

export function isRegieReadArea(area:string):boolean {
  return (regieReadAreas as readonly string[]).includes(regieTileId(area));
}
export function regiePlayGroupOf(area:string):RegiePlayGroup|undefined {
  const id=regieTileId(area);
  return regiePlayGroups.find(group=>(group.areas as readonly string[]).includes(id))?.id;
}
/** Where a requested area opens: in the reading zone or as a play group (with the area as filter). */
export function regieTarget(area:string):{zone:'read';area:string}|{zone:'play';group:RegiePlayGroup;area:string} {
  const id=regieTileId(area);
  const group=regiePlayGroupOf(id);
  if(group)return {zone:'play',group,area:id};
  return {zone:'read',area:isRegieReadArea(id)?id:'narration'};
}
