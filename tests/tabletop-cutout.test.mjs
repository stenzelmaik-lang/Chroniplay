/* A figure on the 3D table is cut out of a picture that already exists. All pictures here are painted by the test. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {cutFigure,minCut,shrink} from '../app/spielbereich/modules/spieltisch/tabletop/cutout.mjs';
import {createFigurePictures,usable} from '../app/spielbereich/modules/spieltisch/tabletop/figure-pictures.mjs';
import {contour} from '../app/spielbereich/modules/spieltisch/tabletop/outline.mjs';

/** Repeatable chance: r() from 0 to 1, whole(n) from 1 to n. */
function chance(seed){let a=seed>>>0;const r=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};return {r,whole:n=>Math.floor(r()*n)+1};}

test('the smallest cut really is the smallest, checked against every possible one',()=>{
 const {whole}=chance(11),W=6,off=[1,-1,W,-W,W+1,-W-1,W-1,-W+1];
 for(let round=0;round<120;round++){
  const w=1+whole(3),h=1+whole(2),n=W*(h+2),cap=new Int32Array(n*8),pull=new Int32Array(n),points=[];
  for(let y=1;y<=h;y++)for(let x=1;x<=w;x++)points.push(y*W+x);
  for(const i of points){pull[i]=whole(21)-11;for(let d=0;d<8;d++)if(points.includes(i+off[d])&&whole(4)>1)cap[i*8+d]=whole(12)-1;}
  const cost=inside=>points.reduce((sum,i)=>sum+(inside.has(i)?Math.max(0,-pull[i])+off.reduce((s,o,d)=>s+(inside.has(i+o)?0:cap[i*8+d]),0):Math.max(0,pull[i])),0);
  let best=Infinity;for(let mask=0;mask<1<<points.length;mask++)best=Math.min(best,cost(new Set(points.filter((_,k)=>mask>>k&1))));
  const cut=minCut(n,off,cap.slice(),pull.slice());assert.equal(cost(new Set(points.filter(i=>cut[i]===1))),best,'round '+round);
 }
});

/* A painted person: head, coat, one bent arm with a gap, two legs. */
const W=300,H=400,oval=(x,y,a,b,c,d)=>((x-a)/c)**2+((y-b)/d)**2<=1;
function person(x,y){
 if(oval(x,y,150,62,24,31))return [196,150,122];if(x>138&&x<162&&y>84&&y<106)return [184,138,112];
 if(y>100&&y<250&&Math.abs(x-150)<40+(y-100)*.08)return x>146&&x<154?[176,30,38]:[38,44,62];
 if(oval(x,y,212,160,34,48)&&!oval(x,y,208,160,18,31))return [44,50,70];
 if(y>=250&&y<366&&(Math.abs(x-128)<19||Math.abs(x-172)<19))return [70,62,54];
 if(y>=366&&y<382&&(Math.abs(x-124)<27||Math.abs(x-176)<27))return [24,20,20];return null;
}
function picture(ground,seed=3){
 const random=chance(seed),data=new Uint8ClampedArray(W*H*4),wanted=new Uint8Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,body=person(x,y),color=body||ground(x,y,random),noise=body?(random.r()-.5)*8:0;wanted[i]=body?1:0;for(let c=0;c<3;c++)data[i*4+c]=color[c]+noise;data[i*4+3]=color[3]??255;}
 return {data,wanted};
}
const cut=p=>cutFigure(p.data,W,H,{whole:true}),alpha=(result,x,y)=>result.full[(y*W+x)*4+3];
/** 1 = cut and painted person cover each other completely. */
function match(result,wanted){let both=0,any=0;for(let i=0;i<wanted.length;i++){const a=result.full[i*4+3]>127?1:0;both+=a&wanted[i];any+=a|wanted[i];}return both/any;}
const studio=(x,y,{r})=>{const v=176-Math.hypot(x-150,y-170)*.16+(r()-.5)*5;return [v,v,v+3];},green=(x,y,{whole})=>[28+whole(8),178+whole(10),60+whole(8)];
const street=(x,y,{whole})=>{const f=((x/23|0)*7+(y/31|0)*13)%9;return [30+f*21+whole(30),34+(f*5%9)*19+whole(30),44+(f*2%9)*22+whole(30)];};

