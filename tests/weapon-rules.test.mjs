import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deriveAttack,deriveDamage,deriveSoak,damageLevels,defaultAttack,damageText,rangeMeters,accessoryFits,equipmentBonus,roundsLeft} from '../domain/weapon-rules.ts';
const book=JSON.parse(readFileSync(new URL('../data/item-catalog/weapon-rules.json',import.meta.url),'utf8'));
const catalog=JSON.parse(readFileSync(new URL('../data/item-catalog/catalog-enrichment.json',import.meta.url),'utf8'));
const W=id=>book.weapons['item.'+id],A=id=>book.ammo['item.'+id];
const traits={attribute:3,ability:2,strength:2,perception:3,potence:0,wounds:0,armorPenalty:0};
const attack=(id,choice={},t={},loaded=W(id).capacity??null,acc=[])=>deriveAttack(W(id),{...traits,...t},{...defaultAttack,...choice},loaded,acc);
const part=(r,id)=>[...r.poolParts,...r.difficultyParts].filter(p=>p.id===id).map(p=>p.amount);

test('Panos Beispiel: Geschick 3 + Schusswaffen 2 + Schuss-Bonus 1 ergibt 6 Würfel gegen 6',()=>{
 const r=attack('pistole-dienst-9mm');assert.equal(r.pool,6);assert.equal(r.difficulty,6);assert.equal(r.shots,1);assert.equal(r.blocked,null);
 assert.deepEqual(r.poolParts.map(p=>[p.label,p.amount,p.basis]),[['Geschick',3,'bogen'],['Schusswaffen',2,'bogen'],['Schuss-Bonus der Waffe',1,'haus']]);
});
test('Verletzung, Rüstung und fehlende Körperkraft kosten Würfel und stehen einzeln in der Rechnung',()=>{
 // Abgesägte Pumpflinte: 3+2, Schuss-Bonus −1, Mindestkraft 3 bei Körperkraft 2 → −1, Verletzung −1, Rüstung −2 = 0.
 const r=attack('flinte-pump-abgesaegt',{},{wounds:-1,armorPenalty:-2});
 assert.deepEqual([part(r,'handling'),part(r,'weight'),part(r,'wounds'),part(r,'armor')],[[-1],[-1],[-1],[-2]]);
 assert.equal(r.pool,0);assert.match(r.blocked,/kein Würfel/);
});
test('Distanz: kürzeste Distanz senkt die Schwierigkeit auf 4, große Reichweite hebt sie auf 8',()=>{
 assert.equal(attack('pistole-dienst-9mm',{range:'close'}).difficulty,4);assert.equal(attack('pistole-dienst-9mm',{range:'long'}).difficulty,8);
 assert.deepEqual(rangeMeters(W('pistole-dienst-9mm')),{close:2,normal:20,long:40});
 assert.equal(rangeMeters(W('flinte-pump-abgesaegt'),A('munition-flintenlauf')).normal,2*W('flinte-pump-abgesaegt').range);
});
test('Zielen: +1 je Runde bis zur Wahrnehmung, Zielfernrohr +2 nur wenn gezielt wird, nie beim Feuerstoß',()=>{
 assert.deepEqual(part(attack('scharfschuetzengewehr',{aim:5}),'aim'),[3]);assert.deepEqual(part(attack('scharfschuetzengewehr',{aim:1}),'scope'),[2]);
 assert.deepEqual(part(attack('scharfschuetzengewehr'),'scope'),[]);assert.deepEqual(part(attack('mp-klein',{aim:3,mode:'burst'}),'aim'),[]);
});
test('Feuerarten: Feuerstoß +2 Würfel, SG 7, drei Schuss; Dauerfeuer +10, SG 8, leert das Magazin',()=>{
 const burst=attack('mp-klein',{mode:'burst'});assert.deepEqual([part(burst,'burst'),burst.difficulty,burst.shots],[[2],7,3]);
 const auto=attack('mp-klein',{mode:'auto'});assert.deepEqual([part(auto,'auto'),auto.difficulty,auto.shots],[[10],8,W('mp-klein').capacity]);
 assert.match(attack('mp-klein',{mode:'auto'},{},Math.floor(W('mp-klein').capacity/2)-1).blocked,/halb voll/);
 assert.match(attack('mp-klein',{mode:'burst'},{},2).blocked,/Zu wenig/);assert.match(attack('mp-klein',{},{},0).blocked,/leer/);
 assert.match(attack('pistole-dienst-9mm',{mode:'burst'}).blocked,/kann das nicht/);
});
test('Zubehör wirkt nur in seiner Lage: Rotpunkt nicht auf große Reichweite, Laser nur nah, Licht gegen Dunkelheit',()=>{
 assert.deepEqual(part(attack('pistole-dienst-9mm',{},{},10,['reddot']),'reddot'),[1]);assert.deepEqual(part(attack('pistole-dienst-9mm',{range:'long'},{},10,['reddot']),'reddot'),[]);
 assert.deepEqual(part(attack('pistole-dienst-9mm',{},{},10,['laser']),'laser'),[]);assert.deepEqual(part(attack('pistole-dienst-9mm',{range:'close'},{},10,['laser']),'laser'),[1]);
 assert.equal(attack('pistole-dienst-9mm',{dark:true}).difficulty,8);assert.equal(attack('pistole-dienst-9mm',{dark:true},{},10,['light']).difficulty,6);
 assert.equal(accessoryFits(W('pistole-dienst-9mm'),book.accessories['item.zielfernrohr']),false);assert.equal(accessoryFits(W('katana-geschliffen'),book.accessories['item.rotpunktvisier']),false);
});
test('Deckung, Trefferzone und Ansage der Spielleitung verschieben die Schwierigkeit; über 10 ist kein Angriff möglich',()=>{
 assert.equal(attack('pistole-dienst-9mm',{cover:'good',zone:'limb'}).difficulty,9);
 assert.match(attack('pistole-dienst-9mm',{cover:'superior',zone:'head',difficulty:1}).blocked,/über 10/);
 assert.equal(attack('pistole-dienst-9mm',{dice:2}).pool,8);assert.equal(attack('mp-klein',{mode:'auto',dice:20},{attribute:5,ability:5}).capped,true);
});
test('Fertigkeit ohne Wert: SG +1 bei Schusswaffen und Nahkampf, nicht beim Wurf mit Sportlichkeit',()=>{
 assert.equal(attack('pistole-dienst-9mm',{},{ability:0}).difficulty,7);assert.equal(attack('brandflasche',{},{ability:0}).difficulty,6);
});
test('Nahkampf braucht weder Munition noch Reichweite und kennt keine Deckung',()=>{
 const r=attack('katana-geschliffen',{range:'long',cover:'good',mode:'auto'});assert.equal(r.shots,0);assert.equal(r.difficulty,6);
});
test('Schaden: Grundwert plus Erfolge über den ersten hinaus, Kopf +1, Nahkampf mit Körperkraft und Potenz',()=>{
 const d=deriveDamage(W('pistole-dienst-9mm'),traits,3,'body');assert.equal(d.pool,6);assert.equal(d.kind,'lethal');assert.equal(d.kindAgainstVampire,'bashing');
 const head=deriveDamage(W('pistole-dienst-9mm'),traits,3,'head');assert.equal(head.pool,7);assert.equal(head.kindAgainstVampire,'lethal');
 // Katana: Körperkraft 2 + Potenz 1 + 3, zwei Erfolge → +1 = 7 tödlich, auch gegen Kainiten.
 const k=deriveDamage(W('katana-geschliffen'),{strength:2,potence:1},2,'body');assert.equal(k.pool,7);assert.equal(k.kindAgainstVampire,'lethal');
 assert.throws(()=>deriveDamage(W('katana-geschliffen'),traits,0,'body'));
});
test('Munition ändert Schaden, Art und Wirkung auf Rüstung',()=>{
 const w=W('flinte-pump-abgesaegt');assert.equal(deriveDamage(w,traits,1,'body').pool,8);
 const rubber=deriveDamage(w,traits,1,'body',A('munition-gummischrot'));assert.deepEqual([rubber.pool,rubber.kind],[6,'bashing']);
 const fire=deriveDamage(w,traits,1,'body',A('munition-brandschrot'));assert.deepEqual([fire.pool,fire.kind,fire.kindAgainstVampire],[2,'aggravated','aggravated']);
 assert.equal(deriveSoak('mortal','lethal',{stamina:3,fortitude:0,armor:3},A('munition-panzerbrechend').armor).pool,0);
 assert.match(damageText(w,A('munition-gummischrot')),/^6 · Wucht$/);
});
test('Absorption: Kainiten mit Widerstand und Seelenstärke, Sterbliche gegen Tödlich nur mit Rüstung, Schwer nur Seelenstärke',()=>{
 const t={stamina:3,fortitude:1,armor:2};
 assert.equal(deriveSoak('vampire','lethal',t).pool,6);assert.equal(deriveSoak('mortal','lethal',t).pool,2);assert.equal(deriveSoak('mortal','bashing',t).pool,5);
 assert.equal(deriveSoak('vampire','aggravated',t).pool,1);assert.equal(deriveSoak('mortal','aggravated',t).pool,0);
});
test('Kainiten halbieren Wucht nach der Absorption, abgerundet; anderer Schaden bleibt ganz',()=>{
 assert.equal(damageLevels('vampire','bashing',5,2),1);assert.equal(damageLevels('vampire','lethal',5,2),3);assert.equal(damageLevels('mortal','bashing',5,2),3);assert.equal(damageLevels('vampire','lethal',1,4),0);
});
test('Jede Katalogwaffe mit Waffenvorlage hat Regeln, und jede Regel ergibt einen spielbaren Angriff',()=>{
 for(const e of catalog.filter(e=>e.weaponTemplate&&e.weaponTemplate.weaponType!=='OTHER'))assert.ok(book.weapons[e.itemId],e.itemId);
 for(const [id,w] of Object.entries(book.weapons)){
  const mode=w.modes?.[0]??'single',r=deriveAttack(w,{...traits,strength:4},{...defaultAttack,mode},w.capacity??null);assert.equal(r.blocked,null,id);assert.ok(r.pool>=4&&r.pool<=(mode==='single'?6:16),id);
  assert.ok(deriveDamage(w,traits,1,'body').pool>=1,id);
  if(w.ammoGroup)assert.ok(Object.values(book.ammo).some(a=>a.group===w.ammoGroup),id+' ohne passende Munition');
 }
});
test('Fachgerät gibt einen Würfel, und verschossene Munition geht vom Vorrat ab',()=>{
 assert.equal(equipmentBonus('Werkzeug'),1);assert.equal(equipmentBonus('Kleidung'),0);
 assert.equal(roundsLeft(2,A('munition-pistole-schachtel'),17),83);assert.equal(roundsLeft(1,A('munition-brandschrot'),9),0);
});

