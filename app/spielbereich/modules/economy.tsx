"use client";
import type {Entry} from '@/domain/legacy';
import {FinanceMappingPanel} from './finance-mapping';
import {CommercePanel} from './commerce-panel';
import styles from './commerce.module.css';
export function EconomyPanel({entries,onRefresh,activeCharacterId,onActiveCharacterChange}:{entries:Entry[];onRefresh:()=>void;activeCharacterId:string|null;onActiveCharacterChange:(id:string|null)=>void}){
  const legacy=entries.filter(e=>e.kind==='wirtschaft');
  return <><CommercePanel mode="account" characterId={activeCharacterId} onCharacterChange={onActiveCharacterChange} onRefresh={onRefresh}/><details className={styles.older}><summary>Altes Finanzprofil übernehmen</summary><FinanceMappingPanel onRefresh={onRefresh}/></details>{legacy.length>0&&<details className={styles.older}><summary>Bisherige Finanzprofile · vor der Kontoübernahme prüfen</summary><p>Diese alten Einträge bleiben unverändert erhalten. Ein Saldo wird erst nach eindeutiger Charakterzuordnung übernommen.</p>{legacy.map(e=><article key={e.id}><h3>{e.title}</h3><p>Ursprüngliche Angabe: {e.body.money_euro!==undefined||e.body.money!==undefined||e.body.balance!==undefined?String(e.body.money_euro??e.body.money??e.body.balance):'Nicht erfasst'}</p>{e.body.transactions?.map((t,index)=><p key={t.id||index}>{t.date} · {t.description} · {String(t.amount)}</p>)}</article>)}</details>}</>;
}
