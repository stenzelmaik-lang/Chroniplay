import {database,gmOnly,HttpError,type Actor} from './access';
import {readSetting,mutateSetting} from './settings-store';
import {listFigureTemplates} from './figure-templates';
import {resolveFigureTemplate} from '@/domain/figure-templates';
import {readLiveRoom} from './live-game';
import {figureImage,catalogFullbody} from '@/domain/standard-figure-images';
import {resolveFigure,typeById,tierById,nextLabel,healthOf,MAX_LIVE_FIGURES,MAX_SPAWN,STANDARD_FIGURES_VERSION,type LiveFigure,type FigureStatePatch,type TierId} from '@/domain/standard-figures';

/**
 * Standard figures of one evening live in the existing `settings` table (no migration, not reachable through the records API).
 * Everything is GM only: players never receive values, notes or images of a figure from here.
 */
type State={rev:number;figures:LiveFigure[];requests:string[]};
export type AssetLink={id:string;typeId:string;tierId:TierId|null;fileId:string;label:string;role:'fullbody'|'portrait'|'token'|'scene';catalog?:boolean};
const figuresKey=(campaignId:string,sessionId:string)=>`live-figures:${campaignId}:${sessionId}`;
const assetsKey=(campaignId:string)=>`standard-figure-assets:${campaignId}`;
const empty=():State=>({rev:0,figures:[],requests:[]});

const readRaw=readSetting;
const mutate=<T>(key:string,parse:(raw:string|null)=>T,apply:(state:T)=>T)=>mutateSetting(key,parse,apply,'Die Figuren wurden gleichzeitig geändert. Bitte erneut versuchen.');
const parseState=(raw:string|null):State=>{
 try{
  const state=raw?JSON.parse(raw):null;
  if(!state||!Array.isArray(state.figures))return empty();
  const figures=(state.figures as LiveFigure[]).map(f=>f.willpower>f.stats?.willpower?{...f,willpower:f.stats.willpower}:f);
  return {rev:Number(state.rev)||0,figures,requests:Array.isArray(state.requests)?state.requests:[]};
 }catch{return empty();}
};
const parseAssets=(raw:string|null):AssetLink[]=>{try{const s=raw?JSON.parse(raw):[];return Array.isArray(s)?s:[];}catch{return [];}};

async function gate(a:Actor,sessionId:string){gmOnly(a);await readLiveRoom(a,sessionId);}

export async function listFigures(a:Actor,sessionId:string){
 await gate(a,sessionId);
 const [raw,assets]=await Promise.all([readRaw(figuresKey(a.campaignId,sessionId)),readRaw(assetsKey(a.campaignId))]);
 const links=parseAssets(assets);
 // Figures inserted before their catalogue picture was linked show the full-body picture of their type as table picture.
 const figures=parseState(raw).figures.map(f=>f.imageFileId?f:{...f,imageFileId:catalogFullbody(links,f.typeId,f.tierId)});
 return {figures,assets:links,version:STANDARD_FIGURES_VERSION};
}

/** Picture links of the figure types for the GM (preparation and Regie); no evening needed. Players get 403. */
export async function listFigureAssets(a:Actor){gmOnly(a);return {assets:parseAssets(await readRaw(assetsKey(a.campaignId)))};}

/** Figures as the GM sees them: without an own picture, the full-body picture of the type is the table picture. */
async function present(a:Actor,figures:LiveFigure[]){
 const links=parseAssets(await readRaw(assetsKey(a.campaignId)));
 return figures.map(f=>f.imageFileId?f:{...f,imageFileId:catalogFullbody(links,f.typeId,f.tierId)});
}

/** The cut-out full-body picture linked to a figure type, if its file still exists in this campaign; otherwise "". */
async function linkedFullbody(a:Actor,typeId:string,tierId:string){
 const fileId=catalogFullbody(parseAssets(await readRaw(assetsKey(a.campaignId))),typeId,tierId);
 if(!fileId)return '';
 const f=await database().prepare('SELECT mime FROM files WHERE id=? AND campaign_id=?').bind(fileId,a.campaignId).first<{mime:string}>();
 return f?.mime.startsWith('image/')?fileId:'';
}

export type FigureCommand=
 |{action:'spawn';sessionId:string;requestId:string;typeId:string;tierId:string;count:number;imageFileId?:string;templateId?:string}
 |{action:'update';sessionId:string;id:string;patch:FigureStatePatch}
 |{action:'retire';sessionId:string;id:string}
 |{action:'linkAsset';sessionId:string;typeId:string;tierId:string|null;fileId:string;label:string;role:AssetLink['role']}
 |{action:'unlinkAsset';sessionId:string;assetId:string};

async function imageOwned(a:Actor,fileId:string){
 if(!fileId)return;
 const f=await database().prepare('SELECT mime FROM files WHERE id=? AND campaign_id=?').bind(fileId,a.campaignId).first<{mime:string}>();
 if(!f||!f.mime.startsWith('image/'))throw new HttpError(400,'Bild nicht verfügbar oder keine Bilddatei.');
}

