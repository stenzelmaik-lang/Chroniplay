"use client";
/* eslint-disable @next/next/no-img-element -- Authenticated GM media must never use a public optimization proxy. */
import {materialStageText} from '@/domain/regie-guide';
import {useEffect,useRef,useState} from 'react';
import {Eye,EyeOff,UserPlus,FilePlus2,Lock,Clapperboard,Image as ImageIcon,FileText,Music,Film,Search,X,RotateCcw} from 'lucide-react';
import {RegieMaterials} from '../material/regie-materials';
import {DeliveryDesk} from './delivery-desk';
import {api} from '../api-client';
import {RichTextView} from '../rich-text';
import {LivePdf} from '../live-pdf';
import type {RegieContext,StageObject} from './types';
import styles from './regie.module.css';
import {ThumbImage} from '../file-thumb';
import {CheckDesk,ChecksSwitch} from './check-issue-form';
import {pendingTargets,isTablePlayer} from '@/domain/live-checks';

import {RegiePlayers} from './regie-players';
import {RegieLinks} from './regie-links';
import {RegieCastRole,RegieMoods,RegieNpcDossier,RegieOverviewBox,RegiePassages} from './regie-workshop';
import {moodCommands} from '@/domain/regie-workshop';
export const regieTabs=[['narration','Erzählung'],['atmosphere','Atmosphäre'],['dialogue','Dialoge'],['interactions','Interaktionen'],['players','Spieler am Tisch'],['checks','Proben'],['whispers','Visionen & Briefe'],['secrets','Geheimnisse'],['consequences','Folgen'],['notes','SL-Notizen'],['material','Material']] as const;
export type RegieTab=typeof regieTabs[number][0];

type Props={deliveryBusy:boolean;crew:import('./types').Snapshot['crew'];onCommand:(body:Record<string,unknown>)=>unknown;onIssue:(body:Record<string,unknown>,audience:string[]|null)=>Promise<boolean>;checksEnabled:boolean;checksSwitch?:{on:boolean};checkState?:{checks:NonNullable<import('./types').Snapshot['checks']>;events:import('./types').DiceEvent[];figures?:{id:string;ownerId:string;title:string}[];onShow:(id:string)=>void};sessionId:string;sceneId:string;tab:RegieTab;onTab:(tab:RegieTab)=>void;busy:boolean;audience:string;
 onShowScene:(id:string)=>void;onShowMedia:(fileId:string)=>void;onStage:(kind:'npc'|'document',sourceId:string,sourceKind?:'entity'|'record')=>void;
 table:{objects:StageObject[];backdrop:string;backdropFileId:string;activeScene:string};
 onPlace:(sourceId:string,sourceKind:'entity'|'file'|'record',title?:string)=>void;onRemove:(objectId:string)=>void;onBackdrop:(fileId:string|null)=>void;onActivate:(sceneId:string)=>void;
 a?:import('@/domain/types').Actor;vitals?:import('./types').VitalsSnapshot;onVitals?:(action:import('./vitals').VitalsAction)=>Promise<boolean>};
type Media=RegieContext['media'][number];
const groups:[string,string,(m:Media)=>boolean,typeof ImageIcon][]=[
 ['Bilder · Polaroids','Fotos, die du als Bildkarte auf den Tisch legst.',m=>m.mime.startsWith('image/'),ImageIcon],
 ['Handouts & Dokumente','Briefe, Befehle, Akten als Lesefassung.',m=>m.mime==='application/pdf',FileText],
 ['Audio','Erscheint als Kassettenrekorder; jeder regelt seine Lautstärke.',m=>m.mime.startsWith('audio/'),Music],
 ['Video','Erscheint auf einem alten Bildschirm.',m=>m.mime.startsWith('video/'),Film],
];

