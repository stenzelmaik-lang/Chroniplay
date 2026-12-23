import {storedWelcome} from '@/server/table-welcome';
import {tableWelcome} from '@/domain/table-welcome';
import {richTextFileIds,richTextToPlainText} from '@/domain/location-rich-text';
import {validatePreparationMedia} from './preparation-media';
import {readMaterial} from './table-materials';
import {database,gmOnly,HttpError,type Actor} from './access';
import {readLiveRoom,liveMembers,liveFile,isGmMembership,roomCrew} from './live-game';
import {checksActive,checksAvailable,type ChecksGateEnv} from '@/domain/live-checks';
import {archivedCheckRolls,liveEvents} from './live-commands';
import type {LiveEvent} from '@/domain/live-game';
import {loadEntities,loadEntitiesForIds} from './entities';
import {listScenes,readScene} from './story-scenes';
import {listThreads} from './plot-threads';
import {recordSceneRun} from './scene-play';
import {stateName,strandKinds,strandsForScene} from '@/domain/plot-threads';
import {preparedSession} from './story-preparation';
import {emptyScenePager,type SceneSummary} from '@/domain/story-scene';
import {regiePossibilities,regieTexts} from '@/domain/scene-possibilities';
import {defaultMood} from '@/domain/scene-workshop';
import {sceneLocationsFrom,type SceneLocationRow} from '@/domain/regie-locations';
import {moodBackdropIds,regieCast,regieMaterialUses,regieMoods,regieNpcBlockKinds,regieNpcBlocks,regieNpcFacts,regieNpcSummary,regieOverview,regiePassages,regiePlaceNotes} from '@/domain/regie-workshop';
async function sceneLocations(db:D1Database,campaignId:string,ids:string[],main:Set<string>){
 if(!ids.length)return [];
 const rows=(await db.prepare(`SELECT n.entity_id,n.location_id,n.level,n.revision,n.world_state,n.attributes,e.title FROM location_nodes n JOIN entities e ON e.campaign_id=n.campaign_id AND e.id=n.entity_id WHERE n.campaign_id=? AND n.entity_id IN (${ids.map(()=>'?').join(',')})`).bind(campaignId,...ids).all<SceneLocationRow>()).results;
 return sceneLocationsFrom(rows,ids,main);
}

import {liveSceneChoice} from '@/domain/session-overview';
import {eveningStatusProgress} from '@/domain/storyboard';
import type {RegieEvening} from '@/domain/regie-guide';
import {stageSchema,emptyStage,stageVisible,pagerVisible,changeStageObjects,stageSourceToken,stageMediaOf,startYoutube,youtubePlaylist,type StageCommand,type StageState,type StageObject,type StageBackdrop,type StageMusic} from '@/domain/live-stage';
import {reportForStoredV20Roll} from '@/domain/w10';
import {env} from 'cloudflare:workers';
import {participantPresence} from '@/domain/live-participants';
import {vitalsWithSeats} from './live-vitals';
import {storedTabletop} from './live-tabletop';
import {tabletopView} from '@/domain/live-tabletop';
import {materialStageSource,regieMaterials} from './material-stage';
import {readFigure} from './live-figures';
import {deliveriesForViewer,previewForViewer} from './live-deliveries';
import {archivePocket,pocketHolders,pocketItem,pocketRow,pocketSnapshot,removePocket,restorePocket} from './material-pocket';

