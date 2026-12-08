"use client";
/* eslint-disable @next/next/no-img-element -- Reviewed local item assets, no optimizer dependency. */
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { catalogDraftInventory, type CatalogItem, type CatalogEnrichment } from '@/domain/item-catalog';
import type { InventoryItem } from '@/domain/inventory';
import { formatInventoryMass } from '@/domain/inventory-logistics';
import { api } from '../api-client';
import { bodySlotLabels, type ItemDraft } from './shared';
import styles from './inventory.module.css';

type Asset = { path: string; thumbnailPath: string; detailPath: string; status: 'ready' };
type Summary = Pick<CatalogItem,'id'|'name'|'category'|'subcategory'|'unitWeightGrams'|'price'> & {hasContainer:boolean;asset?:Asset};
type Page = {items:Summary[];total:number;offset:number;limit:number;catalogCount:number;readyAssetCount:number;readyObjectKindCount:number;categories:string[]};
export function CatalogBrowser({ characterId, visibility, onChoose, onClose }: { characterId:string;visibility:InventoryItem['visibility'];onChoose:(draft:ItemDraft)=>void;onClose:()=>void }) {
  const [query,setQuery]=useState(''),[category,setCategory]=useState(''),[offset,setOffset]=useState(0);
  const [page,setPage]=useState<Page|null>(null),[selected,setSelected]=useState<{item:CatalogItem;enrichment:CatalogEnrichment;asset?:Asset}|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  useEffect(()=>{
    let current=true;
    async function load(){setLoading(true);setError('');try{const next=await api<Page>(`/api/item-catalog?query=${encodeURIComponent(query)}&category=${encodeURIComponent(category)}&offset=${offset}&limit=24`);if(current)setPage(next);}catch(e){if(current){setPage(null);setError((e as Error).message);}}finally{if(current)setLoading(false);}}
    // Debounce typing and cancel stale results without dropping the current page.
    const timer=setTimeout(()=>void load(),180);return()=>{current=false;clearTimeout(timer);};
  },[query,category,offset]);
  async function open(id:string){setError('');setLoading(true);try{setSelected(await api<{item:CatalogItem;enrichment:CatalogEnrichment;asset?:Asset}>('/api/item-catalog?id='+encodeURIComponent(id)));}catch(e){setError((e as Error).message);}finally{setLoading(false);}}
  const item=selected?.item, enrichment=selected?.enrichment, weapon=enrichment?.weaponTemplate;
  return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className={styles.catalogDialog}>
    <DialogHeader><DialogTitle>{item?item.name:'Der Ausrüstungskatalog'}</DialogTitle><DialogDescription>{item?`${item.category} · ${item.subcategory}`:`${page?.catalogCount ?? 570} Gegenstände für die Nacht. Wähle eine Vorlage und passe sie an deinen Charakter an.`}</DialogDescription></DialogHeader>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {item?<div className={styles.catalogDetail}>
      <button type="button" className={styles.textButton} onClick={()=>setSelected(null)}><ChevronLeft size={16}/>Zurück zum Katalog</button>
      <div className={styles.catalogDetailIdentity}>{selected.asset?<img src={selected.asset.detailPath} alt={item.name} width={240} height={240} decoding="async"/>:<div className={styles.catalogImagePending}>Einzelbild in Produktion</div>}<div><p>{item.description}</p><dl className={styles.bagMass}><div><dt>Stückgewicht</dt><dd>{formatInventoryMass({knownGrams:item.unitWeightGrams,unknownEntries:0})}</dd></div><div><dt>Preisvorschlag</dt><dd>{enrichment?.valuation==='no-market'?'Kein regulärer Marktpreis':item.price.minorUnits===0?'Noch unbewertet':(item.price.minorUnits/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})}</dd></div><div><dt>Stapelgrenze</dt><dd>{item.stackLimit}</dd></div></dl><p className={styles.catalogDraftNotice}>Kampfwerte, Preise und Behältergrenzen sind Entwürfe. Eine Vorlage anlegen kauft keine Ware und bucht kein Geld.</p></div></div>
      {enrichment&&<p>{enrichment.acquisition==='currency'?'Zahlungsmittel als Erzählobjekt. Es erzeugt kein Kontoguthaben.':enrichment.acquisition==='narrative-only'?'Erzählgegenstand – kein regulärer Ladenverkauf.':'Handelsware; der Händler legt den tatsächlichen Preis fest.'}</p>}
      {weapon&&<section className={styles.catalogActions}><h3>Waffenentwurf</h3><p>Ungeprüfte redaktionelle Annahmen. Diese Werte werden nicht automatisch aktiviert.</p><dl className={styles.bagMass}><div><dt>Verdeckung</dt><dd>{weapon.concealmentClass}</dd></div><div><dt>Reichweite</dt><dd>{weapon.rangeMeters===null?'Nicht anwendbar':`${weapon.rangeMeters} m`}</dd></div><div><dt>Schussfolge</dt><dd>{weapon.ratePerTurn??'Nicht anwendbar'}</dd></div><div><dt>Kapazität</dt><dd>{weapon.capacity??'Nicht anwendbar'}</dd></div></dl><p>{weapon.note}</p></section>}
      {item.container&&<p>Inhaltsgewicht bis {formatInventoryMass({knownGrams:item.container.maxContentWeightGrams,unknownEntries:0})} als Vorschlag. {item.container.note}</p>}
      {item.equipmentSlots.length>0&&<p>Geeignete Plätze: {item.equipmentSlots.map(s=>bodySlotLabels[s]).join(', ')}.</p>}
      <section className={styles.catalogActions}><h3>Verwendung im Spiel</h3>{item.actions.map(action=><article key={action.id}><strong>{action.label}</strong>{action.kind==='check-draft'&&<span>{action.attribute} + {action.ability} · Probenvorschlag</span>}<p>{action.note}</p></article>)}</section>
      <p className={styles.catalogDraftNotice}>{item.combat.applicability==='not-applicable'?item.combat.reason:`Kampfprofil als Entwurf: ${item.combat.note} Diese Werte werden beim Anlegen nicht automatisch aktiviert.`}</p>
      <button className="button primary" onClick={()=>onChoose(catalogDraftInventory(item,characterId,visibility))}>Als eigenen Gegenstand vorbereiten</button>
    </div>:<>
      <div className={styles.catalogToolbar}><label className={styles.search}><Search size={17}/><input aria-label="Katalog durchsuchen" value={query} onChange={e=>{setQuery(e.target.value);setOffset(0);}} placeholder="Was brauchst du für diese Nacht?"/></label><label className={styles.field}><span>Kategorie</span><select aria-label="Katalogkategorie" value={category} onChange={e=>{setCategory(e.target.value);setOffset(0);}}><option value="">Alle Kategorien</option>{page?.categories.map(c=><option key={c}>{c}</option>)}</select></label></div>
      <p className={styles.catalogMeta} role="status">{loading?'Katalog wird geladen …':`${page?.total ?? 0} passende Gegenstände`}{page?` · ${page.readyAssetCount} Einzelbilder für ${page.readyObjectKindCount} Objektarten; weitere Bilder in Produktion`:''}</p>
      <div className={styles.catalogGrid} aria-busy={loading}>{page?.items.map(entry=><button type="button" className={styles.catalogTile} key={entry.id} onClick={()=>void open(entry.id)}>{entry.asset?<img src={entry.asset.thumbnailPath} alt={entry.name} width={128} height={128} loading="lazy" decoding="async"/>:<span className={styles.catalogImagePending}>Einzelbild folgt</span>}<strong>{entry.name}</strong><span>{entry.subcategory}</span><small>{formatInventoryMass({knownGrams:entry.unitWeightGrams,unknownEntries:0})}</small></button>)}</div>
      {!loading&&page?.total===0&&<p>Kein passender Gegenstand. Versuche einen anderen Suchbegriff oder eine andere Kategorie.</p>}
      {page&&<nav className={styles.catalogPagination} aria-label="Katalogseiten"><button className="button" disabled={loading||offset===0} onClick={()=>setOffset(Math.max(0,offset-24))}><ChevronLeft size={16}/>Zurück</button><span>{page.total?`${offset+1}–${Math.min(offset+24,page.total)} von ${page.total}`:'0 Treffer'}</span><button className="button" disabled={loading||offset+24>=page.total} onClick={()=>setOffset(offset+24)}>Weiter<ChevronRight size={16}/></button></nav>}
    </>}
  </DialogContent></Dialog>;
}
