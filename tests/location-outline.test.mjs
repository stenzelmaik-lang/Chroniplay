import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {allowedParentLevel,buildLocationOutline,positionChanges,reorderedIds,stepTarget,subtreeIds} from '../domain/location-outline.ts';

const n=(id,level,parentId,position,title=id,lifecycle='active')=>({id,level,parentId,position,title,lifecycle});
const nodes=[
  n('root','location',null,0,'Nachtarchiv'),
  n('b','area','root',1,'Galerie'),n('a','area','root',0,'Eingangshalle'),
  n('a2','room','a',1,'Garderobe'),n('a1','room','a',0,'Wartebereich'),
  n('gone','area','root',2,'Keller','deleted'),n('gone-room','room','gone',0,'Kohlenraum','deleted'),
  n('i-root','information','root',0,'Gerücht über den Keller'),n('i-a1','information','a1',0,'Kratzspuren'),
];

test('Outline is flat, numbered and ordered by position',()=>{
  const outline=buildLocationOutline(nodes);
  assert.equal(outline.root.id,'root');
  assert.deepEqual(outline.sections.map(row=>[row.number,row.node.title]),[['1','Eingangshalle'],['1.1','Wartebereich'],['1.2','Garderobe'],['2','Galerie']]);
  assert.deepEqual(outline.sections.find(row=>row.node.id==='a2').siblings,['a1','a2']);
  assert.equal(outline.sections.find(row=>row.node.id==='a1').parentTitle,'Eingangshalle');
});

test('Deleted entries and their rooms stay out of the outline; Erkenntnisse name their owner',()=>{
  const outline=buildLocationOutline(nodes);
  assert.ok(!outline.sections.some(row=>row.node.id.startsWith('gone')));
  assert.deepEqual(outline.insights.map(row=>[row.node.title,row.parentTitle]),[['Gerücht über den Keller','Nachtarchiv'],['Kratzspuren','Wartebereich']]);
  assert.deepEqual(outline.detached,[]);
});

test('Entries with a missing parent are never hidden',()=>{
  const outline=buildLocationOutline([...nodes,n('orphan','room','missing',0,'Verwaist')]);
  assert.deepEqual(outline.detached.map(node=>node.id),['orphan']);
});

test('Reordering moves exactly one entry and keeps every id',()=>{
  assert.deepEqual(reorderedIds(['a','b','c'],'c','a'),['c','a','b']);
  assert.deepEqual(reorderedIds(['a','b','c'],'a',null),['b','c','a']);
  assert.deepEqual(reorderedIds(['a','b','c'],'b','b'),['a','b','c']);
  assert.deepEqual(reorderedIds(['a','b','c'],'x','a'),['a','b','c']);
  assert.deepEqual(reorderedIds(['a','b','c'],'a','x'),['a','b','c']);
  const frozen=Object.freeze(['a','b','c']);reorderedIds(frozen,'c','a');assert.deepEqual(frozen,['a','b','c']);
});

test('One-step moves name the right target and stop at the edges',()=>{
  assert.deepEqual(stepTarget(['a','b','c'],'b',-1),{beforeId:'a'});
  assert.deepEqual(stepTarget(['a','b','c'],'b',1),{beforeId:null});
  assert.deepEqual(stepTarget(['a','b','c','d'],'a',1),{beforeId:'c'});
  assert.equal(stepTarget(['a','b'],'a',-1),null);
  assert.equal(stepTarget(['a','b'],'b',1),null);
  for(const id of ['a','b','c','d'])for(const step of [-1,1]){const t=stepTarget(['a','b','c','d'],id,step);if(!t)continue;const next=reorderedIds(['a','b','c','d'],id,t.beforeId);assert.equal(next.indexOf(id),['a','b','c','d'].indexOf(id)+step);}
});

test('Only changed positions are written, densely from zero',()=>{
  assert.deepEqual(positionChanges([{id:'a',position:0},{id:'b',position:1},{id:'c',position:2}],['c','a','b']),[{id:'c',position:0},{id:'a',position:1},{id:'b',position:2}]);
  assert.deepEqual(positionChanges([{id:'a',position:0},{id:'b',position:5}],['a','b']),[{id:'b',position:1}]);
  assert.deepEqual(positionChanges([{id:'a',position:0},{id:'b',position:1}],['a','b']),[]);
});

test('Drop targets follow the existing hierarchy rules',()=>{
  assert.deepEqual(allowedParentLevel('area'),['location']);
  assert.deepEqual(allowedParentLevel('room'),['area']);
  assert.deepEqual(allowedParentLevel('information'),['location','area','room']);
  assert.deepEqual(allowedParentLevel('location'),[]);
  assert.deepEqual(subtreeIds(nodes,'a').sort(),['a','a1','a2','i-a1']);
});

test('Werkstatt offers delete with undo, reorder and move without nested menus',()=>{
  const ui=readFileSync(new URL('../app/spielbereich/modules/location-outline.tsx',import.meta.url),'utf8');
  const cms=readFileSync(new URL('../app/spielbereich/modules/location-cms.tsx',import.meta.url),'utf8');
  const route=readFileSync(new URL('../app/api/cms/location-structure/route.ts',import.meta.url),'utf8');
  const server=readFileSync(new URL('../server/location-structure.ts',import.meta.url),'utf8');
  assert.ok(ui.includes('label: "Rückgängig"')&&ui.includes('action: "restore"'),'deletion offers an undo that restores');
  assert.ok(ui.includes('action: "remove"')&&!ui.includes('DELETE'),'deletion uses the recoverable Papierkorb, never a hard delete');
  assert.ok(ui.includes('action: "reorder"')&&ui.includes('draggable='),'reordering by buttons and drag and drop');
  assert.ok(ui.includes('Alt+ArrowUp')&&ui.includes('F2'),'keyboard shortcuts are announced');
  assert.ok(!ui.includes('<details'),'the outline has no collapsible nesting');
  assert.ok(cms.includes('<LocationOutline'));
  assert.ok(route.includes("action:z.literal('reorder')")&&route.includes('.strict()'));
  assert.ok(server.includes('requireCmsPublisher(a);const node=await getLocationNode(db,a,input.entityId,true)'),'reorder needs a publisher and an active entry');
  assert.ok(server.includes("'location.structure.changed'")&&server.includes('n.revision<>json_extract'),'reorder is audited and guarded by sibling revisions');
});