for(const [name,ground,least] of [['white paper',()=>[250,250,248],.97],['a grey studio wall',studio,.96],['a green screen',green,.97]])test(name+': the figure stands free, also between arm and coat',()=>{
 const p=picture(ground),result=cut(p);
 assert.ok(match(result,p.wanted)>least,'match '+match(result,p.wanted).toFixed(3));assert.ok(result.score>=.78,'score '+result.score.toFixed(2));assert.equal(result.kind,'calm');assert.equal(result.pose,'full');
 assert.ok(alpha(result,208,160)<40,'the gap in the arm is open');assert.ok(alpha(result,150,170)>240,'the red scarf belongs to the figure');
 assert.ok(result.w<200&&result.h<360,'the empty border is gone');assert.equal(result.d.length,result.w*result.h*4);
});
test('no green seam stays at the edge',()=>{
 const result=cut(picture(green));let seam=0,edge=0;
 for(let i=0;i<W*H;i++){const [r,g,b,a]=result.full.subarray(i*4,i*4+4);if(a<60||a>250)continue;edge++;if(g>r+45&&g>b+45)seam++;}
 assert.ok(edge>200);assert.ok(seam/edge<.04,seam+' of '+edge);
});
test('green enclosed by the figure disappears, olive cloth stays',()=>{
 const w=200,h=260,data=new Uint8ClampedArray(w*h*4),fill=(x0,y0,x1,y1,color)=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)data.set([...color,255],(y*w+x)*4);};
 fill(0,0,w,h,[28,190,70]);fill(60,30,140,h,[52,60,44]);fill(96,150,103,156,[28,190,70]);
 const result=cutFigure(data,w,h,{whole:true}),at=(x,y)=>result.full[(y*w+x)*4+3];
 assert.ok(result.score>usable);assert.equal(at(99,153),0);assert.ok(at(80,153)>240);assert.ok(at(120,200)>240);
});
test('a picture that is already cut out stays as it is, only crumbs vanish',()=>{
 const p=picture(()=>[0,0,0,0]);for(const [x,y] of [[12,14],[13,14],[280,30]])p.data.set([255,255,255,255],(y*W+x)*4);
 const result=cut(p);assert.equal(result.kind,'ready');assert.equal(result.score,1);assert.ok(match(result,p.wanted)>.985);assert.equal(alpha(result,12,14),0);assert.equal(alpha(result,208,160),0);
});
test('a restless backdrop is never cut on its own: the picture is shown as a card instead',()=>{
 for(const seed of [1,2,3]){const {score}=cutFigure(picture(street,seed).data,W,H);assert.ok(score<usable,'score '+score);}
});
test('bust, full body and an empty sheet are told apart',()=>{
 const w=300,h=300,data=new Uint8ClampedArray(w*h*4),{whole}=chance(5);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(oval(x,y,150,110,52,68)?[200,156,128,255]:y>160&&Math.abs(x-150)<30+Math.max(0,y-180)*.95?[40,42,60,255]:[150+whole(6),150+whole(6),154+whole(6),255],(y*w+x)*4);
 const bust=cutFigure(data,w,h);assert.equal(bust.pose,'portrait');assert.ok(bust.score>usable);assert.ok(bust.w>260&&bust.h>230,bust.w+'×'+bust.h);
 const empty=cutFigure(new Uint8ClampedArray(w*h*4).map((_,i)=>i%4===3?255:140),w,h);assert.ok(empty.score<.3);
});
test('cutting never changes the picture it was given',()=>{
 for(const ground of [studio,()=>[0,0,0,0]]){const p=picture(ground),before=p.data.slice();cut(p);assert.deepEqual(p.data,before);}
});
test('shrinking keeps transparent colours out of the picture',()=>{
 const data=new Uint8ClampedArray([200,100,50,255,0,255,0,0,200,100,50,255,0,255,0,0]);
 assert.deepEqual([...shrink(data,2,2,1,1)].map(Math.round),[200,100,50,128]);
});
test('the cardboard follows the figure and nothing else',()=>{
 const size=60,field=new Float32Array(size*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(oval(x,y,30,30,18,24)||oval(x,y,5,5,2,2))field[y*size+x]=1;
 const line=contour(field,size,size),xs=line.map(p=>p[0]),ys=line.map(p=>p[1]);
 assert.ok(line.length>10&&line.length<140,line.length+' points');assert.ok(Math.min(...xs)>9,'the crumb in the corner is left out');
 for(const [value,wanted] of [[Math.min(...xs),12],[Math.max(...xs),48],[Math.min(...ys),6],[Math.max(...ys),54]])assert.ok(Math.abs(value-wanted)<2,value+' instead of '+wanted);
});

/* Which pictures of a gallery are fetched at all. `gallery` names what each picture shows; 'none' cannot be loaded. */
async function visit(gallery,memory=new Map(),helper){
 const before=globalThis.fetch,asked=[],seen=[],here=[],sources=Object.keys(gallery);let go=()=>{};
 globalThis.fetch=async src=>{asked.push(src);return {ok:gallery[src]!=='none',status:404,headers:new Headers(),blob:async()=>({src})};};
 const pictures=createFigurePictures(()=>go(),{memory,onFile:src=>seen.push(src),helper,cut:async({src})=>here.push(src)&&gallery[src]==='card'?{score:.2,pose:'half'}:{blob:new Blob([src]),score:.9,pose:gallery[src]}});
 try{for(let round=0;round<30;round++){const next=new Promise(resolve=>{go=resolve;}),best=pictures.best(sources);if(!best.busy)return {asked,seen,here,memory,best,cut:!!best.cut};await next;}throw Error('never finished');}
 finally{pictures.dispose();globalThis.fetch=before;}
}
test('a figure loads one picture after the other and stops at the first whole person',async()=>{
 const gallery={'/1':'portrait','/2':'full','/3':'half','/4':'full','/5':'card'},first=await visit(gallery);
 assert.deepEqual(first.asked,['/1','/2']);assert.deepEqual(first.seen,['/1','/2']);assert.ok(first.cut);
 const again=await visit(gallery,first.memory);assert.deepEqual(again.asked,['/2'],'the next visit fetches only the picture that stands on the table');assert.ok(again.cut);
});
test('without a whole person the best remaining picture is used',async()=>{
 const gallery={'/1':'none','/2':'card','/3':'portrait','/4':'half'},first=await visit(gallery);
 assert.deepEqual(first.asked,['/1','/2','/3','/4']);assert.ok(first.cut);assert.deepEqual([...first.memory],[['/2','card'],['/3','portrait'],['/4','half']]);
 assert.deepEqual((await visit(gallery,first.memory)).asked,['/1','/4'],'a picture that could not be loaded is tried again, the others are known');
 const card=await visit({'/1':'none','/2':'card'});assert.deepEqual(card.best,{cut:'',framed:'/2'});
 assert.deepEqual((await visit({'/1':'none'})).best,{cut:'',framed:''},'nobody without a picture stays empty-handed: the table then shows a silhouette');
});
test('a wrong note about a picture corrects itself',async()=>{
 const {asked,cut,memory}=await visit({'/1':'portrait','/2':'full'},new Map([['/1','full']]));
 assert.deepEqual(asked,['/1','/2']);assert.ok(cut);assert.equal(memory.get('/1'),'portrait');
});
/* The background worker as the table sees it: `answer` decides what comes back for a picture. */
const helperWith=(answer,log=[])=>()=>{const worker={postMessage:job=>{log.push(job.file.src);queueMicrotask(()=>answer(worker,job));},terminate:()=>log.push('gone')};return worker;};
test('the background worker cuts, the window of the table does not',async()=>{
 const log=[],{asked,here,cut}=await visit({'/1':'portrait','/2':'full'},new Map(),helperWith((worker,{id,file})=>worker.onmessage({data:{id,blob:new Blob(['x']),score:.9,pose:file.src==='/2'?'full':'portrait'}}),log));
 assert.deepEqual(asked,['/1','/2']);assert.deepEqual(here,[]);assert.ok(cut);assert.deepEqual(log,['/1','/2','gone'],'it leaves with the table');
});
test('where the worker cannot start or dies, this window cuts',async()=>{
 const refused=await visit({'/1':'full'},new Map(),()=>{throw Error('SecurityError');});assert.deepEqual(refused.here,['/1']);assert.ok(refused.cut);
 const died=await visit({'/1':'portrait','/2':'full'},new Map(),helperWith(worker=>worker.onerror({preventDefault(){}})));assert.deepEqual(died.here,['/1','/2']);assert.ok(died.cut);
});
test('a picture the worker cannot read fails alone',async()=>{
 const {asked,here,cut}=await visit({'/1':'portrait','/2':'full'},new Map(),helperWith((worker,{id,file})=>worker.onmessage({data:file.src==='/1'?{id,error:'broken'}:{id,blob:new Blob(['x']),score:.9,pose:'full'}})));
 assert.deepEqual(asked,['/1','/2']);assert.deepEqual(here,[]);assert.ok(cut);
});
test('the worker gets its address from the bundler',()=>{
 // `new URL('./worker.mjs',import.meta.url)` becomes a file:// address in the built site; the browser refuses it and the page itself has to compute.
 const folder=new URL('../app/spielbereich/modules/spieltisch/tabletop/',import.meta.url),sources=readdirSync(folder).filter(name=>/\.(mjs|tsx?)$/.test(name)).map(name=>readFileSync(new URL(name,folder),'utf8'));
 assert.ok(sources.some(text=>text.includes("from './cutout-worker.mjs?worker&url'")));for(const text of sources)assert.doesNotMatch(text,/new Worker\(new URL\(/);
});
