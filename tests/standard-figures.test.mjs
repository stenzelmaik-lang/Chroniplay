import test from 'node:test';
import assert from 'node:assert/strict';
import {ATTRIBUTES,CATEGORIES,FIGURE_TYPES,HEALTH_LEVELS,TIERS,effectivePool,healthOf,nextLabel,resolveFigure,woundPenalty} from '../domain/standard-figures.ts';
import {emptyScene,sceneDocumentSchema} from '../domain/story-scene.ts';

test('library has 65 types in 10 groups, every group spans several dangers, and all 325 variants resolve', () => {
  assert.equal(FIGURE_TYPES.length, 65);
  assert.equal(new Set(FIGURE_TYPES.map(t => t.id)).size, 65);
  assert.equal(CATEGORIES.length, 10);
  for (const c of CATEGORIES) assert.ok(FIGURE_TYPES.filter(t => t.category === c.id).length >= 4, c.id);
  assert.equal(TIERS.length, 5);
  let variants = 0;
  for (const t of FIGURE_TYPES) for (const tier of TIERS) {
    const v = resolveFigure(t.id, tier.id);
    assert.ok(v, `${t.id}/${tier.id}`);
    variants++;
    for (const k of ATTRIBUTES) assert.ok(v.attributes[k] >= 0 && v.attributes[k] <= 5, `${t.id}/${tier.id} ${k}`);
    for (const [k, n] of Object.entries(v.skills)) assert.ok(n >= 0 && n <= 5, `${t.id}/${tier.id} ${k}`);
    for (const [k, n] of Object.entries(v.disciplines)) assert.ok(n >= 1 && n <= 6, `${t.id} ${k}`);
    assert.ok(v.willpower >= 1 && v.willpower <= 10);
    const minActions = t.species === 'schwarm' ? 1 : 3;
    assert.ok(v.actions.length >= minActions && v.actions.every(a => a.pool >= 1 && a.pool <= 10), `${t.id}/${tier.id} pools`);
    assert.ok(v.actions.every(a => !a.damage || a.damage.dice >= 1), `${t.id}/${tier.id} damage`);
    assert.equal(v.status, 'v20');
    assert.ok(t.basis.length > 10 && ['v20', 'v20-ableitung', 'v20-massstab'].includes(t.check), `${t.id} names its basis`);
    assert.ok(t.threat >= 1 && t.threat <= 5);
  }
  assert.equal(variants, 325);
  // the whole range from harmless to extreme is covered, also among supernatural opponents
  assert.deepEqual([...new Set(FIGURE_TYPES.map(t => t.threat))].sort(), [1, 2, 3, 4, 5]);
  for (const c of ['vampire', 'spirit', 'hunter']) assert.ok(new Set(FIGURE_TYPES.filter(t => t.category === c).map(t => t.threat)).size >= 3, c);
});

test('existing ids stay resolvable so prepared scenes and saved templates keep working', () => {
  for (const id of ['security_bouncer', 'security_guard_basic', 'security_guard_senior', 'security_bodyguard', 'security_patrol_officer', 'security_armed_guard', 'civilian_passerby', 'civilian_bar_patron', 'civilian_intoxicated_guest', 'civilian_shopkeeper', 'civilian_taxi_driver', 'civilian_employee', 'criminal_street_thug', 'criminal_enforcer', 'criminal_burglar', 'criminal_petty', 'criminal_armed_gangster', 'criminal_contract_fighter', 'animal_dog_pet', 'animal_dog_guard', 'animal_wolf', 'animal_rat', 'animal_raven', 'animal_large_predator', 'supernatural_ghoul_basic', 'supernatural_ghoul_armed', 'supernatural_ghoul_veteran', 'supernatural_vampire_young', 'supernatural_vampire_opponent', 'supernatural_controlled_animal'])
    assert.ok(resolveFigure(id, 'standard'), id);
});

test('figures inside a group are sorted from harmless to extreme', () => {
  for (const c of CATEGORIES) {
    const threats = FIGURE_TYPES.filter(t => t.category === c.id).map(t => t.threat);
    assert.deepEqual(threats, [...threats].sort((a, b) => a - b), c.id);
  }
});