export function storedStage(room:{stage?:unknown}):StageState{
 if(room.stage===undefined)return emptyStage();
 const parsed=stageSchema.safeParse(room.stage);if(!parsed.success)throw new HttpError(409,'Bühnenstand nicht unterstützt. Vorhandene Daten bleiben erhalten.');return parsed.data;
}
export async function stageRoom(a:Actor,sessionId:string){const value=await readLiveRoom(a,sessionId);if(!value.room.started||!value.room.open)throw new HttpError(409,'Spielabend ist nicht aktiv.');return value;}
export async function stageSource(a:Actor,id:string,kind:'entity'|'file'|'record'){
 if(kind==='record'&&id.startsWith('scene-whisper:')){
  gmOnly(a);const split=id.lastIndexOf(':'),scene=await readScene(database(),a,id.slice(14,split)),w=scene.document.whispers.find(w=>w.id===id.slice(split+1));
  if(!w||!w.recipientIds.length)throw new HttpError(400,'Wähle Empfänger für diesen Inhalt in der Szenenvorbereitung.');
  const imageIds=[...new Set([...w.fileIds,...richTextFileIds(w.text)])];
  if(imageIds.length>20)throw new HttpError(400,'Höchstens 20 Bilder je persönlichem Inhalt.');
  if(!richTextToPlainText(w.text).trim()&&!imageIds.length)throw new HttpError(400,'Dieser persönliche Inhalt ist noch leer.');
  await validatePreparationMedia(database(),a,[w.text],imageIds.map(id=>({id,kind:'image'})));
  return {title:w.title,kind:'document' as const,sourceId:id,sourceKind:kind,sourceVersion:scene.version,ownerId:a.id,documentContent:w.text,presentation:w.kind,recipients:w.recipientIds,
   ...(imageIds.length?{media:'pages' as const,pages:imageIds.map((fileId,i)=>({id:crypto.randomUUID(),fileId,title:'Bild '+(i+1)}))}:{})};
 }
  // Standard figures (live instances) appear on the table like an NPC; the picture is the file chosen for that instance,
  // else the catalogue's full-body picture of the figure type (readFigure). The catalogue's own picture files stay out of the
  // free media list below: they are played through their figure.
 if(kind==='record'&&id.startsWith('standard-figure:')){
  gmOnly(a);const split=id.lastIndexOf(':'),figure=await readFigure(a,id.slice(16,split),id.slice(split+1));
  if(!figure.imageFileId)throw new HttpError(400,'Wähle zuerst ein Bild für diese Figur.');
  const f=await liveFile(a,figure.imageFileId);if(!f.mime.startsWith('image/'))throw new HttpError(400,'Das Figurenbild muss ein Bild sein.');
  return {title:figure.label,kind:'npc' as const,sourceId:id,sourceKind:kind,ownerId:a.id,sourceFileId:f.id,media:stageMediaOf(f.mime)};
 }
 if(kind==='record'&&id.startsWith('scene-material:')){gmOnly(a);const split=id.lastIndexOf(':'),scene=await readScene(database(),a,id.slice(15,split)),material=scene.document.elements.find(e=>e.id===id.slice(split+1)&&e.material);
  // Spielmaterial 3.0: one table object with all files, the display asset states and the effect.
  if(material)return materialStageSource(a,scene,material,id);
  const element=scene.document.elements.find(e=>e.id===id.slice(split+1)&&e.kind==='handout'&&!e.fileId&&!e.referenceId);if(!element)throw new HttpError(404,'Vorbereitetes Handout nicht verfügbar.');return {title:element.title,kind:'document' as const,sourceId:id,sourceKind:kind,sourceVersion:scene.version,ownerId:a.id,documentContent:element.text};}
 if(kind==='record'){const m=await readMaterial(a,id);return {title:m.title,kind:'document' as const,sourceId:id,sourceKind:kind,sourceVersion:m.version,ownerId:m.ownerId,...(m.pages.length?{media:'pages' as const,pages:m.pages,...(m.text?{documentContent:m.text}:{})}:m.fileId?{sourceFileId:m.fileId,media:stageMediaOf((await liveFile(a,m.fileId)).mime),...(m.text?{documentContent:m.text}:{})}:{documentContent:m.text})};}
 gmOnly(a);
 if(kind==='file'){const f=await liveFile(a,id);if(!/^(image\/(jpeg|png|webp|gif)|application\/pdf|audio\/|video\/)/.test(f.mime))throw new HttpError(400,'Nicht unterstütztes Bühnenmedium.');return {title:f.name,kind:'document' as const,sourceId:id,sourceKind:kind,media:stageMediaOf(f.mime)};}
 const e=(await loadEntitiesForIds(database(),a.campaignId,[id])).find(e=>e.id===id);
 if(!e||!['NPC','HANDOUT'].includes(e.type))throw new HttpError(404,'Originalobjekt nicht verfügbar.');
 return {title:e.title,kind:e.type==='NPC'?'npc' as const:'document' as const,sourceId:e.id,sourceKind:kind,sourceVersion:e.version,sourceToken:await stageSourceToken(e)};
}
/** Private SL direction context for one prepared scene. GM only; never part of a player snapshot. */
export async function stageRegie(a:Actor,sessionId:string,sceneId:string){
 gmOnly(a);await stageRoom(a,sessionId);
 const db=database(),scene=await readScene(db,a,sceneId),d=scene.document;
 // Szene 2.0: cast members, scene places and material handovers reference the world too (mirrors may lag behind).
 const refs=[...new Set([d.placeId,...d.npcIds,...(d.cast||[]).map(c=>c.npcId),...(d.places||[]).map(p=>p.placeId),...(d.materialUses||[]).map(u=>u.byNpcId),...d.clueIds,...d.elements.map(e=>e.referenceId),...(d.insights||[]).map(i=>i.clueId)].filter(Boolean))];
 const fileIds=[...new Set([d.backdropFileId,...moodBackdropIds(d),...d.elements.map(e=>e.fileId)].filter(Boolean))];
 const [entities,files]=await Promise.all([loadEntitiesForIds(db,a.campaignId,refs),fileIds.length?db.prepare(`SELECT id,name,mime FROM files WHERE campaign_id=? AND id IN (${fileIds.map(()=>'?').join(',')})`).bind(a.campaignId,...fileIds).all<{id:string;name:string;mime:string}>():Promise.resolve({results:[] as {id:string;name:string;mime:string}[]})]);
 const entity=(id:string)=>entities.find(e=>e.id===id);
 const cast=regieCast(d),placeNotes=regiePlaceNotes(d),names=new Map(entities.map(e=>[e.id,e.title]));
 const npcIds=[...new Set([...(d.cast||[]).map(c=>c.npcId),...d.npcIds,...d.elements.filter(e=>e.kind==='person'&&entity(e.referenceId)?.type==='NPC').map(e=>e.referenceId)])];
 // NSC-Akten (Kommandozentrum): profile and SL blocks of the scene's NPCs. GM context only; never in a player snapshot.
 const npcEntityIds=npcIds.filter(id=>entity(id)?.type==='NPC');
 const npcBlocks=npcEntityIds.length?(await db.prepare(`SELECT entity_id,kind,content,position FROM entity_content_blocks WHERE campaign_id=? AND entity_id IN (${npcEntityIds.map(()=>'?').join(',')}) AND kind IN (${regieNpcBlockKinds.map(()=>'?').join(',')})`).bind(a.campaignId,...npcEntityIds,...regieNpcBlockKinds).all<{entity_id:string;kind:string;content:string;position:number}>()).results:[];
 const handoutIds=[...new Set([...d.clueIds,...d.elements.filter(e=>e.kind==='handout'&&e.referenceId).map(e=>e.referenceId)])];
 // Storyboard 2.0: prepared connections of this scene with the target titles (SL only, like the whole Regie context).
 const linkIds=[...new Set((d.board?.links||[]).map(l=>l.to))];
 const linkTitles=linkIds.length?(await db.prepare(`SELECT id,title FROM entities WHERE campaign_id=? AND type='SCENE' AND id IN (${linkIds.map(()=>'?').join(',')})`).bind(a.campaignId,...linkIds).all<{id:string;title:string}>()).results:[];
 const links=(d.board?.links||[]).map(l=>({to:l.to,title:linkTitles.find(t=>t.id===l.to)?.title||'',kind:l.kind,label:l.label,condition:l.condition}));
 // Phase 3: what plot threads have prepared for exactly this scene (open strands only). SL only; nothing is revealed.
 const pending=strandsForScene((await listThreads(db,a)).threads,scene.id).map(p=>({id:p.strand.id,thread:p.threadTitle,kind:strandKinds[p.strand.kind].label,title:p.strand.title,text:p.strand.text,state:stateName(p.strand),deadline:p.strand.deadline}));
 return {
  scene:{id:scene.id,version:scene.version,title:d.title,standardFigures:d.standardFigures,narration:d.narration,atmosphere:d.atmosphere,dialogueNotes:d.dialogueNotes,...regieTexts(d,names),visions:d.visions,gmNotes:d.gmNotes,possibilities:d.possibilities,links,pending},
  // Szene 2.0 workshop (SL only): overview, passages with their direction, and named moods.
  // Reaktionspult: the free texts as written plus insights, interaction cards and events as data, and where a moment of
  // this scene belongs (story and the latest run of this evening). SL only like the whole context.
  freeTexts:{interactions:d.interactions,secrets:d.secrets,possibleConsequences:d.possibleConsequences},
  possibilitiesData:regiePossibilities(d,names),
  play:{storyId:d.storyId||'',runId:[...scene.state.runs].reverse().find(r=>r.sessionId===sessionId)?.id||''},
  overview:regieOverview(d),passages:regiePassages(d),moods:regieMoods(d,new Map(files.results.map(f=>[f.id,{name:f.name,mime:f.mime}]))),
  place:entity(d.placeId)?{id:d.placeId,title:entity(d.placeId)!.title}:null,
  backdrop:files.results.filter(f=>f.id===d.backdropFileId&&f.mime.startsWith('image/')).map(f=>({fileId:f.id,name:f.name}))[0]||null,
  npcs:npcIds.flatMap(id=>{const e=entity(id);return e&&e.type==='NPC'?[{id,title:e.title,summary:regieNpcSummary(e.content),facts:regieNpcFacts(e.content),blocks:regieNpcBlocks(npcBlocks.filter(b=>b.entity_id===id)),gmBody:e.gmBody||'',image:'/api/live-stage/asset?sessionId='+encodeURIComponent(sessionId)+'&catalogId='+encodeURIComponent(id),cue:d.elements.filter(x=>x.referenceId===id).map(x=>x.text).join(''),...(cast.has(id)?{cast:cast.get(id)}:{})}]:[];}),
  handouts:[...d.elements.filter(e=>e.kind==='handout'&&!e.material&&!e.fileId&&!e.referenceId&&e.text.trim()).map(e=>({id:'scene-material:'+scene.id+':'+e.id,title:e.title,stageable:true,sourceKind:'record' as const})),...handoutIds.flatMap(id=>{const e=entity(id);return e&&['HANDOUT','CLUE'].includes(e.type)?[{id,title:e.title,stageable:e.type==='HANDOUT',sourceKind:'entity' as const}]:[];})],
  media:d.elements.flatMap(e=>{const f=!e.material&&files.results.find(f=>f.id===e.fileId);return f?[{id:e.id,title:e.title,kind:e.kind,text:e.text,fileId:f.id,name:f.name,mime:f.mime}]:[];}),
  notes:d.elements.filter(e=>!e.fileId&&!e.material&&!['person','handout','pager'].includes(e.kind)).map(e=>({id:e.id,kind:e.kind,title:e.title,text:e.text,...(e.kind==='check'&&e.check?{check:e.check}:{})})),
  // Prepared pager messages of this scene. Played from the Regie with the element id as message id, so each is sent once.
  pagers:d.elements.flatMap(e=>{if(e.kind!=='pager')return [];const p=e.pager||emptyScenePager();return [{id:e.id,title:e.title,sender:p.sender,text:p.text,priority:p.priority,recipientIds:p.recipientIds,cue:e.text}];}),
  // Prepared YouTube music (title and video id only).
  whispers:d.whispers,
  youtube:d.youtube||[],
  // Spielmaterial 3.0: every material of the scene as one object with its files, display asset and effect (GM only).
  materials:await (async()=>{const uses=regieMaterialUses(d,names);return (await regieMaterials(a,scene)).map(m=>uses.has(m.elementId)?{...m,use:uses.get(m.elementId)!}:m);})(),
  // Orte: the places of this scene with their state on site, so the Regie can switch it (open, closed, ...).
  // SL only like the whole context; switching uses the existing version-protected /api/locations/state route.
  locations:(await sceneLocations(db,a.campaignId,[...new Set([...(d.places||[]).map(p=>p.placeId),d.placeId].filter(Boolean))],new Set((d.places||[]).filter(p=>p.main).map(p=>p.placeId).concat(d.placeId?[d.placeId]:[])))).map(l=>placeNotes.has(l.id)?{...l,...placeNotes.get(l.id)!}:l),
 };
}
function diceEvent(e:LiveEvent,index:number,runId:string){
 return {
  id:e.id,sessionId:runId,sequence:e.sequence||index+1,revision:e.revision||1,kind:'roll' as const,
  authorId:e.authorId,authorName:e.authorName,at:e.at,status:e.closedShared?'closed_shared' as const:'settled_open' as const,
  roll:e.roll!,result:reportForStoredV20Roll(e.roll!,e.report),rulesVersion:e.rulesVersion,checkRef:e.checkRef,
  animationSeed:e.animationSeed||[...e.id.replaceAll('-','').matchAll(/.{8}/g)].map(m=>parseInt(m[0],16)),
 };
}
export async function stageSnapshot(a:Actor,sessionId:string,includeCatalog=false,includeTabletop=false){
 const {row,room}=await stageRoom(a,sessionId),stage=storedStage(room);
 const [events,members,{vitals,seats},deliveries,preview,tabletop]=await Promise.all([liveEvents(a,sessionId,room),liveMembers(a),vitalsWithSeats(a,room),deliveriesForViewer(a,sessionId),previewForViewer(a,sessionId),includeTabletop?storedTabletop(a,sessionId):null]);
 const rolls=events.filter(e=>e.kind==='roll'&&e.roll&&!e.hidden).sort((x,y)=>(x.sequence||0)-(y.sequence||0)||x.at.localeCompare(y.at)||x.id.localeCompare(y.id));
 const diceEvents=rolls.map((e,i)=>diceEvent(e,i,room.runId!));
 // Consequences, intended figures and the prepared origin are GM-only; liveEvents already strips them for players.
 const checksOn=checksActive(env as unknown as ChecksGateEnv,a.campaignId,room);
 // Switched off: no open checks are shown; stored rolls stay in the dice journal unchanged.
 const checks=!checksOn?[]:events.filter(e=>e.kind==='check'&&e.check&&!e.hidden).map(e=>({id:e.id,...e.check!,recipients:e.recipients,...(a.gm&&'gmHints' in e&&typeof e.gmHints==='string'?{gmHints:e.gmHints}:{}),...(a.gm&&e.consequences?{consequences:e.consequences}:{}),...(a.gm&&e.targetCharacterIds?{targetCharacterIds:e.targetCharacterIds}:{}),...(a.gm&&e.preparedId?{preparedId:e.preparedId}:{})}));
 const archived=(await archivedCheckRolls(a,room,checks.map(c=>c.id)))
  .filter(e=>e.roll).map((e,i)=>({...diceEvent(e,i,room.runId!),journalArchived:true}));
 const scene=events.findLast(e=>e.kind==='scene'&&!e.hidden),media=events.findLast(e=>e.kind==='media'&&!e.hidden);
 const catalog:{id:string;title:string;kind:string;sourceKind:'entity'|'file';image?:string;mime?:string}[]=[];
 let scenes:{id:string;title:string;image:string;version:number;storyId:string}[]=[],moreScenes:typeof scenes=[],evening:RegieEvening|null=null;
 if(a.gm&&includeCatalog){
  const [entities,files,availableScenes,preparation]=await Promise.all([loadEntities(database(),a.campaignId),database().prepare('SELECT id,name,mime FROM files WHERE campaign_id=? AND (owner_id=? OR visibility IN (\'group\',\'sl\')) AND key NOT LIKE \'users/%/figuren/%\' ORDER BY name LIMIT 300').bind(a.campaignId,a.id).all<{id:string;name:string;mime:string}>(),listScenes(database(),a,{search:false,backdrop:includeTabletop}),preparedSession(database(),a,sessionId).catch(()=>null)]);
  for(const e of entities.filter(e=>['NPC','HANDOUT'].includes(e.type)))catalog.push({id:e.id,title:e.title,kind:e.type==='NPC'?'npc':'document',sourceKind:'entity',...(e.type==='NPC'?{image:'/api/live-stage/asset?sessionId='+encodeURIComponent(sessionId)+'&catalogId='+encodeURIComponent(e.id)}:{})});
  for(const f of files.results)if(/^(image\/|application\/pdf|audio\/|video\/)/.test(f.mime))catalog.push({id:f.id,title:f.name,kind:'document',sourceKind:'file',mime:f.mime});
  const split=liveSceneChoice(sessionId,preparation?.view.document.sceneIds||[],availableScenes),card=(s:SceneSummary)=>({id:s.id,title:s.title,image:s.backdropFileId||'',version:s.version,storyId:s.storyId});
  scenes=split.session.map(card);moreScenes=split.more.map(card);
  // CP-001: preparation, calendar and live state are separate statements. A calendar entry only counts when it was
  // deliberately linked (registration of the played evening); nothing is matched by title or date.
  const progress=preparation?eveningStatusProgress(sessionId,preparation.view.document,availableScenes.filter(x=>!x.archived)):null;
  const appointment=await database().prepare("SELECT t.title,COALESCE(json_extract(t.body,'$.date'),'') AS date FROM played_sessions p JOIN records t ON t.id=p.appointment_id AND t.campaign_id=p.campaign_id AND t.kind='termine' WHERE p.campaign_id=? AND p.session_record_id=? ORDER BY p.registered_at DESC LIMIT 1").bind(a.campaignId,sessionId).first<{title:string;date:string}>().catch(()=>null);
  evening={startedAt:room.startedAt||'',appointment:appointment?{title:appointment.title,date:String(appointment.date||'')}:null,
   prepared:preparation&&progress?{title:preparation.view.document.title,date:preparation.view.document.date,status:preparation.view.document.status,ready:progress.ready,total:progress.total}:null};
 }
 const version=stage.version,diceRevision=rolls.length+rolls.reduce((n,e)=>n+(e.revision||1),0);
 // Szene 00 · Begrüßung: shown on the empty stage. Players get title, text and an image key, never the file id.
 const welcomeRow=await storedWelcome(database(),a.campaignId,sessionId),welcomeView=tableWelcome(welcomeRow?.document||null,room.title||'');
 const welcome={title:welcomeView.title,text:welcomeView.text,prepared:welcomeView.prepared,image:welcomeView.image?'w'+(welcomeRow?.version||0):null};
 return {principal:{id:a.id,gm:a.gm,role:a.role},version,catalogIncluded:includeCatalog,cursor:row.version+':'+(welcomeRow?.version||0)+':'+diceRevision+':'+checks.length+':'+(checks.at(-1)?.id||'')+':'+(scene?.id||'')+':'+(media?.id||'')+':'+(media?.index||0),sessionId,runId:room.runId,title:room.title||'Spielabend',scene:scene?.scene?.id||'',sharedScene:scene?.scene?.id||'',preview:false,sceneInfo:scene?.scene,sceneEventId:scene?.id,media,checks,checksEnabled:checksOn,
  // GM only: the release switch of this evening; players never learn whether a campaign is in the alpha.
  ...(a.gm&&checksAvailable(env as unknown as ChecksGateEnv,a.campaignId)?{checksSwitch:{on:checksOn}}:{}),
  // The backdrop belongs to the whole round; its file is only served through the stage asset route.
  // The key only changes with the image, so moving table objects never reloads or re-animates the backdrop.
  welcome,
  backdrop:stage.backdrop?{title:stage.backdrop.title,key:stage.backdrop.fileId.slice(0,12),...(stage.backdrop.transition?{transition:stage.backdrop.transition}:{}),...(a.gm?{fileId:stage.backdrop.fileId}:{})}:null,stageSceneId:a.gm?stage.sceneId||'':undefined,
  objects:stage.objects.filter(o=>stageVisible(o,a)),board:room.elements,boardEpoch:room.epoch,boardLocked:!!room.boardLocked,
  ...(a.gm?{campaignCrew:members.map(m=>({id:m.id,name:m.name,gm:isGmMembership(m.membershipRole),presence:participantPresence(m.id,room.peers,room.away)}))}:{}),
  crew:roomCrew(room,members).map(({membershipRole,...m})=>({...m,...(a.gm&&isGmMembership(membershipRole)?{gm:true}:{}),avatar:m.hasAvatar?'/api/live-participants?view=avatar&sessionId='+encodeURIComponent(sessionId)+'&memberId='+encodeURIComponent(m.id):null,presence:participantPresence(m.id,room.peers,room.away),initials:m.name.split(/\s+/).map(s=>s[0]).join('').slice(0,2),role:m.id===a.id?(a.gm?'Spielleitung':'Spieler'):'Teilnehmer'})),scenes,moreScenes,catalog,...(evening?{evening}:{}),
  dice:{sessionId:room.runId!,epoch:room.diceEpoch??0,revision:diceRevision,events:diceEvents},
  ...(archived.length?{archivedCheckRolls:archived}:{}),
  // Character condition values: own and explicitly released characters only; GM sees the whole table.
  vitals,
  // Visions and personal messages: a player gets only own active deliveries (no internal title, no other recipients).
  ...(deliveries?{deliveries}:{}),...(preview?{tablePreview:preview}:{}),
  // Table-wide atmosphere and pager messages. Players get only their own pagers, without the recipient list.
  effects:stage.effects||[],
  music:stage.music?{title:stage.music.title,key:stage.music.key,...(a.gm?{fileId:stage.music.fileId}:{})}:null,
  // YouTube music runs for the whole round; every viewer loads the embed only after their own consent.
  // Players get only the play state: current track, playlist ids for looping, play/pause and the base volume.
  youtube:stage.youtube?(()=>{const p=youtubePlaylist(stage.youtube);return {videoId:stage.youtube.videoId,title:stage.youtube.title,key:stage.youtube.key,tracks:p.tracks,index:p.index,playing:p.playing,volume:p.volume,label:p.label};})():null,
  // Players learn only whether they themselves read and acknowledged; GMs get recipients, all reads and acknowledgements.
  notice:stage.notice||null,
  pagers:(stage.pagers||[]).filter(p=>pagerVisible(p,a)).map(p=>a.gm?p:{id:p.id,text:p.text,at:p.at,...(p.title?{title:p.title}:{}),...(p.sender?{sender:p.sender}:{}),...(p.priority?{priority:p.priority}:{}),read:!!p.reads?.some(x=>x.id===a.id)||!!p.acks?.some(x=>x.id===a.id),acknowledged:!!p.acks?.some(x=>x.id===a.id)}),
  // Places of the figures and the own dice tray, only for the tabletop view; without it the answer stays as it was.
  ...(includeTabletop?{tabletop:tabletopView(tabletop,a.id,vitals.round.map(c=>c.id),seats,roomCrew(room,members).map(m=>m.id))}:{})};
}
export async function stageMutation(a:Actor,sessionId:string,runId:string,expectedVersion:number,c:StageCommand){
 const {row,room}=await stageRoom(a,sessionId),state=storedStage(room);
 if(runId!==room.runId||state.version!==expectedVersion)throw new HttpError(409,'Die Bühne wurde inzwischen geändert. Bitte aktualisieren.');
 if(c.action==='take'||c.action==='play'||c.action==='reclaim')return pocketMutation(a,row,runId,state,c);
 if(c.action==='add'&&c.sourceId?.startsWith('scene-whisper:'))gmOnly(a);
 // A prepared material exists once: while a player carries it, it cannot be laid out a second time.
 if(c.action==='add'&&c.sourceId?.startsWith('scene-material:')){const holder=(await pocketHolders(a,[c.sourceId])).get(c.sourceId);if(holder)throw new HttpError(409,'Dieses Material trägt gerade '+holder.name+' bei sich. Hol es in der Regie zurück, um es neu aufzulegen.');}
 if((c.action==='visibility'||c.action==='add'||c.action==='pager')&&c.recipients?.length){const eligible=roomCrew(room,await liveMembers(a));if(c.recipients.some(id=>!eligible.some(m=>m.id===id)))throw new HttpError(400,'Zielperson ist nicht in dieser Runde.');}
 const source=c.action==='add'&&c.kind!=='note'?await stageSource(a,c.sourceId||'',c.sourceKind||'entity'):undefined;
 if(c.action==='add'&&source&&'presentation' in source&&source.presentation){
  if(c.sourceVersion!==source.sourceVersion)throw new HttpError(409,'Die Vorbereitung wurde geaendert. Lade die Regie neu.');
  c={...c,visible:true,recipients:source.recipients};
  const eligible=roomCrew(room,await liveMembers(a));
  if(source.recipients.some(id=>!eligible.some(m=>m.id===id)))throw new HttpError(400,'Ein vorbereiteter Empfänger nimmt nicht an dieser Runde teil. Passe die Vorbereitung an.');
 }
 if(c.action==='add'&&source&&source.kind!==c.kind)throw new HttpError(400,'Objekttyp passt nicht zur Quelle.');
 let backdrop:StageBackdrop|null=null,scenePlaylist:{tracks:{videoId:string;title:string}[];label:string}|null=null,sceneEffects:StageState['effects']|null=null;
 if(c.action==='backdrop'||c.action==='activateScene'){
  gmOnly(a);
  const sceneDocument=c.action==='activateScene'?(await readScene(database(),a,c.sceneId)).document:null;
  // Szene 2.0: the scene's default mood is its whole atmosphere, so its effects start with the scene as well.
  // Scenes without named moods keep the running effects, as before.
  if(sceneDocument?.moods?.length)sceneEffects=[...(defaultMood(sceneDocument.moods)?.effects||[])];
  if(sceneDocument?.youtube?.length)scenePlaylist={tracks:sceneDocument.youtube.map(t=>({videoId:t.videoId,title:t.title||'Ambiente'})),label:sceneDocument.title};
  const fileId=c.action==='backdrop'?c.fileId:sceneDocument?.backdropFileId||null;
  const sceneId=c.action==='activateScene'?c.sceneId:state.sceneId||'';
  // The stage image always comes from the running scene: its Szenenbild or one of its prepared backdrop materials.
  if(c.action==='backdrop'&&fileId){
   const running=sceneId?(await readScene(database(),a,sceneId).catch(()=>null))?.document:null;
   // Szene 2.0: the pictures of the scene's named moods count as its Szenenbild too.
   const allowed=running?[running.backdropFileId,...moodBackdropIds(running),...running.elements.flatMap(e=>e.material?.type==='backdrop'?e.material.files.map(f=>f.fileId):[])].filter(Boolean):[];
   if(!allowed.includes(fileId))throw new HttpError(400,'Das Bühnenbild kommt immer aus der laufenden Szene. Starte die passende Szene oder lege das Bild als Szenenbild fest.');
  }
  if(fileId){const f=await liveFile(a,fileId);if(!f.mime.startsWith('image/'))throw new HttpError(400,'Das Szenenbild muss ein Bild sein.');backdrop={fileId:f.id,title:f.name,sceneId,...(c.action==='backdrop'&&c.transition&&c.transition!=='fade'?{transition:c.transition}:{})};}
 }
 let music:StageMusic|null=null;
 if(c.action==='music'&&c.fileId){
  gmOnly(a);const f=await liveFile(a,c.fileId);if(!f.mime.startsWith('audio/'))throw new HttpError(400,'Hintergrundmusik muss eine Audiodatei sein.');
  // A fresh key per start lets every player restart the track, even when the same file is chosen again.
  music={fileId:f.id,title:f.name,key:crypto.randomUUID().replaceAll('-','').slice(0,16)};
 }
 let next:StageState;try{next=changeStageObjects(state,a,c,source,backdrop,music);}catch(e){if(e instanceof Error&&'status' in e)throw new HttpError(Number(e.status),e.message);throw new HttpError(400,'Ungültige Bühnenaktion.');}
 // The scene change ends both background sources. A prepared playlist starts in the same update.
 // Carry over the base volume when switching straight from another YouTube playlist.
 if(c.action==='activateScene'&&sceneEffects)next={...next,effects:sceneEffects};
 if(c.action==='activateScene'&&scenePlaylist){
  next=startYoutube({...next,youtube:state.youtube},scenePlaylist.tracks,{label:scenePlaylist.label,sceneId:c.sceneId});
 }
 const sourceGuard=source?.sourceKind==='record'&&!source.sourceId.startsWith('scene-material:')&&!source.sourceId.startsWith('scene-whisper:')&&!source.sourceId.startsWith('standard-figure:')?" AND EXISTS (SELECT 1 FROM records prepared WHERE prepared.id=? AND prepared.campaign_id=? AND prepared.owner_id=? AND prepared.version=?)":"";
 const sourceBindings=sourceGuard&&source?[source.sourceId,a.campaignId,a.id,source.sourceVersion!]:[];
 const whisperGuard=source&&'presentation' in source&&source.presentation?" AND EXISTS (SELECT 1 FROM entities prepared WHERE prepared.id=? AND prepared.campaign_id=? AND prepared.version=?)":'';
 const whisperBindings=whisperGuard&&source?[source.sourceId.slice(14,source.sourceId.lastIndexOf(':')),a.campaignId,source.sourceVersion!]:[];
 const result=await database().prepare("UPDATE records SET body=json_set(body,'$.stage',json(?)),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND json_extract(body,'$.runId')=? AND json_extract(body,'$.open')=1"+sourceGuard+whisperGuard).bind(JSON.stringify(next),new Date().toISOString(),row.id,a.campaignId,row.version,runId,...sourceBindings,...whisperBindings).run();
 if(!result.meta.changes)throw new HttpError(409,'Spielstand inzwischen geändert. Deine Änderung wurde nicht überschreibend gespeichert.');
 // Storyboard 2.0, Phase 4: starting a scene on the table records the actual play (scene runs of this evening).
 if(c.action==='activateScene')await recordSceneRun(a,sessionId,state.sceneId||'',c.sceneId,(await preparedSession(database(),a,sessionId).catch(()=>null))?.view.document.title||'');
}
export type StageRow=Awaited<ReturnType<typeof stageRoom>>['row'];
export async function saveStage(a:Actor,row:StageRow,runId:string,next:StageState){
 const result=await database().prepare("UPDATE records SET body=json_set(body,'$.stage',json(?)),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND json_extract(body,'$.runId')=? AND json_extract(body,'$.open')=1").bind(JSON.stringify(next),new Date().toISOString(),row.id,a.campaignId,row.version,runId).run();
 if(!result.meta.changes)throw new HttpError(409,'Spielstand inzwischen geändert. Deine Änderung wurde nicht überschreibend gespeichert.');
}
/**
 * Pocketing (see material-pocket.ts). take: a player puts a released, pocketable material into their inventory and
 * it leaves the table. play: the holder lays it on the table again (owned by them, for the whole round). reclaim:
 * the GM takes a carried material back. Every step undoes its inventory part if the table could not be saved.
 */
