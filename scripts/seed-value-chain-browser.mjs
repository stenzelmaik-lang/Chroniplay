import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:8898';
async function login(who){const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({email:'command-'+who+'@example.invalid',password:'ChroniPlay-Demo-2036!'})});assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];return async(path,method='GET',body)=>{const response=await fetch(base+path,{method,headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const data=await response.json();assert.ok(response.ok,path+' '+JSON.stringify(data));return data;};}
const a=await login('a'),b=await login('b'),gm=await login('gm');
const ac=(await a('/api/records?kind=charaktere')).records.find(c=>c.title==='VALUE CHAIN a'),bc=(await b('/api/records?kind=charaktere')).records.find(c=>c.title==='VALUE CHAIN b');assert.ok(ac&&bc);
const merchant=(await gm('/api/commerce/manage')).merchants.find(m=>m.name==='VALUE CHAIN synthetic merchant');assert.ok(merchant);
const shop=await a('/api/commerce?characterId='+ac.id+'&merchantId='+merchant.id),stock=shop.stock.find(s=>s.catalogItemId==='item.energieriegel');assert.ok(stock);
const buy=await a('/api/commerce','POST',{action:'purchase',characterId:ac.id,stockId:stock.id,expectedStockRevision:stock.revision,quantity:1,clientRequestId:randomUUID()});
const inventory=await a('/api/inventory?characterId='+ac.id),item=inventory.items.find(i=>i.id===buy.receipt.itemId);assert.ok(item);
const offered=await a('/api/character-trades','POST',{action:'offer',characterId:ac.id,itemId:item.id,quantity:1,recipientId:'command-b',priceMinor:0,expiresInHours:24,includeImages:false,expectedRevision:item.revision,expectedCarryRevision:inventory.carry.revision,clientRequestId:randomUUID()});
const accepted=await b('/api/character-trades','POST',{action:'accept',tradeId:offered.id,characterId:bc.id,expectedRevision:1,clientRequestId:randomUUID()});
await b('/api/character-selection','PATCH',{characterId:bc.id});
const after=await b('/api/commerce?characterId='+bc.id),offers=await b('/api/inventory/sell?itemId='+accepted.receipt.items[0].itemId);
assert.ok(offers.offers.length);console.log(JSON.stringify({purpose:'synthetic-local-traded-item-sale',characterId:bc.id,itemId:accepted.receipt.items[0].itemId,balanceBeforeMinor:after.wallet.balanceMinor,offeredUnitMinor:offers.offers[0].unitPriceMinor,purchaseReceipt:buy.receipt.id,tradeId:offered.id}));
