"use client";
/* eslint-disable @next/next/no-img-element -- Reviewed local catalog thumbnails. */
import {useEffect,useRef,useState} from 'react';
import {api} from './api-client';
import styles from './inventory/inventory.module.css';
type Stock={id:string;catalogItemId:string;name:string;category:string;description:string;unitWeightGrams:number;stackLimit:number;unitPriceMinor:number;quantity:number;revision:number;asset?:{thumbnailPath:string;detailPath:string}};
type View={characters:{id:string;name:string}[];selectedCharacter:{id:string;name:string}|null;wallet:{balanceMinor:number;currency:string;revision:number}|null;merchants:{id:string;name:string;role:string;description:string}[];selectedMerchant:{id:string;name:string;description:string}|null;stock:Stock[];receipts:{id:string;kind:string;createdAt:string;body:{totalMinor?:number;deltaMinor?:number;reason?:string;quantity?:number;catalogItemId?:string;balanceAfterMinor?:number}}[]};
const euros=(minor:number)=>(minor/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
export function CommercePanel({mode,characterId,onCharacterChange,onRefresh}:{mode:'merchant'|'account';characterId:string|null;onCharacterChange:(id:string|null)=>void;onRefresh:()=>void}){
  const [view,setView]=useState<View|null>(null),[merchantId,setMerchantId]=useState(''),[selectedId,setSelectedId]=useState(''),[quantity,setQuantity]=useState(1),[query,setQuery]=useState('');
  const [revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const request=useRef<{signature:string;id:string}|null>(null);
  useEffect(()=>{
    let current=true;
    async function load(){setLoading(true);setView(null);setError('');try{const params=new URLSearchParams();if(characterId)params.set('characterId',characterId);if(merchantId)params.set('merchantId',merchantId);const result=await api<View>('/api/commerce?'+params);if(current)setView(result);}catch(e){if(current)setError((e as Error).message);}finally{if(current)setLoading(false);}}
    void load();return()=>{current=false;};
  },[characterId,merchantId,revision]);
  const selected=view?.stock.find(s=>s.id===selectedId);
  const visible=view?.stock.filter(s=>[s.name,s.category,s.description].join(' ').toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE')))||[];
  async function buy(){
    if(!selected||!view?.selectedCharacter||saving)return;
    const signature=[view.selectedCharacter.id,selected.id,selected.revision,quantity].join(':');
    if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()};
    setSaving(true);setError('');setMessage('');
    try{const result=await api<{receipt:{id:string;itemId:string;totalMinor:number};replayed:boolean}>('/api/commerce','POST',{action:'purchase',characterId:view.selectedCharacter.id,stockId:selected.id,expectedStockRevision:selected.revision,quantity,clientRequestId:request.current.id});
      setMessage(`${quantity} × ${selected.name} liegt im Lager. ${euros(result.receipt.totalMinor)} gebucht. Beleg ${result.receipt.id}.`);request.current=null;setRevision(n=>n+1);onRefresh();
    }catch(e){setError((e as Error).message);}finally{setSaving(false);}
  }
  return <div className={styles.root} aria-busy={loading||saving}>
    <header className={styles.hero}><div><h1>{mode==='merchant'?'Kontakte für die Nacht':'Dein Eurokonto'}</h1><span>{view?.selectedCharacter?.name||'Wähle deinen Charakter.'}</span></div>{view&&<label className={styles.characterSelect}><span>Charakter</span><select aria-label="Handelscharakter" disabled={saving} value={view.selectedCharacter?.id||''} onChange={e=>{request.current=null;onCharacterChange(e.target.value||null);}}><option value="">Charakter auswählen …</option>{view.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</header>
    {error&&<div role="alert" className={styles.error}><span>{error}</span><button className="button" onClick={()=>setRevision(n=>n+1)}>Erneut laden</button></div>}
    {message&&<p role="status" className={styles.feedback}>{message}</p>}
    {loading&&<p role="status">{mode==='merchant'?'Angebote':'Konto'} werden geladen …</p>}
    {view?.selectedCharacter&&<div className={styles.accountReadout}><div><span>Verfügbares Guthaben</span><strong>{view.wallet?euros(view.wallet.balanceMinor):'Noch kein zugeordnetes Konto'}</strong></div><p>{view.wallet?'Alle Käufe bleiben mit ihrem Beleg bei diesem Charakter.':'Vorhandene Finanzprofile bleiben erhalten. Sie müssen vor der Kontoübernahme eindeutig zugeordnet werden.'}</p></div>}
    {mode==='merchant'&&view&&<>
      {!view.merchants.length&&<section className={styles.emptyZone}>Für diese Kampagne sind noch keine Händler freigegeben.</section>}
      <div className={styles.merchantContacts}>{view.merchants.map(m=><button type="button" className={styles.merchantContact} aria-pressed={merchantId===m.id} key={m.id} onClick={()=>{setMerchantId(m.id);setSelectedId('');setQuery('');setQuantity(1);}}><strong>{m.name}</strong><span>{m.role}</span><p>{m.description}</p></button>)}</div>
      {view.selectedMerchant&&<section className={styles.merchantStock}><header className={styles.zoneHeader}><div><h2>{view.selectedMerchant.name}</h2><p>{view.selectedMerchant.description}</p></div><label className={styles.search}><input aria-label="Händlerangebote durchsuchen" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Angebote durchsuchen …"/></label></header>
        {selected&&<div className={styles.merchantOffer}>{selected.asset&&<img src={selected.asset.detailPath} alt={selected.name} width={180} height={180}/>}<div><h3>{selected.name}</h3><p>{selected.description}</p><p>{(selected.unitWeightGrams/1000).toLocaleString('de-DE')} kg pro Stück · {selected.quantity} verfügbar</p><strong>{euros(selected.unitPriceMinor)} pro Stück</strong><label className={styles.field}><span>Menge</span><input aria-label="Kaufmenge" type="number" min={1} max={Math.min(selected.quantity,selected.stackLimit)} step={1} value={quantity} disabled={saving} onChange={e=>setQuantity(Number(e.target.value))}/></label><button className="button primary" disabled={saving||loading||!view.wallet||!view.selectedCharacter||!Number.isInteger(quantity)||quantity<1||quantity>Math.min(selected.quantity,selected.stackLimit)||quantity*selected.unitPriceMinor>(view.wallet?.balanceMinor??0)} onClick={()=>void buy()}>Für {euros(quantity*selected.unitPriceMinor)} kaufen</button><small>Die Ware kommt ins Lager dieses Charakters.</small></div></div>}
        <div className={styles.catalogGrid}>{visible.slice(0,48).map(s=><button type="button" className={styles.catalogTile} key={s.id} onClick={()=>{setSelectedId(s.id);setQuantity(1);}}>{s.asset?<img src={s.asset.thumbnailPath} alt={s.name} width={128} height={128} loading="lazy" decoding="async"/>:<span className={styles.catalogImagePending}>Einzelbild folgt</span>}<strong>{s.name}</strong><span>{euros(s.unitPriceMinor)}</span><small>{s.quantity} verfügbar</small></button>)}</div>
        {visible.length>48&&<p>Die ersten 48 passenden Angebote. Grenze die Auswahl über die Suche ein.</p>}
      </section>}
    </>}
    {mode==='account'&&view&&<section className={styles.storagePanel}><h2>Buchungsbelege</h2>{view.receipts.length?view.receipts.map(r=><article className={styles.receiptRow} key={r.id}><div><strong>{r.kind==='purchase'?'Händlerkauf':r.kind==='sale'?'Verkauf':r.kind==='trade'?'Tausch':'Kontobuchung'}</strong><span>{new Date(r.createdAt).toLocaleString('de-DE')}</span></div><span>{r.body.deltaMinor!==undefined?`${r.body.deltaMinor>0?'+':''}${euros(r.body.deltaMinor)}`:r.body.totalMinor!==undefined?euros(r.body.totalMinor):'Details im Beleg'}</span><small>{r.body.reason??r.id}</small></article>):<p>Noch keine Buchungen für diesen Charakter.</p>}</section>}
    {mode==='account'&&<a className="button" href="/spielbereich?bereich=gefallen">Gefallen und Schulden öffnen</a>}
  </div>;
}