test('V20 checks: bestiary values, generation blood pools, ghoul blood, weapon damage', () => {
  const at = (id, tier = 'standard') => resolveFigure(id, tier);
  // V20 p. 391 wolf: Str 3 Dex 3 Sta 3, Brawl 3, Willpower 3, health OK -1 -1 -3 -5 Incapacitated, bite 4 dice
  const wolf = at('animal_wolf');
  assert.deepEqual([wolf.attributes.Körperkraft, wolf.attributes.Geschick, wolf.attributes.Widerstandsfähigkeit, wolf.skills.Handgemenge, wolf.willpower], [3, 3, 3, 3, 3]);
  assert.deepEqual(wolf.health.map(h => h.penalty), [0, 1, 1, 3, 5, null]);
  assert.equal(wolf.actions.find(a => a.label === 'Beißen').damage.dice, 4);
  // V20 p. 388 bear: ten health levels, claw for seven dice
  const bear = at('animal_bear');
  assert.equal(bear.health.length, 10);
  assert.equal(bear.actions.find(a => a.label === 'Prankenhieb').damage.dice, 7);
  // V20 p. 391 swarm: wolves 6 damage, 15 levels, initiative 4; swarms do not soak
  const pack = at('swarm_wolves');
  assert.equal(pack.actions[0].pool, 6); assert.equal(pack.health.length, 15); assert.equal(pack.initiative, 4); assert.equal(pack.soak, null);
  // V20 p. 270 generation chart
  assert.equal(at('supernatural_vampire_young').bloodMax, 10);
  assert.equal(at('vampire_templar').bloodMax, 14);
  assert.equal(at('vampire_elder').bloodMax, 20);
  // V20 pp. 498-500: ghouls have Potence 1 and a blood pool of 2 (more only with age)
  for (const id of ['supernatural_ghoul_basic', 'supernatural_ghoul_armed', 'ghoul_dog']) {
    assert.equal(at(id).bloodMax, 2, id); assert.ok(at(id).disciplines.Potenz >= 1, id);
  }
  // V20 p. 280: heavy pistol 5 lethal; vampire bite Str+1 aggravated
  assert.deepEqual(at('hunter_agent').actions.find(a => a.ability === 'Schusswaffen').damage, { dice: 5, kind: 'lethal', strength: false, bonus: 5 });
  const bite = at('supernatural_vampire_opponent').actions.find(a => a.label.startsWith('Biss'));
  assert.equal(bite.damage.kind, 'aggravated'); assert.equal(bite.damage.dice, 4);
});

test('soak follows the creature: mortals only bashing, vampires lethal too, Fortitude against aggravated, ghosts not at all', () => {
  assert.deepEqual(resolveFigure('civilian_passerby', 'standard').soak, { bashing: 2, lethal: 0, aggravated: 0 });
  assert.deepEqual(resolveFigure('supernatural_vampire_opponent', 'standard').soak, { bashing: 5, lethal: 5, aggravated: 1 });
  assert.deepEqual(resolveFigure('other_young_werewolf', 'standard').soak, { bashing: 3, lethal: 3, aggravated: 3 });
  assert.equal(resolveFigure('spirit_spectre', 'standard').soak, null);
  // armor adds to soak and costs Dexterity dice (V20 p. 280)
  const sek = resolveFigure('hunter_tactical', 'standard');
  assert.deepEqual(sek.soak, { bashing: 7, lethal: 4, aggravated: 0 });
  assert.equal(sek.actions.find(a => a.ability === 'Schusswaffen').pool, 3 + 3 - 2);
});

test('tiers are ordered: a higher tier never lowers a trait of the same figure', () => {
  for (const t of FIGURE_TYPES) {
    let previous = resolveFigure(t.id, 'easy');
    for (const tier of TIERS.slice(1)) {
      const next = resolveFigure(t.id, tier.id);
      for (const k of ATTRIBUTES) assert.ok(next.attributes[k] >= previous.attributes[k], `${t.id} ${tier.id} ${k}`);
      for (const [k, n] of Object.entries(previous.skills)) assert.ok((next.skills[k] ?? 0) >= n, `${t.id} ${tier.id} ${k}`);
      previous = next;
    }
  }
});

test('small animals do not become super monsters: high tiers are encounters with unchanged single-figure values', () => {
  for (const id of ['animal_rat', 'animal_raven', 'animal_bat', 'swarm_rats']) {
    const normal = resolveFigure(id, 'standard'), extreme = resolveFigure(id, 'extreme');
    assert.deepEqual(extreme.attributes, normal.attributes);
    assert.deepEqual(extreme.skills, normal.skills);
    assert.equal(extreme.encounter, true);
    assert.match(extreme.encounterHint, /Begegnungsstufe, nicht Einzelstärke/);
    assert.equal(normal.encounter, false);
  }
  assert.equal(resolveFigure('security_bouncer', 'extreme').encounter, false);
});

