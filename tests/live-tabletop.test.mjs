import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyTabletop,readTabletop,changeTabletop,tabletopView,tabletopCommandSchema,seatSpot,fitTray,trayLook,trayCloths,trayMetals,defaultTrayLook,defaultTraySpot,tabletopEntriesMax} from '../domain/live-tabletop.ts';
const place=(characterId,u,v)=>tabletopCommandSchema.parse({action:'placeFigure',characterId,u,v}),tray=change=>tabletopCommandSchema.parse({action:'setTray',...change});
const refused=(fn,status)=>assert.throws(fn,e=>e.status===status);

test('an evening without stored places shows every figure in the front row, for everyone at the same place',()=>{
 for(const count of [1,2,3,5,8,14]){
  const spots=Array.from({length:count},(_,i)=>seatSpot(i,count));
  assert.ok(spots.every(p=>p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1),count+' figures stay on the table');
  assert.equal(new Set(spots.map(p=>p.u)).size,count,count+' figures never share a place');
 }
 const seats=['c1','c2','c3'],all=tabletopView(emptyTabletop(),'sl',seats,seats,[]),own=tabletopView(emptyTabletop(),'b',['c2'],seats,[]);
 assert.deepEqual(own.figures,{c2:all.figures.c2},'a player who only sees the own figure sees it where the GM sees it');
 assert.equal(all.figures.c2.moved,false);assert.deepEqual(all.tray,defaultTraySpot);assert.equal(all.readable,true);
});

test('commands are strict: no extra fields, no places outside the table, no empty change, no unknown colour',()=>{
 const bad=[{action:'placeFigure',characterId:'c',u:1.01,v:.5},{action:'placeFigure',characterId:'c',u:-.01,v:.5},{action:'placeFigure',characterId:'c',u:NaN,v:.5},{action:'placeFigure',characterId:'c',u:'0.5',v:.5},
  {action:'placeFigure',characterId:'',u:.5,v:.5},{action:'placeFigure',characterId:'x'.repeat(161),u:.5,v:.5},{action:'placeFigure',characterId:'c',u:.5,v:.5,ownerId:'someone-else'},{action:'placeFigure',characterId:'c',u:.5},
  {action:'setTray'},{action:'setTray',cloth:'gold'},{action:'setTray',cloth:'#FFF'},{action:'setTray',cloth:'#zzzzzz'},{action:'setTray',cloth:'red;background:url(x)'},{action:'setTray',metal:'gold'},{action:'setTray',spot:{x:1}},{action:'setTray',spot:{x:1,z:1,y:1}},{action:'setTray',spot:{x:21,z:0}},{action:'setTray',cloth:'wald',memberId:'other'},
  {action:'clear'},{action:'delete',key:'x'},{}];
 for(const c of bad)assert.equal(tabletopCommandSchema.safeParse(c).success,false,JSON.stringify(c));
 for(const cloth of [...trayCloths,'#12ab9f'])assert.equal(tabletopCommandSchema.safeParse({action:'setTray',cloth}).success,true);
 for(const metal of trayMetals)assert.equal(tabletopCommandSchema.safeParse({action:'setTray',metal}).success,true);
});

test('one change touches exactly one entry, counts the version and leaves the previous state untouched',()=>{
 const start=emptyTabletop(),frozen=JSON.stringify(start);
 let s=changeTabletop(start,'a',place('c1',.123456,.5));s=changeTabletop(s,'b',place('c2',.9,.9));s=changeTabletop(s,'a',tray({cloth:'wald'}));s=changeTabletop(s,'a',tray({metal:'stahl'}));s=changeTabletop(s,'a',tray({spot:{x:-7,z:1}}));
 assert.equal(JSON.stringify(start),frozen);assert.equal(s.version,5);
 assert.deepEqual(s.figures,{c1:{u:.1235,v:.5},c2:{u:.9,v:.9}});assert.deepEqual(s.trays,{a:{cloth:'wald',metal:'stahl',x:-7,z:1}});
 const moved=changeTabletop(s,'gm',place('c1',0,0));assert.deepEqual(moved.figures.c2,s.figures.c2);assert.deepEqual(moved.trays,s.trays);
 assert.deepEqual(readTabletop(JSON.stringify(s)),s,'what is written can be read again');
});

