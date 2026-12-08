export async function inventoryWriteIntegrityIntegration({req,check,inventory,inventoryCreate,inventoryPatch,invPayload,characterBody,localSql,sqlQuote}){
 const character=await req('/api/records','a','POST',{kind:'charaktere',title:'WRITE INTEGRITY synthetic character',visibility:'private',body:characterBody});
 check(character.s===200,'WRITE INTEGRITY isolated owner character created');
 const characterId=character.d.id;
 for(const table of ['records','entities','relationships','world_events']){
  const condition=table==='records'?"WHEN NEW.kind='inventar'":table==='entities'?"WHEN NEW.id LIKE 'item.%'":table==='relationships'?"WHEN NEW.type='character.owns'":"WHEN NEW.type='inventory.created'";
  const before=(await inventory('a',characterId,true)).d;
  localSql(`CREATE TRIGGER inventory_ignore_${table} BEFORE INSERT ON ${table} ${condition} BEGIN SELECT RAISE(IGNORE); END;`);
  let response;try{response=await inventoryCreate('a',invPayload(characterId,{name:'WRITE INTEGRITY '+table,visibility:'private',location:'STORED',status:'Gelagert'}));}finally{localSql(`DROP TRIGGER inventory_ignore_${table};`);}
  const after=(await inventory('a',characterId,true)).d;
  check(response.s===503&&after.items.length===before.items.length&&after.carry.revision===before.carry.revision,'WRITE INTEGRITY ignored '+table+' creation rolls back complete item and carry');
 }
 const made=await inventoryCreate('a',invPayload(characterId,{name:'WRITE INTEGRITY original',visibility:'private',location:'STORED',status:'Gelagert'}));
 check(made.s===201,'WRITE INTEGRITY ordinary creation still succeeds');
 const original=(await inventory('a',characterId,true)).d.items.find(i=>i.id===made.d.id);
 for(const table of ['records','entities','relationships','world_events']){
  const operation=table==='world_events'?'INSERT':'UPDATE',condition=table==='world_events'?"NEW.type='inventory.update'":table==='relationships'?`NEW.target_id=${sqlQuote(original.id)}`:`NEW.id=${sqlQuote(original.id)}`;
  const before=(await inventory('a',characterId,true)).d;
  localSql(`CREATE TRIGGER inventory_ignore_update BEFORE ${operation} ON ${table} WHEN ${condition} BEGIN SELECT RAISE(IGNORE); END;`);
  let response;try{response=await inventoryPatch('a',original,invPayload(characterId,{description:'WRITE INTEGRITY changed',visibility:'sl',location:'STORED',status:'Gelagert'}));}finally{localSql('DROP TRIGGER inventory_ignore_update;');}
  const after=(await inventory('a',characterId,true)).d,unchanged=after.items.find(i=>i.id===original.id);
  check(response.s===503&&unchanged?.revision===original.revision&&unchanged?.description===original.description&&unchanged?.visibility==='private'&&after.carry.revision===before.carry.revision,'WRITE INTEGRITY ignored '+table+' update rolls back content, privacy and carry');
 }
 check((await inventoryPatch('a',original,invPayload(characterId,{description:'WRITE INTEGRITY deliberate edit',visibility:'private',location:'STORED',status:'Gelagert'}))).s===200,'WRITE INTEGRITY edit succeeds after fault removal');
}