test('only fitting species carry blood; animals and civilians do not', () => {
  assert.equal(resolveFigure('civilian_passerby', 'standard').bloodMax, null);
  assert.equal(resolveFigure('animal_wolf', 'standard').bloodMax, null);
  assert.ok(resolveFigure('supernatural_vampire_young', 'standard').bloodMax > 0);
  assert.ok(resolveFigure('supernatural_ghoul_basic', 'standard').bloodMax > 0);
});

test('unknown type or tier does not resolve', () => {
  assert.equal(resolveFigure('nope', 'standard'), null);
  assert.equal(resolveFigure('security_bouncer', 'godlike'), null);
});

test('own health tracks: small animals drop out sooner, swarms have no wound penalties', () => {
  const rat = resolveFigure('animal_rat', 'standard');
  assert.deepEqual([0, 1, 2, 3, 4].map(h => woundPenalty(h, rat.health)), [0, 0, 1, 5, null]);
  const swarm = resolveFigure('swarm_rats', 'standard');
  assert.deepEqual([0, 3, 6, 7].map(h => woundPenalty(h, swarm.health)), [0, 0, 0, null]);
  assert.equal(effectivePool(3, 6, swarm.health), 3);
  // snapshots from before v20-1 carry no track and use the human one
  assert.equal(healthOf({}).length, 7);
});

test('wound penalties follow the V20 health track and stop rolls when incapacitated', () => {
  assert.equal(HEALTH_LEVELS.length, 7);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(woundPenalty), [0, 0, 1, 1, 2, 2, 5, null]);
  assert.equal(effectivePool(5, 0), 5);
  assert.equal(effectivePool(5, 2), 4);
  assert.equal(effectivePool(5, 4), 3);
  assert.equal(effectivePool(5, 6), 0);
  assert.equal(effectivePool(5, 7), 0);
});

test('several figures of one type get distinct numbered labels', () => {
  const list = [];
  for (let i = 0; i < 3; i++) list.push({ label: nextLabel('Türsteher', list) });
  assert.deepEqual(list.map(x => x.label), ['Türsteher 1', 'Türsteher 2', 'Türsteher 3']);
});

test('scenes without prepared figures stay valid and carry the new field', () => {
  const old = { ...emptyScene() }; delete old.standardFigures;
  assert.deepEqual(sceneDocumentSchema.parse(old).standardFigures, []);
  const id = '0a3f0d6e-5b0a-4b6e-9d0a-6a5b6a9e8c11';
  assert.equal(sceneDocumentSchema.parse({ ...emptyScene(), standardFigures: [{ id, typeId: 'security_bouncer', tierId: 'hard', count: 2 }] }).standardFigures.length, 1);
  assert.throws(() => sceneDocumentSchema.parse({ ...emptyScene(), standardFigures: [{ id, typeId: 'security_bouncer', tierId: 'godlike', count: 2 }] }));
  assert.throws(() => sceneDocumentSchema.parse({ ...emptyScene(), standardFigures: [{ id, typeId: 'security_bouncer', tierId: 'hard', count: 11 }] }));
});


test('saved figure values drive pools and remain compatible with prepared scenes', async () => {
  const {figureTemplateSchema,resolveFigureTemplate}=await import('../domain/figure-templates.ts');
  const base=resolveFigure('security_bouncer','standard');
  const input={id:'90000000-0000-4000-8000-000000000001',name:'Eigener Wachmann',typeId:base.typeId,tierId:base.tierId,attributes:{...base.attributes,Geschick:4},skills:{...base.skills,Handgemenge:5},willpower:8,bloodMax:null};
  assert.equal(figureTemplateSchema.safeParse(input).success,true);
  const stats=resolveFigureTemplate({...input,version:2,updatedAt:'2026-11-04T00:00:00Z'});
  assert.equal(stats.actions.find(action=>action.label==='Zuschlagen').pool,9);
  assert.equal(stats.willpower,8);
  assert.equal(stats.soak.bashing,base.attributes.Widerstandsfähigkeit,'soak follows the saved values');
  assert.notEqual(resolveFigure(base.typeId,base.tierId).actions.find(action=>action.label==='Zuschlagen').pool,9);
  assert.equal(figureTemplateSchema.safeParse({...input,attributes:{...input.attributes,Geschick:11}}).success,false);
  assert.equal(figureTemplateSchema.safeParse({...input,typeId:'missing'}).success,false);
  const prepared={id:'90000000-0000-4000-8000-000000000002',typeId:base.typeId,tierId:base.tierId,count:2,templateId:input.id};
  assert.equal(sceneDocumentSchema.parse({...emptyScene(),standardFigures:[prepared]}).standardFigures[0].templateId,input.id);
});
