/**
 * Presentation only: how the Live-Regie is laid out. No game state lives here.
 *
 * Reaktionspult (Live-Regie 4.0):
 *  - left: four switch cards to lead the scene (Erzählung, Dialoge, Wenn …, Führung), keys 1–4,
 *  - middle: who is at the table (players, cast, opponents) with their quick actions, below knowledge and events,
 *  - right: everything prepared to play out, the atmosphere and spontaneous tools.
 * Every detailed tool of the former Regie opens as an overlay over the middle ("Werkzeug"), grouped as before.
 */
export const regieCards = [
  {id:'erzaehlung', title:'Erzählung', key:'1', areas:['narration']},
  {id:'dialoge', title:'Dialoge', key:'2', areas:['dialogue']},
  {id:'wenn', title:'Wenn …', key:'3', areas:['interactions']},
  {id:'fuehrung', title:'Führung', key:'4', areas:['secrets','atmosphere','locations']},
] as const;
export type RegieCard = typeof regieCards[number]['id'];
/** The areas whose content lives in a switch card (formerly the reading tabs). */
export const regieReadAreas = regieCards.flatMap(card => card.areas as readonly string[]);

/** The detailed tools, grouped like before; each group opens as one overlay with its own tabs. */
export const regiePlayGroups = [
  {id:'material', title:'Material', key:'M', areas:['Szenenmaterial','images','pdfs','handouts','whispers','recordings','video','material']},
  {id:'figures', title:'NPCs & Gegner', key:'N', areas:['npcs','figures']},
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
  notes:'secrets', consequences:'secrets', milestones:'locations',
  table:'narration', evening:'narration', prepared:'narration',
};
export const regieTileId=(id:string)=>legacyAreas[id]||id;

export const regieAreaLabels:Record<string,string> = {
  narration:'Erzählung', atmosphere:'Atmosphäre', dialogue:'Dialoge', interactions:'Wenn …',
  secrets:'Geheimnisse & Notizen', locations:'Orte & Meilensteine',
  Szenenmaterial:'Zu dieser Szene', material:'Aus dem Fundus', images:'Bilder', pdfs:'Dokumente', handouts:'Handout-Akten',
  whispers:'Visionen & Briefe', recordings:'Tonaufnahmen', video:'Video',
  npcs:'NPCs der Szene', figures:'Standardfiguren & Würfel',
  pager:'Pager vorbereitet', 'Pager · spontan':'Spontan senden',
  moods:'Stimmungen', backdrop:'Hintergrund', effects:'Effekte', music:'Hintergrundmusik', sound:'Ambiente',
  checks:'Proben', players:'Spieler & Charaktere', vitals:'Zustände',
};

export function isRegieReadArea(area:string):boolean {
  return regieReadAreas.includes(regieTileId(area));
}
export function regieCardOf(area:string):RegieCard|undefined {
  const id=regieTileId(area);
  return regieCards.find(card=>(card.areas as readonly string[]).includes(id))?.id;
}
export function regiePlayGroupOf(area:string):RegiePlayGroup|undefined {
  const id=regieTileId(area);
  return regiePlayGroups.find(group=>(group.areas as readonly string[]).includes(id))?.id;
}
/** Where a requested area opens: a switch card on the left, or a tool overlay (group plus the area as tab). */
export function regieTarget(area:string):{zone:'card';card:RegieCard;area:string}|{zone:'tool';group:RegiePlayGroup;area:string} {
  const id=regieTileId(area);
  const group=regiePlayGroupOf(id);
  if(group)return {zone:'tool',group,area:id};
  const card=regieCardOf(id);
  return card?{zone:'card',card,area:id}:{zone:'card',card:'erzaehlung',area:'narration'};
}

/** Dialogue lines of a cast member: one line of the prepared dialogue per sentence (empty lines dropped). */
export function dialogueLines(text:string):string[] {
  return text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).slice(0,60);
}
/** Splits an optional label ("Abwehr: „…“") from a dialogue line. */
export function dialogueLine(line:string):{label:string;text:string} {
  const m=/^([^:„"“]{1,40}):\s*(.+)$/.exec(line);
  return m?{label:m[1].trim(),text:m[2].trim()}:{label:'',text:line};
}

export type RegieSearchKind = 'npc'|'place'|'material'|'insight'|'passage'|'line'|'pager'|'vision'|'event'|'card'|'check';
export type RegieSearchItem = {kind:RegieSearchKind;id:string;title:string;text:string;hint?:string};
const fold=(v:string)=>v.toLocaleLowerCase('de-DE').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ß/g,'ss');
/** Quick search over everything the Regie knows about the scene: title matches first, then text matches. */
export function regieSearch(items:readonly RegieSearchItem[],query:string,limit=12):RegieSearchItem[] {
  const words=fold(query).split(/\s+/).filter(Boolean);
  if(!words.length)return [];
  const scored=items.flatMap(item=>{
    const title=fold(item.title),all=title+' '+fold(item.text)+' '+fold(item.hint||'');
    if(!words.every(w=>all.includes(w)))return [];
    const score=(words.every(w=>title.includes(w))?0:1)*10+(title.startsWith(words[0])?0:1);
    return [{item,score}];
  });
  return scored.sort((x,y)=>x.score-y.score||x.item.title.localeCompare(y.item.title,'de')).slice(0,limit).map(s=>s.item);
}
/** A short excerpt around the first hit, for the search result. */
export function searchExcerpt(text:string,query:string,size=140):string {
  const clean=text.replace(/\s+/g,' ').trim();
  const word=fold(query).split(/\s+/).filter(Boolean)[0]||'';
  const at=word?fold(clean).indexOf(word):-1;
  if(at<0||clean.length<=size)return clean.slice(0,size)+(clean.length>size?' …':'');
  const start=Math.max(0,at-Math.min(40,Math.floor(size/3)));
  return (start?'… ':'')+clean.slice(start,start+size)+(start+size<clean.length?' …':'');
}
