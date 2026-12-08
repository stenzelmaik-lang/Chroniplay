import type {CatalogItem} from './item-catalog';
import type {CheckSpec} from './live-checks';
import {W10_ATTRIBUTE_KEYS,W10_ABILITY_KEYS} from './trait-ids.ts';

/** Prepares the existing SL check form. This neither issues a check nor adds
 * item bonuses, damage, costs or draft combat rules to the W10 engine. */
export function inventoryCheckDraft(input:{itemName:string;action:CatalogItem['actions'][number];characterId:string;difficulty:number}):CheckSpec{
 const action=input.action;
 if(action.kind!=='check-draft'||!input.characterId.trim()||input.characterId.length>100||!Number.isInteger(input.difficulty)||input.difficulty<2||input.difficulty>10)throw Error('Figur und Schwierigkeit für den Probenvorschlag prüfen.');
 const attributeId=Object.entries(W10_ATTRIBUTE_KEYS).find(([,label])=>label===action.attribute)?.[0];
 const abilityId=Object.entries(W10_ABILITY_KEYS).find(([,label])=>label===action.ability)?.[0];
 if(!attributeId||!abilityId)throw Error('Der Vorschlag enthält unbekannte Eigenschaften.');
 return {title:(input.itemName+' · '+action.label).trim().slice(0,160),attributeId,abilityId,difficulty:input.difficulty,targetCharacterIds:[input.characterId],hints:('Gegenstandsaktion als Vorschlag. Vor Ausgabe prüfen. '+action.note).slice(0,2000)};
}
