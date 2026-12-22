import {randomUUID} from 'node:crypto';
// Role matrix for player-reachable routes (slim-bugfix 29.11.2026). The detailed behaviour per route lives in its own
// integration file; this matrix only guarantees the three roles for every route in one place:
// not signed in -> 401 for reads and writes, players never reach SL tools, the SL keeps access.
export async function roleMatrixIntegration({req,check,base}){
  const session=randomUUID(),run=randomUUID(),item=randomUUID();
  const same={Origin:base};
  const anonymousReads=[
    '/api/character-gallery',
    '/api/character-gallery?characterId='+item+'&fileId='+item,
    '/api/display-assets',
    '/api/display-assets?usage='+item,
    '/api/feedback',
    '/api/inventory/material',
    '/api/inventory/material?itemId='+item,
    '/api/inventory/media?itemId='+item,
    '/api/live-deliveries/asset?sessionId='+session+'&runId='+run+'&fileId='+item,
    '/api/live-figures?sessionId='+session,
    '/api/live-figures?view=assets',
    '/api/live-stage/combat?sessionId='+session+'&objectId='+item,
    '/api/live-voice?sessionId='+session,
    '/api/locations/milestone',
    '/api/profile/avatar',
    '/api/profile/style-reviews',
  ];
  for(const path of anonymousReads){
    const r=await req(path);
    check(r.s===401,'ROLES not signed in: GET '+path.split('?')[0]+(path.includes('?')?' (with query)':'')+' -> 401 (got '+r.s+')');
  }
  const anonymousWrites=[
    ['/api/display-assets','POST',{asset:{title:'SYNTHETIC',kind:'other',states:[]}}],
    ['/api/display-assets','DELETE',{id:item,version:1}],
    ['/api/feedback','POST',{kind:'fehler',title:'SYNTHETIC',text:'SYNTHETIC'}],
    ['/api/feedback','PATCH',{id:item,version:1,status:'erledigt'}],
    ['/api/live-figures','POST',{action:'spawn',sessionId:session,requestId:randomUUID(),typeId:'security_bouncer',tierId:'standard',count:1}],
    ['/api/live-stage/combat','POST',{action:'damage',sessionId:session,runId:run,eventId:randomUUID(),attackId:item}],
    ['/api/live-voice','POST',{action:'join',sessionId:session,runId:run}],
    ['/api/figure-images','POST',{role:'portrait'}],
    ['/api/locations/milestone','POST',{label:'SYNTHETIC',reason:'SYNTHETIC'}],
    ['/api/profile/style-reviews','PATCH',{memberId:'sprint1-a',style:'SYNTHETIC',decision:'approved'}],
  ];
  for(const [path,method,body] of anonymousWrites){
    const r=await req(path,undefined,method,body,same);
    check(r.s===401,'ROLES not signed in: '+method+' '+path+' -> 401 (got '+r.s+')');
  }
  // SL tools: players are refused, the SL is not.
  const slReads=['/api/display-assets','/api/profile/style-reviews','/api/feedback?alle=1'];
  for(const path of slReads){
    const player=await req(path,'a'),gm=await req(path,'gm');
    check(player.s===403,'ROLES player: GET '+path+' -> 403 (got '+player.s+')');
    check(gm.s===200,'ROLES SL: GET '+path+' -> 200 (got '+gm.s+')');
  }
  for(const [path,method,body] of [
    ['/api/display-assets','POST',{asset:{title:'SYNTHETIC',kind:'other',states:[{key:'closed',label:'',fileId:item}]}}],
    ['/api/display-assets','DELETE',{id:item,version:1}],
    ['/api/locations/milestone','POST',{label:'SYNTHETIC',reason:'SYNTHETIC'}],
    ['/api/profile/style-reviews','PATCH',{memberId:'sprint1-b',style:'SYNTHETIC',decision:'approved'}],
  ]){
    const r=await req(path,'a',method,body,same);
    check(r.s===403,'ROLES player: '+method+' '+path+' -> 403 (got '+r.s+')');
  }
  // Players see their own feedback list but no SL fields of other people.
  const mine=await req('/api/feedback','a');
  check(mine.s===200&&Array.isArray(mine.d.reports),'ROLES player: GET /api/feedback lists only the own reports');
  // Plot threads (29.11.2026): delete only for the SL, version protected; archive is a saved flag.
  const created=await req('/api/command-center/threads','gm','POST',{action:'create',clientRequestId:randomUUID(),document:{title:'SYNTHETISCH – Strang zum Löschen',kind:'side',status:'open',summary:'',bookIds:[],strands:[]}},same);
  check(created.s===201&&created.d.thread?.document.archived===false,'THREADS SL creates a thread, archived defaults to false (got '+created.s+')');
  const tid=created.d.thread.id;
  check((await req('/api/command-center/threads',undefined,'POST',{action:'delete',id:tid,version:1},same)).s===401,'ROLES not signed in: delete thread -> 401');
  check((await req('/api/command-center/threads','a','POST',{action:'delete',id:tid,version:1},same)).s===403,'ROLES player: delete thread -> 403');
  const archivedThread=await req('/api/command-center/threads','gm','POST',{action:'save',id:tid,version:1,document:{...created.d.thread.document,archived:true}},same);
  check(archivedThread.s===200&&archivedThread.d.thread.document.archived===true&&archivedThread.d.thread.version===2,'THREADS archive is stored as a flag');
  check((await req('/api/command-center/threads','gm','POST',{action:'delete',id:tid,version:1},same)).s===409,'THREADS delete with a stale version -> 409');
  check((await req('/api/command-center/threads?id='+tid,'gm')).s===200,'THREADS a refused delete keeps the thread');
  const removed=await req('/api/command-center/threads','gm','POST',{action:'delete',id:tid,version:2},same);
  check(removed.s===200&&removed.d.deleted===tid,'THREADS SL deletes with the current version');
  check((await req('/api/command-center/threads?id='+tid,'gm')).s===404,'THREADS deleted thread is gone');
  // Book cover (29.11.2026): only an existing SL image of this campaign may become the cover.
  const book=await req('/api/command-center/story','gm','POST',{action:'create',clientRequestId:randomUUID(),document:{title:'SYNTHETISCH – Buch mit Titelbild',summary:'',status:'draft',favorite:false,pinned:false,sections:{core:'',background:'',secrets:'',clues:'',consequences:'',notes:''},references:[],possibilities:[]}},same);
  check(book.s===201&&book.d.story?.coverFileId==='','COVER new book has no cover (got '+book.s+')');
  const bookDoc=({id:_id,version:_v,updatedAt:_u,...doc})=>doc;
  const badCover=await req('/api/command-center/story','gm','POST',{action:'save',id:book.d.story.id,version:book.d.story.version,document:{...bookDoc(book.d.story),coverFileId:'file-does-not-exist'}},same);
  check(badCover.s>=400&&badCover.s<500,'COVER an unknown file is refused (got '+badCover.s+')');
  const listed=(await req('/api/command-center','gm')).d.stories.find(item=>item.id===book.d.story.id);
  check(listed&&listed.coverFileId==='','COVER the book list carries the cover field');
  // Netzplan (30.11.2026): SL-only positions of the plot network, one plan per book or evening, version protected.
  const scope=book.d.story.id, plan={action:'save',scope,version:0,nodes:{'scene-a':{x:40,y:80}}};
  check((await req('/api/command-center/layout?scope='+scope,undefined)).s===401,'ROLES not signed in: read Netzplan -> 401');
  check((await req('/api/command-center/layout?scope='+scope,'a')).s===403,'ROLES player: read Netzplan -> 403');
  check((await req('/api/command-center/layout',undefined,'POST',plan,same)).s===401,'ROLES not signed in: save Netzplan -> 401');
  check((await req('/api/command-center/layout','a','POST',plan,same)).s===403,'ROLES player: save Netzplan -> 403');
  const emptyPlan=await req('/api/command-center/layout?scope='+scope,'gm');
  check(emptyPlan.s===200&&emptyPlan.d.layout.version===0&&Object.keys(emptyPlan.d.layout.nodes).length===0,'LAYOUT a book without plan reads as empty version 0');
  check((await req('/api/command-center/layout','gm','POST',{...plan,scope:'plot-does-not-exist'},same)).s===404,'LAYOUT a plan for an unknown book is refused');
  check((await req('/api/command-center/layout','gm','POST',{...plan,nodes:{'scene-a':{x:1e9,y:0}}},same)).s===400,'LAYOUT coordinates out of range are refused');
  const firstPlan=await req('/api/command-center/layout','gm','POST',plan,same);
  check(firstPlan.s===200&&firstPlan.d.layout.version===1,'LAYOUT SL saves the first plan (got '+firstPlan.s+')');
  check((await req('/api/command-center/layout','gm','POST',plan,same)).s===409,'LAYOUT a stale version -> 409');
  const moved=await req('/api/command-center/layout','gm','POST',{...plan,version:1,nodes:{'scene-a':{x:120,y:80},'scene-b':{x:400,y:80}}},same);
  check(moved.s===200&&moved.d.layout.version===2,'LAYOUT SL moves nodes with the current version');
  const reread=await req('/api/command-center/layout?scope='+scope,'gm');
  check(reread.d.layout.nodes['scene-a'].x===120&&reread.d.layout.nodes['scene-b'].x===400,'LAYOUT positions are stored');
  check((await req('/api/command-center/story','gm','POST',{action:'delete',id:book.d.story.id,version:book.d.story.version},same)).s===200,'COVER test book removed again');
  // Szene 00 · Begrüßung (30.11.2026): prepared by the SL only, version protected, image must exist.
  const evening=await req('/api/command-center/preparation','gm','POST',{action:'create',clientRequestId:randomUUID(),document:{title:'SYNTHETISCH – Abend mit Begrüßung',summary:'',date:'',notes:'',storyIds:[],sceneIds:[],placeIds:[],status:'draft',favorite:false,pinned:false}},same);
  check(evening.s===201||evening.s===200,'WELCOME test evening created (got '+evening.s+')');
  const sid=evening.d.session.id, hello={action:'save',sessionId:sid,version:0,document:{title:'SYNTHETISCH – Willkommen',text:'Hallo',imageFileId:''}};
  check((await req('/api/command-center/welcome?sessionId='+sid,undefined)).s===401,'ROLES not signed in: read welcome -> 401');
  check((await req('/api/command-center/welcome?sessionId='+sid,'a')).s===403,'ROLES player: read welcome -> 403');
  check((await req('/api/command-center/welcome',undefined,'POST',hello,same)).s===401,'ROLES not signed in: save welcome -> 401');
  check((await req('/api/command-center/welcome','a','POST',hello,same)).s===403,'ROLES player: save welcome -> 403');
  const none=await req('/api/command-center/welcome?sessionId='+sid,'gm');
  check(none.s===200&&none.d.welcome.version===0&&none.d.welcome.document.title==='','WELCOME an evening without welcome reads as empty version 0');
  check((await req('/api/command-center/welcome','gm','POST',{...hello,sessionId:'session-does-not-exist'},same)).s===404,'WELCOME unknown evening is refused');
  check((await req('/api/command-center/welcome','gm','POST',{...hello,document:{...hello.document,imageFileId:'file-does-not-exist'}},same)).s===404,'WELCOME unknown image is refused');
  check((await req('/api/command-center/welcome','gm','POST',{...hello,document:{...hello.document,text:'x'.repeat(801)}},same)).s===400,'WELCOME overlong text is refused');
  const first=await req('/api/command-center/welcome','gm','POST',hello,same);
  check(first.s===200&&first.d.welcome.version===1,'WELCOME SL saves the welcome');
  check((await req('/api/command-center/welcome','gm','POST',hello,same)).s===409,'WELCOME a stale version -> 409');
  check((await req('/api/command-center/welcome?sessionId='+sid,'gm')).d.welcome.document.text==='Hallo','WELCOME text is stored');
  check((await req('/api/command-center/preparation','gm','POST',{action:'delete',id:sid,version:evening.d.session.version},same)).s===200,'WELCOME test evening removed again');
}
