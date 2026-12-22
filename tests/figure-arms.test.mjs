import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIGURE_TYPES,resolveFigure} from '../domain/standard-figures.ts';
import {armsOf,canCarryWeapon,deriveFigureSoak,figureTraits,hurtAfter,suggestedWeapon} from '../domain/figure-arms.ts';
import {damageLevels,defaultAttack,deriveAttack,deriveDamage,playerCombatRef} from '../domain/weapon-rules.ts';
const book=JSON.parse(readFileSync(new URL('../data/item-catalog/weapon-rules.json',import.meta.url),'utf8'));
const figure=(typeId,extra={})=>({typeId,stats:resolveFigure(typeId,'standard'),hurt:0,...extra});

test('SEK-Beamter: 3 Geschick + 3 Schusswaffen + 1 Schuss-Bonus − 2 Rüstung = 5 Würfel gegen 6, Treffer 7 Schaden',()=>{
 const f=figure('hunter_tactical'),arms=armsOf(f,book),w=book.weapons[arms.weaponId];
 assert.deepEqual(arms,{weaponId:'item.sturmgewehr-modern',rounds:30,ammoId:null});
 const {traits}=figureTraits(f,w),r=deriveAttack(w,traits,defaultAttack,arms.rounds);
 assert.equal(r.pool,5);assert.equal(r.difficulty,6);assert.equal(r.shots,1);
 // Feuerstoß: 5 + 2 = 7 Würfel, Rückstoß hebt die Schwierigkeit auf 7, drei Schuss.
 const burst=deriveAttack(w,traits,{...defaultAttack,mode:'burst'},arms.rounds);assert.deepEqual([burst.pool,burst.difficulty,burst.shots],[7,7,3]);
 // Drei Erfolge: 7 Grundschaden + 2 zusätzliche Erfolge.
 assert.equal(deriveDamage(w,traits,3,'body').pool,9);
});
test('Wunden kosten Würfel, außer Gefecht heißt kein Angriff',()=>{
 const w=book.weapons['item.sturmgewehr-modern'];
 // Drittes Kästchen der menschlichen Leiste: „Verletzt“ −1, sechstes: „Verkrüppelt“ −5, siebtes: kampfunfähig.
 assert.equal(figureTraits(figure('hunter_tactical',{hurt:3}),w).traits.wounds,-1);
 const down=figureTraits(figure('hunter_tactical',{hurt:7}),w);assert.equal(down.traits,null);assert.match(down.blocked,/außer Gefecht/);
});
test('Vorschläge gibt es im Katalog, sie passen zum Wertekasten; Tiere, Schwärme und Geister bleiben unbewaffnet',()=>{
 for(const type of FIGURE_TYPES){
  const f=figure(type.id),id=suggestedWeapon(f.stats),arms=armsOf(f,book);
  if(id)assert.ok(book.weapons[id],type.id+' '+id);
  if(['tier','schwarm','geist'].includes(type.species)||type.id==='ghoul_dog'){assert.equal(canCarryWeapon(f),false,type.id);assert.equal(arms,null,type.id);}
  // Schusswaffen verursachen denselben Grundschaden wie die Schnellaktion im Wertekasten.
  const shot=f.stats.actions.find(a=>a.ability==='Schusswaffen'&&a.damage);
  if(shot&&id&&book.weapons[id].kind==='ranged'&&f.stats.actions.filter(a=>a.ability==='Schusswaffen'&&a.damage).length===1)assert.equal(book.weapons[id].damage.dice,shot.damage.bonus,type.id);
 }
 assert.equal(armsOf(figure('hunter_tactical',{arms:null}),book),null,'Bewusst entwaffnet bleibt entwaffnet');
 assert.equal(armsOf(figure('civilian_passerby'),book),null);
 assert.equal(armsOf(figure('civilian_passerby',{arms:{weaponId:'item.flinte-doppellauf',rounds:1,ammoId:null}}),book).rounds,1);
});
test('Absorption: Mensch mit Weste 4 gegen tödlich, Kainit 5 und halbierte Wucht, Geist körperlos, Schwarm nichts',()=>{
 const police=deriveFigureSoak(figure('hunter_tactical'),'lethal');assert.deepEqual([police.victim,police.pool],['mortal',4]);
 assert.equal(deriveFigureSoak(figure('hunter_tactical'),'bashing').pool,7);
 // Panzerbrechend −2 nimmt nur Rüstung weg, nie die Widerstandsfähigkeit: 7 − 4 = 3 bleibt das Minimum.
 assert.equal(deriveFigureSoak(figure('hunter_tactical'),'lethal',-2).pool,2);assert.equal(deriveFigureSoak(figure('hunter_tactical'),'bashing',-9).pool,3);
 const templar=deriveFigureSoak(figure('vampire_templar'),'bashing',-2);assert.deepEqual([templar.victim,templar.pool],['vampire',5]);
 assert.equal(damageLevels('vampire','bashing',6,1),2);
 assert.equal(deriveFigureSoak(figure('vampire_templar'),'aggravated').pool,1);
 assert.equal(deriveFigureSoak(figure('spirit_restless'),'lethal').intangible,true);assert.equal(deriveFigureSoak(figure('swarm_rats'),'bashing').pool,0);
 const old=figure('civilian_passerby');delete old.stats.soak;assert.equal(deriveFigureSoak(old,'bashing').pool,2);assert.equal(deriveFigureSoak(old,'lethal').pool,0);
});
test('Die Leiste läuft nicht über',()=>{assert.equal(hurtAfter(figure('hunter_tactical',{hurt:5}),9),7);assert.equal(hurtAfter(figure('animal_rat',{hurt:1}),2),3);assert.equal(hurtAfter(figure('animal_rat',{hurt:3}),4),4);});
test('Die Runde erfährt weder Werte noch Namen der Figur',()=>{
 const part={id:'attribute',label:'Geschick',amount:3,basis:'bogen'},ref={phase:'damage',title:'Pistole · Schaden',itemId:'item.x',itemName:'Pistole',parts:[part],difficultyParts:[part]};
 const npc=playerCombatRef({...ref,npc:true,figureId:'geheim'});assert.deepEqual([npc.parts,npc.difficultyParts,'figureId' in npc],[[],[],false]);
 const resolution={victim:'vampire',characterId:null,figureId:'geheim',name:'Ahn 1',soakId:null,kind:'bashing',levels:2,applied:true};
 assert.equal('resolution' in playerCombatRef({...ref,resolution:{...resolution,open:false}}),false);
 const open=playerCombatRef({...ref,resolution:{...resolution,open:true}});assert.equal(open.resolution.name,'Gegner');assert.ok(!/geheim|Ahn|vampire/.test(JSON.stringify(open)));assert.deepEqual(open.parts,[part],'Der eigene Wurf bleibt nachvollziehbar');
});
