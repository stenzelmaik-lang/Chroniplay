import {randomUUID,createHash} from 'node:crypto';
export async function legacyRepairIntegration({req,check,inventory,inventoryCreate,invPayload,characterBody,localSql,sqlQuote}){
 const path='/api/inventory/repair';
 check((await req(path)).s===401&&(await req(path,undefined,'POST',{})).s===401,'REPAIR anonymous source and mutation denied');
 const character=await req('/api/records','a','POST',{kind:'charaktere',title:'REPAIR synthetic owner character',visibility:'private',body:characterBody}),characterId=character.d.id;
 const made=await inventoryCreate('a',invPayload(characterId,{name:'REPAIR old private tool',location:'STORED',status:'Gelagert'})),itemId=made.d.id;
 check(made.s===201,'REPAIR source starts as a real owned private item');
 localSql(`UPDATE records SET body=json_set(body,'$.quantity','unknown','$.oldExtension','PRIVATE_REPAIR_SENTINEL'),version=version+1 WHERE id=${sqlQuote(itemId)};`);
 const before=(await inventory('a',characterId,true)).d,query=path+'?characterId='+characterId+'&itemId='+itemId;
 check(before.legacyIssues.some(i=>i.id===itemId)&&(await inventoryCreate('a',invPayload(characterId))).s===409,'REPAIR malformed legacy row blocks normal authoring until deliberate correction');
 check((await req(query,'b')).s===404&&(await req(query,'gm')).s===404,'REPAIR unrelated player and SL cannot inspect private original');
 const source=await req(query,'a'),raw=localSql(`SELECT body FROM records WHERE id=${sqlQuote(itemId)}`,true)[0].body;
 check(source.s===200&&source.d.originalBody===raw&&source.d.sourceHash===createHash('sha256').update(raw).digest('hex'),'REPAIR owner can inspect exact source bytes and hash');
 const input={itemId,characterId,expectedRevision:source.d.revision,expectedCarryRevision:before.carry.revision,sourceHash:source.d.sourceHash,name:'REPAIR deliberately counted tool',category:'Werkzeug',quantity:2,description:'Consciously corrected synthetic tool',unitWeightGrams:null,reason:'Original inspected; physically counted two tools',clientRequestId:randomUUID()};
 check((await req(path,'a','POST',{...input,ownerId:'sprint1-b'})).s===400&&(await req(path,'a','POST',{...input,visibility:'group'})).s===400,'REPAIR ownership and visibility injection denied');
 check((await req(path,'a','POST',{...input,sourceHash:'0'.repeat(64)})).s===409&&(await req(path,'a','POST',{...input,expectedCarryRevision:999})).s===409,'REPAIR changed source or carry cannot be overwritten');
 localSql(`CREATE TRIGGER repair_http_ignore BEFORE UPDATE ON records WHEN NEW.id=${sqlQuote(itemId)} BEGIN SELECT RAISE(IGNORE); END;`);
 let failed;try{failed=await req(path,'a','POST',input);}finally{localSql('DROP TRIGGER repair_http_ignore;');}
 check(failed.s===503&&localSql(`SELECT body FROM records WHERE id=${sqlQuote(itemId)}`,true)[0].body===raw&&(await req(path+'?requestId='+input.clientRequestId,'a')).d.receipt===null,'REPAIR ignored source rewrite rolls back audit and all changes');
 const other={...input,clientRequestId:randomUUID()},race=await Promise.all([req(path,'a','POST',input),req(path,'a','POST',other)]);
 check(race.filter(r=>r.s===200).length===1&&race.filter(r=>r.s===409).length===1,'REPAIR concurrent corrections apply exactly once');
 const winner=race[0].s===200?input:other,replay=await req(path,'a','POST',winner);
 check(replay.s===200&&replay.d.replayed&&(await req(path+'?requestId='+winner.clientRequestId,'b')).d.receipt===null&&(await req(path+'?requestId='+winner.clientRequestId,'gm')).d.receipt===null,'REPAIR lost response recovers one own receipt without disclosing original');
 const after=(await inventory('a',characterId,true)).d,item=after.items.find(i=>i.id===itemId),stored=localSql(`SELECT body FROM records WHERE id=${sqlQuote(itemId)}`,true)[0].body;
 check(!after.legacyIssues.length&&item?.quantity===2&&item.location==='STORED'&&item.unitWeightGrams===undefined&&item.acquisition.kind==='legacy'&&JSON.parse(stored).oldExtension==='PRIVATE_REPAIR_SENTINEL','REPAIR valid corrected row preserves extension fields and unknown mass without creating value proof');
 const events=localSql(`SELECT payload FROM world_events WHERE entity_id=${sqlQuote(itemId)} AND type='inventory.legacy-repair'`,true);
 check(events.length===1&&JSON.parse(events[0].payload).original.body===raw,'REPAIR original bytes survive in one private audit receipt');
 const slExport=(await req('/api/export?scope=campaign','gm')).d,ownExport=(await req('/api/export','a')).d;
 check(!JSON.stringify(slExport).includes('PRIVATE_REPAIR_SENTINEL')&&ownExport.inventoryRepairs.some(e=>JSON.parse(e.payload).original.body===raw),'REPAIR private source audit remains in owner export and outside SL campaign backup');
 localSql(`UPDATE records SET visibility='group',body=json_remove(body,'$.oldExtension') WHERE id=${sqlQuote(itemId)}; UPDATE relationships SET visibility='group' WHERE target_id=${sqlQuote(itemId)} AND type='character.owns';`);
 check(!(await req('/api/export?scope=campaign','gm')).d.world_events.some(e=>e.type==='inventory.legacy-repair'&&e.entity_id===itemId),'REPAIR later sharing the repaired item does not disclose its historical private original');
 check((await inventoryCreate('a',invPayload(characterId,{name:'REPAIR normal edit resumed',location:'STORED',status:'Gelagert'}))).s===201,'REPAIR normal inventory authoring resumes after correction');
 check((await req(path,'a','POST',{...winner,clientRequestId:randomUUID()})).s===409,'REPAIR a now-valid item must use the normal editor');
}
