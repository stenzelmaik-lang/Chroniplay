"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {FinanceMappingPanel} from './finance-mapping';
import {api,ApiError} from './api-client';
import {managementIntent,readManagementIntent,type ManagementPayload,type PendingManagement} from '@/domain/commerce-management-intent';
import styles from './inventory/inventory.module.css';
import {CommerceShelf,type CustomWare} from './commerce-shelf';
import {SalaryPanel} from './commerce-salary-panel';
import {EstateManager} from './estate-manager';
type Status='draft'|'active'|'archived';
type Merchant={id:string;name:string;role:string;description:string;gm_notes:string;status:Status;buyback_basis_points:number;version:number};
type Stock={id:string;catalog_item_id:string;name:string;category?:string;custom?:boolean;unit_price_minor:number|null;quantity:number;status:Status;version:number;asset?:{thumbnailPath:string}};
type Template={id:string;name:string;role:string;description:string;notes:string;buybackBasisPoints:number;catalogItemIds:string[];offers:{id:string;name:string;priceMinor:number|null;availability:string;stackLimit:number}[]};
type View={scope:string;merchants:Merchant[];selectedMerchant:Merchant|null;stock:Stock[];characters:{id:string;name:string}[];templates:Template[];customWares?:CustomWare[]};
type Receipt={merchantId?:string;stockId?:string;revision?:number;kind:string};
const pendingKey=(scope:string)=>'chroniplay:management-pending:'+scope;
function storedRaw(scope:string){try{return localStorage.getItem(pendingKey(scope));}catch{return null;}}
function remembered(scope:string){try{const raw=JSON.parse(storedRaw(scope)??'null');return readManagementIntent(JSON.stringify(raw?.intent??null),scope);}catch{return null;}}
function persist(scope:string,intent:PendingManagement|null){try{localStorage.setItem(pendingKey(scope),JSON.stringify({intent,revision:crypto.randomUUID()}));}catch{}}
const emptyMerchant={name:'',role:'',description:'',gmNotes:'',status:'draft' as Status,buybackBasisPoints:0};
export function CommerceManager(){
  const [view,setView]=useState<View|null>(null),[merchantId,setMerchantId]=useState(''),[revision,setRevision]=useState(0),[draft,setDraft]=useState(emptyMerchant),[templateId,setTemplateId]=useState('');
  const [stockId,setStockId]=useState(''),[catalogId,setCatalogId]=useState(''),[price,setPrice]=useState(''),[quantity,setQuantity]=useState(1),[stockStatus,setStockStatus]=useState<Status>('draft');
  const [catalogQuery,setCatalogQuery]=useState(''),[results,setResults]=useState<{id:string;name:string}[]>([]);
  const [characterId,setCharacterId]=useState(''),[amount,setAmount]=useState(''),[reason,setReason]=useState('');
  const [saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const request=useRef<PendingManagement|null>(null),sending=useRef(false);
  const [pending,setPending]=useState<PendingManagement|null>(null),[merchantRevision,setMerchantRevision]=useState(0),[stockRevision,setStockRevision]=useState(0);
  const locked=saving||!!pending;
  const [jump,setJump]=useState<''|'merchant-profile'|'custom-ware-form'>('');
  useEffect(()=>{if(!jump||!merchantId||view?.selectedMerchant?.id!==merchantId)return;const timer=setTimeout(()=>{document.getElementById(jump)?.scrollIntoView({block:'start',behavior:'smooth'});setJump('');},80);return()=>clearTimeout(timer);},[jump,view,merchantId]);
  useEffect(()=>{let current=true;void api<View>('/api/commerce/manage?merchantId='+encodeURIComponent(merchantId)).then(result=>{if(current)setView(result);}).catch(e=>{if(current)setError((e as Error).message);});return()=>{current=false;};},[merchantId,revision]);
  const scope=view?.scope;
  useEffect(()=>{
    if(!scope)return;let current=true;
    const load=()=>{const original=remembered(scope);request.current=original;setPending(original);
      if(original)void api<{receipt:Receipt|null}>('/api/commerce/manage?requestId='+encodeURIComponent(original.request.clientRequestId)).then(result=>{if(current&&result.receipt&&request.current?.request.clientRequestId===original.request.clientRequestId&&remembered(scope)?.request.clientRequestId===original.request.clientRequestId){persist(scope,null);request.current=null;setPending(null);setMessage('Der ursprüngliche Auftrag ist bereits gespeichert. Der aktuelle Stand wurde geladen.');setRevision(n=>n+1);}}).catch(()=>{if(current)setError('Der ursprüngliche Auftrag ist noch ungeklärt. Bitte dieselbe Anfrage erneut prüfen.');});
    };
    load();const changed=(e:StorageEvent)=>{if(e.key===pendingKey(scope)){load();setRevision(n=>n+1);}};
    window.addEventListener('storage',changed);return()=>{current=false;window.removeEventListener('storage',changed);};
  },[scope]);
  useEffect(()=>{let current=true;const timer=setTimeout(()=>{if(!catalogQuery.trim()){setResults([]);return;}void api<{items:{id:string;name:string}[]}>('/api/item-catalog?query='+encodeURIComponent(catalogQuery)+'&limit=24').then(result=>{if(current)setResults(result.items);}).catch(e=>{if(current)setError((e as Error).message);});},180);return()=>{current=false;clearTimeout(timer);};},[catalogQuery]);
  const selectedStock=view?.stock.find(row=>row.id===stockId);
  function newStock(){setStockRevision(0);setStockId('');setCatalogId('');setPrice('');setQuantity(1);setStockStatus('draft');}
  function chooseMerchant(m:Merchant|undefined){setDraft(m?{name:m.name,role:m.role,description:m.description,gmNotes:m.gm_notes,status:m.status,buybackBasisPoints:m.buyback_basis_points}:emptyMerchant);setMerchantRevision(m?.version??0);}
  function chooseStock(row:Stock){setStockId(row.id);setStockRevision(row.version);setCatalogId(row.catalog_item_id);setPrice(row.unit_price_minor===null?'':String(row.unit_price_minor/100));setQuantity(row.quantity);setStockStatus(row.status);}
  function complete(intent:PendingManagement,receipt:Receipt){
    persist(intent.scope,null);request.current=null;setPending(null);setMessage(intent.label+' gespeichert.');
    if(intent.request.action==='merchant'&&receipt.merchantId){const original=intent.request;setDraft({name:original.name,role:original.role,description:original.description,gmNotes:original.gmNotes,status:original.status,buybackBasisPoints:original.buybackBasisPoints});setMerchantId(receipt.merchantId);setMerchantRevision(receipt.revision??intent.request.expectedRevision+1);}
    if(intent.request.action==='stock'&&receipt.stockId){setMerchantId(intent.request.merchantId);setCatalogId(intent.request.catalogItemId);setPrice(intent.request.unitPriceMinor===null?'':String(intent.request.unitPriceMinor/100));setQuantity(intent.request.quantity);setStockStatus(intent.request.status);setStockId(receipt.stockId);setStockRevision(receipt.revision??intent.request.expectedRevision+1);}
    if(intent.request.action==='adjustment'){setAmount('');setReason('');}setRevision(n=>n+1);
  }
  async function send(intent:PendingManagement){
    if(sending.current)return;sending.current=true;const observed=storedRaw(intent.scope);setSaving(true);setError('');setMessage('');
    const work=async()=>{
      const original=remembered(intent.scope);
      if(original&&original.request.clientRequestId!==intent.request.clientRequestId){request.current=original;setPending(original);setError('In einem anderen Fenster ist ein Auftrag offen. Prüfe zuerst diesen Auftrag.');return;}
      if(!original&&storedRaw(intent.scope)!==observed){setRevision(n=>n+1);setError('In einem anderen Fenster wurde gerade ein Auftrag abgeschlossen. Prüfe den aktuellen Stand.');return;}
      request.current=intent;persist(intent.scope,intent);setPending(intent);
      try{const result=await api<{receipt:Receipt}>('/api/commerce/manage','POST',intent.request);complete(intent,result.receipt);}
      catch(e){let checked=false,receipt:Receipt|null=null;try{receipt=(await api<{receipt:Receipt|null}>('/api/commerce/manage?requestId='+encodeURIComponent(intent.request.clientRequestId))).receipt;checked=true;}catch{}
        if(receipt)complete(intent,receipt);
        else if(checked&&e instanceof ApiError&&e.status>=400&&e.status<500&&e.status!==429){persist(intent.scope,null);request.current=null;setPending(null);setError(e.message);setRevision(n=>n+1);}
        else setError('Die Antwort ist unklar. Der ursprüngliche Auftrag bleibt mit genau diesem Betrag und Inhalt erhalten.');
      }
    };
    try{if(navigator.locks?.request)await navigator.locks.request(pendingKey(intent.scope),work);else await work();}finally{sending.current=false;setSaving(false);}
  }
  async function save(payload:ManagementPayload,label:string){
    if(!scope||locked)return;
    try{await send(managementIntent(request.current??remembered(scope),scope,payload,label));}catch(e){setError((e as Error).message);}
  }
  const [bulk,setBulk]=useState<{done:number;total:number}|null>(null),[bulkStatus,setBulkStatus]=useState<'draft'|'active'>('draft');
  const template=view?.selectedMerchant?view.templates.find(t=>t.name===view.selectedMerchant!.name):undefined;
  const missingOffers=template?template.offers.filter(o=>!view?.stock.some(s=>s.catalog_item_id===o.id)):[];
  async function takeOverTemplate(){
    if(!view?.selectedMerchant||!scope||locked||!missingOffers.length)return;
    const merchant=view.selectedMerchant.id,list=[...missingOffers];setBulk({done:0,total:list.length});
    for(const [index,offer] of list.entries()){
      const amount=offer.availability==='unique'?1:offer.availability==='restricted'?2:offer.availability==='specialist'?3:5;
      await save({action:'stock',merchantId:merchant,catalogItemId:offer.id,expectedRevision:0,unitPriceMinor:offer.priceMinor,quantity:amount,status:bulkStatus==='active'&&offer.priceMinor?'active':'draft'},'Angebot '+offer.name);
      if(request.current||remembered(scope)){setBulk(null);return;}
      setBulk({done:index+1,total:list.length});
    }
    setBulk(null);newStock();setMessage(`${list.length} Angebote aus der Vorlage übernommen.${bulkStatus==='active'?' Bewertete Angebote sind freigegeben, unbewertete bleiben Entwurf.':' Alle stehen als Entwurf bereit.'}`);
  }
  const liveNames=new Map<string,number>();for(const m of view?.merchants??[])if(m.status!=='archived'){const k=m.name.trim().toLowerCase();liveNames.set(k,(liveNames.get(k)??0)+1);}
  const isTwin=(m:Merchant)=>m.status!=='archived'&&(liveNames.get(m.name.trim().toLowerCase())??0)>1;
  const freeTemplates=view?.templates.filter(t=>!liveNames.has(t.name.trim().toLowerCase()))??[];
  const order:Record<Status,number>={active:0,draft:1,archived:2};
  const board=[...(view?.merchants??[])].sort((x,y)=>order[x.status]-order[y.status]||x.name.localeCompare(y.name,'de'));
  const [showArchived,setShowArchived]=useState(false);
  function openMerchant(m:Merchant,target:'merchant-profile'|'custom-ware-form'){chooseMerchant(m);if(m.id!==merchantId)newStock();setMerchantId(m.id);setJump(target);}
  function quickStatus(m:Merchant,status:Status){const label=status==='active'?'Freigabe '+m.name:status==='draft'?'Zurückziehen '+m.name:'Archivieren '+m.name;void save({action:'merchant',id:m.id,expectedRevision:m.version,name:m.name,role:m.role,description:m.description,gmNotes:m.gm_notes,status,buybackBasisPoints:m.buyback_basis_points},label);}
  const minor=(value:string)=>/^[-+]?\d+(?:[.,]\d{1,2})?$/.test(value.trim())?Math.round(Number(value.replace(',','.'))*100):NaN;
  function merchantSubmit(e:FormEvent){e.preventDefault();void save({action:'merchant',...(merchantId?{id:merchantId}:{}),expectedRevision:merchantRevision,...draft},'Händler');}
  function stockSubmit(e:FormEvent){e.preventDefault();void save({action:'stock',...(stockId?{id:stockId}:{}),merchantId,catalogItemId:catalogId,expectedRevision:stockRevision,unitPriceMinor:price.trim()?minor(price):null,quantity,status:stockStatus},'Angebot');}
  return <div className={styles.root} aria-busy={saving}><header className={styles.hero}><div><h1>Kontakte & Handel</h1><span>Händler vorbereiten, Angebote freigeben und Kontobuchungen begründen.</span></div><a className="button" href="/sl/command-center?bereich=sitzung">Zur Vorbereitung</a></header>
    {error&&<div role="alert" className={styles.error}>{error}<button className="button" onClick={()=>{setError('');setRevision(n=>n+1);}}>Aktuellen Stand laden</button></div>}{message&&<p role="status" className={styles.feedback}>{message}</p>}
    {pending&&<section className={styles.confirmPanel} role="status"><strong>Noch ungeklärt: {pending.label}</strong>{pending.request.action==='adjustment'?<p>{view?.characters.find(c=>c.id===('characterId' in pending.request?pending.request.characterId:''))?.name??pending.request.characterId} · {(pending.request.deltaMinor/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})}<br/>{pending.request.reason}</p>:pending.request.action==='merchant'?<p>{pending.request.name} · {pending.request.role}</p>:<p>{pending.request.quantity} × {pending.request.catalogItemId} · {pending.request.unitPriceMinor===null?'Noch unbewertet':(pending.request.unitPriceMinor/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})} pro Stück</p>}<p>Die ursprünglichen Eingaben bleiben erhalten. Prüfe denselben Auftrag, bevor du eine neue Buchung ausführst.</p><button className="button" disabled={saving} onClick={()=>void send(pending)}>Ursprünglichen Auftrag prüfen / erneut senden</button></section>}
    <fieldset disabled={locked} style={{border:0,padding:0,margin:0,minWidth:0}}>
    <section className={styles.storagePanel} aria-labelledby="merchant-board-title"><div className={styles.merchantBoardHead}><h2 id="merchant-board-title">Händler in der Front</h2><span>{board.filter(m=>m.status==='active').length} sichtbar für Spieler · {board.filter(m=>m.status==='draft').length} zurückgezogen{board.some(m=>m.status==='archived')?<> · <button type="button" className={styles.linkButton} onClick={()=>setShowArchived(v=>!v)}>{board.filter(m=>m.status==='archived').length} archiviert {showArchived?'ausblenden':'anzeigen'}</button></>:null}</span></div>
      {board.some(isTwin)&&<p role="status" className={styles.twinWarn}>Mindestens ein Händler steht doppelt in der Liste. Ziehe den überzähligen zurück oder archiviere ihn, sonst sehen Spieler ihn zweimal.</p>}
      {!board.length?<p>Noch keine Händler. Lege unten einen an oder übernimm eine Vorlage.</p>:<ul className={styles.merchantBoard}>{board.filter(m=>showArchived||m.status!=='archived').map(m=><li key={m.id} className={styles.merchantCard} data-status={m.status} data-selected={m.id===merchantId||undefined}>
        <div><strong>{m.name}</strong><small>{m.role}</small></div>
        <div><span className={styles.merchantStatus} data-status={m.status}>{m.status==='active'?'In der Front':m.status==='draft'?'Zurückgezogen':'Archiviert'}</span>{isTwin(m)&&<span className={styles.merchantStatus} data-status="twin">Doppelt</span>}</div>
        <div className={styles.merchantActions}>{m.status==='active'?<button type="button" className="button" onClick={()=>quickStatus(m,'draft')}>Zurückziehen</button>:<button type="button" className="button primary" onClick={()=>quickStatus(m,'active')}>In die Front</button>}
          {m.status!=='archived'&&<button type="button" className="button" onClick={()=>quickStatus(m,'archived')}>Archivieren</button>}
          <button type="button" className="button" onClick={()=>openMerchant(m,'merchant-profile')}>Bearbeiten</button>
          <button type="button" className="button" onClick={()=>openMerchant(m,'custom-ware-form')}>Eigene Ware anlegen</button></div>
      </li>)}</ul>}
      <p className={styles.boardHint}>„Zurückziehen“ nimmt den Laden sofort aus der Spieleransicht, Sortiment und Preise bleiben erhalten. „Eigene Ware anlegen“ öffnet das Regal des Händlers mit dem Formular für Bild, Text und Preis.</p>
    </section>
    <div className={styles.commerceManagement}>
      <section id="merchant-profile" className={styles.storagePanel}><h2>Händlerprofil</h2><label className={styles.field}><span>Händler auswählen</span><select disabled={saving} value={merchantId} onChange={e=>{chooseMerchant(view?.merchants.find(m=>m.id===e.target.value));setMerchantId(e.target.value);newStock();}}><option value="">Neuen Händler vorbereiten …</option>{view?.merchants.map(m=><option key={m.id} value={m.id}>{m.name} · {m.status==='active'?'freigegeben':m.status==='archived'?'archiviert':'Entwurf'}</option>)}</select></label>
        {!merchantId&&<label className={styles.field}><span>Vorlage verwenden</span><select value={templateId} onChange={e=>{setTemplateId(e.target.value);const t=view?.templates.find(t=>t.id===e.target.value);if(t)setDraft({name:t.name,role:t.role,description:t.description,gmNotes:t.notes,status:'draft',buybackBasisPoints:t.buybackBasisPoints});}}><option value="">Eigenes Profil …</option>{freeTemplates.map(t=><option key={t.id} value={t.id}>{t.name} · {t.role}</option>)}</select>{view&&freeTemplates.length<view.templates.length&&<small>{view.templates.length-freeTemplates.length} Vorlagen sind schon als Händler angelegt und hier ausgeblendet.</small>}</label>}
        {view?.selectedMerchant&&view.selectedMerchant.version!==merchantRevision&&<p role="status">Das Händlerprofil wurde zwischenzeitlich geändert. Deine Eingaben bleiben erhalten. <button type="button" className="button" onClick={()=>chooseMerchant(view.selectedMerchant!)}>Serverstand für Händler übernehmen</button></p>}
        <form onSubmit={merchantSubmit} className={styles.managementForm}><label className={styles.field}><span>Name</span><input required maxLength={200} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label className={styles.field}><span>Rolle</span><input required maxLength={300} value={draft.role} onChange={e=>setDraft({...draft,role:e.target.value})}/></label><label className={styles.field}><span>Beschreibung für Spieler</span><textarea value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label><label className={styles.field}><span>Nur für die Spielleitung</span><textarea value={draft.gmNotes} onChange={e=>setDraft({...draft,gmNotes:e.target.value})}/></label><label className={styles.field}><span>Freigabe</span><select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as Status})}><option value="draft">Entwurf</option><option value="active">Für Spieler freigeben</option><option value="archived">Archiviert</option></select></label><label className={styles.field}><span>Rückkaufanteil (%) · 0 deaktiviert</span><input type="number" min={0} max={100} step={0.01} value={draft.buybackBasisPoints/100} onChange={e=>setDraft({...draft,buybackBasisPoints:Math.round(Number(e.target.value)*100)})}/></label><p>Nach dem Speichern kannst du rechts das Sortiment der Vorlage mit einem Klick übernehmen. Jedes Angebot behält danach seinen eigenen Preis und Bestand.</p><button className="button primary" disabled={saving||!view}>Händler speichern</button></form>
      </section>
      <section className={styles.storagePanel}><h2>Sortiment</h2>{!view?.selectedMerchant?<p>Speichere oder wähle zuerst einen Händler.</p>:<>{template&&missingOffers.length>0&&<div className={styles.templateOffer}><p><strong>Sortiment aus der Vorlage „{template.name}“</strong><br/>{missingOffers.length} passende Katalogangebote fehlen noch. Preise sind Vorschläge aus dem Katalog; du kannst jedes Angebot danach anpassen.</p><label className={styles.field}><span>Übernehmen als</span><select value={bulkStatus} onChange={e=>setBulkStatus(e.target.value as 'draft'|'active')}><option value="draft">Entwurf (für Spieler noch unsichtbar)</option><option value="active">Sofort freigeben (nur bewertete Angebote)</option></select></label><button type="button" className="button primary" disabled={locked} onClick={()=>void takeOverTemplate()}>{bulk?`Übernehme ${bulk.done} von ${bulk.total} …`:`${missingOffers.length} Angebote übernehmen`}</button></div>}<label className={styles.field}><span>Angebot</span><select disabled={saving} value={stockId} onChange={e=>{const row=view.stock.find(s=>s.id===e.target.value);if(!row){newStock();return;}chooseStock(row);}}><option value="">Neues Angebot …</option>{view.stock.map(s=><option key={s.id} value={s.id}>{s.name} · {s.quantity} Stück</option>)}</select></label>
        {!stockId&&<><label className={styles.field}><span>Katalog durchsuchen</span><input value={catalogQuery} onChange={e=>setCatalogQuery(e.target.value)} placeholder="z. B. Kuriertasche"/></label><label className={styles.field}><span>Gegenstand</span><select value={catalogId} onChange={e=>setCatalogId(e.target.value)}><option value="">Gegenstand auswählen …</option>{results.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label></>}
        {selectedStock&&selectedStock.version!==stockRevision&&<p role="status">Dieses Angebot wurde zwischenzeitlich geändert. Deine Eingaben bleiben erhalten. <button type="button" className="button" onClick={()=>chooseStock(selectedStock)}>Serverstand für Angebot übernehmen</button></p>}
        <form id="stock-editor" onSubmit={stockSubmit} className={styles.managementForm}><label className={styles.field}><span>Preis pro Stück (€)</span><input inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)} placeholder="Noch unbewertet"/></label><label className={styles.field}><span>Verfügbarer Bestand</span><input type="number" required min={0} max={1000000} step={1} value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/></label><label className={styles.field}><span>Angebotsstatus</span><select value={stockStatus} onChange={e=>setStockStatus(e.target.value as Status)}><option value="draft">Entwurf</option><option value="active">Zum Kauf freigeben</option><option value="archived">Archiviert</option></select></label><p>Ein unbewertetes Angebot wird nicht als kostenlos verkauft. Erzählgegenstände und Zahlungsmittel sind keine Ladenware.</p><button className="button primary" disabled={saving||!catalogId||(price.trim()!==''&&(!Number.isSafeInteger(minor(price))||minor(price)<1))||(stockStatus==='active'&&!price.trim())}>Angebot speichern</button></form>
      </>}</section>
    </div>
    {view?.selectedMerchant&&<section className={styles.storagePanel}><h2>Regal · {view.selectedMerchant.name}</h2><CommerceShelf merchantId={view.selectedMerchant.id} merchantName={view.selectedMerchant.name} stock={view.stock} wares={view.customWares??[]} locked={locked}
      run={async(payload,label)=>{await save(payload,label);return !(request.current||(scope&&remembered(scope)));}}
      onEdit={row=>{chooseStock(row);document.getElementById('stock-editor')?.scrollIntoView({block:'center',behavior:'smooth'});}}
      onChanged={text=>{newStock();setMessage(text);setRevision(n=>n+1);}}/></section>}
    <section className={styles.storagePanel}><h2>Gehalt aus Ressourcen</h2><SalaryPanel/></section>
    <section className={styles.storagePanel}><h2>Makler · Immobilien</h2><EstateManager/></section>
    <section className={styles.storagePanel}><h2>Begründete Kontobuchung</h2><p>Ein positiver Betrag schreibt Guthaben gut, ein negativer belastet das Konto. Alte Finanzprofile werden dabei nicht überschrieben. Spieler sehen Betrag und Begründung auf ihrem Beleg; fremde Kontostände werden hier nicht angezeigt.</p><form className={styles.managementForm} onSubmit={e=>{e.preventDefault();void save({action:'adjustment',characterId,deltaMinor:minor(amount),reason},'Kontobuchung mit Beleg');}}><label className={styles.field}><span>Charakter für die Buchung</span><select required value={characterId} onChange={e=>setCharacterId(e.target.value)}><option value="">Charakter auswählen …</option>{view?.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className={styles.field}><span>Betrag (€), mit Minus für Belastung</span><input required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="z. B. 25,00"/></label><label className={styles.field}><span>Für den Spieler sichtbare Begründung</span><textarea required minLength={3} maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="button primary" disabled={saving||!characterId||!Number.isSafeInteger(minor(amount))||minor(amount)===0||reason.trim().length<3}>Betrag buchen</button></form></section></fieldset><FinanceMappingPanel manage/>
  </div>;
}