test('fields of a newer version survive every change on all levels',()=>{
 const stored={format:1,version:4,figures:{c1:{u:.2,v:.3,lying:true},c9:{u:.4,v:.4,note:'keep'}},trays:{a:{cloth:'nacht',x:6,z:0,dice:'marble'}},map:{walls:[1,2]},later:'x'};
 let s=readTabletop(JSON.stringify(stored));assert.ok(s);
 s=changeTabletop(changeTabletop(s,'a',place('c1',.5,.5)),'a',tray({metal:'nickel'}));
 const back=JSON.parse(JSON.stringify(s));
 assert.deepEqual(back.map,stored.map);assert.equal(back.later,'x');assert.deepEqual(back.figures.c1,{u:.5,v:.5,lying:true});assert.deepEqual(back.figures.c9,stored.figures.c9);assert.deepEqual(back.trays.a,{cloth:'nacht',x:6,z:0,dice:'marble',metal:'nickel'});
});

test('something unreadable is never taken for an empty table',()=>{
 assert.deepEqual(readTabletop(null),emptyTabletop());
 for(const raw of ['','{','null','[]','"x"','{}','{"format":2,"version":0,"figures":{},"trays":{}}','{"format":1,"version":0,"figures":[],"trays":{}}','{"format":1,"version":-1,"figures":{},"trays":{}}','{"format":1,"version":0,"figures":{"c":{"u":"a","v":0}},"trays":{}}','{"format":1,"version":0,"figures":{}}'])assert.equal(readTabletop(raw),null,raw);
 const view=tabletopView(null,'a',['c1'],['c1'],['a']);
 assert.equal(view.readable,false);assert.deepEqual(view.figures.c1,{...seatSpot(0,1),moved:false,seat:0},'the table itself stays usable');
});

test('each person receives only the figures of their round, only looks of other trays and only the own tray place',()=>{
 let s=emptyTabletop();
 for(const [m,c,u] of [['a','mine',.1],['b','other',.2],['c','HIDDEN',.3]])s=changeTabletop(s,m,place(c,u,.5));
 s=changeTabletop(s,'b',tray({cloth:'burgund',spot:{x:-8,z:2}}));s=changeTabletop(s,'gone',tray({cloth:'petrol'}));s=changeTabletop(s,'c',tray({spot:{x:8,z:1}}));
 const view=tabletopView(s,'a',['mine','other'],['HIDDEN','mine','other'],['a','b','c']);
 assert.deepEqual(Object.keys(view.figures),['mine','other']);assert.ok(!JSON.stringify(view).includes('HIDDEN'));
 assert.deepEqual(view.trays,{b:{cloth:'burgund',metal:'kupfer'}},'no places of other trays, nobody who is not at the table');
 assert.ok(!JSON.stringify(view).includes('-8'));assert.deepEqual(view.tray,defaultTraySpot);assert.equal(view.ownTray,false);
 const own=tabletopView(s,'b',['other'],['other'],['b']);assert.deepEqual(own.tray,{x:-8,z:2});assert.equal(own.ownTray,true);
});

test('stored values outside the table or unknown colours are shown safely and kept as they are',()=>{
 const raw=JSON.stringify({format:1,version:1,figures:{c1:{u:7,v:-3}},trays:{a:{cloth:'regenbogen',metal:'gold',x:0,z:99}}}),s=readTabletop(raw),view=tabletopView(s,'a',['c1'],['c1'],['a']);
 assert.deepEqual(view.figures.c1,{u:1,v:0,moved:true,seat:0});assert.deepEqual(view.trays.a,defaultTrayLook);assert.deepEqual(view.tray,{x:5.2,z:2.3});
 assert.equal(JSON.stringify(s),raw,'reading changes nothing');
 for(const x of [-20,-6,-.01,0,.01,6,20])assert.ok(Math.abs(fitTray({x,z:0}).x)>=5.2&&Math.abs(fitTray({x,z:0}).x)<=8.6,'the tray never lies on the figures: '+x);
 assert.deepEqual(trayLook(undefined),defaultTrayLook);assert.deepEqual(trayLook({cloth:'#12ab9f'}),{cloth:'#12ab9f',metal:'kupfer'});
});

test('the table is limited, and names of object internals are ordinary names',()=>{
 let s=emptyTabletop();for(let i=0;i<tabletopEntriesMax;i++)s=changeTabletop(s,'gm',place('c'+i,.5,.5));
 refused(()=>changeTabletop(s,'gm',place('one-more',.5,.5)),409);
 assert.equal(changeTabletop(s,'gm',place('c0',.1,.1)).figures.c0.u,.1,'known figures still move');
 for(const name of ['constructor','toString','hasOwnProperty']){
  assert.deepEqual(tabletopView(emptyTabletop(),name,[name],[name],[name]).figures[name],{...seatSpot(0,1),moved:false,seat:0});
  const t=changeTabletop(emptyTabletop(),name,tray({cloth:'wald'}));assert.deepEqual(t.trays[name],{cloth:'wald'});
 }
});
