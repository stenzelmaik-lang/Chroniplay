import {randomUUID} from 'node:crypto';
import {engineFixture} from './fixtures/engine-character.mjs';
import {emptyScene} from '../domain/story-scene.ts';
import {emptyStory} from '../domain/command-workspace.ts';
// Tabletop view: places of the player figures and the own dice tray. Everything else on the table keeps its existing routes.
export async function liveTabletopIntegration({req,check,base,ids,localSql,sqlQuote}){
 const sessionId=randomUUID(),key='live-tabletop:chronik-von-kleve:'+sessionId,same={Origin:base};
 const character=async(who,title)=>{const r=await req('/api/records',who,'POST',{kind:'charaktere',title,visibility:'group',body:{...engineFixture,text:'TABLETOP_PRIVATE_TEXT'}});check(r.s===200,'TABLETOP character for '+who+' through the existing route');return r.d.id;};
 const mine=await character('a','SYNTHETIC tabletop A'),other=await character('b','SYNTHETIC tabletop B'),secret=await character('gm','SYNTHETIC tabletop control figure');
 localSql(`UPDATE records SET body=json_set(body,'$.characterState','confirmed') WHERE id IN (${[mine,other,secret].map(sqlQuote).join(',')})`);
 // The shared fixture still knows its SL only through the configured address. Control figures are recognised by a real membership.
 localSql("INSERT INTO campaign_memberships(campaign_id,user_id,role,status,source,version,created_at,updated_at) VALUES('chronik-von-kleve','sprint1-gm','campaign_gm','active','manual',1,'tabletop','tabletop')");
 // Everyone plays the figure they chose; the earlier choices of the shared fixture come back at the end.
 const choose=(who,characterId)=>req('/api/character-selection',who,'PATCH',{characterId}),earlier={};
 for(const [who,id] of [['a',mine],['b',other]]){earlier[who]=(await req('/api/character-selection',who)).d.characterId;check((await choose(who,id)).s===200,'TABLETOP '+who+' chooses the own figure through the existing route');}
 await req('/api/live-table','gm','POST',{action:'start',sessionId,title:'SYNTHETIC tabletop',create:true});
 const url='/api/live-stage?sessionId='+sessionId,plain=(who,extra='')=>req(url+extra,who),table=(who,extra='')=>req(url+'&tabletop=1'+extra,who),start=(await table('gm')).d,runId=start.runId;
 const post=(who,command,extra={},headers=same)=>req('/api/live-tabletop',who,'POST',{sessionId,runId,command,...extra},headers);
 const place=(characterId,u,v)=>({action:'placeFigure',characterId,u,v}),stored=()=>localSql(`SELECT value FROM settings WHERE key=${sqlQuote(key)}`,true)[0]?.value;
 // Reading: optional part, the answer without it stays exactly as before.
 const [without,withPart]=[(await plain('a')).d,(await table('a')).d],{tabletop,...rest}=withPart;
 check(!('tabletop' in without)&&JSON.stringify(rest)===JSON.stringify(without),'TABLETOP the stage answer without the new part is unchanged, with it only the new part is added');
 check(tabletop.readable&&!!tabletop.figures[mine]&&!!tabletop.figures[other],'TABLETOP shows the figures of the round');
 check(!tabletop.figures[secret]&&!JSON.stringify(start.tabletop).includes(secret),'TABLETOP never shows the hidden control figure of the SL');
 check(Object.keys(tabletop.figures).sort().join()===without.vitals.round.map(c=>c.id).sort().join(),'TABLETOP has exactly the figures of the existing round');
 check(JSON.stringify(tabletop.figures[mine])===JSON.stringify(start.tabletop.figures[mine])&&!tabletop.figures[mine].moved,'TABLETOP an unmoved figure stands at the same place for player and SL');
 check(stored()===undefined,'TABLETOP reading stores nothing');
 // Roles.
 check((await req(url+'&tabletop=1')).s===401&&(await post(undefined,place(mine,.5,.5))).s===401,'TABLETOP anonymous denied for reading and writing');
 for(const who of ['blockedPlayer','otherCampaign','editor'])check([403,404].includes((await table(who)).s)&&[403,404].includes((await post(who,place(mine,.5,.5))).s),'TABLETOP '+who+' denied');
 check((await post('a',place(mine,.5,.5),{},{Origin:'https://example.invalid'})).s===403,'TABLETOP another website cannot move figures');
 check((await post('a',place(other,.5,.5))).s===403,'TABLETOP a player cannot move the figure of someone else');
 for(const who of ['a','gm'])for(const id of [secret,'missing',randomUUID()])check((await post(who,place(id,.5,.5))).s===404,'TABLETOP '+who+': hidden or unknown figures do not exist');
 for(const command of [place(mine,1.2,.5),{...place(mine,.5,.5),ownerId:'sprint1-b'},{action:'setTray'},{action:'setTray',cloth:'gold'},{action:'clear'}])check((await post('a',command)).s===400,'TABLETOP invalid change refused: '+JSON.stringify(command).slice(0,60));
 check((await post('a',place(mine,.5,.5),{runId:randomUUID()})).s===409,'TABLETOP a change for another run is refused');
 check(stored()===undefined,'TABLETOP refused changes store nothing');
 // Moving: only the one new setting changes, never a record, an event or another setting.
 const others=()=>JSON.stringify([localSql('SELECT id,version,updated_at,length(body) AS n FROM records ORDER BY id',true),localSql('SELECT COUNT(*) AS n FROM world_events',true),localSql("SELECT key,length(value) AS n FROM settings WHERE key NOT LIKE 'live-tabletop:%' ORDER BY key",true),localSql('SELECT COUNT(*) AS n FROM files',true)]);
 const before=others(),moved=await post('a',place(mine,.25,.75));
 check(moved.s===200&&moved.d.tabletop.figures[mine].u===.25&&moved.d.tabletop.figures[mine].moved,'TABLETOP a player moves the own figure');
 check((await post('gm',place(other,.8,.1))).s===200,'TABLETOP the SL moves every figure');
 check((await post('a',{action:'setTray',cloth:'burgund',metal:'messing',spot:{x:-7,z:1}})).s===200,'TABLETOP a player arranges the own tray');
 for(const who of ['a','b','gm']){const t=(await table(who)).d.tabletop;check(t.figures[mine].u===.25&&t.figures[mine].v===.75&&t.figures[other].u===.8&&t.trays['sprint1-a'].cloth==='burgund','TABLETOP '+who+' sees the same places and the colour of the tray');check(t.tray.x===(who==='a'?-7:6.35),'TABLETOP '+who+': only the own tray place');}
 check(others()===before,'TABLETOP moving changes no record, event, file or other setting');
 check((await req(url,'a')).d.tabletop===undefined&&!JSON.stringify((await req('/api/records?kind=notizen','b')).d).includes('burgund'),'TABLETOP the places are not reachable through other routes');
 const both=await Promise.all([post('a',place(mine,.3,.3)),post('b',place(other,.6,.6)),post('gm',{action:'setTray',cloth:'nacht'})]);
 const after=JSON.parse(stored());check(both.every(r=>r.s===200)&&after.figures[mine].u===.3&&after.figures[other].u===.6&&after.trays['sprint1-gm'].cloth==='nacht'&&after.trays['sprint1-a'].cloth==='burgund','TABLETOP simultaneous changes never overwrite each other');
 // Scene cards in the Regie: the picture comes only together with the new part, and only to the SL.
 const form=new FormData();form.set('file',new Blob([new Uint8Array([137,80,78,71,13,10,26,10])],{type:'image/png'}),'tabletop-scene.png');form.set('visibility','sl');
 const picture=(await(await fetch(base+'/api/files',{method:'POST',headers:{...ids.gm,Origin:base},body:form})).json()).id,story=await req('/api/command-center/story','gm','POST',{action:'create',clientRequestId:randomUUID(),document:{...emptyStory(),title:'SYNTHETIC tabletop story'}});
 const scene=await req('/api/command-center/scenes','gm','POST',{action:'create',clientRequestId:randomUUID(),document:{...emptyScene(story.d.story.id),title:'SYNTHETIC tabletop scene',backdropFileId:picture}});check(!!picture&&scene.s===201,'TABLETOP scene with a picture through the existing routes');
 const card=d=>[...d.scenes,...d.moreScenes||[]].find(s=>s.id===scene.d.scene.id),cards=[(await plain('gm','&catalog=1')).d,(await table('gm','&catalog=1')).d];
 check(card(cards[0])?.image===''&&card(cards[1])?.image===picture,'TABLETOP the scene picture comes only with the new part, the earlier answer keeps its empty field');
 check(JSON.stringify([...cards[0].scenes,...cards[0].moreScenes||[]].map(s=>({...s,image:''})))===JSON.stringify([...cards[1].scenes,...cards[1].moreScenes||[]].map(s=>({...s,image:''}))),'TABLETOP apart from the pictures the list of scenes is the same');
 for(const who of ['a','b']){const d=(await table(who,'&catalog=1')).d;check(!(d.scenes||[]).length&&!JSON.stringify(d).includes(picture)&&!JSON.stringify(d).includes('SYNTHETIC tabletop scene'),'TABLETOP '+who+' gets neither scenes nor their pictures');}
 // The small picture for a figure: the same permission as the original, stored only by the owner, and the original stays what it is.
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS1cAAAAASUVORK5CYII=','base64'),upload=new FormData();upload.set('file',new Blob([png],{type:'image/png'}),'tabletop-figure.png');upload.set('visibility','private');
 const file=(await req('/api/files','a','POST',upload)).d.id,present=async published=>req('/api/character-companion','a','PATCH',{action:'presentation',id:mine,version:(await req('/api/character-companion?id='+mine,'a')).d.version,presentation:{published,tagline:'',introduction:'',gallery:[{fileId:file,caption:'SYNTHETIC figure'}]}});
 const image=(who,extra='')=>fetch(base+'/api/live-participants?'+new URLSearchParams({view:'figure-image',sessionId,memberId:'sprint1-a',characterId:mine,fileId:file})+extra,{headers:who?ids[who]:{}}),small='&size=thumb',webp=new Uint8Array([82,73,70,70,8,0,0,0,87,69,66,80,86,80,56,32]);
 const preview=who=>fetch(base+'/api/files?thumb='+file,{method:'POST',headers:{...ids[who],Origin:base,'Content-Type':'image/webp'},body:webp});
 check((await image('b',small)).status===404&&(await image('',small)).status===401,'TABLETOP a picture nobody shared stays closed, also as a small one');
 check((await present(true)).s===200,'TABLETOP the owner shares a figure picture through the existing route');
 const without1=await image('b',small);check(without1.status===200&&without1.headers.get('x-cvk-thumb')==='missing'&&Buffer.from(await without1.arrayBuffer()).equals(png),'TABLETOP without a small picture the original comes and says so');
 check((await preview('b')).status===404&&(await preview('gm')).status===404&&(await image('b',small)).headers.get('x-cvk-thumb')==='missing','TABLETOP only the owner can store the small picture of a private file');
 check((await preview('a')).status===200,'TABLETOP the owner stores the small picture through the existing route');
 const little=await image('b',small),full=await image('b');
 check(little.headers.get('content-type')==='image/webp'&&little.headers.get('cache-control')==='private, no-store'&&Buffer.from(await little.arrayBuffer()).equals(Buffer.from(webp)),'TABLETOP afterwards the round gets the small picture');
 check(full.headers.get('content-type')==='image/png'&&full.headers.get('x-cvk-thumb')===null&&Buffer.from(await full.arrayBuffer()).equals(png),'TABLETOP the original stays untouched and is delivered as before');
 check((await present(false)).s===200&&(await image('b',small)).status===404&&(await image('b')).status===404,'TABLETOP without the release neither the small nor the large picture is reachable');
 // Restricted round: what a player does not see is not sent and cannot be addressed.
 const share=async roundView=>{const v=(await plain('gm')).d.vitals.version;return req('/api/live-vitals','gm','POST',{sessionId,runId,expectedVersion:v,table:{op:'settings',roundView}});};
 check((await share('shared')).s===200,'TABLETOP existing round setting limited');
 const limited=await table('a');check(limited.d.tabletop.figures[mine]&&!limited.d.tabletop.figures[other]&&!JSON.stringify(limited.d.tabletop).includes(other),'TABLETOP follows the round setting: a hidden figure is not sent');
 check((await post('a',place(other,.1,.1))).s===404&&(await post('gm',place(other,.61,.6))).s===200,'TABLETOP a hidden figure does not exist for the player, the SL still moves it');
 check((await share('all')).s===200,'TABLETOP round setting restored');
 // A newer version may have stored more: it survives. Something unreadable is never overwritten.
 const put=value=>localSql(`UPDATE settings SET value=${sqlQuote(value)} WHERE key=${sqlQuote(key)}`);
 put(JSON.stringify({...JSON.parse(stored()),later:{keep:1}}));check((await post('a',place(mine,.4,.4))).s===200&&JSON.parse(stored()).later.keep===1&&JSON.parse(stored()).figures[mine].u===.4,'TABLETOP fields of a newer version survive a change');
 const good=stored();
 for(const broken of ['{"format":2,"figures":{"x":1}}','not json']){
  put(broken);const seen=await table('a');
  check(seen.s===200&&seen.d.tabletop.readable===false&&seen.d.tabletop.figures[mine]&&(await plain('a')).s===200,'TABLETOP unreadable places never block the evening');
  check((await post('a',place(mine,.9,.9))).s===409&&(await post('gm',{action:'setTray',cloth:'wald'})).s===409&&stored()===broken,'TABLETOP unreadable data are kept byte for byte');
 }
 put(good);
 // Ending and restarting the evening keeps the places; an ended evening accepts nothing.
 check((await req('/api/live-table','gm','POST',{action:'end',sessionId,runId,eventId:randomUUID()})).s===200,'TABLETOP evening ended');
 check((await post('gm',place(mine,.1,.1))).s===409&&stored()===good,'TABLETOP an ended evening accepts no change and loses none');
 await req('/api/live-table','gm','POST',{action:'start',sessionId,title:'SYNTHETIC tabletop',create:true});
 const again=await table('a');check(again.s===200&&again.d.runId!==runId&&again.d.tabletop.figures[mine].u===.4&&again.d.tabletop.trays['sprint1-a'].cloth==='burgund','TABLETOP the restarted evening shows the figures where they stood');
 check((await post('a',place(mine,.2,.2))).s===409,'TABLETOP the old run stays refused');
 check((await fetch(base+'/api/live-tabletop?sessionId='+sessionId,{headers:ids.a})).status===405,'TABLETOP has no own read route');
 await req('/api/live-table','gm','POST',{action:'end',sessionId,runId:again.d.runId,eventId:randomUUID()});
 for(const who of ['a','b'])check((await choose(who,earlier[who])).s===200,'TABLETOP earlier figure of '+who+' restored');
 localSql("DELETE FROM campaign_memberships WHERE user_id='sprint1-gm' AND created_at='tabletop'");
}
