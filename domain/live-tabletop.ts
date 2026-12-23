import {z} from 'zod';

/**
 * The tabletop view of a running evening keeps only what the table did not have before: where the player figures
 * stand, and where each person's own dice tray lies and what it looks like. Scene, backdrop, objects, notes, drawing,
 * dice and condition values stay in their one existing place and are never copied in here.
 */
export const tabletopFormat=1,tabletopEntriesMax=120;
/** Felt colours and fittings of a dice tray. A stored name this version does not know is kept and shown as the default. */
export const trayCloths=['violett','burgund','wald','nacht','petrol','cognac','schiefer','schwarz'] as const;
export const trayMetals=['kupfer','messing','nickel','stahl'] as const;
export const ownClothPattern=/^#[0-9a-f]{6}$/;
export type TrayLook={cloth:string;metal:string};
/** Table units: the middle of the table is 0/0, x to the right, z towards the players. */
export type TraySpot={x:number;z:number};
/** Shares of the free area beside the tray, 0 to 1, like the rectangles of the table objects. */
export type FigureSpot={u:number;v:number};
export const defaultTrayLook:TrayLook={cloth:'violett',metal:'kupfer'},defaultTraySpot:TraySpot={x:6.35,z:-.6};

const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value)),round=(value:number,digits:number)=>Number(value.toFixed(digits))+0;
/** The tray lies left or right of the figures, never on them. */
export function fitTray(p:TraySpot):TraySpot{return {x:round((p.x<0?-1:1)*clamp(Math.abs(p.x),5.2,8.6),2),z:round(clamp(p.z,-3,2.3),2)};}
export const fitFigure=(p:FigureSpot):FigureSpot=>({u:round(clamp(p.u,0,1),4),v:round(clamp(p.v,0,1),4)});
/** Nobody has moved this figure yet: the front row, closer together the more people play. It starts beside the corner where players see their own condition. */
export function seatSpot(index:number,count:number):FigureSpot{return fitFigure({u:.26+Math.max(0,index)*Math.min(.19,.71/Math.max(1,count-1)),v:.97});}

const id=z.string().min(1).max(160),finite=z.number().finite();
// Unknown fields survive every write (passthrough): a newer version may already have added some.
const storedFigure=z.object({u:finite,v:finite}).passthrough();
const storedTray=z.object({cloth:z.string().max(40).optional(),metal:z.string().max(40).optional(),x:finite.optional(),z:finite.optional()}).passthrough();
const stateSchema=z.object({format:z.literal(tabletopFormat),version:z.number().int().nonnegative(),figures:z.record(id,storedFigure),trays:z.record(id,storedTray)}).passthrough();
export type TabletopState=z.infer<typeof stateSchema>;
export const emptyTabletop=():TabletopState=>({format:tabletopFormat,version:0,figures:{},trays:{}});
/** `null` means: something is stored, but this version cannot read it. Never treat that as an empty table and never write over it. */
export function readTabletop(raw:string|null):TabletopState|null{
 if(raw===null)return emptyTabletop();
 try{const parsed=stateSchema.safeParse(JSON.parse(raw));return parsed.success?parsed.data:null;}catch{return null;}
}

const share=z.number().min(0).max(1);
export const tabletopCommandSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('placeFigure'),characterId:id,u:share,v:share}).strict(),
 z.object({action:z.literal('setTray'),cloth:z.union([z.enum(trayCloths),z.string().regex(ownClothPattern)]).optional(),metal:z.enum(trayMetals).optional(),spot:z.object({x:z.number().min(-20).max(20),z:z.number().min(-20).max(20)}).strict().optional()}).strict(),
]).refine(c=>c.action!=='setTray'||!!(c.cloth||c.metal||c.spot),'Eine leere Änderung gibt es nicht.');
export type TabletopCommand=z.infer<typeof tabletopCommandSchema>;
export class TabletopError extends Error{status:number;constructor(status:number,message:string){super(message);this.status=status;}}

const entry=<T>(map:Record<string,T>,key:string):T|undefined=>Object.hasOwn(map,key)?map[key]:undefined;
/** Applies one command. Rights are checked by the service; this only knows whose tray it is. */
export function changeTabletop(state:TabletopState,memberId:string,c:TabletopCommand):TabletopState{
 const room=(map:Record<string,unknown>,key:string)=>{if(!Object.hasOwn(map,key)&&Object.keys(map).length>=tabletopEntriesMax)throw new TabletopError(409,'Am Tisch ist kein Platz mehr frei.');};
 if(c.action==='placeFigure'){
  room(state.figures,c.characterId);
  return {...state,version:state.version+1,figures:{...state.figures,[c.characterId]:{...entry(state.figures,c.characterId),...fitFigure(c)}}};
 }
 room(state.trays,memberId);
 return {...state,version:state.version+1,trays:{...state.trays,[memberId]:{...entry(state.trays,memberId),...(c.cloth?{cloth:c.cloth}:{}),...(c.metal?{metal:c.metal}:{}),...(c.spot?fitTray(c.spot):{})}}};
}

/** The look as this version can draw it. */
export function trayLook(stored:{cloth?:string;metal?:string}|undefined):TrayLook{
 const cloth=stored?.cloth||'',metal=stored?.metal||'';
 return {cloth:(trayCloths as readonly string[]).includes(cloth)||ownClothPattern.test(cloth)?cloth:defaultTrayLook.cloth,metal:(trayMetals as readonly string[]).includes(metal)?metal:defaultTrayLook.metal};
}
export type TabletopView={version:number;readable:boolean;/** How many figures are at the table altogether. */ seats:number;figures:Record<string,FigureSpot&{moved:boolean;seat:number}>;trays:Record<string,TrayLook>;tray:TraySpot;ownTray:boolean};
/**
 * What one person receives: the places of the figures they see in the round anyway, how the trays of the table look,
 * and where their own tray lies. `seats` lists every figure at the table, so an unmoved figure has the same place for all
 * and everybody sees the same colour at the same person (`seat`).
 */
export function tabletopView(state:TabletopState|null,viewerId:string,visible:string[],seats:string[],crew:string[]):TabletopView{
 const known=state||emptyTabletop(),own=entry(known.trays,viewerId);
 const spot=(characterId:string)=>{const stored=entry(known.figures,characterId),seat=seats.indexOf(characterId);return {...stored?fitFigure(stored):seatSpot(seat,seats.length),moved:!!stored,seat};};
 return {version:known.version,readable:!!state,seats:seats.length,
  figures:Object.fromEntries(visible.map(characterId=>[characterId,spot(characterId)])),
  trays:Object.fromEntries(crew.flatMap(memberId=>{const stored=entry(known.trays,memberId);return stored?.cloth||stored?.metal?[[memberId,trayLook(stored)]]:[];})),
  tray:own&&own.x!==undefined&&own.z!==undefined?fitTray({x:own.x,z:own.z}):defaultTraySpot,ownTray:!!(own?.cloth||own?.metal)};
}
