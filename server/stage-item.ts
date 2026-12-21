import {database,HttpError,type Actor} from './access';
import {characterRecord,itemRows,ownItem,parseItem} from './inventory';
import {saveStage,stageRoom,storedStage} from './live-stage';
import {stageSchema,type StageObject} from '@/domain/live-stage';

/**
 * Ausrüstung am Spieltisch: a player shows one carried item to the whole round (use=false) or uses it (use=true).
 * The item stays in the inventory (nothing is archived, unlike pocketed table material); the table gets a card the
 * owner can arrange and take away again. Showing the same item again refreshes its card instead of adding a second.
 * What lies in storage is not with the character and cannot be shown. A bag shows its contents on the card.
 */
/** Shown items lie side by side across the middle of the table, a second row a little lower. */
const slot=(n:number)=>({x:.2+(n%4)*.19,y:.22+(Math.floor(n/4)%3)*.08,w:.18,h:.44});
/** Waffen tragen Werte und Knöpfe auf der Karte und brauchen mehr Höhe. */
const weaponSlot=(n:number)=>({x:[.3,.5,.7,.1][n%4],y:.11+(Math.floor(n/4)%3)*.05,w:.18,h:.56});
export async function showStageItem(a:Actor,sessionId:string,itemId:string,use:boolean){
 if(a.gm)throw new HttpError(403,'Die Spielleitung legt Gegenstände über die Regie auf.');
 const db=database(),row=await ownItem(db,a,itemId);
 if(row.owner_id!==a.id)throw new HttpError(404,'Eigener Gegenstand nicht gefunden.');
 const item=parseItem(row);
 if(!item||item.lifecycleStatus!=='ACTIVE')throw new HttpError(404,'Dieser Gegenstand ist nicht mehr in deiner Ausrüstung.');
 const all=(await itemRows(db,a,item.characterId)).map(parseItem).filter((i):i is NonNullable<typeof i>=>!!i&&i.lifecycleStatus==='ACTIVE');
 const parent=item.parentContainerId?all.find(i=>i.id===item.parentContainerId):undefined;
 if(item.location==='STORED'||parent?.location==='STORED')throw new HttpError(409,'Was im Lager liegt, hast du nicht dabei. Nimm es zuerst mit.');
 const holder=(await characterRecord(db,a,item.characterId)).title||a.name;
 const contents=item.container?all.filter(i=>i.parentContainerId===item.id).map(i=>(i.quantity>1?i.quantity+'× ':'')+i.name).slice(0,40):undefined;
 for(let attempt=0;attempt<2;attempt++){
  const {row:stageRow,room}=await stageRoom(a,sessionId),state=storedStage(room);
  const existing=state.objects.find((o):o is Exclude<StageObject,{kind:'note'}>=>o.kind!=='note'&&o.item?.itemId===item.id);
  const image=!item.catalogAssetPath&&item.imageFileId?{media:'image' as const,sourceFileId:item.imageFileId}:{};
  const placed:Exclude<StageObject,{kind:'note'}>={id:existing?.id||crypto.randomUUID(),kind:'document',title:item.name.slice(0,200),rect:existing?.rect||(item.category==='Waffe'?weaponSlot:slot)(state.objects.filter(o=>o.kind!=='note'&&o.item).length),
   visibility:'group',recipients:null,sourceId:item.id,sourceKind:'record',ownerId:a.id,...(item.description?{documentContent:item.description.slice(0,50000)}:{}),...image,
   item:{itemId:item.id,holder:holder.slice(0,200),category:item.category,quantity:item.quantity,...(item.catalogAssetPath&&/^\/[A-Za-z0-9/_.-]{1,300}$/.test(item.catalogAssetPath)?{assetPath:item.catalogAssetPath}:{}),...(use?{used:true}:{}),...(contents?{contents}:{})}};
  if(!existing&&state.objects.length>=160)throw new HttpError(409,'Auf dem Tisch ist kein Platz mehr. Die SL muss erst etwas abräumen.');
  const objects=existing?state.objects.map(o=>o.id===existing.id?placed:o):[...state.objects,placed];
  const text=use?holder+' setzt „'+item.name+'“ ein.':holder+' zeigt „'+item.name+'“.';
  const next=stageSchema.parse({...state,version:state.version+1,objects,notice:{id:crypto.randomUUID().replaceAll('-','').slice(0,16),text:text.slice(0,240),at:new Date().toISOString()}});
  try{await saveStage(a,stageRow,room.runId||'',next);return;}
  catch(e){if(!(e instanceof HttpError)||e.status!==409||attempt)throw e;}
 }
}
