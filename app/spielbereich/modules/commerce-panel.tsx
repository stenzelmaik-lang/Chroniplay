"use client";
/* eslint-disable @next/next/no-img-element -- Reviewed local catalog thumbnails. */
import {useEffect,useRef,useState} from 'react';
import {api,ApiError} from './api-client';
import {purchaseIntent,readPurchaseIntent,type PendingPurchase} from '@/domain/commerce-intent';
import styles from './inventory/inventory.module.css';
type Stock={id:string;catalogItemId:string;name:string;category:string;description:string;unitWeightGrams:number;stackLimit:number;unitPriceMinor:number;quantity:number;revision:number;asset?:{thumbnailPath:string;detailPath:string}};
type PurchaseReceipt={id:string;itemId:string;itemName?:string;quantity:number;totalMinor:number};
type View={scope:string;characters:{id:string;name:string}[];selectedCharacter:{id:string;name:string}|null;wallet:{balanceMinor:number;currency:string;revision:number}|null;merchants:{id:string;name:string;role:string;description:string}[];selectedMerchant:{id:string;name:string;description:string}|null;stock:Stock[];receipts:{id:string;kind:string;createdAt:string;body:{priceMinor?:number;direction?:string;items?:{name:string;quantity:number}[];totalMinor?:number;deltaMinor?:number;reason?:string;itemName?:string;quantity?:number;catalogItemId?:string;balanceAfterMinor?:number}}[]};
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
  const [view,setView]=useState<View|null>(null),[merchantId,setMerchantId]=useState(''),[selectedId,setSelectedId]=useState(''),[quantity,setQuantity]=useState(1),[query,setQuery]=useState('');
  const [revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[pending,setPending]=useState<PendingPurchase|null>(null);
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
  const visible=view?.stock.filter(s=>[s.name,s.category,s.description].join(' ').toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE')))||[];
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
  return <div className={styles.root} aria-busy={loading||saving}>
    <header className={styles.hero}><div><h1>{mode==='merchant'?'Kontakte für die Nacht':'Dein Eurokonto'}</h1><span>{view?.selectedCharacter?.name||'Wähle deinen Charakter.'}</span></div>{view&&<label className={styles.characterSelect}><span>Charakter</span><select aria-label="Handelscharakter" disabled={saving||!!pending} value={view.selectedCharacter?.id||''} onChange={e=>{onCharacterChange(e.target.value||null);}}><option value="">Charakter auswählen …</option>{view.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</header>
    {error&&<div role="alert" className={styles.error}><span>{error}</span><button className="button" onClick={()=>setRevision(n=>n+1)}>Erneut laden</button></div>}
    {pending&&<section className={styles.feedback} role="status"><strong>Kauf noch nicht geklärt: {pending.request.quantity} × {pending.itemName}</strong><p>Die ursprüngliche Anfrage bleibt erhalten. Eine Wiederholung prüft denselben Kauf. Beim Beenden wird eine bereits erfolgte Buchung angezeigt; eine offene Anfrage wird gesperrt.</p><button className="button" disabled={saving||loading} onClick={()=>void send(pending)}>Ursprünglichen Kauf prüfen / erneut senden</button> <button className="button" disabled={saving||loading} onClick={()=>void cancelPending(pending)}>Offene Anfrage beenden</button></section>}
    {message&&<p role="status" className={styles.feedback}>{message}</p>}
    {loading&&<p role="status">{mode==='merchant'?'Angebote':'Konto'} werden geladen …</p>}
    {view?.selectedCharacter&&<div className={styles.accountReadout}><div><span>Verfügbares Guthaben</span><strong>{view.wallet?euros(view.wallet.balanceMinor):'Noch kein zugeordnetes Konto'}</strong></div><p>{view.wallet?'Alle Käufe bleiben mit ihrem Beleg bei diesem Charakter.':'Vorhandene Finanzprofile bleiben erhalten. Sie müssen vor der Kontoübernahme eindeutig zugeordnet werden.'}</p></div>}
    {mode==='merchant'&&view&&<>
      {!view.merchants.length&&<section className={styles.emptyZone}>Für diese Kampagne sind noch keine Händler freigegeben.</section>}
      <div className={styles.merchantContacts}>{view.merchants.map(m=><button type="button" className={styles.merchantContact} disabled={saving||!!pending} aria-pressed={merchantId===m.id} key={m.id} onClick={()=>{setMerchantId(m.id);setSelectedId('');setQuery('');setQuantity(1);}}><strong>{m.name}</strong><span>{m.role}</span><p>{m.description}</p></button>)}</div>
      {view.selectedMerchant&&<section className={styles.merchantStock}><header className={styles.zoneHeader}><div><h2>{view.selectedMerchant.name}</h2><p>{view.selectedMerchant.description}</p></div><label className={styles.search}><input aria-label="Händlerangebote durchsuchen" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Angebote durchsuchen …"/></label></header>
        {selected&&<div className={styles.merchantOffer}>{selected.asset&&<img src={selected.asset.detailPath} alt={selected.name} width={180} height={180}/>}<div><h3>{selected.name}</h3><p>{selected.description}</p><p>{(selected.unitWeightGrams/1000).toLocaleString('de-DE')} kg pro Stück · {selected.quantity} verfügbar</p><strong>{euros(selected.unitPriceMinor)} pro Stück</strong><label className={styles.field}><span>Menge</span><input aria-label="Kaufmenge" type="number" min={1} max={Math.min(selected.quantity,selected.stackLimit)} step={1} value={quantity} disabled={saving||!!pending} onChange={e=>setQuantity(Number(e.target.value))}/></label><button className="button primary" disabled={saving||loading||!!pending||!view.wallet||!view.selectedCharacter||!Number.isInteger(quantity)||quantity<1||quantity>Math.min(selected.quantity,selected.stackLimit)||quantity*selected.unitPriceMinor>(view.wallet?.balanceMinor??0)} onClick={()=>void buy()}>Für {euros(quantity*selected.unitPriceMinor)} kaufen</button><small>Die Ware kommt ins Lager dieses Charakters.</small></div></div>}
        <div className={styles.catalogGrid}>{visible.slice(0,48).map(s=><button type="button" className={styles.catalogTile} disabled={saving||!!pending} key={s.id} onClick={()=>{setSelectedId(s.id);setQuantity(1);}}>{s.asset?<img src={s.asset.thumbnailPath} alt={s.name} width={128} height={128} loading="lazy" decoding="async"/>:<span className={styles.catalogImagePending}>Einzelbild folgt</span>}<strong>{s.name}</strong><span>{euros(s.unitPriceMinor)}</span><small>{s.quantity} verfügbar</small></button>)}</div>
        {visible.length>48&&<p>Die ersten 48 passenden Angebote. Grenze die Auswahl über die Suche ein.</p>}
      </section>}
    </>}
    {mode==='account'&&view&&<section className={styles.storagePanel}><h2>Buchungsbelege</h2>{view.receipts.length?view.receipts.map(r=><article className={styles.receiptRow} key={r.id}><div><strong>{r.kind==='purchase'?'Händlerkauf':r.kind==='sale'?'Verkauf':r.kind==='trade'?(r.body.priceMinor===0?'Geschenk':'Spielerhandel'):'Kontobuchung'}</strong><span>{new Date(r.createdAt).toLocaleString('de-DE')}</span></div><span>{r.body.deltaMinor!==undefined?`${r.body.deltaMinor>0?'+':''}${euros(r.body.deltaMinor)}`:r.body.totalMinor!==undefined?euros(r.body.totalMinor):r.body.priceMinor!==undefined?`${r.body.direction==='outgoing'&&r.body.priceMinor>0?'+':r.body.direction==='incoming'&&r.body.priceMinor>0?'−':''}${euros(r.body.priceMinor)}`:'Details im Beleg'}</span><small>{r.body.reason??(r.body.items?.length?r.body.items.map(i=>`${i.quantity} × ${i.name}`).join(' · '):r.body.itemName?`${r.body.quantity??1} × ${r.body.itemName}`:'Gespeicherter Vorgang')}</small></article>):<p>Noch keine Buchungen für diesen Charakter.</p>}</section>}
    {mode==='account'&&<a className="button" href="/spielbereich?bereich=gefallen">Gefallen und Schulden öffnen</a>}
  </div>;
}
