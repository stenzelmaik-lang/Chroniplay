"use client";
import {useState} from 'react';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {useCharacterTrades} from './use-character-trades';
import {TradeOfferForm} from './trade-offer-form';
import {TradeParcel} from './trade-parcel';
import styles from './inventory.module.css';
const statusLabels={offered:'Offen',accepted:'Abgeschlossen',cancelled:'Zurückgezogen',rejected:'Abgelehnt',expired:'Abgelaufen'};
const euros=(minor:number)=>(minor/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
export function TradeHub({characterId,itemId,onRefresh,onClose}:{characterId:string;itemId?:string;onRefresh:()=>Promise<void>;onClose:()=>void}){
 const hub=useCharacterTrades(onRefresh),[tab,setTab]=useState<'offers'|'new'>(itemId?'new':'offers'),[targets,setTargets]=useState<Record<string,string>>({});
 const disabled=hub.saving||!!hub.pending;
 return <Dialog open onOpenChange={open=>{if(!open&&!hub.saving)onClose();}}><DialogContent className={styles.tradeDialog}><DialogHeader><DialogTitle>Handel mit der Runde</DialogTitle><DialogDescription>Pakete anbieten, verschenken und gemeinsam abschließen.</DialogDescription></DialogHeader>
  <div className={styles.tradeTabs} role="group" aria-label="Handelsansicht"><button className="button" aria-pressed={tab==='offers'} onClick={()=>setTab('offers')}>Angebote</button><button className="button" aria-pressed={tab==='new'} onClick={()=>setTab('new')}>Neues Angebot</button><button className="button" disabled={hub.saving} onClick={hub.reload}>Aktualisieren</button></div>
  {hub.error&&<p className={styles.error} role="alert">{hub.error}</p>}{hub.message&&<p className={styles.feedback} role="status">{hub.message}</p>}
  {hub.pending&&<section className={styles.confirmPanel} role="status"><strong>Noch ungeklärt: {hub.pending.label}</strong><p>Prüfe dieselbe Anfrage erneut. Du kannst dieses Fenster schließen; die ursprüngliche Entscheidung bleibt erhalten.</p><button className="button" disabled={hub.saving||hub.loading} onClick={()=>void hub.send(hub.pending!.request,hub.pending!.label)}>Ursprüngliche Handelsanfrage prüfen</button></section>}
  {hub.loading&&<p role="status">Angebote werden geladen …</p>}
  {hub.view&&<>
   <div hidden={tab!=='new'}><TradeOfferForm view={hub.view} initialCharacterId={characterId} initialItemId={itemId} busy={disabled} onSend={hub.send}/></div>
   {tab==='offers'&&<section className={styles.tradeCards} aria-label="Eigene Handelsangebote">{hub.view.trades.length?hub.view.trades.map(trade=>{
    const target=targets[trade.id]??(hub.view!.characters.some(c=>c.id===characterId)?characterId:hub.view!.characters[0]?.id??'');
    return <article className={styles.tradeCard} key={trade.id}><header><div><h3>{trade.role==='seller'?'An ':'Von '}{trade.other.name}</h3><small>{statusLabels[trade.status]} · {new Date(trade.createdAt).toLocaleString('de-DE')}</small></div><strong>{trade.priceMinor?euros(trade.priceMinor):'Geschenk'}</strong></header>
     <TradeParcel items={trade.items} tradeId={trade.status==='offered'?trade.id:undefined}/>
     {trade.status==='offered'&&<><small>Gültig bis {new Date(trade.expiresAt).toLocaleString('de-DE')}</small>{trade.role==='seller'?<button className="button" disabled={disabled} onClick={()=>void hub.send({action:'cancel',tradeId:trade.id,expectedRevision:trade.revision,clientRequestId:crypto.randomUUID()},'Angebot zurückziehen')}>Angebot zurückziehen</button>:<div className={styles.tradeDecision}><label className={styles.field}><span>Paket übernehmen mit</span><select aria-label={'Zielcharakter für '+trade.items[0]?.name} value={target} disabled={disabled} onChange={e=>setTargets({...targets,[trade.id]:e.target.value})}><option value="">Eigenen Charakter auswählen …</option>{hub.view!.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><p>Das vollständige gezeigte Paket kommt ins Lager dieses Charakters.{trade.priceMinor?' Der Gesamtpreis wird von seinem Eurokonto abgebucht.':''}</p><button className="button primary" disabled={disabled||!target} onClick={()=>void hub.send({action:'accept',tradeId:trade.id,characterId:target,expectedRevision:trade.revision,clientRequestId:crypto.randomUUID()},'Angebot von '+trade.other.name+' annehmen')}>{trade.priceMinor?'Für '+euros(trade.priceMinor)+' annehmen':'Geschenk annehmen'}</button><button className="button" disabled={disabled} onClick={()=>void hub.send({action:'reject',tradeId:trade.id,expectedRevision:trade.revision,clientRequestId:crypto.randomUUID()},'Angebot ablehnen')}>Ablehnen</button></div>}</>}
     {trade.status==='accepted'&&trade.ownCharacterId&&<a className="button" href={'/spielbereich?bereich=inventar&character='+encodeURIComponent(trade.ownCharacterId)}>Eigenes Inventar öffnen</a>}
    </article>;
   }):<p>Noch keine Angebote. Stelle unter „Neues Angebot“ ein Paket für einen Mitspieler zusammen.</p>}
   {hub.view.total>hub.view.limit&&<nav className={styles.tradeTabs} aria-label="Angebotsseiten"><button className="button" disabled={hub.offset===0||hub.loading} onClick={()=>hub.setOffset(Math.max(0,hub.offset-hub.view!.limit))}>Zurück</button><span>{hub.offset+1}–{Math.min(hub.offset+hub.view.limit,hub.view.total)} von {hub.view.total}</span><button className="button" disabled={hub.offset+hub.view.limit>=hub.view.total||hub.loading} onClick={()=>hub.setOffset(hub.offset+hub.view!.limit)}>Weiter</button></nav>}
   </section>}
  </>}
 </DialogContent></Dialog>;
}
