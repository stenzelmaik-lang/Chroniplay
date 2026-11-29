// Routes map their service errors through one helper in server/access.ts (slim-bugfix 29.11.2026).
// Guards against the inline copies coming back and against raw errors reaching players.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';

const routes=[];
(function walk(dir){for(const name of readdirSync(dir)){const path=join(dir,name);if(statSync(path).isDirectory())walk(path);else if(name==='route.ts')routes.push(path);}})('app/api');
const access=readFileSync('server/access.ts','utf8');

test('no route keeps its own copy of the service-error mapping',()=>{
  const inline=/instanceof\s+\w+Error\s*\)?\s*\??\s*(throw\s+)?new\s+HttpError\(\s*\w+\.status/;
  const offenders=routes.filter(path=>inline.test(readFileSync(path,'utf8')));
  assert.deepEqual(offenders,[],'use failureWith(...) or httpFrom(...) from server/access.ts');
});

test('the shared helper forwards only status and message, unknown errors keep the generic answer',()=>{
  assert.match(access,/export function httpFrom\(e: unknown, \.\.\.known: StatusErrorClass\[\]\): unknown \{\s*return known\.some\(k => e instanceof k\) \? new HttpError\(\(e as Error & \{ status: number \}\)\.status, \(e as Error\)\.message\) : e;/);
  assert.match(access,/export function failureWith\(\.\.\.known: StatusErrorClass\[\]\) \{\s*return \(e: unknown, req\?: Request\) => failure\(httpFrom\(e, \.\.\.known\), req\);/);
  const failure=access.slice(access.indexOf('export async function failure'),access.indexOf('/** A service error class'));
  assert.match(failure,/if \(e instanceof HttpError\) return json\(\{ error: e\.message \}, e\.status\);/);
  assert.doesNotMatch(failure,/\.stack|String\(e\)/,'no stack traces or raw error text in answers');
});

test('routes that used the old copies now use the helper',()=>{
  for(const [path,helper] of [['app/api/content-blocks/route.ts','failureWith(ContentBlockError)'],['app/api/entities/npc/route.ts','failureWith(NPCAuthoringError)'],['app/api/relationships/route.ts','failureWith(RelationshipError)'],['app/api/codex/route.ts','failureWith(CodexError)'],['app/api/mvp/route.ts','httpFrom(error,MvpVoteError)'],['app/api/character-engine/route.ts','httpFrom(error, XpRewardServiceError)']])
    assert.ok(readFileSync(path,'utf8').includes(helper),path);
});
