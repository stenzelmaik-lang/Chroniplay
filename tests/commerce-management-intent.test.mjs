import test from 'node:test';
import assert from 'node:assert/strict';
import {managementIntent,readManagementIntent} from '../domain/commerce-management-intent.ts';

const scope='campaign:gm';
const credit={action:'adjustment',characterId:'character.a',deltaMinor:2500,reason:'Synthetic allowance'};
test('an unresolved management booking retains the exact original decision after edits and reload',()=>{
 const first=managementIntent(null,scope,credit,'Kontobuchung');
 const loaded=readManagementIntent(JSON.stringify(first),scope);
 const repeated=managementIntent(loaded,scope,{...credit,deltaMinor:9000},'Anderer Betrag');
 assert.deepEqual(repeated,first);
 assert.notEqual(managementIntent(null,scope,credit,'Kontobuchung').request.clientRequestId,first.request.clientRequestId);
});
test('management pending intents cannot cross accounts or accept injected payload fields',()=>{
 const first=managementIntent(null,scope,credit,'Kontobuchung');
 assert.equal(readManagementIntent(JSON.stringify(first),'campaign:other-gm'),null);
 assert.equal(readManagementIntent(JSON.stringify({...first,request:{...first.request,ownerId:'foreign'}}),scope),null);
 assert.equal(readManagementIntent(JSON.stringify({...first,request:{...first.request,deltaMinor:0}}),scope),null);
 assert.equal(readManagementIntent('broken',scope),null);
});
