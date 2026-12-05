import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {forgotConfirmInput,forgotInput,mailFeatures,registerInput,verifyInput} from '../domain/registration.ts';

// Plattform-Öffnung Phase 2 (05.12.2026): self-registration and password reset by e-mail.
const token='A'.repeat(43);
const reg={email:'neu@example.invalid',displayName:'Neu',password:'ein langer Satz 123',confirmation:'ein langer Satz 123',contribution:'Zehn Jahre Spielleitung und Weltenbau',motivation:'Ideen für die Regie und Tests am Spieltisch',discordName:'weltenbauer_42',unpaid:true,joinDiscord:true,acceptPrivacy:true};
test('Registration input: privacy consent, matching passwords, nothing extra',()=>{
  assert.equal(registerInput.safeParse(reg).success,true);
  assert.equal(registerInput.safeParse({...reg,acceptPrivacy:false}).success,false,'consent is required');
  assert.equal(registerInput.safeParse({...reg,unpaid:false}).success,false,'unpaid collaboration must be acknowledged');
  assert.equal(registerInput.safeParse({...reg,joinDiscord:false}).success,false,'Discord planning is required');
  assert.equal(registerInput.safeParse({...reg,contribution:'kurz'}).success,false,'what they bring needs a reason');
  assert.equal(registerInput.safeParse({...reg,motivation:'x'.repeat(1001)}).success,false);
  assert.equal(registerInput.safeParse({...reg,discordName:''}).success,false,'Discord name is needed for the invitation');
  assert.equal(registerInput.safeParse({...reg,discordName:'<script>'}).success,false);
  assert.equal(registerInput.safeParse({...reg,confirmation:'anders anders 1'}).success,false);
  assert.equal(registerInput.safeParse({...reg,password:'kurz',confirmation:'kurz'}).success,false);
  assert.equal(registerInput.safeParse({...reg,displayName:'x'}).success,false);
  assert.equal(registerInput.safeParse({...reg,role:'campaign_gm'}).success,false,'no role can be smuggled in');
  assert.equal(registerInput.safeParse({...reg,campaignId:'chronik-von-kleve'}).success,false,'no campaign can be chosen');
});
test('Token inputs accept only 43-char URL-safe tokens',()=>{
  assert.equal(verifyInput.safeParse({token}).success,true);
  assert.equal(verifyInput.safeParse({token:token+'A'}).success,false);
  assert.equal(verifyInput.safeParse({token:'A'.repeat(42)+'='}).success,false);
  assert.equal(forgotInput.safeParse({email:'x@example.invalid'}).success,true);
  assert.equal(forgotInput.safeParse({email:'x@example.invalid',userId:'u1'}).success,false);
  assert.equal(forgotConfirmInput.safeParse({token,password:'neues Passwort 1',confirmation:'neues Passwort 1'}).success,true);
  assert.equal(forgotConfirmInput.safeParse({token,password:'neues Passwort 1',confirmation:'neues Passwort 2'}).success,false);
});
test('Mail features are fail-closed',()=>{
  assert.deepEqual(mailFeatures({},false),{registration:false,selfReset:false,inviteMail:false});
  assert.deepEqual(mailFeatures({REGISTRATION_OPEN:'1'},false),{registration:false,selfReset:false,inviteMail:false},'no mail, no registration');
  assert.deepEqual(mailFeatures({},true),{registration:false,selfReset:true,inviteMail:true},'registration needs its own switch');
  assert.equal(mailFeatures({REGISTRATION_OPEN:'true'},true).registration,false,'only exactly 1 opens it');
  assert.equal(mailFeatures({REGISTRATION_OPEN:'1'},true).registration,true);
});
test('Migrations 0022 and 0023 are additive and enforce token and application shape',()=>{
  const sql=readFileSync(new URL('../drizzle/0022_auth_email_tokens.sql',import.meta.url),'utf8');
  assert.doesNotMatch(sql,/(^|breakpoint)\s*(DROP|ALTER|DELETE|UPDATE|INSERT)\b/im,'only new tables and indexes');
  const db=new DatabaseSync(':memory:');
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE auth_users(id TEXT PRIMARY KEY); INSERT INTO auth_users VALUES('u1');");
  for(const statement of sql.split('--> statement-breakpoint'))if(statement.trim())db.exec(statement);
  // 0023 (contributor application) only adds a table, an index and nullable columns on top of the live 0022.
  const sql23=readFileSync(new URL('../drizzle/0023_contributor_applications.sql',import.meta.url),'utf8');
  for(const statement of sql23.split('--> statement-breakpoint'))if(statement.trim()){assert.match(statement.trim(),/^(CREATE TABLE|CREATE INDEX|ALTER TABLE `auth_email_tokens` ADD `\w+` text;?$)/,'0023 is additive: '+statement.trim().slice(0,60));db.exec(statement);}
  const ins=(id,hash,purpose,name,pw,target)=>db.prepare("INSERT INTO auth_email_tokens(id,token_hash,purpose,environment,email_normalized,display_name,password_hash,target_user_id,created_at,expires_at) VALUES(?,?,?,'local-test','a@b.c',?,?,?,'t','t')").run(id,hash,purpose,name,pw,target);
  ins('t1','h1','register','Neu','pbkdf2$x',null);
  assert.throws(()=>ins('t2','h1','register','Neu','pbkdf2$x',null),/UNIQUE/,'token hash is unique');
  assert.throws(()=>ins('t3','h3','register',null,'pbkdf2$x',null),/CHECK/,'registration needs a name');
  assert.throws(()=>ins('t4','h4','register','Neu','pbkdf2$x','u1'),/CHECK/,'registration has no target account');
  ins('t5','h5','reset',null,null,'u1');
  assert.throws(()=>ins('t6','h6','reset',null,'pbkdf2$x','u1'),/CHECK/,'reset never stores a password');
  assert.throws(()=>ins('t7','h7','reset',null,null,null),/CHECK/,'reset needs a target');
  assert.throws(()=>ins('t8','h8','invite','Neu','pbkdf2$x',null),/CHECK/);
  assert.throws(()=>ins('t9','h9','reset',null,null,'missing'),/FOREIGN KEY/);
  const app=(user,c,m,d,status='new')=>db.prepare("INSERT INTO contributor_profiles(user_id,contribution,motivation,discord_name,status,created_at) VALUES(?,?,?,?,?,'t')").run(user,c,m,d,status);
  app('u1','Zehn Jahre Spielleitung','Ideen für die Regie mitbringen','weltenbauer');
  assert.throws(()=>app('u1','Zehn Jahre Spielleitung','Ideen für die Regie mitbringen','weltenbauer'),/UNIQUE|PRIMARY/);
  db.exec("INSERT INTO auth_users VALUES('u2'),('u3'),('u4')");
  assert.throws(()=>app('u2','kurz','Ideen für die Regie mitbringen','weltenbauer'),/CHECK/,'reason needs 20 characters');
  assert.throws(()=>app('u3','Zehn Jahre Spielleitung','Ideen für die Regie mitbringen','weltenbauer','paid'),/CHECK/);
  assert.throws(()=>app('u4','Zehn Jahre Spielleitung','Ideen für die Regie mitbringen',null),/NOT NULL/);
});
test('Mail links carry tokens only in the URL fragment',()=>{
  const src=readFileSync(new URL('../server/registration.ts',import.meta.url),'utf8')+readFileSync(new URL('../server/alpha-access.ts',import.meta.url),'utf8');
  assert.match(src,/\/registrieren\/bestaetigen#\$\{token\}/);
  assert.match(src,/\/passwort-vergessen#\$\{token\}/);
  assert.match(src,/\/einladung#\$\{token\}/);
  assert.doesNotMatch(src,/\?token=/,'never in a query string (server logs, referrer)');
});
test('Google ID token claims: issuer, audience, nonce, expiry and verified e-mail',async()=>{
  const {googleClaimsValid}=await import('../domain/google-auth.ts');
  const now=1_800_000_000,o={clientId:'cid',issuers:['https://accounts.google.com','accounts.google.com'],nonce:'n1',nowSeconds:now};
  const c={iss:'https://accounts.google.com',aud:'cid',sub:'1234567890',email:'a@example.invalid',email_verified:true,exp:now+600,iat:now,nonce:'n1'};
  assert.equal(googleClaimsValid(c,o),true);
  assert.equal(googleClaimsValid({...c,iss:'https://evil.example'},o),false,'issuer');
  assert.equal(googleClaimsValid({...c,aud:'other'},o),false,'audience');
  assert.equal(googleClaimsValid({...c,aud:['cid','other']},o),false,'multiple audiences need azp');
  assert.equal(googleClaimsValid({...c,aud:['cid','other'],azp:'cid'},o),true);
  assert.equal(googleClaimsValid({...c,nonce:'n2'},o),false,'nonce');
  assert.equal(googleClaimsValid({...c,exp:now-120},o),false,'expired');
  assert.equal(googleClaimsValid({...c,email_verified:false},o),false,'unverified e-mail');
  assert.equal(googleClaimsValid({...c,email:undefined},o),false,'no e-mail');
  assert.equal(googleClaimsValid({...c,sub:'a b'},o),false,'odd subject');
  assert.equal(googleClaimsValid({...c,iat:now+3600},o),false,'issued in the future');
});
test('Google secrets never come from the repository',()=>{
  const src=readFileSync(new URL('../server/google-auth.ts',import.meta.url),'utf8')+readFileSync(new URL('../vite.config.ts',import.meta.url),'utf8');
  assert.doesNotMatch(src,/GOCSPX-|apps\.googleusercontent\.com/,'no client secret or real client ID in code');
  assert.match(src,/GOOGLE_OAUTH_TEST_BASE/);
  assert.match(src,/AUTH_ACCESS_ENVIRONMENT === "local-test" && v\.GOOGLE_OAUTH_TEST_BASE/,'fake Google only in local tests');
});
