// Orte-Werkstatt 2: Umsortieren, Verschieben und Löschen mit Rückgängig über die echte API (nur lokale synthetische Daten).
export async function locationOutlineIntegration({req,check,base}){
  if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Local synthetic acceptance only.');
  const write=(body,who='gm')=>req('/api/cms/location-structure',who,'POST',{reason:'Synthetische Gliederungsprüfung',...body},{Origin:base});
  const create=async(level,title,parentId)=>{const r=await req('/api/cms/locations','gm','POST',{level,title,...(parentId?{parentId}:{})},{Origin:base});check(r.s===201,'OUTLINE creates isolated '+level);return r.d;};
  const tree=async id=>(await req('/api/cms/locations?place='+id,'gm')).d.nodes;
  const order=(nodes,parentId,level)=>nodes.filter(n=>n.parentId===parentId&&n.level===level).sort((x,y)=>x.position-y.position).map(n=>n.title);
  const node=(nodes,id)=>nodes.find(n=>n.id===id);
  const root=await create('location','OUTLINE_ROOT');
  const a=await create('area','OUTLINE_A',root.id),b=await create('area','OUTLINE_B',root.id),c=await create('area','OUTLINE_C',root.id);
  const r1=await create('room','OUTLINE_R1',a.id),r2=await create('room','OUTLINE_R2',a.id);
  const draftsBefore=JSON.stringify((await req('/api/cms/drafts?entityId='+a.id,'gm')).d.drafts.map(d=>[d.id,d.version,d.player_payload_json]));
  let nodes=await tree(root.id);
  check(order(nodes,root.id,'area').join()==='OUTLINE_A,OUTLINE_B,OUTLINE_C','OUTLINE new areas keep their creation order');
  for(const who of [null,'a','editor','otherCampaign'])check([401,403,404].includes((await write({action:'reorder',entityId:c.id,expectedRevision:node(nodes,c.id).revision,beforeId:a.id},who)).s),'OUTLINE reorder is denied for '+who);
  check((await write({action:'reorder',entityId:c.id,expectedRevision:node(nodes,c.id).revision,beforeId:r1.id})).s===400,'OUTLINE reorder rejects a target from another level');
  check((await write({action:'reorder',entityId:c.id,expectedRevision:node(nodes,c.id).revision,beforeId:a.id,extra:true})).s===400,'OUTLINE reorder rejects unknown fields');
  const first=await write({action:'reorder',entityId:c.id,expectedRevision:node(nodes,c.id).revision,beforeId:a.id});
  nodes=await tree(root.id);
  check(first.s===200&&order(nodes,root.id,'area').join()==='OUTLINE_C,OUTLINE_A,OUTLINE_B','OUTLINE moves an area before another area');
  check(nodes.filter(n=>n.parentId===root.id&&n.level==='area').map(n=>n.position).sort().join()==='0,1,2','OUTLINE writes dense positions');
  const stale=await write({action:'reorder',entityId:b.id,expectedRevision:node(nodes,b.id).revision-1,beforeId:null});
  check(stale.s===409,'OUTLINE stale revision cannot reorder');
  const before=nodes;
  check((await write({action:'reorder',entityId:a.id,expectedRevision:node(before,a.id).revision,beforeId:null})).s===200,'OUTLINE moves an area to the end');
  nodes=await tree(root.id);
  check(order(nodes,root.id,'area').join()==='OUTLINE_C,OUTLINE_B,OUTLINE_A','OUTLINE end position is respected');
  // Reordering is relative ("before X"), so a request made from an older view of the other siblings stays well-defined.
  // Only a stale revision of the moved entry itself is refused; the server re-checks all sibling revisions at write time.
  check((await write({action:'reorder',entityId:a.id,expectedRevision:node(before,a.id).revision,beforeId:c.id})).s===409,'OUTLINE the same prepared move cannot be replayed with an old revision');
  check(order(await tree(root.id),root.id,'area').join()==='OUTLINE_C,OUTLINE_B,OUTLINE_A','OUTLINE refused reorder writes nothing');
  check((await write({action:'reorder',entityId:r2.id,expectedRevision:node(nodes,r2.id).revision,beforeId:r1.id})).s===200,'OUTLINE reorders rooms inside their area');
  nodes=await tree(root.id);
  check(order(nodes,a.id,'room').join()==='OUTLINE_R2,OUTLINE_R1'&&order(nodes,root.id,'area').join()==='OUTLINE_C,OUTLINE_B,OUTLINE_A','OUTLINE room order changes without touching areas');
  check(JSON.stringify((await req('/api/cms/drafts?entityId='+a.id,'gm')).d.drafts.map(d=>[d.id,d.version,d.player_payload_json]))===draftsBefore,'OUTLINE reordering leaves drafts and texts unchanged');
  // Move a room into another area and place it there before an existing room.
  const r3=await create('room','OUTLINE_R3',b.id);nodes=await tree(root.id);
  const moved=await write({action:'move',entityId:r1.id,expectedRevision:node(nodes,r1.id).revision,parentId:b.id});
  check(moved.s===200,'OUTLINE moves a room into another area');
  check((await write({action:'reorder',entityId:r1.id,expectedRevision:moved.d.revision,beforeId:r3.id})).s===200,'OUTLINE moved room can be placed at a chosen spot');
  nodes=await tree(root.id);
  check(order(nodes,b.id,'room').join()==='OUTLINE_R1,OUTLINE_R3'&&order(nodes,a.id,'room').join()==='OUTLINE_R2','OUTLINE moved room appears once, at the chosen spot');
  // Delete an area with its rooms, then undo with the revision returned by the deletion.
  const removed=await write({action:'remove',entityId:b.id,expectedRevision:node(nodes,b.id).revision});
  check(removed.s===200&&!(await tree(root.id)).some(n=>[b.id,r1.id,r3.id].includes(n.id)),'OUTLINE deleted area leaves the outline with its rooms');
  const trash=(await req('/api/cms/locations?place='+root.id+'&includeInactive=1','gm')).d.nodes;
  check([b.id,r1.id,r3.id].every(id=>trash.some(n=>n.id===id&&n.lifecycle==='deleted')),'OUTLINE deleted area and rooms remain recoverable');
  check((await write({action:'reorder',entityId:b.id,expectedRevision:removed.d.revision,beforeId:null})).s===409,'OUTLINE a deleted entry cannot be reordered');
  const undo=await write({action:'restore',entityId:b.id,expectedRevision:removed.d.revision});
  nodes=await tree(root.id);
  check(undo.s===200&&order(nodes,root.id,'area').join()==='OUTLINE_C,OUTLINE_B,OUTLINE_A'&&order(nodes,b.id,'room').join()==='OUTLINE_R1,OUTLINE_R3','OUTLINE undo restores the area, its rooms and their order');
  // Hauptorte can be reordered among each other.
  const root2=await create('location','OUTLINE_ROOT_2');
  const catalog=(await req('/api/cms/locations','gm')).d.locations;
  const r2node=(await tree(root2.id)).find(n=>n.id===root2.id);
  check((await write({action:'reorder',entityId:root2.id,expectedRevision:r2node.revision,beforeId:root.id})).s===200,'OUTLINE reorders Hauptorte');
  const after=(await req('/api/cms/locations','gm')).d.locations.map(l=>l.id);
  check(after.indexOf(root2.id)<after.indexOf(root.id)&&after.length===catalog.length,'OUTLINE Hauptort order follows the reorder and no place is lost');
}
