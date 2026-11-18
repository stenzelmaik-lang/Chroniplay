import test from 'node:test';
import assert from 'node:assert/strict';
import {preserveInventoryOptionals,foreignPlacementIssue} from '../domain/inventory-boundaries.ts';
test('absent optional inventory fields preserve old values; explicit clears do not',()=>{
 const old={category:'Werkzeug',weightKg:2,unitWeightGrams:200,parentContainerId:'item.bag',catalogItemId:'item.tool',imageFileId:'file.a'};
 assert.deepEqual(preserveInventoryOptionals({category:'Werkzeug'},old),{...old});
 const clear=preserveInventoryOptionals({category:'Werkzeug',parentContainerId:undefined,imageFileId:undefined},old);
 assert.equal(clear.parentContainerId,undefined);assert.equal(clear.imageFileId,undefined);assert.equal(clear.weightKg,2);
 assert.equal(preserveInventoryOptionals({category:'Werkzeug'}, {...old,weaponProfile:{damage:'old'}}).weaponProfile,undefined);
});
test('SL can provide storage items and edit visible metadata without probing hidden carry occupancy',()=>{
 const old={location:'BODY',bodySlot:'TORSO',slotCost:1,lifecycleStatus:'ACTIVE'};
 assert.equal(foreignPlacementIssue(old,{...old,name:'Renamed'}),null);
 assert.equal(foreignPlacementIssue(old,{...old,location:'STORED',bodySlot:undefined}),null);
 assert.equal(foreignPlacementIssue(undefined,{location:'STORED'}),null);
 for(const candidate of [{location:'BODY',bodySlot:'TORSO',slotCost:1},{location:'BACKPACK',slotCost:1},{...old,slotCost:2},{...old,bodySlot:'LEGS'}])assert.ok(foreignPlacementIssue(undefined,candidate));
 assert.ok(foreignPlacementIssue(old,{...old,slotCost:2}));
});
