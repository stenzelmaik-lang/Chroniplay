"use client";
/* eslint-disable @next/next/no-img-element -- Reviewed local catalog thumbnails. */
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {useGameInput,useHotkeys,useSpatialNav} from './game-ui/use-game-controls';
import {KeyHints} from './game-ui/key-hints';
import {api,ApiError} from './api-client';
import {purchaseIntent,readPurchaseIntent,type PendingPurchase} from '@/domain/commerce-intent';
import styles from './inventory/inventory.module.css';
import ui from './commerce.module.css';
import {MerchantPortrait,merchantGreeting} from './merchant-portrait';
import {ArrowLeft,BriefcaseMedical,Coins,Cookie,Cpu,FileText,HandCoins,KeyRound,LayoutGrid,Minus,Package,Plus,Search,Shield,Shirt,ShoppingBag,Store,Sword,Wallet,Wrench,type LucideIcon} from 'lucide-react';
import {MerchantSell} from './commerce-sell';
import type {ItemFacts} from '@/server/item-facts';
import {EstateOffice} from './estate-office';
type Stock={id:string;catalogItemId:string;name:string;category:string;description:string;unitWeightGrams:number;stackLimit:number;unitPriceMinor:number;quantity:number;revision:number;asset?:{thumbnailPath:string;detailPath:string};rules?:ItemFacts};
type Sort='name'|'cheap'|'dear';
const sorters:Record<Sort,(x:Stock,y:Stock)=>number>={name:(x,y)=>x.name.localeCompare(y.name,'de-DE'),cheap:(x,y)=>x.unitPriceMinor-y.unitPriceMinor,dear:(x,y)=>y.unitPriceMinor-x.unitPriceMinor};
type PurchaseReceipt={id:string;itemId:string;itemName?:string;quantity:number;totalMinor:number};
type Salary={resources:number;monthlyMinor:number;startMinor:number;nextPayday:string;nextLabel:string;last:{label:string;outcome:string;amountMinor:number}|null};
type View={estateListings?:number;salary?:Salary|null;scope:string;characters:{id:string;name:string}[];selectedCharacter:{id:string;name:string}|null;wallet:{balanceMinor:number;currency:string;revision:number}|null;merchants:{id:string;name:string;role:string;description:string}[];selectedMerchant:{id:string;name:string;description:string}|null;stock:Stock[];receipts:{id:string;kind:string;createdAt:string;body:{priceMinor?:number;direction?:string;items?:{name:string;quantity:number}[];totalMinor?:number;deltaMinor?:number;reason?:string;itemName?:string;quantity?:number;catalogItemId?:string;balanceAfterMinor?:number}}[]};
const CATEGORY_ICONS:Record<string,LucideIcon>={'':LayoutGrid,Waffe:Sword,'Schutz / Rüstung':Shield,Kleidung:Shirt,Elektronik:Cpu,Werkzeug:Wrench,Medizin:BriefcaseMedical,Schlüssel:KeyRound,Dokument:FileText,Verbrauchsgegenstand:Cookie,Sonstiges:Package};
const euros=(minor:number)=>(minor/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
const pendingKey=(scope:string)=>'chroniplay:purchase-pending:'+scope;
function storedRaw(scope:string){try{return localStorage.getItem(pendingKey(scope));}catch{return null;}}
function storedIntent(scope:string){
  const raw=storedRaw(scope);if(!raw)return null;
  try{const value=JSON.parse(raw);return readPurchaseIntent('intent' in value?JSON.stringify(value.intent):raw,scope);}catch{return null;}
}
function persistIntent(intent:PendingPurchase|null,scope:string){try{localStorage.setItem(pendingKey(scope),JSON.stringify({intent,revision:crypto.randomUUID()}));}catch{/* The in-memory request remains stable if browser storage is unavailable. */}}
async function exclusivePurchase(scope:string,work:()=>Promise<void>){
  if(navigator.locks?.request)await navigator.locks.request(pendingKey(scope),work);else await work();
}
const receiptText=(receipt:PurchaseReceipt,name:string)=>`${receipt.quantity} × ${receipt.itemName??name} liegt im Lager. ${euros(receipt.totalMinor)} gebucht. Den Kaufbeleg findest du in deinem Eurokonto.`;
export function CommercePanel({mode,characterId,onCharacterChange,onRefresh}:{mode:'merchant'|'account';characterId:string|null;onCharacterChange:(id:string|null)=>void;onRefresh:()=>void}){
  const [estateOpen,setEstateOpen]=useState(false),[view,setView]=useState<View|null>(null),[merchantId,setMerchantId]=useState(''),[selectedId,setSelectedId]=useState(''),[quantity,setQuantity]=useState(1),[query,setQuery]=useState('');
  const [category,setCategory]=useState(''),[shopTab,setShopTab]=useState<'buy'|'sell'>('buy'),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[pending,setPending]=useState<PendingPurchase|null>(null);
  const [kind,setKind]=useState(''),[sort,setSort]=useState<Sort>('name'),[affordableOnly,setAffordableOnly]=useState(false);
  const request=useRef<PendingPurchase|null>(null);
  useEffect(()=>{
    let current=true;
    async function load(){
      setLoading(true);setView(null);setError('');
      try{
        const params=new URLSearchParams();if(characterId)params.set('characterId',characterId);if(merchantId)params.set('merchantId',merchantId);
        const result=await api<View>('/api/commerce?'+params);if(!current)return;
        setView(result);
        const remembered=request.current?.scope===result.scope?request.current:storedIntent(result.scope);
        request.current=remembered;setPending(remembered);
        if(remembered){
          const status=await api<{receipt:PurchaseReceipt|null}>('/api/commerce?requestId='+encodeURIComponent(remembered.request.clientRequestId));
          if(current&&status.receipt){persistIntent(null,result.scope);request.current=null;setPending(null);setMessage(receiptText(status.receipt,remembered.itemName));}
        }
      }catch(e){if(current)setError((e as Error).message);}finally{if(current)setLoading(false);}
    }
    void load();return()=>{current=false;};
  },[characterId,merchantId,revision]);
  const selected=view?.stock.find(s=>s.id===selectedId);
  const categories=[...new Set(view?.stock.map(s=>s.category)||[])].sort((a,b)=>a.localeCompare(b,'de-DE'));
  const kinds=category?[...new Set(view?.stock.filter(s=>s.category===category).map(s=>s.rules?.kind||'').filter(Boolean)||[])].sort((a,b)=>a.localeCompare(b,'de-DE')):[];
  const visible=view?.stock.filter(s=>(!category||s.category===category)&&(!kind||s.rules?.kind===kind)&&(!affordableOnly||s.quantity>0&&s.unitPriceMinor<=(view.wallet?.balanceMinor??0))&&[s.name,s.category,s.description].join(' ').toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE'))).sort(sorters[sort])||[];
  const fitting=selected?.rules?.role==='weapon'&&selected.rules.group?view!.stock.filter(s=>s.rules?.role==='ammo'&&s.rules.group===selected.rules!.group&&s.quantity>0):[];
  const pickCategory=(next:string)=>{setCategory(next);setKind('');};
  const showWare=(s:Stock)=>{setSelectedId(s.id);setQuantity(1);};
  function completed(intent:PendingPurchase,receipt:PurchaseReceipt){persistIntent(null,intent.scope);request.current=null;setPending(null);setMessage(receiptText(receipt,intent.itemName));setRevision(n=>n+1);onRefresh();}
  const accountScope=view?.scope;
  useEffect(()=>{
    const scope=accountScope;if(!scope)return;
    const changed=(event:StorageEvent)=>{if(event.key!==pendingKey(scope))return;const remembered=storedIntent(scope);request.current=remembered;setPending(remembered);setRevision(n=>n+1);};
    window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
  },[accountScope]);
  async function send(intent:PendingPurchase){
    if(saving)return;
    const observed=storedRaw(intent.scope);setSaving(true);setError('');setMessage('');
    try{await exclusivePurchase(intent.scope,async()=>{
      const remembered=storedIntent(intent.scope);
      if(remembered&&remembered.request.clientRequestId!==intent.request.clientRequestId){request.current=remembered;setPending(remembered);setError('In einem anderen Fenster ist noch eine Kaufanfrage offen. Prüfe diese zuerst.');return;}
      if(!remembered&&storedRaw(intent.scope)!==observed){setRevision(n=>n+1);setError('In einem anderen Fenster wurde gerade ein Kauf abgeschlossen. Prüfe den aktuellen Stand.');return;}
      request.current=intent;persistIntent(intent,intent.scope);setPending(intent);
      try{const result=await api<{receipt:PurchaseReceipt;replayed:boolean}>('/api/commerce','POST',intent.request);completed(intent,result.receipt);}
      catch(e){
        let recovered:PurchaseReceipt|null=null,checked=false;
        try{recovered=(await api<{receipt:PurchaseReceipt|null}>('/api/commerce?requestId='+encodeURIComponent(intent.request.clientRequestId))).receipt;checked=true;}catch{}
        if(recovered)completed(intent,recovered);
        else if(checked&&e instanceof ApiError&&e.status>=400&&e.status<500&&e.status!==429){persistIntent(null,intent.scope);request.current=null;setPending(null);setError(e.message);setRevision(n=>n+1);}
        else setError('Die Kaufantwort ist unklar. Prüfe die ursprüngliche Anfrage oder beende sie unten.');
      }
    });}finally{setSaving(false);}
  }
  async function cancelPending(intent:PendingPurchase){
    if(saving)return;setSaving(true);setError('');
    try{await exclusivePurchase(intent.scope,async()=>{
      const result=await api<{receipt:PurchaseReceipt|null;cancelled:boolean}>('/api/commerce','POST',{...intent.request,action:'cancel-purchase'});
      if(result.receipt)completed(intent,result.receipt);
      else if(result.cancelled){persistIntent(null,intent.scope);request.current=null;setPending(null);setMessage('Kaufanfrage beendet. Dafür wird nichts mehr gebucht.');setRevision(n=>n+1);}
    });}catch(e){setError((e as Error).message);}finally{setSaving(false);}
  }
  async function buy(){
    if(!selected||!view?.selectedCharacter||saving)return;
    const remembered=request.current?.scope===view.scope?request.current:storedIntent(view.scope);
    await send(purchaseIntent(remembered,view.scope,{characterId:view.selectedCharacter.id,stockId:selected.id,quantity,expectedStockRevision:selected.revision,itemName:selected.name}));
  }
  const max=selected?Math.min(selected.quantity,selected.stackLimit):0,total=selected?quantity*selected.unitPriceMinor:0,balance=view?.wallet?.balanceMinor??0;
  const valid=!!selected&&Number.isInteger(quantity)&&quantity>=1&&quantity<=max,affordable=total<=balance;
  const openMerchant=(id:string)=>{setMerchantId(id);setShopTab('buy');setSelectedId('');setQuery('');setCategory('');setKind('');setAffordableOnly(false);setQuantity(1);};
  const merchantCard=view?.merchants.find(m=>m.id===merchantId);
  const rootRef=useRef<HTMLDivElement>(null),inputMode=useGameInput();
  const atCounter=mode==='merchant'&&!!view?.selectedMerchant;
  useSpatialNav(rootRef,!loading);
  const cycleCategory=(step:number)=>{if(categories.length<2)return;const all=['',...categories],i=all.indexOf(category);setCategory(all[(i+step+all.length)%all.length]);setKind('');};
  useHotkeys(atCounter?{
    Escape:()=>{if(selectedId){const id=selectedId;setSelectedId('');requestAnimationFrame(()=>document.querySelector<HTMLElement>(`[data-stock-id="${id}"]`)?.focus());}else if(!saving&&!pending)openMerchant('');},
    q:()=>cycleCategory(-1),e:()=>cycleCategory(1),
    '+':()=>setQuantity(q=>Math.min(max||1,q+1)),'=':()=>setQuantity(q=>Math.min(max||1,q+1)),'-':()=>setQuantity(q=>Math.max(1,q-1)),
    '/':()=>document.querySelector<HTMLInputElement>('input[aria-label="Händlerangebote durchsuchen"]')?.focus(),
    y:()=>document.querySelector<HTMLElement>('[data-buy]')?.focus(),
  }:{},!loading);
  const receiptAmount=(r:View['receipts'][number])=>r.body.deltaMinor!==undefined?r.body.deltaMinor:r.kind==='purchase'&&r.body.totalMinor!==undefined?-r.body.totalMinor:r.kind==='sale'&&r.body.totalMinor!==undefined?r.body.totalMinor:r.body.priceMinor!==undefined&&r.body.priceMinor>0?(r.body.direction==='outgoing'?r.body.priceMinor:r.body.direction==='incoming'?-r.body.priceMinor:null):null;
  return <div ref={rootRef} className={`${styles.root} ${ui.page}`} data-game-ui aria-busy={loading||saving}>
    <header className={ui.banner} data-slim={mode==='merchant'||undefined} data-room-banner data-room-scene style={{backgroundImage:`url(/graphics/haven/wirtschaft.webp)`,'--scene':`url(/graphics/game-ui/${mode==='merchant'?'szene-theke':'szene-konto'}.webp)`} as CSSProperties}>
      <div className={ui.bannerText} data-room-hide><p className={ui.eyebrow}>{mode==='merchant'?'Die Welt · Händler':'Mein Charakter · Konto'}</p><h1>{mode==='merchant'?'Kontakte für die Nacht':'Dein Konto'}</h1><span>{view?.selectedCharacter?.name||'Wähle deinen Charakter.'}</span></div>
      <div className={ui.bannerSide}>
        {view?.selectedCharacter&&<div className={ui.balance}><Wallet size={16} aria-hidden="true"/><span>Guthaben</span><strong>{view.wallet?euros(view.wallet.balanceMinor):'kein Konto'}</strong></div>}
        {view&&<label className={styles.characterSelect}><span>Charakter</span><select aria-label="Handelscharakter" disabled={saving||!!pending} value={view.selectedCharacter?.id||''} onChange={e=>{onCharacterChange(e.target.value||null);}}><option value="">Charakter auswählen …</option>{view.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      </div>
    </header>
    {error&&<div role="alert" className={styles.error}><span>{error}</span><button className="button" onClick={()=>setRevision(n=>n+1)}>Erneut laden</button></div>}
    {pending&&<section className={styles.feedback} role="status"><strong>Kauf noch nicht geklärt: {pending.request.quantity} × {pending.itemName}</strong><p>Die ursprüngliche Anfrage bleibt erhalten. Eine Wiederholung prüft denselben Kauf. Beim Beenden wird eine bereits erfolgte Buchung angezeigt; eine offene Anfrage wird gesperrt.</p><button className="button" disabled={saving||loading} onClick={()=>void send(pending)}>Ursprünglichen Kauf prüfen / erneut senden</button> <button className="button" disabled={saving||loading} onClick={()=>void cancelPending(pending)}>Offene Anfrage beenden</button></section>}
    {message&&<p role="status" className={styles.feedback}>{message}</p>}
    {loading&&!view&&<p role="status" className={ui.muted}>{mode==='merchant'?'Angebote':'Konto'} werden geladen …</p>}
    {view?.selectedCharacter&&!view.wallet&&<p className={ui.notice}>Für diesen Charakter gibt es noch kein Konto. {mode==='account'?'Die Spielleitung eröffnet es mit einer begründeten Buchung, oder du lässt unten ein altes Finanzprofil zuordnen.':'Die Spielleitung eröffnet es mit einer begründeten Buchung.'} Bis dahin kannst du Angebote ansehen, aber nicht kaufen.</p>}
    {mode==='merchant'&&view&&!view.selectedMerchant&&estateOpen&&<EstateOffice mode="office" characterId={view.selectedCharacter?.id??null} balanceMinor={view.wallet?.balanceMinor??null} onBack={()=>setEstateOpen(false)} onChanged={()=>{setRevision(n=>n+1);onRefresh();}}/>}
    {mode==='merchant'&&view&&!view.selectedMerchant&&!estateOpen&&<>
      {!view.merchants.length&&!view.estateListings?<section className={ui.empty} data-room-panel><Store size={30} aria-hidden="true"/><h2>Noch keine Kontakte</h2><p>Die Spielleitung hat für diese Chronik noch keine Händler freigegeben.</p></section>:
      <section className={ui.contacts} aria-labelledby="contacts-title">
        <header className={ui.contactsHead}><p className={ui.eyebrow}>Deine Kontakte</p><h2 id="contacts-title">Wen suchst du heute Nacht auf?</h2></header>
        <div className={ui.merchantGrid}>{view.merchants.map(m=><button type="button" data-nav className={ui.merchantCard} disabled={saving||!!pending} key={m.id} onClick={()=>openMerchant(m.id)}>
          <MerchantPortrait name={m.name} className={ui.cardPortrait}/>
          <span className={ui.cardPlate}><em>{m.role}</em><strong>{m.name}</strong><span>{m.description}</span><b>Laden betreten</b></span>
        </button>)}{!!view.estateListings&&<button type="button" data-nav className={ui.merchantCard} disabled={saving||!!pending} onClick={()=>setEstateOpen(true)}>
          <MerchantPortrait name="Van Laak Immobilien" className={ui.cardPortrait}/>
          <span className={ui.cardPlate}><em>Makler</em><strong>Van Laak Immobilien</strong><span>Wohnungen, Lofts, Lager und Anwesen am Niederrhein. Mieten oder kaufen. {view.estateListings} Objekte im Fenster.</span><b>Büro betreten</b></span>
        </button>}</div>
      </section>}
    </>}
    {mode==='merchant'&&view?.selectedMerchant&&<section className={ui.shopScreen} aria-labelledby="merchant-title">
      <header className={ui.shopkeeper} data-room-panel data-ornate>
        <button type="button" className={ui.back} disabled={saving||!!pending} onClick={()=>openMerchant('')}><ArrowLeft size={16} aria-hidden="true"/>Kontakte</button>
        <MerchantPortrait name={view.selectedMerchant.name} className={ui.keeperPortrait}/>
        <div className={ui.keeperText}>{merchantCard?.role&&<p className={ui.eyebrow}>{merchantCard.role}</p>}<h2 id="merchant-title">{view.selectedMerchant.name}</h2><blockquote className={ui.speech}>{merchantGreeting(view.selectedMerchant.name)}</blockquote></div>
        <div className={ui.purse}><Coins size={22} aria-hidden="true"/><span>Dein Geld</span><strong>{view.wallet?euros(balance):'kein Konto'}</strong></div>
      </header>
      <div className={ui.shopTabs} role="tablist" aria-label="Handel">
        <button type="button" role="tab" aria-selected={shopTab==='buy'} onClick={()=>setShopTab('buy')}><ShoppingBag size={17} aria-hidden="true"/>Kaufen<small>{view.stock.length}</small></button>
        <button type="button" role="tab" aria-selected={shopTab==='sell'} disabled={!view.selectedCharacter} onClick={()=>setShopTab('sell')}><HandCoins size={17} aria-hidden="true"/>Verkaufen</button>
      </div>
      {shopTab==='sell'&&view.selectedCharacter?<MerchantSell characterId={view.selectedCharacter.id} scope={view.scope} merchantName={view.selectedMerchant.name} onSold={msg=>{setMessage(msg);setRevision(n=>n+1);onRefresh();}}/>:
      <div className={ui.shopBody}>
        <section className={ui.wares} data-room-panel aria-label="Sortiment">
          {categories.length>1&&<nav className={ui.catTabs} role="group" aria-label="Kategorie">{['',...categories].map(c=>{const Icon=CATEGORY_ICONS[c]??Package;return <button type="button" key={c||'alle'} aria-pressed={category===c} title={c||'Alles'} onClick={()=>pickCategory(c)}><Icon size={16} aria-hidden="true"/><span>{c||'Alles'}</span></button>;})}</nav>}
          {kinds.length>1&&<div className={ui.kinds} role="group" aria-label={'Art: '+category}>{['',...kinds].map(k=><button type="button" key={k||'alle'} aria-pressed={kind===k} onClick={()=>setKind(k)}>{k||'Alle Arten'}</button>)}</div>}
          <div className={ui.tools}>
            <label className={ui.search}><Search size={16} aria-hidden="true"/><input aria-label="Händlerangebote durchsuchen" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Sortiment durchsuchen …"/></label>
            <label className={ui.sort}><span>Sortieren</span><select value={sort} onChange={e=>setSort(e.target.value as Sort)}><option value="name">Name</option><option value="cheap">Günstigste zuerst</option><option value="dear">Teuerste zuerst</option></select></label>
            {view.wallet&&<label className={ui.onlyMine}><input type="checkbox" checked={affordableOnly} onChange={e=>setAffordableOnly(e.target.checked)}/>Nur was ich bezahlen kann</label>}
          </div>
          {!view.stock.length&&<div className={ui.waresEmpty}><img className={ui.emptyArt} src="/graphics/game-ui/leer-theke.webp" alt="" width={512} height={512} loading="lazy"/><p>Gerade liegt nichts auf der Theke.</p></div>}
          {view.stock.length>0&&!visible.length&&<p className={ui.muted}>Kein Angebot passt. Ändere Suche, Art oder den Preisfilter.</p>}
          <div className={ui.waresGrid}>{visible.slice(0,60).map(s=><button type="button" data-nav data-stock-id={s.id} data-category={s.category} data-soldout={s.quantity<=0||undefined} data-expensive={view.wallet&&s.unitPriceMinor>balance||undefined} className={ui.ware} aria-pressed={selectedId===s.id} disabled={saving||!!pending} key={s.id} onClick={()=>showWare(s)}>
            {s.asset?<img src={s.asset.thumbnailPath} alt="" width={128} height={128} loading="lazy" decoding="async"/>:<span className={ui.noImage} aria-hidden="true">{s.name.slice(0,1)}</span>}
            <span className={ui.wareStock}>{s.quantity>0?`×${s.quantity}`:'aus'}</span>
            <span className={ui.wareName}>{s.name}</span>
            {!!s.rules?.facts.length&&<span className={ui.wareFacts}>{s.rules.facts.slice(0,2).map(f=><span key={f.label}><i>{f.label}</i><b>{f.value.replace('Körperkraft','Kraft')}</b></span>)}</span>}
            <span className={ui.priceTag}><Coins size={12} aria-hidden="true"/>{euros(s.unitPriceMinor)}</span>
          </button>)}</div>
          {visible.length>60&&<p className={ui.muted}>Die ersten 60 passenden Angebote. Grenze die Auswahl über Suche oder Kategorie ein.</p>}
        </section>
        <aside className={ui.tooltip} data-room-panel aria-live="polite">{!selected?<div className={ui.offerEmpty}><img className={ui.emptyArt} src="/graphics/game-ui/leer-theke.webp" alt="" width={512} height={512} loading="lazy"/><p>Zeig auf etwas im Regal. {view.selectedMerchant.name} nennt dir den Preis.</p></div>:<>
          <div className={ui.tooltipImage} data-category={selected.category}>{selected.asset?<img src={selected.asset.detailPath} alt={selected.name} width={240} height={240}/>:<span className={ui.noImageLarge} aria-hidden="true">{selected.name.slice(0,1)}</span>}</div>
          <p className={ui.eyebrow}>{selected.category}</p><h3>{selected.name}</h3><p className={ui.flavor}>{selected.description}</p>
          {!!selected.rules?.facts.length&&<dl className={ui.rules} aria-label="Spielwerte">{selected.rules.facts.map(f=><div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
          {selected.rules?.note&&<p className={ui.ruleNote}>{selected.rules.note}</p>}
          {selected.rules?.role==='weapon'&&selected.rules.group&&<div className={ui.fitting}><span>Passende Munition</span>{fitting.length?fitting.map(s=><button type="button" key={s.id} disabled={saving||!!pending} onClick={()=>{showWare(s);document.querySelector<HTMLElement>(`[data-stock-id="${s.id}"]`)?.scrollIntoView({block:'nearest'});}}>{s.name}<b>{euros(s.unitPriceMinor)}</b></button>):<small>Führt dieser Händler gerade nicht.</small>}</div>}
          <dl className={ui.facts}><div><dt>Stückpreis</dt><dd>{euros(selected.unitPriceMinor)}</dd></div><div><dt>Gewicht</dt><dd>{(selected.unitWeightGrams/1000).toLocaleString('de-DE')} kg</dd></div><div><dt>Vorrat</dt><dd>{selected.quantity}</dd></div></dl>
          <div className={ui.stepper}><span>Menge</span><button type="button" aria-label="Eins weniger" disabled={saving||!!pending||quantity<=1} onClick={()=>setQuantity(q=>Math.max(1,q-1))}><Minus size={14}/></button><input aria-label="Kaufmenge" type="number" min={1} max={max} step={1} value={quantity} disabled={saving||!!pending} onChange={e=>setQuantity(Number(e.target.value))}/><button type="button" aria-label="Eins mehr" disabled={saving||!!pending||quantity>=max} onClick={()=>setQuantity(q=>Math.min(max,q+1))}><Plus size={14}/></button></div>
          <div className={ui.receipt}><span>Summe</span><strong>{euros(total)}</strong><span>Danach</span><strong data-negative={!affordable||undefined}>{view.wallet?euros(balance-total):'–'}</strong></div>
          <button data-buy className="button primary" disabled={saving||loading||!!pending||!view.wallet||!view.selectedCharacter||!valid||!affordable} onClick={()=>void buy()}>{saving?'Wird gebucht …':`Für ${euros(total)} kaufen`}</button>
          <small className={ui.hint}>{!view.wallet?'Ohne Konto kein Kauf.':!affordable?`Dir fehlen ${euros(total-balance)}.`:`Danach bleiben ${euros(balance-total)}. Die Ware kommt ins Lager dieses Charakters.`}</small>
        </>}</aside>
      </div>}
    </section>}
    {mode==='account'&&view?.salary&&<section className={ui.salary} data-room-panel><h2>Gehalt</h2><p><strong>Ressourcen {view.salary.resources}</strong> · {view.salary.monthlyMinor?<>{euros(view.salary.monthlyMinor)} am 1. jedes Monats. Nächster Zahltag: {new Date(view.salary.nextPayday+'T12:00:00').toLocaleDateString('de-DE',{dateStyle:'long'})}.</>:<>Ohne Ressourcen gibt es kein Gehalt. Wie deine Figur an Geld kommt, erzählst du der Spielleitung.</>}</p>{view.salary.monthlyMinor>0&&<p className={ui.muted}>Das Gehalt kommt nur, wenn du im Monat davor mindestens einmal an einem Tag ohne Spielabend hier warst. Sonst verfällt es.</p>}{view.salary.last&&<p className={ui.muted}>Zuletzt ({view.salary.last.label}): {view.salary.last.outcome==='paid'?`${euros(view.salary.last.amountMinor)} ausgezahlt`:view.salary.last.outcome==='absent'?'verfallen, weil du nicht online warst':'kein Gehalt'}.</p>}</section>}
    {mode==='account'&&view?.selectedCharacter&&<EstateOffice mode="holdings" characterId={view.selectedCharacter.id} balanceMinor={view.wallet?.balanceMinor??null} onChanged={()=>{setRevision(n=>n+1);onRefresh();}}/>}
    {mode==='account'&&view&&<section className={ui.ledger} data-room-panel><h2>Buchungsbelege</h2>{view.receipts.length?<ol>{view.receipts.map(r=>{const amount=receiptAmount(r);return <li key={r.id}><div><strong>{r.kind==='purchase'?'Händlerkauf':r.kind==='sale'?'Verkauf an Händler':r.kind==='trade'?(r.body.priceMinor===0?'Geschenk':'Spielerhandel'):'Kontobuchung'}</strong><small>{r.body.reason??(r.body.items?.length?r.body.items.map(i=>`${i.quantity} × ${i.name}`).join(' · '):r.body.itemName?`${r.body.quantity??1} × ${r.body.itemName}`:'Gespeicherter Vorgang')}</small></div><time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'})}</time><span className={amount===null?ui.amount:amount<0?ui.minus:ui.plus}>{amount===null?(r.body.totalMinor!==undefined?euros(r.body.totalMinor):'Beleg'):`${amount>0?'+':'−'}${euros(Math.abs(amount))}`}</span></li>;})}</ol>:<p className={ui.muted}>Noch keine Buchungen für diesen Charakter.</p>}</section>}
    {mode==='account'&&<nav className={ui.links} aria-label="Weiter"><a className="button" href="/spielbereich?bereich=haendler">Zu den Händlern</a><a className="button" href="/spielbereich?bereich=gefallen">Gefallen und Schulden</a></nav>}
    {mode==='merchant'&&view&&!view.selectedMerchant&&<KeyHints mode={inputMode} hints={[{keys:['↑','↓','←','→'],pad:'DPAD',label:'Bewegen'},{keys:['Enter'],pad:'A',label:'Händler besuchen'}]}/>}
    {atCounter&&<KeyHints mode={inputMode} hints={[{keys:['↑','↓','←','→'],pad:'DPAD',label:'Bewegen'},{keys:['Enter'],pad:'A',label:'Auswählen'},{keys:['Esc'],pad:'B',label:selectedId?'Angebot schließen':'Zurück'},{keys:['Q','E'],pad:'LB',label:'Kategorie'},{keys:['−','+'],label:'Menge'},{keys:['Y'],pad:'Y',label:'Zur Kasse'},{keys:['/'],label:'Suchen'}]}/>}
  </div>;
}
