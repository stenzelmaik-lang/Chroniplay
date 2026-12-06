import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
// Gegnerkatalog with pictures, in real browsers: GM gallery import, preparation with half-body preview, Regie (prepared and
// spontaneous figure), two separate player tables, taking the figure back. Synthetic --regie fixture only.
// Pictures: CVK_FIGURE_IMAGES=<folder with half/Figuren/<id>.webp and full/Figuren/<id>.webp> (private, never in the repo);
// without it, small synthetic PNGs stand in. Screenshots go to artifacts/gegnerbilder (not versioned).
const {chromium}=await import(process.env.CVK_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.CVK_TEST_URL||'http://127.0.0.1:8923';
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/,'Synthetic local instances only');
const out='artifacts/gegnerbilder';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CVK_BROWSER_CHANNEL?{channel:process.env.CVK_BROWSER_CHANNEL}:{})});
const errors=[];let step='setup';
const ok=msg=>console.log('PASS BROWSER '+msg);
const sha=b=>createHash('sha256').update(b).digest('hex');
const crc=(()=>{const t=[...Array(256)].map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});return b=>{let c=~0;for(const x of b)c=t[(c^x)&255]^(c>>>8);return (~c)>>>0;};})();
function png(r,g,bl){const chunk=(type,data)=>{const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const td=Buffer.concat([Buffer.from(type),data]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([len,td,c]);};
 const w=64,h=64,raw=Buffer.alloc((w*4+1)*h);for(let y=0;y<h;y++){raw[y*(w*4+1)]=0;for(let x=0;x<w;x++){const o=y*(w*4+1)+1+x*4;raw[o]=r;raw[o+1]=g;raw[o+2]=bl;raw[o+3]=255;}}
 const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=6;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
const dir=process.env.CVK_FIGURE_IMAGES||'';
const ids=['animal_wolf','spirit_spectre','security_bouncer'],names={animal_wolf:'Wolf',spirit_spectre:'Hassgeist (Spectre)',security_bouncer:'Türsteher'};
const picture=(id,role,i)=>{const sub=role==='portrait'?'half':'full',file=dir+'/'+sub+'/Figuren/'+id+'.webp';
 return dir&&existsSync(file)?{name:id+'.webp',mimeType:'image/webp',buffer:readFileSync(file)}:{name:id+'.png',mimeType:'image/png',buffer:png(40*i+20,role==='portrait'?60:180,90)};};
async function account(id,viewport={width:1440,height:900}){const c=await browser.newContext({viewport,locale:'de-DE'});const r=await c.request.post(base+'/api/auth/login',{headers:{Origin:base},data:{email:id+'@example.invalid',password:'ChroniPlay-Demo-2036!'}});assert.equal(r.status(),200);return c;}
const api=async(c,path)=>{const r=await c.request.get(base+path);return {status:r.status(),data:await r.json().catch(()=>null)};};
try{
 const gmc=await account('command-gm',{width:1600,height:1000}),ac=await account('command-a',{width:1280,height:800}),bc=await account('command-b',{width:390,height:844});
 const room=(await api(gmc,'/api/live-table?view=active')).data.room,sessionId=room.sessionId;
 const snap=(await api(gmc,'/api/live-stage?sessionId='+encodeURIComponent(sessionId)+'&catalog=1')).data,sceneId=snap.scenes[0].id;

 step='gallery import';
 const g=await gmc.newPage();g.on('pageerror',e=>errors.push('Galerie: '+e.message));
 await g.goto(base+'/sl/command-center?bereich=galerie');
 await g.getByRole('group',{name:'Galeriebereich'}).getByRole('button',{name:/Gegnerfiguren/}).click({timeout:30000});
 const box=g.getByLabel('Katalogbilder der Gegnerfiguren');
 const files={};for(const role of ['portrait','fullbody'])files[role]=ids.map((id,i)=>picture(id,role,i));
 await box.locator('input[type=file]').nth(0).setInputFiles(files.portrait);await box.getByRole('status').filter({hasText:/gespeichert/}).waitFor({timeout:60000});
 await box.locator('input[type=file]').nth(1).setInputFiles(files.fullbody);
 await g.waitForFunction(()=>{const b=document.querySelector('[aria-label="Katalogbilder der Gegnerfiguren"]');return /gespeichert/.test(b?.querySelector('[role=status]')?.textContent||'')&&!/^Lade/.test(b?.querySelector('strong')?.textContent||'');},null,{timeout:60000});
 const assets=(await api(gmc,'/api/live-figures?view=assets')).data.assets;
 for(const id of ids)assert.ok(assets.some(a=>a.typeId===id&&a.role==='portrait'&&a.catalog)&&assets.some(a=>a.typeId===id&&a.role==='fullbody'&&a.catalog),'links for '+id);
 const fullOf=id=>assets.find(a=>a.typeId===id&&a.role==='fullbody'&&a.catalog).fileId,halfOf=id=>assets.find(a=>a.typeId===id&&a.role==='portrait'&&a.catalog).fileId;
 for(const p of [ac,bc]){const list=(await api(p,'/api/files')).data.files||[];assert.ok(!list.some(f=>ids.some(id=>f.id===fullOf(id)||f.id===halfOf(id))),'players never list catalogue pictures');assert.ok([403,404].includes((await api(p,'/api/files?id='+fullOf('animal_wolf'))).status));}
 await g.screenshot({path:out+'/1-galerie-gegnerfiguren.png'});await g.close();
 ok('GM stores half and full body pictures in the gallery section "Gegnerfiguren"; players can neither list nor open them');

 step='case 1: preparation with half-body preview';
 const ed=await gmc.newPage();ed.on('pageerror',e=>errors.push('Vorbereitung: '+e.message));
 await ed.goto(base+'/sl/command-center?bereich=sitzung&scene='+encodeURIComponent(sceneId));
 await ed.getByRole('navigation',{name:'Gliederung der Szene'}).getByRole('button',{name:/Beteiligte/}).click({timeout:30000});
 const fs=ed.getByRole('group',{name:'Standardfiguren dieser Szene'});await fs.waitFor();
 const pick=async(sel,prefix)=>{const o=await sel.locator('option').allTextContents();await sel.selectOption({label:o.find(x=>x.startsWith(prefix))});};
 await pick(fs.getByLabel('Gruppe'),'Tiere');await pick(fs.getByLabel('Figur'),'Wolf ');
 const halfImg=fs.getByRole('region',{name:'Vorschau: Wolf'}).getByRole('img',{name:'Halbkörperbild: Wolf'});await halfImg.waitFor({timeout:15000});await halfImg.scrollIntoViewIfNeeded();
 assert.ok(await halfImg.evaluate(i=>i.complete&&i.naturalWidth>0));
 await ed.screenshot({path:out+'/2-vorbereitung-halbkoerper.png'});
 await fs.getByRole('button',{name:'Hinzufügen'}).click();
 await fs.getByText(/am Tisch: Ganzkörperbild aus dem Katalog/).waitFor();
 await ed.getByRole('status').filter({hasText:/^Gespeichert$/}).first().waitFor({timeout:20000}).catch(()=>{});
 await ed.waitForFunction(()=>![...document.querySelectorAll('[role=status]')].some(s=>/Ungespeichert|Speichert/.test(s.textContent||'')),null,{timeout:20000});
 const prepared=(await api(gmc,'/api/command-center/scenes?id='+encodeURIComponent(sceneId))).data.scene.document.standardFigures;
 assert.ok(prepared.some(p=>p.typeId==='animal_wolf'&&!p.imageFileId),'wolf prepared without own picture');
 await ed.screenshot({path:out+'/3-vorbereitung-zugeordnet.png'});await ed.close();
 ok('case 1: the wolf is chosen with its half-body preview and assigned to the scene');

 step='tables';
 const table=async(c,name)=>{const p=await c.newPage();p.on('pageerror',e=>errors.push(name+': '+e.message));await p.goto(base+'/spielbereich?bereich=sitzung');await p.locator('[data-layer="stage_objects"]').waitFor({timeout:30000});return p;};
 const a=await table(ac,'A'),b=await table(bc,'B');
 const objectFor=async(c,label)=>((await api(c,'/api/live-stage?sessionId='+encodeURIComponent(sessionId))).data.objects||[]).find(o=>o.title===label);
 const playerPicture=async(c,o)=>{const r=await c.request.get(base+'/api/live-stage/asset?sessionId='+encodeURIComponent(sessionId)+'&objectId='+encodeURIComponent(o.id));return {status:r.status(),hash:r.ok()?sha(await r.body()):''};};
 const fileHash=async id=>sha(await (await gmc.request.get(base+'/api/files?id='+encodeURIComponent(id))).body());

 step='Regie';
 const gm=await gmc.newPage();gm.on('pageerror',e=>errors.push('Regie: '+e.message));
 await gm.goto(base+'/sl/regie?sessionId='+encodeURIComponent(sessionId));
 const sel=gm.getByLabel('Szene in der Regie',{exact:true});await sel.waitFor({timeout:30000});await sel.selectOption(sceneId);
 await gm.getByRole('navigation',{name:'Alle Werkzeuge'}).getByRole('button',{name:'NPCs & Gegner',exact:true}).click();
 const blk=gm.locator('[data-area="figures"]');await blk.waitFor();
 const card=label=>blk.getByRole('listitem',{name:label,exact:true});
 const play=async(label,shot)=>{
  const c=card(label);await c.waitFor({timeout:15000});await c.scrollIntoViewIfNeeded();
  const thumb=c.getByRole('img',{name:/^Halbkörperbild/});assert.equal(await thumb.count(),1,label+' GM card shows the half body');
  const before=[await objectFor(ac,label),await objectFor(bc,label)];assert.deepEqual(before,[undefined,undefined],label+' is not on the table before it is played');
  await c.getByRole('button',{name:/Auftreten lassen/}).click();
  const shown=[];
  for(const [p,ctx] of [[a,ac],[b,bc]]){
   let o;for(let i=0;i<40&&!o;i++){o=await objectFor(ctx,label);if(!o)await p.waitForTimeout(500);}
   assert.ok(o,label+' visible for player');
   const img=p.locator('[data-layer="stage_objects"] img[src*="objectId='+encodeURIComponent(o.id)+'"]');await img.first().waitFor({timeout:20000});
   await p.waitForFunction(id=>[...document.querySelectorAll('[data-layer="stage_objects"] img')].some(i=>i.src.includes('objectId='+encodeURIComponent(id))&&i.complete&&i.naturalWidth>0),o.id,{timeout:20000});
   const pic=await playerPicture(ctx,o);assert.equal(pic.status,200);
   assert.equal(pic.hash,await fileHash(fullOf(typeOf[label])),label+': player gets exactly the full-body picture of the same figure id');
   assert.notEqual(pic.hash,await fileHash(halfOf(typeOf[label])),label+': never the half body');
   assert.ok(!JSON.stringify(o).includes(halfOf(typeOf[label])));shown.push([p,ctx,o]);
  }
  await gm.waitForTimeout(800);await a.screenshot({path:out+'/'+shot+'-spieler-a.png'});await b.screenshot({path:out+'/'+shot+'-spieler-b.png'});await gm.screenshot({path:out+'/'+shot+'-regie.png'});
  await c.getByRole('button',{name:/Abtreten/}).click();
  for(const [p,ctx,o] of shown){
   await p.locator('[data-layer="stage_objects"] img[src*="objectId='+encodeURIComponent(o.id)+'"]').first().waitFor({state:'detached',timeout:20000});
   assert.equal(await objectFor(ctx,label),undefined,label+' gone for player');
   assert.equal((await playerPicture(ctx,o)).status,404,label+' picture no longer served to the player');
  }
 };
 const typeOf={'Wolf 1':'animal_wolf','Hassgeist (Spectre) 1':'spirit_spectre','Türsteher 1':'security_bouncer'};

 step='case 1: play the prepared wolf';
 const prepRow=blk.getByRole('list',{name:'Vorbereitete Figuren dieser Szene'}).getByRole('listitem').filter({hasText:'Wolf'}).first();
 await prepRow.getByRole('button',{name:'Einsetzen'}).click();
 await play('Wolf 1','4-vorbereitet-wolf');
 ok('case 1: the prepared wolf appears on both separate player tables with exactly its full-body picture, and leaves again');

 step='case 2: spontaneous figures from the catalogue';
 for(const [group,prefix,label,shot] of [['Erscheinungen','Hassgeist ','Hassgeist (Spectre) 1','5-spontan-geist'],['Sicherheit','Türsteher ','Türsteher 1','6-spontan-mensch']]){
  const more=blk.locator('details').filter({has:gm.getByText('Weitere Figur einsetzen',{exact:true})});
  if(!(await more.getAttribute('open')!==null))await more.locator('summary').click();
  await pick(more.getByLabel('Gruppe'),group);await pick(more.getByLabel('Figur'),prefix);
  const half=more.getByRole('region',{name:'Vorschau: '+names[typeOf[label]]}).getByRole('img',{name:'Halbkörperbild: '+names[typeOf[label]]});await half.waitFor({timeout:15000});await half.scrollIntoViewIfNeeded();
  assert.ok(await half.evaluate(i=>i.complete&&i.naturalWidth>0));await gm.screenshot({path:out+'/'+shot+'-vorschau.png'});
  await more.getByRole('button',{name:'Einsetzen',exact:true}).click();
  await play(label,shot);
 }
 ok('case 2: spirit and human chosen in the Regie with half-body preview, played without preparation, reload or new assignment; full body at both tables; taken back');
 assert.deepEqual(errors,[]);
 console.log('ALL PASS gegnerbilder');
}catch(e){console.error('FAILED STEP '+step);throw e;}finally{await browser.close();}