test('Am Buch gegengelesen (V20 S. 280/281): Schaden, Reichweite und Schussfolge der Tabellenwaffen',()=>{
 const rows={'revolver-kurzlauf':[4,12,3],'revolver-magnum':[6,35,2],'pistole-dienst-9mm':[4,20,4],'pistole-gross-45':[5,25,3],'pistole-taktisch-45':[5,25,3],'jagdgewehr-repetier':[8,200,1],
  'mp-klein':[4,20,3],'mp-gross':[4,50,3],'sturmgewehr-modern':[7,150,3],'flinte-pump':[8,20,1],'flinte-halbautomatisch':[8,20,3],'armbrust-jagd':[5,20,1]};
 for(const [id,row] of Object.entries(rows))assert.deepEqual([W(id).damage.dice,W(id).range,W(id).rate],row,id);
 for(const [id,dice] of Object.entries({'totschlaeger-leder':1,'baseballschlaeger-holz':2,'kuechenmesser-chef':1,'langschwert':2,'saebel-kavallerie':2,'feuerwehraxt':3,'holzpflock-esche':1}))assert.equal(W(id).damage.dice,dice,id);
 assert.equal(W('armbrust-jagd').reloadTurns,5);
});
test('Zielen braucht einen Punkt Schusswaffen; Dauerfeuer trifft keine Körperstelle gezielt; Knüppel auf den Kopf ist tödlich',()=>{
 assert.deepEqual(part(attack('scharfschuetzengewehr',{aim:2},{ability:0}),'aim'),[]);assert.deepEqual(part(attack('scharfschuetzengewehr',{aim:2},{ability:0}),'scope'),[]);
 assert.match(attack('mp-klein',{mode:'auto',zone:'head'}).blocked,/Körperstelle/);assert.equal(attack('mp-klein',{mode:'auto'}).blocked,null);
 // Körperkraft 2 + Schläger 2 + Kopf 1 = 5 tödlich; am Körper bleibt es Wucht.
 const club=deriveDamage(W('baseballschlaeger-holz'),traits,1,'head');assert.deepEqual([club.pool,club.kind,club.kindAgainstVampire],[5,'lethal','lethal']);
 assert.equal(deriveDamage(W('baseballschlaeger-holz'),traits,1,'body').kind,'bashing');
});
