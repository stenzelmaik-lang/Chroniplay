import ruleBook from '@/data/item-catalog/weapon-rules.json';
import {concealmentLabels,damageKindLabels,damageText,rangeMeters,type WeaponRuleBook} from '@/domain/weapon-rules';
import {findCatalogItem} from './item-catalog';

const book=ruleBook as unknown as WeaponRuleBook;
export type ItemFacts={kind:string;facts:{label:string;value:string}[];group?:string;role?:'weapon'|'ammo'|'accessory'|'armor';note?:string};
const signed=(n:number)=>n>0?'+'+n:n<0?'−'+Math.abs(n):'±0';
/** Spielwerte einer Ware für Theke und Regal. Dieselben Zahlen, mit denen der Spieltisch rechnet. */
export function itemFacts(id:string):ItemFacts{
 const item=findCatalogItem(id),kind=item?.subcategory??'',w=book.weapons[id],ammo=book.ammo[id],gear=book.accessories[id];
 if(w){const range=w.kind==='melee'?null:rangeMeters(w,null).normal;return {kind,role:'weapon',...(w.ammoGroup?{group:w.ammoGroup}:{}),facts:[
  {label:'Schaden',value:damageText(w,null)},{label:w.kind==='ranged'?'Schuss':'Führung',value:signed(w.accuracy)},
  ...(range?[{label:'Reichweite',value:range+' m'}]:[]),...(w.capacity?[{label:'Magazin',value:String(w.capacity)}]:[]),
  {label:'Kraft ab',value:String(w.minStrength)},{label:'Tragbar',value:concealmentLabels[w.concealment]}]};}
 if(ammo)return {kind,role:'ammo',group:ammo.group,facts:[{label:'Inhalt',value:String(ammo.rounds)},{label:'Schaden',value:signed(ammo.damage)+(ammo.kind?' · '+damageKindLabels[ammo.kind]:'')},...(ammo.armor?[{label:'Rüstung des Ziels',value:signed(ammo.armor)}]:[])]};
 if(gear)return {kind,role:'accessory',facts:[],note:gear.note};
 const armor=item?.combat&&'armor' in item.combat?item.combat.armor:null;
 if(armor)return {kind,role:'armor',facts:[{label:'Rüstung',value:'+'+armor.value},{label:'Geschick',value:signed(armor.dexterityPenalty)}]};
 return {kind,facts:[]};
}
