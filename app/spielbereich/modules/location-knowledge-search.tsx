'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,Search} from 'lucide-react';
import {api} from './api-client';
import styles from './location-knowledge-search.module.css';
type Result={title:string;context:string;snippet:string;href:string};
/** Search the released knowledge of one place (or all places). Results open the matching entry in place. */
export function LocationKnowledgeSearch({placeId,view='player',viewerId,onNavigate,hideHeading=false}:{placeId?:string;view?:string;viewerId?:string;onNavigate?:(href:string)=>boolean;hideHeading?:boolean}){
  const [q,setQ]=useState(''),[all,setAll]=useState(false),[results,setResults]=useState<Result[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{if(q.trim().length<2)return;let active=true;const timer=setTimeout(()=>{setBusy(true);api<{results:Result[]}>(`/api/locations/search?q=${encodeURIComponent(q)}&view=${view}${viewerId?"&viewerId="+encodeURIComponent(viewerId):""}${!all&&placeId?'&placeId='+encodeURIComponent(placeId):''}`).then(data=>{if(active){setResults(data.results);setError('');}}).catch(e=>{if(active)setError((e as Error).message);}).finally(()=>{if(active)setBusy(false);});},250);return()=>{active=false;clearTimeout(timer);};},[q,all,placeId,view,viewerId]);
  const searching=q.trim().length>=2;
  return <section className={styles.search} aria-label="Ortswissen suchen">
    {!hideHeading&&<header className={styles.head}><span className={styles.icon}><Search size={17} aria-hidden="true"/></span><div><h3>Ortswissen durchsuchen</h3><p>Beschreibungen, Räume und Erkenntnisse, die ihr schon kennt.</p></div></header>}
    <div className={styles.controls}>
      <label className={styles.field}><span className="sr-only">Suchbegriff</span><Search size={16} aria-hidden="true"/><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="Suchbegriff, z. B. Tresen oder Keller"/></label>
      {placeId&&<div className={styles.scope} role="radiogroup" aria-label="Suchbereich">
        <button type="button" role="radio" aria-checked={!all} onClick={()=>setAll(false)}>Dieser Ort</button>
        <button type="button" role="radio" aria-checked={all} onClick={()=>setAll(true)}>Alle Orte</button>
      </div>}
    </div>
    {error&&<p role="alert" className={styles.message}>{error}</p>}
    {searching&&<p role="status" className={styles.message}>{busy?'Suche läuft …':results.length===1?'1 Treffer':results.length+' Treffer'}</p>}
    {searching&&!busy&&results.length>0&&<ul className={styles.results}>{results.map((r,i)=><li key={r.href+':'+i}><a href={r.href} onClick={event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&event.button===0&&onNavigate?.(r.href))event.preventDefault();}}>
      <span className={styles.resultTop}><strong>{r.title}</strong><small>{r.context}</small></span>
      {r.snippet&&<span className={styles.snippet}>{r.snippet}</span>}
      <ArrowUpRight size={15} aria-hidden="true" className={styles.open}/>
    </a></li>)}</ul>}
  </section>;
}
