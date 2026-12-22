/** Bewaffnete Gegner: aus einer eingesetzten Standardfigur wird dieselbe Rechnung wie aus einem Charakterbogen.
 * Reine Ableitung ohne Zufall und ohne Speichern; Server und Regie rechnen mit denselben Funktionen. */
import {healthOf,typeById,woundPenalty,type FigureStats,type LiveFigure} from './standard-figures.ts';
import {POOL_LIMIT,type AttackTraits,type DamageKind,type RulePart,type Victim,type WeaponRuleBook,type WeaponRules} from './weapon-rules.ts';

/** Waffe in der Hand der Figur. `null` heißt bewusst unbewaffnet, ein fehlender Eintrag heißt: Vorschlag aus dem Wertekasten. */
export type FigureArms=Readonly<{weaponId:string;rounds:number|null;ammoId:string|null}>;

// Reihenfolge zählt: Trägt der Wertekasten mehrere Waffen, liegt die stärkste Schusswaffe zuerst in der Hand.
const suggestions:readonly (readonly [RegExp,string])[]=[
 [/Sturmgewehr/,'item.sturmgewehr-modern'],[/Maschinenpistole/,'item.mp-gross'],[/Schwere Pistole/,'item.pistole-gross-45'],[/Dienstpistole/,'item.pistole-dienst-9mm'],[/Pistole/,'item.pistole-kompakt-9mm'],
 [/Ritualdolch/,'item.silberdolch-zeremoniell'],[/Kampfmesser/,'item.kampfmesser-feststehend'],[/Stockdegen/,'item.stockdegen'],[/Machete/,'item.machete-buschmesser'],[/Schwert|[Kk]linge/,'item.langschwert'],
 [/Baseballschläger/,'item.baseballschlaeger-holz'],[/Schlagstock/,'item.teleskopschlagstock'],[/Kette/,'item.kettenschloss-fahrrad'],[/Messer/,'item.klappmesser-einhand'],[/Pflock/,'item.holzpflock-esche'],
];
export function suggestedWeapon(stats:Pick<FigureStats,'actions'>):string|null{
 return suggestions.find(([pattern])=>stats.actions.some(action=>pattern.test(action.label)))?.[1]??null;
}
type Kind=Pick<LiveFigure,'typeId'|'stats'>;
const speciesOf=(f:Kind)=>f.stats.species??typeById(f.typeId)?.species??'mensch';
/** Tiere, Schwärme und Körperlose führen keine Waffen; ihre Angriffe stehen als Schnellaktion im Wertekasten. */
export function canCarryWeapon(f:Kind){return !['tier','schwarm','geist'].includes(speciesOf(f))&&f.typeId!=='ghoul_dog';}
export function loadFigure(book:Pick<WeaponRuleBook,'weapons'>,weaponId:string,ammoId:string|null=null):FigureArms|null{
 const weapon=book.weapons[weaponId];return weapon?{weaponId,rounds:weapon.kind==='ranged'&&weapon.capacity?weapon.capacity:null,ammoId}:null;
}
export function armsOf(f:Kind&{arms?:FigureArms|null},book:Pick<WeaponRuleBook,'weapons'>):FigureArms|null{
 if(!canCarryWeapon(f)||f.arms===null)return null;
 if(f.arms&&book.weapons[f.arms.weaponId])return f.arms;
 const id=suggestedWeapon(f.stats);return id?loadFigure(book,id):null;
}

export function figureTraits(f:Kind&Pick<LiveFigure,'hurt'>,weapon:WeaponRules):{traits:AttackTraits|null;blocked:string|null}{
 const {attributes,skills,disciplines,armor}=f.stats,value=(key:string)=>(attributes as Record<string,number>)[key]??0,penalty=woundPenalty(f.hurt,healthOf(f.stats));
 if(penalty===null)return {traits:null,blocked:'Diese Figur ist außer Gefecht und kann nicht handeln.'};
 return {traits:{attribute:value(weapon.attack.attribute),ability:skills[weapon.attack.ability]??0,strength:value('Körperkraft'),perception:value('Wahrnehmung'),potence:disciplines?.Potenz??0,wounds:penalty?-penalty:0,armorPenalty:armor?.penalty?-armor.penalty:0},blocked:null};
}

/** Absorption laut Wertekasten: dort sind Widerstandsfähigkeit, Seelenstärke und Rüstung je Art schon verrechnet. */
export function deriveFigureSoak(f:Kind,kind:DamageKind,armorShift=0){
 const species=speciesOf(f),parts:RulePart[]=[],victim:Victim=species==='vampir'?'vampire':'mortal',armor=f.stats.armor?.rating??0;
 // Figuren aus der Zeit vor den V20-Wertekästen kennen keine Absorption: dann gilt die Grundregel für Sterbliche.
 const base=f.stats.soak?f.stats.soak[kind]:f.stats.soak===undefined&&kind==='bashing'?f.stats.attributes.Widerstandsfähigkeit:0;
 if(base)parts.push({id:'soak',label:'Absorption laut Wertekasten',amount:base,basis:'bogen'});
 if(kind!=='aggravated'&&armor>0&&armorShift)parts.push({id:'ammo',label:'Munition gegen Rüstung',amount:Math.max(-armor,armorShift),basis:'haus'});
 return {victim,intangible:species==='geist',pool:Math.max(0,Math.min(POOL_LIMIT,parts.reduce((sum,part)=>sum+part.amount,0))),difficulty:6 as const,parts};
}
/** Gesundheitsleiste nach dem Treffer, höchstens bis zum letzten Kästchen. */
export function hurtAfter(f:Pick<LiveFigure,'hurt'|'stats'>,levels:number){return Math.min(healthOf(f.stats).length,f.hurt+Math.max(0,levels));}
