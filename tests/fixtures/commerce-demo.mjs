import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function seedCommerceDemo(base,gmCookie,characterId){
 assert.equal(new URL(base).hostname,'127.0.0.1');
 const post=async payload=>{const response=await fetch(base+'/api/commerce/manage',{method:'POST',headers:{Cookie:gmCookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({...payload,clientRequestId:randomUUID()})});const result=await response.json();if(!response.ok)throw Error('Synthetic commerce fixture failed: '+response.status+' '+result.error);return result;};
 const shop=await post({action:'merchant',expectedRevision:0,name:'TEST – Nachtkontakt',role:'Lokaler Ausrüstungskontakt',description:'Synthetische moderne Ausrüstung für die lokale Handelsabnahme.',gmNotes:'UI_QA_SL_NOTIZ – nur synthetische Testdaten.',status:'active',buybackBasisPoints:0});
 await post({action:'stock',merchantId:shop.receipt.merchantId,catalogItemId:'item.kurierttasche',expectedRevision:0,unitPriceMinor:1500,quantity:3,status:'active'});
 await post({action:'adjustment',characterId,deltaMinor:10000,reason:'Synthetisches Startguthaben für die lokale Kaufabnahme.'});
}