/** Where an item currently is: prepared only, SL-only on the table, or released to whom. */
/** CP-001: the same three states everywhere in the Regie: hinterlegt, only for the GM on the table, visible for whom. */
export function tableState(o:StageObject|undefined,names:(id:string)=>string=()=>'Spieler'){return materialStageText(o&&o.kind!=='note'?o:null,false,names);}

function Text({value,empty}:{value:string;empty:string}){return value.trim()?<RichTextView value={value} readable flowing className={styles.prose}/>:<p className={styles.empty}>{empty}</p>;}

/** Private direction drawer. Reading never publishes; every release is a separate, labelled action. */
/**
 * Live backdrop choice. The stage image always comes from the running scene (its Szenenbild); other gallery images
 * are never offered. Props like a book or an envelope are display assets of a material and go on the table instead.
 */
export function BackdropChoice({current,sceneImages,busy,onChoose}:{current:string;sceneImages:{id:string;title:string}[];busy:boolean;onChoose:(fileId:string)=>void}){
 const tile=(img:{id:string;title:string})=><li key={img.id}><button type="button" disabled={busy||current===img.id} aria-pressed={current===img.id} aria-label={'Als Hintergrund: '+img.title} onClick={()=>onChoose(img.id)}><ThumbImage id={img.id}/><span>{current===img.id?'Aktiv · ':''}{img.title}</span></button></li>;
 return sceneImages.length?<ul className={styles.backdropGrid} aria-label="Szenenbild">{sceneImages.map(tile)}</ul>:<p className={styles.empty}>Für diese Szene ist kein Szenenbild vorbereitet. Lege es in der Szene unter Atmosphäre fest.</p>;
}

/** Pictures the Regie may put on the stage for one scene: its Szenenbild and the pictures of its named moods (Szene 2.0). */
export function sceneBackdrops(context:Pick<RegieContext,'backdrop'|'moods'>):{id:string;title:string}[]{
 const out=context.backdrop?[{id:context.backdrop.fileId,title:'Szenenbild · '+context.backdrop.name}]:[];
 for(const m of context.moods||[])if(m.backdrop&&!out.some(x=>x.id===m.backdrop!.fileId))out.push({id:m.backdrop.fileId,title:'Stimmung · '+m.name});
 return out;
}

