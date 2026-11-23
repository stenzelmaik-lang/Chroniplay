import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareTradePackage,tradeInventoryLocks} from '../domain/character-trade.ts';
const item=(changes={})=>({id:'item.one',characterId:'character.seller',name:'Synthetic object',category:'Werkzeug',description:'Synthetic',quantity:4,status:'Gelagert',visibility:'private',tags:[],slotCost:1,location:'STORED',unitWeightGrams:100,lifecycleStatus:'ACTIVE',revision:1,createdAt:'test',updatedAt:'test',canEdit:true,testData:true,...changes});
test('a partial loose stack reserves the offered quantity and requires a new destination identity',()=>{
 const source=item(),offer=prepareTradePackage([source],source.id,2);
 assert.equal(offer.split,true);assert.equal(offer.entries.length,1);assert.equal(offer.entries[0].quantity,2);assert.equal(offer.entries[0].sourceQuantity,4);assert.equal(source.quantity,4);
 assert.equal(prepareTradePackage([source],source.id,4).split,false);
 for(const quantity of [0,-1,0.5,5,NaN])assert.throws(()=>prepareTradePackage([source],source.id,quantity));
});
test('a whole stored bag includes every active nested identity exactly once and does not expose unrelated inventory',()=>{
 const bag=item({id:'item.bag',quantity:1,category:'Sonstiges',container:{maxContentWeightGrams:2000}}),pouch=item({id:'item.pouch',quantity:1,category:'Sonstiges',parentContainerId:bag.id,container:{maxContentWeightGrams:1000},location:'BACKPACK',status:'Mitgeführt'}),contents=item({id:'item.contents',parentContainerId:pouch.id,quantity:3}),privateOther=item({id:'item.unrelated'});
 const offer=prepareTradePackage([bag,pouch,contents,privateOther],bag.id,1);
 assert.deepEqual(offer.entries.map(i=>i.id).sort(),[bag.id,pouch.id,contents.id].sort());assert.equal(offer.split,false);
 assert.throws(()=>prepareTradePackage([bag,pouch,contents],contents.id,1),/auspacken/);
 assert.throws(()=>prepareTradePackage([bag,pouch,contents],bag.id,2));
});
test('carried, archived, foreign, cyclic, overweight and incompletely weighted packages fail without mutation',()=>{
 for(const changes of [{location:'BODY',status:'Ausgerüstet',bodySlot:'HAND_LEFT'},{location:'BACKPACK',status:'Mitgeführt'},{lifecycleStatus:'ARCHIVED'},{unitWeightGrams:undefined}])assert.throws(()=>prepareTradePackage([item(changes)],'item.one',1));
 const bag=item({id:'item.bag',quantity:1,container:{maxContentWeightGrams:100}}),child=item({id:'item.child',quantity:2,parentContainerId:bag.id});
 assert.throws(()=>prepareTradePackage([bag,child],bag.id,1),/Gewichtsgrenze/);
 assert.throws(()=>prepareTradePackage([bag,{...child,characterId:'foreign'}],bag.id,1));
 assert.throws(()=>prepareTradePackage([{...bag,parentContainerId:child.id},{...child,container:{maxContentWeightGrams:100}}],bag.id,1));
 assert.throws(()=>prepareTradePackage([bag,{...child,lifecycleStatus:'ARCHIVED'}],bag.id,1),/Archiv/);
});
test('normal writes lock the item and its prospective ancestors, including new contents in a reserved bag',()=>{
 const root=item({id:'item.bag',quantity:1,container:{maxContentWeightGrams:1000}}),pouch=item({id:'item.pouch',quantity:1,parentContainerId:root.id,container:{maxContentWeightGrams:500}});
 assert.deepEqual(tradeInventoryLocks([root,pouch],undefined,{parentContainerId:pouch.id}),[pouch.id,root.id]);
 assert.deepEqual(tradeInventoryLocks([root,pouch],'item.new',{parentContainerId:pouch.id}),['item.new',pouch.id,root.id]);
 assert.deepEqual(tradeInventoryLocks([root,pouch],root.id,{}),[root.id]);
});
