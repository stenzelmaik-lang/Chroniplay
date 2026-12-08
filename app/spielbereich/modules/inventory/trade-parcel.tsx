"use client";
/* eslint-disable @next/next/no-img-element -- Reviewed catalog images or authenticated item/offer media. */
import type {TradePreviewItem} from './use-character-trades';
import styles from './inventory.module.css';
const profileLabels:Record<string,string>={damage:'Schaden',range:'Reichweite',rate:'Schussfolge',capacity:'Magazin',currentAmmo:'Munition',concealability:'Verbergung',concealmentClass:'Verbergungsklasse',weaponType:'Waffenart',note:'Notiz',armorClass:'Rüstungsklasse',armorValue:'Rüstungswert',dexterityPenalty:'Geschick-Abzug'};
export function TradeParcel({items,tradeId,ownPreview=false}:{items:TradePreviewItem[];tradeId?:string;ownPreview?:boolean}){
 return <div className={styles.tradeParcel}>{items.map(item=>{
  const parent=items.find(other=>other.sourceItemId===item.parentContainerId);
  const image=item.hasImage?(ownPreview?'/api/inventory/media?itemId='+encodeURIComponent(item.sourceItemId):tradeId?'/api/character-trades/media?tradeId='+encodeURIComponent(tradeId)+'&itemId='+encodeURIComponent(item.sourceItemId):undefined):item.asset?.thumbnailPath;
  return <article className={styles.tradeParcelItem} key={item.sourceItemId}>{image&&<img src={image} alt={item.name} width={72} height={88} loading="lazy"/>}<div><strong>{item.quantity} × {item.name}</strong><small>{item.category} · {(item.unitWeightGrams/1000).toLocaleString('de-DE')} kg pro Einheit{parent?' · in '+parent.name:''}</small><p>{item.description||'Keine zusätzliche Beschreibung.'}</p><details><summary>Eigenschaften ansehen</summary><p>{item.slotCost} Trageplätze für den Eintrag{item.container?` · ${(item.container.maxContentWeightGrams/1000).toLocaleString('de-DE')} kg zulässiger Inhalt`:''}</p>{item.tags?.length>0&&<p>{item.tags.join(' · ')}</p>}{[item.weaponProfile,item.armorProfile].filter(Boolean).map((profile,index)=><dl className={styles.detailFacts} key={index}>{Object.entries(profile!).filter(([key,value])=>key!=='rulesTemplateId'&&value!==undefined&&value!==null&&value!=='').map(([key,value])=><div key={key}><dt>{profileLabels[key]??key}</dt><dd>{String(value)}</dd></div>)}</dl>)}</details></div></article>;
 })}</div>;
}