export async function changeFigures(a:Actor,c:FigureCommand){
 await gate(a,c.sessionId);
 const key=figuresKey(a.campaignId,c.sessionId);
 if(c.action==='spawn'){
  const type=typeById(c.typeId),tier=tierById(c.tierId);
  if(!type||!tier)throw new HttpError(400,'Unbekannte Figur oder Stufe.');
  if(!Number.isInteger(c.count)||c.count<1||c.count>MAX_SPAWN)throw new HttpError(400,`Anzahl 1 bis ${MAX_SPAWN}.`);
  await imageOwned(a,c.imageFileId||'');
  // A picture chosen in the preparation or for this insertion wins; otherwise the catalogue's full-body picture of the type.
  // It is only the picture the figure would show on the table; nothing goes to the table until the GM plays it there.
  const imageFileId=c.imageFileId||await linkedFullbody(a,c.typeId,c.tierId);
  const template=c.templateId?(await listFigureTemplates(a)).find(item=>item.id===c.templateId):null;
  if(c.templateId&&!template)throw new HttpError(404,'Die gewählte Figurenvorlage ist nicht verfügbar.');
  if(template&&(template.typeId!==c.typeId||template.tierId!==c.tierId))throw new HttpError(400,'Vorlage und Basisfigur stimmen nicht überein.');
  const stats=template?resolveFigureTemplate(template):resolveFigure(c.typeId,c.tierId)!,stamp=new Date().toISOString();
  const state=await mutate(key,parseState,s=>{
   if(s.requests.includes(c.requestId))return s; // double click or retry: already created
   if(s.figures.length+c.count>MAX_LIVE_FIGURES)throw new HttpError(409,`Höchstens ${MAX_LIVE_FIGURES} Figuren gleichzeitig.`);
   const added:LiveFigure[]=[];
   for(let i=0;i<c.count;i++)added.push({id:crypto.randomUUID(),typeId:type.id,tierId:tier.id,label:nextLabel(template?.name||type.name,[...s.figures,...added]),stats,hurt:0,willpower:stats.willpower,blood:stats.bloodMax,note:'',imageFileId,createdAt:stamp});
   return {rev:s.rev+1,figures:[...s.figures,...added],requests:[...s.requests,c.requestId].slice(-30)};
  });
  return {figures:await present(a,state.figures)};
 }
 if(c.action==='update'){
  const p=c.patch;
  if(p.imageFileId!==undefined)await imageOwned(a,p.imageFileId);
  const state=await mutate(key,parseState,s=>{
   const f=s.figures.find(x=>x.id===c.id);if(!f)throw new HttpError(404,'Figur nicht gefunden.');
   const next={...f};
   if(p.label!==undefined)next.label=String(p.label).trim().slice(0,60)||f.label;
   if(p.hurt!==undefined){const max=healthOf(f.stats).length;if(!Number.isInteger(p.hurt)||p.hurt<0||p.hurt>max)throw new HttpError(400,`Gesundheit 0 bis ${max}.`);next.hurt=p.hurt;}
   if(p.willpower!==undefined){if(!Number.isInteger(p.willpower)||p.willpower<0||p.willpower>f.stats.willpower)throw new HttpError(400,`Willenskraft 0 bis ${f.stats.willpower}.`);next.willpower=p.willpower;}
   if(p.blood!==undefined){if(f.stats.bloodMax===null)throw new HttpError(400,'Diese Figur hat keinen Blutvorrat.');const blood=p.blood;if(blood===null||!Number.isInteger(blood)||blood<0||blood>f.stats.bloodMax)throw new HttpError(400,'Blutvorrat außerhalb des Bereichs.');next.blood=blood;}
   if(p.note!==undefined)next.note=String(p.note).slice(0,2000);
   if(p.imageFileId!==undefined)next.imageFileId=p.imageFileId;
   return {...s,rev:s.rev+1,figures:s.figures.map(x=>x.id===c.id?next:x)};
  });
  return {figures:await present(a,state.figures)};
 }
 if(c.action==='retire'){
  const state=await mutate(key,parseState,s=>({...s,rev:s.rev+1,figures:s.figures.filter(x=>x.id!==c.id)}));
  return {figures:await present(a,state.figures)};
 }
 // Asset links only reference files that already exist in the gallery; unlinking never deletes the file.
 const ak=assetsKey(a.campaignId);
 if(c.action==='linkAsset'){
  if(!typeById(c.typeId)||(c.tierId!==null&&!tierById(c.tierId)))throw new HttpError(400,'Unbekannte Figur oder Stufe.');
  await imageOwned(a,c.fileId);
  const label=c.label.trim().slice(0,80)||'Bild';
  const next=await mutate(ak,parseAssets,list=>{
   if(list.length>=300)throw new HttpError(409,'Zu viele Bildverknüpfungen.');
   if(list.some(x=>x.typeId===c.typeId&&x.fileId===c.fileId&&x.tierId===c.tierId))return list;
   return [...list,{id:crypto.randomUUID(),typeId:c.typeId,tierId:c.tierId as TierId|null,fileId:c.fileId,label,role:c.role}];
  });
  return {assets:next};
 }
 const next=await mutate(ak,parseAssets,list=>list.filter(x=>x.id!==c.assetId));
 return {assets:next};
}