export function Regie({crew,onCommand,onIssue,checksEnabled,checksSwitch,checkState,sessionId,sceneId,tab,onTab,busy,audience,onShowScene,onShowMedia,onStage,table,onPlace,onRemove,onBackdrop,onActivate,a,vitals,onVitals}:Props){
 const [preview,setPreview]=useState<Media|null>(null),previewDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(preview&&!previewDialog.current?.open)previewDialog.current?.showModal();},[preview]);
 // Loaded scenes stay cached for the evening: switching back costs no request.
 const [contexts,setContexts]=useState<Record<string,RegieContext>>({}),[failed,setFailed]=useState<{id:string;message:string}|null>(null);
 const known=!!contexts[sceneId];
 useEffect(()=>{
  if(!sceneId||known)return;
  let current=true;
  api<RegieContext>('/api/live-stage?sessionId='+encodeURIComponent(sessionId)+'&regie='+encodeURIComponent(sceneId))
   .then(context=>{if(current)setContexts(old=>({...old,[sceneId]:context}));})
   .catch(issue=>{if(current)setFailed({id:sceneId,message:(issue as Error).message});});
  return()=>{current=false;};
 },[sessionId,sceneId,known]);
 // Returning from the preparation (other tab or window) refreshes the open scene, like the Regie window does.
 // Without this, edits made during the evening stayed invisible here and prepared deliveries failed as outdated.
 useEffect(()=>{
  if(!sceneId)return;
  let current=true;
  const reload=()=>void api<RegieContext>('/api/live-stage?sessionId='+encodeURIComponent(sessionId)+'&regie='+encodeURIComponent(sceneId))
   .then(context=>{if(current){setContexts(old=>({...old,[sceneId]:context}));setFailed(null);}}).catch(()=>{/* keep the loaded reading */});
  window.addEventListener('focus',reload);
  return()=>{current=false;window.removeEventListener('focus',reload);};
 },[sessionId,sceneId]);
 if(!sceneId)return <p className={styles.empty}>Wähle unter „Szenen“ eine Szene dieses Spielabends und öffne ihre Regie. Hier liest du privat – die Spieler sehen nichts davon.</p>;
 // Content derives only from the requested scene id, never from a previously open scene.
 const context=contexts[sceneId];
 if(failed?.id===sceneId&&!context)return <p role="alert">{failed.message}</p>;
 if(!context)return <p role="status">Regie wird geladen …</p>;
 const s=context.scene;
 const running=table.activeScene===s.id;
 // Szene 2.0: a named mood is a bundle of existing stage commands (picture, effects, music) for the running scene.
 const mood=async(moodId:string)=>{const m=context.moods?.find(x=>x.id===moodId);if(!m||!running)return;for(const body of moodCommands(m,s.title))if(await onCommand(body)===false)return;};
 return <div className={styles.regie} data-scene={s.id}>
  <div className={styles.privacy}><Lock size={14}/> Privat · nur Spielleitung</div>
  <h2 className={styles.title}>{s.title}</h2>
  {context.place&&<p className={styles.place}>Schauplatz: {context.place.title}</p>}
  <div className={styles.activate}>
   {table.activeScene===s.id?<><p><Clapperboard size={15}/> Läuft auf dem Tisch · Hintergrund: {table.backdrop||'Standardbühne'}</p><button className={styles.secondary} onClick={()=>onTab('material')}><ImageIcon/> Hintergrund wechseln</button></>:<button className={styles.release} disabled={busy} onClick={()=>onActivate(s.id)}><Clapperboard/> Szene starten</button>}
   <small>{table.activeScene===s.id?'Medien legst du unter „Material“ einzeln auf.':'Blendet das Szenenbild für die ganze Runde ein und räumt Material der vorigen Szene ab. Notizzettel bleiben.'}</small>
  </div>
  <div className={styles.tabs} role="tablist" aria-label="Regiebereiche">{regieTabs.filter(([id])=>id!=='checks'||checksEnabled||!!checksSwitch).map(([id,label])=>{const waiting=id==='checks'&&checkState?pendingTargets(checkState.checks,checkState.events,crew.filter(isTablePlayer).map(m=>m.id)):0;return <button key={id} role="tab" id={'regie-tab-'+id} aria-selected={tab===id} aria-controls="regie-panel" data-attention={waiting>0||undefined} onClick={()=>onTab(id)}>{label}{waiting>0&&<span className={styles.tabBadge} aria-label={waiting+' Würfe ausstehend'}>{waiting}</span>}</button>;})}</div>
  <section id="regie-panel" role="tabpanel" aria-labelledby={'regie-tab-'+tab} className={styles.panel} key={s.id+':'+tab}>
   {tab==='narration'&&<><RegieOverviewBox overview={context.overview}/>{context.passages?.length?<RegiePassages passages={context.passages} Text={Text} busy={busy} onMood={running?id=>void mood(id):undefined}/>:<Text value={s.narration} empty="Kein Erzähltext vorbereitet."/>}{s.narration.trim()&&<button className={styles.release} disabled={busy} onClick={()=>onShowScene(s.id)}><Eye/> Erzählung zeigen · {audience}</button>}</>}
   {tab==='atmosphere'&&<>{!!context.moods?.length&&<>{running?<RegieMoods moods={context.moods} activeBackdrop={table.backdropFileId} busy={busy} onMood={id=>void mood(id)}/>:<p className={styles.empty}>Starte die Szene, um ihre {context.moods.length} Stimmungen am Tisch zu nutzen.</p>}</>}<Text value={s.atmosphere} empty={context.moods?.length?'Keine weiteren Notizen zur Atmosphäre.':'Keine Atmosphäre vorbereitet.'}/></>}
   {tab==='dialogue'&&<>{context.npcs.map(n=><article key={n.id} className={styles.npc}><img src={n.image} alt="" loading="lazy" onError={e=>{e.currentTarget.style.display='none';}}/><div><h3>{n.title}</h3>{n.summary&&<p>{n.summary}</p>}{n.cue&&<Text value={n.cue} empty=""/>}<RegieNpcDossier facts={n.facts} blocks={n.blocks} Text={Text}/><RegieCastRole cast={n.cast} Text={Text}/><button disabled={busy} onClick={()=>onStage('npc',n.id)}><UserPlus/> Privat auf Bühne legen</button></div></article>)}
    <Text value={s.dialogueNotes} empty={context.npcs.length?'Keine zusätzlichen Dialoghilfen.':'Keine NPCs oder Dialoge vorbereitet.'}/></>}
   {tab==='interactions'&&<><Text value={s.interactions} empty="Keine Interaktionen beschrieben."/>{context.notes.map(n=><article key={n.id} className={styles.note}><h3>{n.title}</h3><Text value={n.text} empty=""/></article>)}{checksEnabled&&context.notes.some(n=>n.kind==='check')&&<button type="button" className={styles.checkLink} onClick={()=>onTab('checks')}>Vorbereitete Proben ausgeben</button>}</>}
   {tab==='players'&&a&&onVitals&&<RegiePlayers a={a} sessionId={sessionId} vitals={vitals} busy={busy} run={onVitals}/>}
   {tab==='checks'&&checksSwitch&&<ChecksSwitch on={checksSwitch.on} busy={busy} onSwitch={onIssue}/>}
   {tab==='checks'&&<CheckDesk sceneId={s.id} notes={context.notes} crew={crew} figures={checkState?.figures} checks={checkState?.checks||[]} events={checkState?.events||[]} checksEnabled={checksEnabled} busy={busy} onIssue={onIssue} onShow={checkState?.onShow}/>}
   {tab==='whispers'&&<DeliveryDesk items={context.whispers||[]} sceneId={s.id} version={s.version} sessionId={sessionId} crew={crew} objects={table.objects} onCommand={onCommand}/>}
   {tab==='secrets'&&<><Text value={s.secrets} empty="Keine Geheimnisse hinterlegt."/>{s.visions.trim()&&<><h3>Visionen</h3><Text value={s.visions} empty=""/></>}</>}
   {tab==='consequences'&&<><Text value={s.possibleConsequences} empty="Keine Folgen vorbereitet."/><RegieLinks links={s.links} pending={s.pending} noteClassName={styles.note}/>{s.possibilities.map(p=><article key={p.id} className={styles.note}><h3>{p.title}</h3><p>{p.text}</p></article>)}</>}
   {tab==='notes'&&<Text value={s.gmNotes} empty="Keine SL-Notizen."/>}
   {tab==='material'&&<>
    <section className={styles.backdrop} aria-label="Szenenbild">
     <h3>Szenenbild / Bühnenhintergrund</h3>
     <p className={styles.state} data-placed={!!table.backdropFileId}>Jetzt auf dem Tisch: {table.backdrop||'Standardbühne'}</p>
     <BackdropChoice current={table.backdropFileId} busy={busy} onChoose={onBackdrop}
      sceneImages={sceneBackdrops(context)}/>
     {table.backdropFileId&&<button disabled={busy} onClick={()=>onBackdrop(null)}><RotateCcw/> Standardbühne</button>}
     <small className={styles.empty}>Der Wechsel gilt sofort für die ganze Runde und blendet weich über. Die vorbereitete Szene bleibt unverändert.</small>
    </section>
    <RegieMaterials materials={context.materials||[]} objects={table.objects} crew={crew} busy={busy} run={body=>onCommand(body)}/>
    {!context.media.length&&!context.handouts.length&&!context.materials?.length&&<p className={styles.empty}>Kein weiteres Material mit dieser Szene verknüpft.</p>}
    {groups.map(([title,hint,match,GroupIcon])=>{const items=context.media.filter(match);return items.length?<section key={title} className={styles.group} aria-label={title}><h3><GroupIcon size={16}/> {title}</h3><p className={styles.empty}>{hint}</p><div className={styles.gallery}>{items.map(m=>{const placed=table.objects.find(o=>o.kind!=='note'&&o.sourceKind==='file'&&o.sourceId===m.fileId);return <article key={m.id}>
     {m.mime.startsWith('image/')?<ThumbImage id={m.fileId}/>:<div className={styles.fileIcon}><GroupIcon/><small>{m.name}</small></div>}
     <h3>{m.title}</h3><p className={styles.state} data-placed={!!placed}>{tableState(placed,id=>crew.find(m=>m.id===id)?.name||'?')}</p>
     <button onClick={()=>setPreview(m)}><Search/> Vorschau (nur SL)</button>
     <button className={placed?undefined:styles.release} disabled={busy} onClick={()=>onPlace(m.fileId,'file',m.title)}><Eye/> {placed?'Freigabe ändern':'Auf den Tisch'} · {audience}</button>
     {placed&&<button disabled={busy} onClick={()=>onRemove(placed.id)}><EyeOff/> Vom Tisch nehmen</button>}
     {m.mime.startsWith('image/')&&<button disabled={busy} onClick={()=>onShowMedia(m.fileId)}><Eye/> Groß zeigen · {audience}</button>}
    </article>;})}</div></section>:null;})}
    {!!context.handouts.length&&<section className={styles.group} aria-label="Handout-Akten"><h3><FileText size={16}/> Handout-Akten</h3>{context.handouts.map(h=>{const placed=table.objects.find(o=>o.kind==='document'&&o.sourceKind===(h.sourceKind||'entity')&&o.sourceId===h.id);return <article key={h.id} className={styles.note}><h3>{h.title}</h3>{h.stageable?<><p className={styles.state} data-placed={!!placed}>{tableState(placed,id=>crew.find(m=>m.id===id)?.name||'?')}</p><button disabled={busy} onClick={()=>onPlace(h.id,h.sourceKind||'entity')}><FilePlus2/> {placed?'Freigabe ändern':'Auf den Tisch'} · {audience}</button>{placed?<button disabled={busy} onClick={()=>onRemove(placed.id)}><EyeOff/> Vom Tisch nehmen</button>:<button disabled={busy} onClick={()=>onStage('document',h.id,h.sourceKind||'entity')}><Lock/> Nur für SL auflegen</button>}</>:<p className={styles.empty}>Hinweisakte – Freigabe über die Spielwelt.</p>}</article>;})}</section>}
   </>}
  </section>
  <dialog ref={previewDialog} className={styles.preview} aria-label="Private Vorschau" onClose={()=>setPreview(null)}>{preview&&<><header><div><small>PRIVATE VORSCHAU · NUR SL</small><h2>{preview.title}</h2></div><button aria-label="Vorschau schließen" onClick={()=>previewDialog.current?.close()}><X/></button></header>
   <div>{preview.mime.startsWith('image/')?<img src={'/api/files?id='+encodeURIComponent(preview.fileId)} alt={preview.title}/>:preview.mime.startsWith('audio/')?<audio controls src={'/api/files?id='+encodeURIComponent(preview.fileId)}/>:preview.mime.startsWith('video/')?<video controls playsInline src={'/api/files?id='+encodeURIComponent(preview.fileId)}/>:<LivePdf url={'/api/files?id='+encodeURIComponent(preview.fileId)} name={preview.name}/>}
   {preview.text.trim()&&<Text value={preview.text} empty=""/>}</div></>}</dialog>
 </div>;
}
