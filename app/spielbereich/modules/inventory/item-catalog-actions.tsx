"use client";
import {useState} from 'react';
import type {CatalogItem} from '@/domain/item-catalog';
import {api} from '../api-client';
import styles from './inventory.module.css';
export function ItemCatalogActions({catalogItemId}:{catalogItemId:string}){
 const [item,setItem]=useState<CatalogItem|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 async function load(){if(loading)return;setLoading(true);setError('');try{setItem((await api<{item:CatalogItem}>('/api/item-catalog?id='+encodeURIComponent(catalogItemId))).item);}catch(e){setError((e as Error).message);}finally{setLoading(false);}}
 return <details className={styles.ruleReadout} onToggle={e=>{if(e.currentTarget.open&&!item&&!loading&&!error)void load();}}><summary>Mögliche Gegenstandsaktionen</summary><p>Beschreibe, was du tun möchtest. Die Spielleitung entscheidet, ob eine Probe nötig ist. Eine ausgegebene Probe bestätigst du am Spieltisch in deinem Charakterbogen.</p>{loading&&<p role="status">Aktionen werden geladen …</p>}{item&&<ul>{item.actions.map(action=><li key={action.id}><strong>{action.label}</strong><p>{action.note}</p>{action.kind==='check-draft'&&<small>Vorschlag zur Absprache: {action.attribute} + {action.ability}. Kein automatischer Gegenstandsbonus.</small>}</li>)}</ul>}{error&&<p role="alert">{error}<button type="button" className="button" onClick={()=>void load()}>Erneut laden</button></p>}</details>;
}
