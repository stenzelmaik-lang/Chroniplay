"use client";
import {useEffect,useRef,useState} from 'react';
import {z} from 'zod';
import type {InventoryItem} from '@/domain/inventory';
import {api,ApiError} from '../api-client';
import styles from './inventory.module.css';
const requestSchema=z.object({itemId:z.string(),amount:z.number().int().positive(),reason:z.string().min(1).max(500),expectedRevision:z.number().int().positive(),expectedCarryRevision:z.number().int().min(0),clientRequestId:z.string().uuid()}).strict();
type Request=z.infer<typeof requestSchema>;
type Receipt={amount:number;quantityAfter:number};
export function ItemConsumption({item,scope,carryRevision,onDone}:{item:InventoryItem;scope:string;carryRevision:number;onDone:(message:string)=>Promise<void>}){
 const [open,setOpen]=useState(false),[amount,setAmount]=useState(1),[reason,setReason]=useState('Im Spiel verbraucht'),[pending,setPending]=useState<Request|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const request=useRef<Request|null>(null),key='chroniplay:consumption:'+scope+':'+item.id;
 function persist(value:Request|null){request.current=value;setPending(value);try{if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);}catch{}}
 async function complete(receipt:Receipt){persist(null);setError('');setOpen(false);setAmount(1);await onDone(`${receipt.amount} Einheit${receipt.amount===1?'':'en'} verbraucht. ${receipt.quantityAfter?`${receipt.quantityAfter} bleiben im Inventar.`:'Der aufgebrauchte Eintrag bleibt im Archiv.'}`);}
 useEffect(()=>{
   let current=true;
   async function recover(){
    try{const stored=requestSchema.safeParse(JSON.parse(localStorage.getItem(key)??'null'));if(!stored.success||stored.data.itemId!==item.id)return;
     request.current=stored.data;setPending(stored.data);setOpen(true);
     const result=await api<{receipt:Receipt|null}>('/api/inventory/consume?requestId='+encodeURIComponent(stored.data.clientRequestId));
     if(current&&result.receipt){localStorage.removeItem(key);request.current=null;setPending(null);setOpen(false);await onDone(`${result.receipt.amount} Einheiten wurden bereits verbraucht. Der Bestand ist aktualisiert.`);}
    }catch{if(current)setError('Der ursprüngliche Verbrauch ist noch ungeklärt. Prüfe dieselbe Anfrage erneut.');}
   }
   void recover();return()=>{current=false;};
 // onDone refreshes the parent and must not restart an unresolved decision.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,item.id]);
 async function submit(){
  if(saving)return;
  const intent=request.current??{itemId:item.id,amount,reason:reason.trim(),expectedRevision:item.revision,expectedCarryRevision:carryRevision,clientRequestId:crypto.randomUUID()};
  persist(intent);setSaving(true);setError('');
  try{const result=await api<{receipt:Receipt}>('/api/inventory/consume','POST',intent);await complete(result.receipt);}
  catch(e){let checked=false,recovered:Receipt|null=null;try{recovered=(await api<{receipt:Receipt|null}>('/api/inventory/consume?requestId='+encodeURIComponent(intent.clientRequestId))).receipt;checked=true;}catch{}
   if(recovered)await complete(recovered);else if(checked&&e instanceof ApiError&&e.status>=400&&e.status<500&&e.status!==429){persist(null);setError(e.message);}else setError('Die Antwort ist unklar. Die ursprüngliche Menge und Anfrage bleiben für die erneute Prüfung erhalten.');
  }finally{setSaving(false);}
 }
 if(!open)return <button type="button" className="button" onClick={()=>setOpen(true)}>Verbrauch erfassen</button>;
 return <section className={styles.confirmPanel} aria-label="Verbrauch erfassen"><h4>Einheiten aufbrauchen</h4><p>Die Menge zählt die Einheiten dieses Eintrags, etwa ganze Packungen. Der Verbrauch verändert keine Blutpunkte, Heilwerte oder Würfelergebnisse.</p>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {pending?<p>Offene Anfrage: {pending.amount} Einheit{pending.amount===1?'':'en'} · {pending.reason}</p>:<><label className={styles.field}><span>Verbrauchte Einheiten</span><input aria-label="Verbrauchte Einheiten" type="number" min={1} max={item.quantity} step={1} value={amount} disabled={saving} onChange={e=>setAmount(Number(e.target.value))}/></label><label className={styles.field}><span>Grund</span><input aria-label="Verbrauchsgrund" maxLength={500} value={reason} disabled={saving} onChange={e=>setReason(e.target.value)}/></label><p>{amount===item.quantity?'Der vollständig aufgebrauchte Eintrag wird mit Beleg archiviert.':`${item.quantity-amount} Einheiten bleiben übrig.`}</p></>}
  <button type="button" className="button primary" disabled={saving||(!pending&&(!Number.isSafeInteger(amount)||amount<1||amount>item.quantity||!reason.trim()))} onClick={()=>void submit()}>{saving?'Wird geprüft …':pending?'Ursprünglichen Verbrauch prüfen / erneut senden':'Verbrauch bestätigen'}</button>
  {!pending&&<button type="button" className="button" disabled={saving} onClick={()=>setOpen(false)}>Abbrechen</button>}
 </section>;
}
