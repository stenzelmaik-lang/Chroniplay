import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryLogistics, logisticsIssue } from '../domain/inventory-logistics.ts';
import { deriveCarry, placementIssue } from '../domain/inventory-rules.ts';

const item = (changes={}) => ({id:'item.tool',characterId:'c',name:'Werkzeug',category:'Werkzeug',description:'',quantity:1,status:'Mitgeführt',visibility:'private',tags:[],slotCost:1,location:'BACKPACK',lifecycleStatus:'ACTIVE',revision:1,createdAt:'test',updatedAt:'test',canEdit:true,testData:true,...changes});
const bag = (changes={}) => item({id:'item.bag',name:'Tasche',category:'Sonstiges',unitWeightGrams:800,container:{maxContentWeightGrams:5000},...changes});

test('piece weight multiplies quantity; ambiguous legacy kilograms remain unresolved',()=>{
 const r=inventoryLogistics([item({quantity:3,unitWeightGrams:125}),item({id:'old',weightKg:2})]);
 assert.equal(r.carried.knownGrams,375); assert.equal(r.carried.unknownEntries,1);
 assert.equal(r.stored.knownGrams,0); assert.equal(r.complete,false);
});
test('nested bags count every shell and quantity once, contents exclude own shell',()=>{
 const r=inventoryLogistics([bag(),bag({id:'item.pouch',parentContainerId:'item.bag',unitWeightGrams:100}),item({parentContainerId:'item.pouch',unitWeightGrams:50,quantity:4})]);
 assert.equal(r.carried.knownGrams,1100);
 assert.equal(r.items['item.bag'].contents.knownGrams,300);
 assert.equal(r.items['item.pouch'].total.knownGrams,300);
 assert.equal(r.items['item.tool'].effectiveLocation,'BACKPACK');
});
test('storing a bag stores descendants without changing or dropping their own records',()=>{
 const entries=[bag({location:'STORED',status:'Gelagert'}),item({parentContainerId:'item.bag',unitWeightGrams:200})],before=structuredClone(entries);
 const r=inventoryLogistics(entries); assert.equal(r.carried.knownGrams,0); assert.equal(r.stored.knownGrams,1000);
 assert.equal(r.items['item.tool'].effectiveLocation,'STORED'); assert.deepEqual(entries,before);
});
test('moving into a bag checks aggregate capacity including nested shells',()=>{
 const entries=[bag({container:{maxContentWeightGrams:299}}),bag({id:'item.pouch',unitWeightGrams:100,parentContainerId:'item.bag'}),item({unitWeightGrams:200})];
 assert.match(logisticsIssue(entries,{...entries[2],parentContainerId:'item.pouch'}),/Gewichtsgrenze/);
 assert.equal(logisticsIssue(entries,{...entries[2],parentContainerId:'item.pouch',unitWeightGrams:199}),null);
});
test('unweighed contents cannot silently pass a bounded bag capacity',()=>{
 const entries=[bag(),item()]; assert.match(logisticsIssue(entries,{...entries[1],parentContainerId:'item.bag'}),/Stückgewicht/);
});
test('cycles, self nesting, wrong character, missing or archived parents are rejected',()=>{
 const a=bag(),b=bag({id:'item.b',parentContainerId:a.id});
 assert.match(logisticsIssue([a,b],{...a,parentContainerId:b.id}),/Kreis/);
 assert.match(logisticsIssue([a],{...a,parentContainerId:a.id}),/Kreis/);
 assert.match(logisticsIssue([a,item()],item({parentContainerId:'missing'})),/Behälter/);
 assert.match(logisticsIssue([bag({characterId:'other'}),item()],item({parentContainerId:a.id})),/Charakter/);
 assert.match(logisticsIssue([bag({lifecycleStatus:'ARCHIVED'}),item()],item({parentContainerId:a.id})),/Behälter/);
});
test('nonempty bag cannot be archived, untyped, or stacked',()=>{
 const a=bag(),b=item({parentContainerId:a.id,unitWeightGrams:10});
 assert.match(logisticsIssue([a,b],{...a,lifecycleStatus:'ARCHIVED'}),/Behälter/);
 assert.match(logisticsIssue([a,b],{...a,container:undefined}),/Behälter/);
 assert.match(logisticsIssue([a,b],{...a,quantity:2}),/einzeln/);
});
test('body slots are direct placements, not equipped objects inside bags',()=>{
 assert.match(logisticsIssue([bag(),item()],item({parentContainerId:'item.bag',location:'BODY',bodySlot:'HAND_LEFT',unitWeightGrams:10})),/Körper/);
});
test('archive entries add neither weight nor slot usage',()=>{
 const r=inventoryLogistics([item({unitWeightGrams:100,lifecycleStatus:'ARCHIVED'})]);
 assert.equal(r.carried.knownGrams,0);assert.equal(r.complete,true);
});
test('carrying and storing a loaded bag applies existing slots to every entry at its effective location',()=>{
 const entries=[bag({location:'STORED',status:'Gelagert',slotCost:2,catalogItemId:'item.rucksack-tagesrucksack'}),item({parentContainerId:'item.bag',unitWeightGrams:200,slotCost:5})];
 assert.equal(deriveCarry('BODY_ONLY',0,entries).used,0);
 const candidate={...entries[0],location:'BACKPACK',status:'Mitgeführt'};
 assert.match(placementIssue(deriveCarry('BODY_ONLY',0,entries),entries,candidate),/überschritten/);
 assert.equal(placementIssue(deriveCarry('BACKPACK_SMALL',0,entries),entries,candidate),null);
});
test('shared contents cannot reveal or depend on a differently private container',()=>{
 assert.match(logisticsIssue([bag(),item()],item({visibility:'sl',unitWeightGrams:1,parentContainerId:'item.bag'})),/Freigabe/);
});
test('unknown, invalid, and cyclic read data never return a complete load claim',()=>{
 for(const entries of [[bag({parentContainerId:'missing'})],[bag({parentContainerId:'item.bag'})],[item({unitWeightGrams:-1})]]){
  const r=inventoryLogistics(entries); assert.equal(r.complete,false); assert.ok(r.issues.length);
 }
});
