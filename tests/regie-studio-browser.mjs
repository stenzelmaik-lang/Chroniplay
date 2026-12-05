import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {emptyScene} from '../domain/story-scene.ts';
import {htmlToRichText} from '../domain/location-rich-text.ts';
const {chromium}=await import(process.env.CVK_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.CVK_TEST_URL||'http://127.0.0.1:8902';
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):8902$/,'Synthetic local fixture only');
const output=process.env.CVK_SCREENSHOTS||'.local-work/regie-studio';mkdirSync(output,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.CVK_PLAYWRIGHT_CHANNEL||undefined});
const checks=[],errors=[];let page,phase='setup',writes=0;
const pass=label=>{checks.push(label);console.log('PASS '+label);};
async function request(ctx,path,data,status=200){const r=await ctx.request.fetch(base+path,{method:data?'POST':'GET',headers:{Origin:base},...(data?{data}:{})});const body=await r.json();assert.equal(r.status(),status,path+' '+JSON.stringify(body).slice(0,220));return body;}
async function login(id){const ctx=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});await request(ctx,'/api/auth/login',{email:id+'@example.invalid',password:'ChroniPlay-Demo-2036!'});return ctx;}
try{
 const gm=await login('command-gm'),a=await login('command-a'),b=await login('command-b');
 const active=await request(gm,'/api/live-table?view=active');assert.ok(active.room?.started&&active.room.title.startsWith('SYNTHETISCH'));
 const q='/api/live-stage?sessionId='+active.room.sessionId,snapshot=await request(gm,q+'&catalog=1');

 const elementId=randomUUID(),stamp=randomUUID().slice(0,6),title='SYNTHETISCH Regie-Studio '+stamp,materialTitle='SYNTHETISCH Brief '+stamp;
 const npc=((await request(gm,'/api/entities?type=NPC')).entities||[])[0];assert.ok(npc,'The fixture has an NPC');
 const ids={insight:randomUUID(),event:randomUUID(),card:randomUUID(),passage:randomUUID()};
 const document={...emptyScene(),title,narration:htmlToRichText('<h2>Eine Tür im Regen</h2><p>Ein <strong>Vorlesetext</strong> mit <em>erhaltener Formatierung</em>.</p>'),
  dialogueNotes:htmlToRichText('<h2>Dialog am Tresen</h2><p class="speaker">Die Wirtin</p>'+Array.from({length:60},(_,i)=>'<p>Dialogabsatz '+i+': Ihr kommt spät. Draußen wartet die Stadt, und hier drinnen hört jemand mit.</p>').join('')+'<table><tr><th>Person</th><th>Hinweis</th></tr><tr><td>Wirtin</td><td>Nur für die Regie</td></tr></table>'),
  atmosphere:'SYNTHETIC_PRIVATE_ATMOSPHERE',secrets:'SYNTHETIC_STUDIO_SECRET',
  youtube:[{id:randomUUID(),title:'Test-Titel 1',videoId:'l8GAZU4eY7g'},{id:randomUUID(),title:'Test-Titel 2',videoId:'dQw4w9WgXcQ'}],
  npcIds:[npc.id],cast:[{id:randomUUID(),npcId:npc.id,presence:'start',role:{why:'',wants:'SYNTHETIC_WANTS',knows:'',hides:'SYNTHETIC_HIDES',reacts:'',intervenes:'',leaves:''},dialogue:'Abwehr: „SYNTHETISCHER Satz eins“\n„SYNTHETISCHER Satz zwei“',cardNote:''}],
  insights:[{id:ids.insight,title:'SYNTHETISCHE Erkenntnis '+stamp,text:'',availability:'discoverable',howFound:'SYNTHETIC_FUNDWEG',clueId:''}],
  events:[{id:ids.event,title:'SYNTHETISCHES Ereignis '+stamp,trigger:'',effect:'',followUps:'',scope:'scene',timerMinutes:5,timerVisible:false,manualOnly:true}],
  interactionCards:[{id:ids.card,when:'SYNTHETISCH die Tür untersuchen',then:'SYNTHETIC_THEN',materialUseIds:[],insightIds:[ids.insight],checkIds:[],eventIds:[ids.event]}],
  elements:[{id:elementId,kind:'handout',title:materialTitle,text:'SYNTHETIC_RECIPIENT_A_ONLY',referenceId:'',fileId:'',material:{type:'letter',files:[],assetId:'',display:'single',note:'',effect:{open:'fade',close:'fade',speed:'normal',soundFileId:'',afterClose:'closed'}}}]};
 const scene=(await request(gm,'/api/command-center/scenes',{action:'create',clientRequestId:randomUUID(),document},201)).scene;
 const empty=(await request(gm,'/api/command-center/scenes',{action:'create',clientRequestId:randomUUID(),document:{...emptyScene(),title:'SYNTHETISCH leere Regie '+stamp}},201)).scene;
 await gm.addInitScript(({runId,sceneId})=>{if(sessionStorage.getItem('studio-seeded'))return;sessionStorage.setItem('studio-seeded','1');localStorage.setItem('chroniplay:regie:'+runId,JSON.stringify({sceneId}));},{runId:active.room.runId,sceneId:scene.id});
 page=await gm.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/api/live-stage')writes++;});
 await page.goto(base+'/sl/regie');await page.locator('[data-reaktionspult]').waitFor();await page.getByLabel('Szene in der Regie',{exact:true}).selectOption(scene.id);
 // Reaktionspult: switch cards left, the table in the middle, playing out right; tools open over the middle.
 const cards=page.getByRole('navigation',{name:'Wechselkarten'}),live=page.getByRole('region',{name:'Live am Tisch'}),allTools=page.getByRole('navigation',{name:'Alle Werkzeuge'});
 const card=label=>cards.getByRole('button',{name:new RegExp('^'+label)}).click();
 const group=async label=>{const nav=page.getByRole('navigation',{name:'Werkzeuge',exact:true});if(await nav.count())await nav.getByRole('button',{name:label,exact:true}).click();else await allTools.getByRole('button',{name:label,exact:true}).click();};
 const pane=id=>page.locator('[data-area="'+id+'"]'),body=id=>page.locator('[data-card="'+id+'"] [tabindex="0"]').first();
 const closeTool=()=>page.getByRole('button',{name:'Werkzeug schließen'}).click();
 await pane('narration').getByText('Eine Tür im Regen',{exact:true}).waitFor();
 for(const label of ['Erzählung','Dialoge','Wenn …','Führung'])await cards.getByRole('button',{name:new RegExp('^'+label)}).waitFor();
 for(const label of ['Material','NPCs & Gegner','Pager','Stimmung','Spieler'])await allTools.getByRole('button',{name:label,exact:true}).waitFor();
 await page.getByRole('region',{name:'Am Tisch'}).locator('[data-person="player"]').first().waitFor();await page.locator('[data-cast-card="'+npc.id+'"]').waitFor();
 for(const old of ['Arbeitsansichten der Regie','Ausspielen: Werkzeuge','Szene lesen: Abschnitte'])assert.equal(await page.getByRole('navigation',{name:old}).count(),0,old+' is gone');
 assert.equal(await pane('narration').locator('strong').filter({hasText:'Vorlesetext'}).count(),1);
 await card('Dialoge');await page.locator('[data-dialogue-npc="'+npc.id+'"]').getByText('„SYNTHETISCHER Satz eins“',{exact:true}).waitFor();await pane('dialogue').getByText('Dialog am Tresen',{exact:true}).waitFor();
 assert.equal(await pane('dialogue').locator('table').count(),1);await body('dialoge').evaluate(el=>{el.scrollTop=1200;});const readAt=await body('dialoge').evaluate(el=>el.scrollTop);assert.ok(readAt>600);
 await allTools.getByRole('button',{name:'Material',exact:true}).click();await pane('Szenenmaterial').getByText(materialTitle,{exact:true}).waitFor();
 assert.ok(await pane('dialogue').isVisible(),'Card text and tool are visible side by side');assert.equal(await body('dialoge').evaluate(el=>el.scrollTop),readAt);
 assert.equal(writes,0,'Navigation never publishes');await page.screenshot({path:output+'/dialogue-material.png'});
 await page.keyboard.press('Escape');await page.getByRole('region',{name:/^Werkzeug:/}).waitFor({state:'detached'});
 pass('Wechselkarten, Tisch und Ausspielen; Dialogsätze der Beteiligten; Werkzeug über der Mitte ohne Freigabe oder Verlust der Lesestelle');

 phase='dialogue lines and keys';const line=page.locator('[data-dialogue-npc="'+npc.id+'"] [data-line]').first();await line.click();assert.equal(await line.getAttribute('aria-pressed'),'true');
 await page.keyboard.press('1');await pane('narration').waitFor({state:'visible'});await page.keyboard.press('3');await page.locator('[data-when="'+ids.card+'"]').waitFor();await page.keyboard.press('2');assert.equal(await line.getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Alt+s');await pane('effects').waitFor({state:'visible'});await page.keyboard.press('Escape');await pane('effects').waitFor({state:'detached'});assert.equal(writes,0);
 pass('Tasten 1–4 wechseln die Karten, Alt-Kürzel öffnen Werkzeuge, Esc schließt; gesagte Sätze bleiben markiert');

 phase='search';await page.keyboard.press('/');await page.keyboard.type('erkenntnis '+stamp);const hit=page.getByRole('listbox',{name:'Treffer'}).getByRole('option').first();await hit.getByText('SYNTHETISCHE Erkenntnis '+stamp,{exact:true}).waitFor();
 await page.keyboard.press('Enter');await page.locator('[data-insight="'+ids.insight+'"]').getByText('SYNTHETIC_FUNDWEG',{exact:false}).waitFor();
 await page.keyboard.press('/');await page.keyboard.type(npc.title.split(' ').at(-1));await page.getByRole('option').filter({hasText:'Figur'}).first().click();await page.locator('[data-card="dialoge"]').waitFor({state:'visible'});
 assert.equal(writes,0,'Search never publishes');pass('Suche mit „/“ findet Wissen und Figuren und zeigt sie, ohne etwas auszuspielen');

 phase='material recipients';const nameA=snapshot.crew.find(p=>p.id==='command-a').name;const ready=page.locator('[data-ready-material="'+elementId+'"]');
 await ready.getByRole('button',{name:materialTitle+' ausspielen'}).click();await ready.getByRole('group',{name:'An wen: '+materialTitle}).getByRole('button',{name:nameA,exact:true}).click();
 await ready.getByRole('button',{name:materialTitle+' vom Tisch nehmen'}).waitFor();
 const object=(await request(gm,q)).objects.find(o=>o.title===materialTitle);assert.deepEqual(object.recipients,['command-a']);assert.ok((await request(a,q)).objects.some(o=>o.id===object.id));assert.ok(!(await request(b,q)).objects.some(o=>o.id===object.id));
 await live.getByRole('button',{name:materialTitle+' vom Tisch nehmen',exact:true}).waitFor();pass('Material aus der Bereit-Liste geht über die echte API nur an die gewählte Person und erscheint im Live-Streifen');

 phase='effect';const fog=page.getByRole('region',{name:'Ausspielen'}).getByRole('group',{name:'Effekte'}).getByRole('button',{name:'Nebel',exact:true});if(await fog.getAttribute('aria-pressed')==='true')await fog.click();await fog.click();
 await page.waitForFunction(()=>[...document.querySelectorAll('[aria-label="Effekte"] button')].some(b=>b.textContent==='Nebel'&&b.getAttribute('aria-pressed')==='true'));
 assert.ok((await request(a,q)).effects.includes('fog'));await live.getByRole('button',{name:'Nebel',exact:true}).waitFor();pass('Effekt aus der Atmosphäre erreicht die Runde und steht im Live-Streifen');

 phase='pager draft';await group('Pager');const pager=pane('Pager · spontan');await pager.getByLabel('Pager-Titel',{exact:true}).fill('SYNTHETISCH Pager '+stamp);await pager.getByLabel('Pager-Nachricht',{exact:true}).fill('SYNTHETIC_STUDIO_PAGER_ONLY_A');await pager.getByRole('group',{name:'Empfänger: Pager',exact:true}).getByRole('button',{name:nameA,exact:true}).click();
 await group('Material');await group('Pager');assert.equal(await pager.getByLabel('Pager-Nachricht',{exact:true}).inputValue(),'SYNTHETIC_STUDIO_PAGER_ONLY_A');await pager.getByRole('button',{name:/^Pager senden/}).click();await page.waitForFunction(()=>document.querySelector('[aria-label="Gesendete Pager"]')?.textContent.includes('SYNTHETIC_STUDIO_PAGER_ONLY_A'));
 const sent=(await request(gm,q)).pagers.find(p=>p.text==='SYNTHETIC_STUDIO_PAGER_ONLY_A');assert.deepEqual(sent.recipients,['command-a']);assert.ok(!(await request(b,q)).pagers.some(p=>p.id===sent.id));
 await live.locator('[data-live-item="pager"]').filter({hasText:'SYNTHETISCH Pager '+stamp}).waitFor();await closeTool();pass('Pager-Entwurf und Empfänger bleiben erhalten; echte Zustellung wahrt die Empfängergrenze; Pager steht im Live-Streifen');

 phase='events and knowledge';await page.getByRole('button',{name:'Szene starten',exact:true}).click();await page.getByText('Läuft am Tisch',{exact:true}).waitFor();
 const event=page.locator('[data-event="'+ids.event+'"]');await event.getByRole('button',{name:'Auslösen',exact:true}).waitFor();await page.waitForFunction(id=>!document.querySelector('[data-event="'+id+'"] button:last-child')?.disabled,ids.event);
 await event.getByRole('button',{name:'Auslösen',exact:true}).click();await event.getByRole('timer').waitFor();
 const momentsOf=async()=>(await request(gm,'/api/command-center/moments?sessionId='+active.room.sessionId)).moments;
 assert.ok((await momentsOf()).some(m=>m.kind==='event'&&m.eventId===ids.event&&m.eventState==='triggered'),'The event log records the trigger');
 await card('Wenn');await page.locator('[data-when="'+ids.card+'"] button').first().click();await page.locator('[data-when="'+ids.card+'"]').getByText('SYNTHETIC_THEN',{exact:false}).waitFor();
 const insight=page.locator('[data-insight="'+ids.insight+'"]');if(await insight.getByRole('group').count()===0)await insight.locator('button').first().click();
 await insight.getByRole('group',{name:/^Entdeckt von/}).getByRole('button',{name:nameA,exact:true}).click();await insight.getByText('entdeckt · '+nameA,{exact:true}).waitFor();
 assert.ok((await momentsOf()).some(m=>m.kind==='note'&&m.text.includes('SYNTHETISCHE Erkenntnis '+stamp)),'The discovery is in the evening record');
 await request(a,'/api/command-center/moments?sessionId='+active.room.sessionId,undefined,403);
 pass('Ereignis auslösen schreibt ins Ereignis-Protokoll und startet den Timer; Erkenntnis „entdeckt von“ steht im Abendprotokoll; Spieler lesen es nicht');

 phase='player vitals';const before=(await request(gm,q)).vitals.characters[0];const pc=page.locator('[data-player-card="'+before.id+'"]');
 if(await pc.getByRole('button',{name:before.title+': 1 Blut dazu'}).isDisabled())await pc.getByRole('button',{name:before.title+': 1 Blut ausgeben'}).click();else await pc.getByRole('button',{name:before.title+': 1 Blut dazu'}).click();
 await page.waitForFunction(([url,id,old])=>fetch(url).then(r=>r.json()).then(j=>j.vitals.characters.find(c=>c.id===id).vitals.blood.current!==old),[base+q,before.id,before.vitals.blood.current]);
 pass('Blut lässt sich direkt an der Spielerkarte ändern (serverseitig geprüft)');

 phase='reload and empty';await card('Dialoge');await body('dialoge').evaluate(el=>{el.scrollTop=1200;});const kept=await body('dialoge').evaluate(el=>el.scrollTop);
 await page.reload();await pane('dialogue').waitFor({state:'visible'});assert.equal(await body('dialoge').evaluate(el=>el.scrollTop),kept);
 await page.getByLabel('Szene in der Regie',{exact:true}).selectOption(empty.id);await page.locator('main[data-scene="'+empty.id+'"]').waitFor();await page.getByText('Für diese Szene ist nichts zum Ausspielen vorbereitet.',{exact:true}).waitFor();
 await page.getByText('Für diese Szene sind keine Ereignisse vorbereitet.',{exact:true}).waitFor();
 await page.getByLabel('Szene in der Regie',{exact:true}).selectOption(scene.id);await pane('dialogue').waitFor({state:'visible'});assert.equal(await body('dialoge').evaluate(el=>el.scrollTop),kept);
 pass('Karte und Lesestelle bleiben nach Neuladen und Szenenwechsel; leere Szene hat klare Leerzustände');

 phase='responsive';await card('Erzählung');await page.screenshot({path:output+'/desktop.png'});
 const zones=page.getByRole('navigation',{name:'Bereich der Regie'});
 for(const width of [1024,834,390,320]){await page.setViewportSize({width,height:width<500?844:1000});await page.waitForTimeout(150);
  const strip=await live.boundingBox();assert.ok(strip&&strip.y>=0,'Live strip visible at '+width);
  if(width<900)await zones.getByRole('button',{name:/Ausspielen/}).click();
  await allTools.getByRole('button',{name:'Material',exact:true}).click();await pane('Szenenmaterial').getByText(materialTitle,{exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No page overflow at '+width);
  if(width===390)await page.screenshot({path:output+'/mobile-tool-390.png'});
  await closeTool();
  if(width<900)await zones.getByRole('button',{name:'Führen',exact:true}).click();
  await pane('narration').getByText('Eine Tür im Regen',{exact:true}).waitFor();assert.ok((await body('erzaehlung').boundingBox()).height>=190,'Usable reading height at '+width);
  if(width<900){await zones.getByRole('button',{name:'Tisch',exact:true}).click();await page.locator('[data-person="player"]').first().waitFor({state:'visible'});}
  await page.getByRole('button',{name:'Abend',exact:true}).click();await page.getByRole('complementary',{name:'Abend'}).getByRole('button',{name:'Abend schließen'}).waitFor({state:'visible'});
  if(width===390)await page.screenshot({path:output+'/mobile-evening-390.png'});
  await page.keyboard.press('Escape');await page.getByRole('complementary',{name:'Abend'}).waitFor({state:'hidden'});
  if(width<900)await zones.getByRole('button',{name:'Führen',exact:true}).click();
  if(width===390)await page.screenshot({path:output+'/mobile-390.png'});if(width===834)await page.screenshot({path:output+'/tablet-834.png'});}
 pass('Desktop, Tablet-Viewport, 390 und 320 px: Live-Streifen, Werkzeuge, Tisch, Abend und Rückkehr zum Text erreichbar, kein Seitenüberlauf');

 phase='permissions';await request(a,q+'&regie='+scene.id,undefined,403);const playerPage=await a.newPage();await playerPage.goto(base+'/sl/regie');assert.equal(await playerPage.locator('[data-regie-studio]').count(),0);assert.ok(!(await playerPage.content()).includes('SYNTHETIC_STUDIO_SECRET'));assert.deepEqual(errors,[]);pass('Spieler erhalten weder Regie noch private Szeneninhalte; keine JavaScript-Seitenfehler');

 phase='table withdrawal';await page.setViewportSize({width:1440,height:1000});
 // Starting the scene earlier cleared the table, so place the material again from the ready list.
 {const again=page.locator('[data-ready-material="'+elementId+'"]');await again.getByRole('button',{name:materialTitle+' ausspielen'}).click();await again.getByRole('group',{name:'An wen: '+materialTitle}).getByRole('button',{name:nameA,exact:true}).click();await again.getByRole('button',{name:materialTitle+' vom Tisch nehmen'}).waitFor();}
 const placedAgain=(await request(gm,q)).objects.find(o=>o.title===materialTitle);assert.ok((await request(a,q)).objects.some(o=>o.id===placedAgain.id));
 await live.getByRole('button',{name:materialTitle+' vom Tisch nehmen',exact:true}).click();
 await live.getByRole('button',{name:materialTitle+' vom Tisch nehmen',exact:true}).waitFor({state:'detached'});
 assert.ok(!(await request(a,q)).objects.some(o=>o.id===placedAgain.id));
 pass('Live-Streifen nimmt das freigegebene Material auch vom Spielertisch');

 phase='quick music and scene change';
 await page.setViewportSize({width:1440,height:1000});
 await a.route(/https:\/\/[^/]*(?:youtube|ytimg)\.[^/]+\//,route=>route.abort());
 await playerPage.goto(base+'/spielbereich?bereich=sitzung');
 const tableMusic=playerPage.getByRole('group',{name:'Hintergrundmusik',exact:true}),ambience=playerPage.getByLabel('Ambiente-Musik',{exact:true});
 const music=live.getByRole('group',{name:'Musik am Tisch'}),musicMenu=page.getByRole('dialog',{name:'Musiksteuerung'}),stop=music.getByRole('button',{name:'Musik für alle stoppen'});
 const selectScene=id=>page.getByLabel('Szene in der Regie',{exact:true}).selectOption(id);
 const startScene=async()=>{const start=page.getByRole('button',{name:'Szene starten',exact:true}),running=page.getByText('Läuft am Tisch',{exact:true});await start.or(running).first().waitFor();if(await start.count())await start.click();};
 const chooseFile=async()=>{
  await music.getByRole('button').first().click();
  await musicMenu.getByRole('listitem').filter({hasText:'Regennacht – Hintergrundmusik'}).getByRole('button',{name:'Als Musik',exact:true}).click();
  await page.keyboard.press('Escape');
  await tableMusic.waitFor();
 };
 await startScene();await ambience.waitFor();await chooseFile();
 const audio=await tableMusic.locator('audio').elementHandle();
 if(await audio.evaluate(el=>el.paused))await tableMusic.getByRole('button',{name:'Musik abspielen',exact:true}).click();
 await playerPage.waitForFunction(el=>!el.paused,audio);
 const beforeSelect=writes;await selectScene(empty.id);await page.locator('main[data-scene="'+empty.id+'"]').waitFor();
 assert.equal(writes,beforeSelect,'Selecting a scene for reading sends no command');
 assert.equal(await audio.evaluate(el=>el.paused),false);
 await startScene();await tableMusic.waitFor({state:'detached'});await ambience.waitFor({state:'detached'});
 assert.equal(await audio.evaluate(el=>el.paused),true,'The old audio element is paused on removal');
 assert.equal((await request(a,q)).music,null);assert.equal((await request(a,q)).youtube,null);
 await selectScene(scene.id);await startScene();await ambience.waitFor();
 await music.getByRole('button').first().click();await musicMenu.getByRole('button',{name:'Playlist ab Titel 2 starten'}).click();
 await musicMenu.getByText('Test-Titel 2',{exact:true}).waitFor();assert.equal((await request(a,q)).youtube.index,1);
 await page.keyboard.press('Escape');await chooseFile();await stop.click();
 await tableMusic.waitFor({state:'detached'});await ambience.waitFor({state:'detached'});assert.equal(await stop.isDisabled(),true);
 pass('Szenenauswahl spielt weiter, Szenenstart ohne Musik stoppt beide Quellen, Schnellmenü wählt Titel und stoppt die Musik für alle');

 phase='effects quick menu';
 const effectsMenu=page.getByRole('dialog',{name:'Tischeffekte'});
 await live.getByRole('button',{name:'Nebel',exact:true}).click();await effectsMenu.getByRole('button',{name:'Alle beenden',exact:true}).click();
 await live.getByRole('button',{name:'Keine Effekte',exact:true}).waitFor();await page.keyboard.press('Escape');
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:width<500?844:1000});
  await live.getByRole('button',{name:'Keine Effekte',exact:true}).click();
  await page.waitForFunction(()=>{
   const menu=document.querySelector('[role="dialog"][aria-label="Tischeffekte"]')?.getBoundingClientRect();
   return menu&&menu.width>0&&menu.left>=-1&&menu.top>=-1&&menu.right<=innerWidth+1&&menu.bottom<=innerHeight+1;
  },undefined,{timeout:3000});
  if(width===390)await page.screenshot({path:output+'/effects-390.png'});
  await page.keyboard.press('Escape');await effectsMenu.waitFor({state:'hidden'});
 }
 await page.setViewportSize({width:1440,height:1000});
 await live.getByRole('button',{name:'Keine Effekte',exact:true}).click();
 for(const [label,id] of [['Mondlicht','moonlight'],['Kerzenschein','candlelight'],['Rituallicht','ritualglow']]){
  await effectsMenu.getByRole('button',{name:label,exact:true}).click();
  const layer=playerPage.locator('[data-effect="'+id+'"]:not([data-leaving])');await layer.waitFor();
  assert.equal(await layer.locator('span').evaluate(el=>getComputedStyle(el).animationName),'none');
 }
 await page.screenshot({path:output+'/effects-quick.png'});
 await effectsMenu.getByRole('button',{name:'Alle beenden',exact:true}).click();await live.getByRole('button',{name:'Keine Effekte',exact:true}).waitFor();
 await page.keyboard.press('Escape');await playerPage.locator('[data-effect]').first().waitFor({state:'detached'});
 pass('Effekte öffnen direkt im Live-Streifen, bleiben auf kleinen Ansichten erreichbar und kommen ohne Bewegung beim Spieler an');

 phase='condition controls';
 await group('Spieler');await page.getByRole('navigation',{name:'Filter: Spieler'}).getByRole('button',{name:'Zustände',exact:true}).click();
 const vitals=pane('vitals'),rules=page.getByRole('dialog',{name:'Rundenregeln'});
 const originalDamage=(await request(gm,q)).vitals.damageBy;
 await vitals.getByRole('button',{name:'Rundenregeln',exact:true}).click();
 await rules.getByLabel('Wer trägt Schaden ein').selectOption(originalDamage==='sl'?'player':'sl');
 await page.getByText('Schadensrecht geändert.',{exact:true}).waitFor();assert.notEqual((await request(gm,q)).vitals.damageBy,originalDamage);
 await rules.getByLabel('Wer trägt Schaden ein').selectOption(originalDamage);await page.keyboard.press('Escape');
 await vitals.getByRole('button',{name:'Neue Nacht',exact:true}).click();const night=vitals.getByRole('group',{name:'Neue Nacht bestätigen'});
 await night.getByRole('button',{name:'Abbrechen',exact:true}).click();await night.waitFor({state:'hidden'});
 await page.route(url=>url.pathname==='/api/live-stage'&&!url.searchParams.has('regie'),async route=>{
  if(route.request().method()!=='GET')return route.continue();
  const response=await route.fetch(),json=await response.json();
  if(json.vitals?.characters.length){const sample=json.vitals.characters[0];json.vitals.characters=Array.from({length:10},(_,i)=>({...sample,id:'layout-'+i,title:'Testfigur '+(i+1),ownerName:'Testspieler '+(i+1)}));}
  await route.fulfill({response,json});
 });
 await page.setViewportSize({width:1920,height:1080});
 const vcards=vitals.locator('[data-vitals-character]');await vcards.nth(9).waitFor({state:'attached'});
 const columns=()=>vcards.evaluateAll(els=>new Set(els.map(el=>Math.round(el.getBoundingClientRect().x))).size);
 // Reaktionspult: the full condition tool opens over the middle; its cards stay inside it.
 assert.ok(await columns()>=1);assert.ok(await vitals.evaluate(el=>{const box=el.getBoundingClientRect();return [...el.querySelectorAll('[data-vitals-character]')].every(card=>card.getBoundingClientRect().right<=box.right+1);}),'Condition cards stay inside the tool');await page.screenshot({path:output+'/vitals-1920.png'});
 await page.setViewportSize({width:390,height:844});assert.equal(await columns(),1);
 await page.unrouteAll({behavior:'wait'});
 pass('Rundenregeln greifen serverseitig, Nachtwechsel lässt sich abbrechen, zehn Zustandskarten bleiben im Werkzeug und stapeln bei 390 px');

 assert.deepEqual(errors,[]);
 writeFileSync(output+'/result.json',JSON.stringify({checks,errors,stageWrites:writes,sceneId:scene.id},null,2));console.log('ALL PASS: '+checks.length+' Regie-Studio workflows');
}catch(error){console.error('FAILED PHASE '+phase);if(page)await page.screenshot({path:output+'/failure.png',fullPage:true}).catch(()=>{});throw error;}finally{await browser.close();}
