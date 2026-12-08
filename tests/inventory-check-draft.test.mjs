import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryCheckDraft} from '../domain/inventory-check-draft.ts';
import {checkRequestBody} from '../domain/live-checks.ts';
import {W10_ATTRIBUTE_KEYS,W10_ABILITY_KEYS} from '../domain/trait-ids.ts';
const [attributeId,attribute]=Object.entries(W10_ATTRIBUTE_KEYS)[0],[abilityId,ability]=Object.entries(W10_ABILITY_KEYS)[0];
const input={itemName:'Synthetic tool',characterId:'character.a',difficulty:7,action:{id:'synthetic',kind:'check-draft',label:'Prüfen',note:'Only a proposed use',attribute,ability}};
test('item actions prepare the same explicitly confirmed check specification without activating item rules',()=>{
 const spec=inventoryCheckDraft(input),request=checkRequestBody(spec,'event.synthetic');
 assert.equal(request.action,'requestCheck');assert.equal(request.attributeId,attributeId);assert.equal(request.abilityId,abilityId);assert.equal(request.difficulty,7);assert.deepEqual(request.targetCharacterIds,['character.a']);
 for(const forbidden of ['damage','pool','modifier','armor','cost','itemBody','imageFileId'])assert.equal(forbidden in request,false);
 assert.equal(input.action.note,'Only a proposed use');
});
test('narrative actions, unknown traits and unconfirmed difficulty cannot become character checks',()=>{
 for(const patch of [{action:{...input.action,kind:'narrative'}},{action:{...input.action,attribute:'invented'}},{difficulty:0},{difficulty:11},{difficulty:6.5},{characterId:''}])assert.throws(()=>inventoryCheckDraft({...input,...patch}));
});