/** One live figure for the table (GM only); used to put it on the stage like an NPC. */
export async function readFigure(a:Actor,sessionId:string,figureId:string){
 await gate(a,sessionId);
 const figure=parseState(await readRaw(figuresKey(a.campaignId,sessionId))).figures.find(f=>f.id===figureId);
 if(!figure)throw new HttpError(404,'Figur nicht gefunden.');
 // Figures inserted before the catalogue pictures were linked fall back to the full-body picture of their type.
 return figure.imageFileId?figure:{...figure,imageFileId:await linkedFullbody(a,figure.typeId,figure.tierId)};
}

/**
 * Combat writes a figure inside the batch of its roll (server/item-combat.ts). `write` returns a compare-and-swap for that
 * batch: `check` fails the whole batch when somebody changed the figures in between, so no shot is lost or counted twice.
 */
export async function figureForCombat(a:Actor,sessionId:string,figureId:string){
 await gate(a,sessionId);
 const key=figuresKey(a.campaignId,sessionId),raw=await readRaw(key),state=parseState(raw),figure=state.figures.find(f=>f.id===figureId);
 if(!figure||raw===null)throw new HttpError(404,'Figur nicht gefunden. Vielleicht wurde sie schon entfernt.');
 return {figure,write(patch:Partial<Pick<LiveFigure,'arms'|'hurt'>>){
  const next=JSON.stringify({...state,rev:state.rev+1,figures:state.figures.map(f=>f.id===figureId?{...f,...patch}:f)});
  return {update:database().prepare('UPDATE settings SET value=? WHERE key=? AND value=?').bind(next,key,raw),check:{exists:'EXISTS(SELECT 1 FROM settings WHERE key=? AND value=?)',args:[key,next]}};
 }};
}

/**
 * Catalogue pictures (Gegnerkatalog): the GM stores the half-body ("portrait") or full-body ("fullbody") picture of one figure
 * type in the private gallery (R2 + `files`, visibility "sl", section "figuren") and links it to the type. The link of the same
 * type and role is replaced; the previous file stays in the gallery (nothing is deleted). Uploading the same picture again
 * changes nothing. Players never get these files from here; the table shows a full-body picture only when the GM plays it.
 */
export async function storeFigureImage(a:Actor,bucket:R2Bucket,input:{typeId:string;role:'portrait'|'fullbody';name:string;mime:string;bytes:Uint8Array<ArrayBuffer>}){
 gmOnly(a);
 const type=typeById(input.typeId);if(!type)throw new HttpError(400,'Unbekannte Figur: '+input.typeId.slice(0,60));
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',input.bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
 const ak=assetsKey(a.campaignId),db=database();
 const current=figureImage(parseAssets(await readRaw(ak)).filter(x=>x.catalog),type.id,null,input.role);
 if(current){
  const f=await db.prepare('SELECT key FROM files WHERE id=? AND campaign_id=?').bind(current,a.campaignId).first<{key:string}>();
  const head=f?await bucket.head(f.key):null;
  if(head?.customMetadata?.sha256===digest)return {fileId:current,unchanged:true,assets:parseAssets(await readRaw(ak))};
 }
 const id=crypto.randomUUID(),key=`users/${a.id}/figuren/${id}`,role=input.role==='portrait'?'Halbkörper':'Ganzkörper';
 const ext=input.mime==='image/webp'?'webp':input.mime==='image/png'?'png':'jpg';
 await bucket.put(key,input.bytes,{httpMetadata:{contentType:input.mime},customMetadata:{sha256:digest}});
 try{
  await db.prepare('INSERT INTO files(id,campaign_id,owner_id,visibility,name,mime,size,key,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
   .bind(id,a.campaignId,a.id,'sl',`${type.name} · ${role}.${ext}`.slice(0,200),input.mime,input.bytes.length,key,new Date().toISOString()).run();
 }catch(e){await bucket.delete(key);throw e;}
 const assets=await mutate(ak,parseAssets,list=>{
  const rest=list.filter(x=>!(x.catalog&&x.typeId===type.id&&x.tierId===null&&x.role===input.role));
  if(rest.length>=300)throw new HttpError(409,'Zu viele Bildverknüpfungen.');
  return [...rest,{id:crypto.randomUUID(),typeId:type.id,tierId:null,fileId:id,label:`Katalog · ${role}`,role:input.role,catalog:true}];
 });
 return {fileId:id,unchanged:false,assets};
}
