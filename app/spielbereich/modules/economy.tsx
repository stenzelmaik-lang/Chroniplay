"use client";
import type {Entry} from '@/domain/legacy';
import {CommercePanel} from './commerce-panel';
export function EconomyPanel({entries,onRefresh,activeCharacterId,onActiveCharacterChange}:{entries:Entry[];onRefresh:()=>void;activeCharacterId:string|null;onActiveCharacterChange:(id:string|null)=>void}){
  const legacy=entries.filter(e=>e.kind==='wirtschaft');
  return <><CommercePanel mode="account" characterId={activeCharacterId} onCharacterChange={onActiveCharacterChange} onRefresh={onRefresh}/>{legacy.length>0&&<details className="panel"><summary>Bisherige Finanzprofile · vor der Kontoübernahme prüfen</summary><p>Diese alten Einträge bleiben unverändert erhalten. Ein Saldo wird erst nach eindeutiger Charakterzuordnung übernommen.</p>{legacy.map(e=><article key={e.id}><h3>{e.title}</h3><p>Bisheriger Betrag: {e.body.money_euro!==undefined||e.body.money!==undefined?Number(e.body.money_euro??e.body.money).toLocaleString('de-DE',{style:'currency',currency:'EUR'}):'Nicht erfasst'}</p>{e.body.transactions?.map((t,index)=><p key={t.id||index}>{t.date} · {t.description} · {Number(t.amount).toLocaleString('de-DE',{style:'currency',currency:'EUR'})}</p>)}</article>)}</details>}</>;
}