async function pocketMutation(a:Actor,row:StageRow,runId:string,state:StageState,c:Extract<StageCommand,{action:'take'|'play'|'reclaim'}>){
 const notice=(text:string)=>({id:crypto.randomUUID().replaceAll('-','').slice(0,16),text:text.slice(0,240),at:new Date().toISOString()});
 if(c.action==='reclaim'){gmOnly(a);await archivePocket(a,c.itemId);return;}
 if(c.action==='take'){
  const o=state.objects.find(x=>x.id===c.id&&stageVisible(x,a));
  if(!o||o.kind==='note'||!o.material)throw new HttpError(404,'Dieses Material liegt nicht mehr auf dem Tisch.');
  if(o.material.takeable===false)throw new HttpError(403,'Dieses Material kann man nicht einstecken.');
  if(o.visibility!=='group')throw new HttpError(403,'Dieses Material ist noch nicht freigegeben.');
  const {itemId,characterName}=await pocketItem(a,o);
  const next=stageSchema.parse({...state,version:state.version+1,objects:state.objects.filter(x=>x.id!==o.id),notice:notice(characterName+' hat „'+o.title+'“ eingesteckt.')});
  try{await saveStage(a,row,runId,next);}catch(e){await removePocket(a,itemId);throw e;}
  return;
 }
 if(a.gm)throw new HttpError(403,'Eingesteckte Gegenstände legt nur ihr Besitzer aus.');
 const item=await pocketRow(a,c.itemId);
 if(item.owner_id!==a.id)throw new HttpError(404,'Eingesteckter Gegenstand nicht gefunden.');
 const s=pocketSnapshot(item)!;
 const holder=(await database().prepare("SELECT title FROM records WHERE id=json_extract(?,'$.characterId') AND campaign_id=?").bind(item.body,a.campaignId).first<{title:string}>())?.title||'Jemand';
 const placed={...s,id:crypto.randomUUID(),rect:{x:.39,y:.28,w:.22,h:.36},visibility:'group' as const,recipients:null,ownerId:a.id};
 const next=stageSchema.parse({...state,version:state.version+1,objects:[...state.objects,placed],notice:notice(holder+' legt „'+s.title+'“ auf den Tisch.')});
 await archivePocket(a,c.itemId);
 try{await saveStage(a,row,runId,next);}catch(e){await restorePocket(a,c.itemId);throw e;}
}
export async function stageAsset(a:Actor,sessionId:string,objectId:string,catalogId?:string,page?:number,extra:{state?:string;sound?:boolean}={}):Promise<{fileId?:string;path?:string;text?:string;title:string;pages?:{title:string}[]}>{
 const {room}=await stageRoom(a,sessionId);let o:Exclude<StageObject,{kind:'note'}>|undefined;
 if(objectId==='backdrop'&&!catalogId){const b=storedStage(room).backdrop;if(!b)throw new HttpError(404,'Kein Szenenbild aktiv.');return {fileId:b.fileId,title:b.title};}
 // Szene 00 · Begrüßung: its image belongs to the whole round while the stage is empty; never a stage backdrop.
 if(objectId==='welcome'&&!catalogId){const w=await storedWelcome(database(),a.campaignId,room.sessionId);if(!w?.document.imageFileId)throw new HttpError(404,'Kein Begrüßungsbild hinterlegt.');const f=await database().prepare('SELECT id,mime FROM files WHERE id=? AND campaign_id=?').bind(w.document.imageFileId,a.campaignId).first<{id:string;mime:string}>();if(!f||!f.mime.startsWith('image/'))throw new HttpError(404,'Begrüßungsbild nicht verfügbar.');return {fileId:f.id,title:w.document.title||'Begrüßung'};}
 // Background music belongs to the whole round, like the backdrop.
 if(objectId==='music'&&!catalogId){const m=storedStage(room).music;if(!m)throw new HttpError(404,'Keine Hintergrundmusik aktiv.');return {fileId:m.fileId,title:m.title};}
 if(catalogId){gmOnly(a);const s=await stageSource(a,catalogId,'entity');o={id:'preview',...s,rect:{x:0,y:0,w:.2,h:.4},visibility:'sl',recipients:null};}
 else {const found=storedStage(room).objects.find(o=>o.id===objectId&&stageVisible(o,a));if(found&&found.kind!=='note')o=found;}
 if(!o)throw new HttpError(404,'Bühnenobjekt nicht verfügbar.');
 // Display asset states and the effect sound of a material are served through the visible object only.
 if(extra.state!==undefined||extra.sound){
  const fileId=extra.sound?o.material?.soundFileId:o.material?.states.find(s=>s.key===extra.state)?.fileId;
  if(!fileId)throw new HttpError(404,'Darstellung nicht verfügbar.');return {fileId,title:o.title};
 }
 if(o.sourceKind==='record'){if(o.pages?.length){if(page===undefined)return {title:o.title,pages:o.pages.map(p=>({title:p.title})),text:o.documentContent};const p=o.pages[page];if(!p)throw new HttpError(404,'Handoutseite nicht verfügbar.');return {fileId:p.fileId,title:p.title||o.title};}if(page!==undefined)throw new HttpError(404,'Dieses Dokument hat keine Einzelseiten.');if(o.sourceFileId)return {fileId:o.sourceFileId,title:o.title};return {text:o.documentContent||'',title:o.title};}
 if(o.sourceKind==='file')return {fileId:o.sourceId,title:o.title};
 const e=(await loadEntitiesForIds(database(),a.campaignId,[o.sourceId])).find(e=>e.id===o!.sourceId);
 if(!e)throw new HttpError(404,'Originalobjekt nicht verfügbar.');
 // Publication applies to the reviewed original version. Later SL edits must
 // never silently release new private text or a newly attached secret image.
 if(o.sourceVersion!==e.version)throw new HttpError(409,'Original wurde geändert. Die SL muss es erneut auflegen und ausdrücklich freigeben.');
 // Legacy fallbacks can change independently of the Entity revision.
 if(o.sourceToken!==await stageSourceToken(e))throw new HttpError(409,'Aufgelegter Inhalt wurde geändert. Bitte erneut ausdrücklich freigeben.');
 if(o.kind==='document')return {text:typeof e.content.text==='string'?e.content.text:'',title:o.title};
 const image=String(e.content.image_primary||e.content.image||'');
 if(/^\/images\/[a-zA-Z0-9._-]+$/.test(image))return {path:image,title:o.title};
 const match=/^\/api\/files\?id=([a-zA-Z0-9_-]+)$/.exec(image);
 if(match){const f=await database().prepare('SELECT id,mime FROM files WHERE id=? AND campaign_id=?').bind(match[1],a.campaignId).first<{id:string;mime:string}>();if(f?.mime.startsWith('image/'))return {fileId:f.id,title:o.title};}
 throw new HttpError(404,'Für diese Figur ist kein Bühnenbild hinterlegt.');
}
