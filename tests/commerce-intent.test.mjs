import test from 'node:test';
import assert from 'node:assert/strict';
import {purchaseIntent,readPurchaseIntent} from '../domain/commerce-intent.ts';
const scope='campaign:player-a',selection={characterId:'character.a',stockId:'stock.a',quantity:1,expectedStockRevision:7,itemName:'Kuriertasche'};
test('an unresolved purchase survives reload and a new stock revision without generating a second request identity',()=>{
 const first=purchaseIntent(null,scope,selection),stored=JSON.stringify(first),loaded=readPurchaseIntent(stored,scope);
 const afterReload=purchaseIntent(loaded,scope,{...selection,expectedStockRevision:8});
 assert.equal(afterReload.request.clientRequestId,first.request.clientRequestId);assert.equal(afterReload.request.expectedStockRevision,7);
 assert.deepEqual(afterReload.request,first.request);
 const otherSelection=purchaseIntent(loaded,scope,{...selection,stockId:'stock.b',quantity:2});
 assert.deepEqual(otherSelection,first,'the pending original decision must be resolved before a new purchase');
 const next=purchaseIntent(null,scope,selection);assert.notEqual(next.request.clientRequestId,first.request.clientRequestId,'a deliberately completed-and-cleared purchase allows a new intent');
});
test('stored pending decisions are scoped to their authenticated account and reject malformed injected data',()=>{
 const first=purchaseIntent(null,scope,selection);
 assert.equal(readPurchaseIntent(JSON.stringify(first),'campaign:player-b'),null);
 assert.equal(readPurchaseIntent('invalid',scope),null);
 assert.equal(readPurchaseIntent(JSON.stringify({...first,request:{...first.request,quantity:0}}),scope),null);
 assert.equal(readPurchaseIntent(JSON.stringify({...first,request:{...first.request,ownerId:'foreign'}}),scope),null);
});
