// Plattform-Öffnung Phase 2: open registration end to end, against a local instance started with
//   node --experimental-strip-types scripts/test-local.mjs --access-alpha --registration-open --google-fake
import assert from 'node:assert/strict';
import {googleDance,startFakeGoogle} from './fixtures/fake-google.mjs';
const base=process.env.CVK_TEST_URL||'http://127.0.0.1:8795';
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/,'Synthetic local instances only');
const same={Origin:base,'Content-Type':'application/json'};
const post=async(path,body,headers={})=>{const r=await fetch(base+path,{method:'POST',headers:{...same,...headers},body:JSON.stringify(body)});let d={};try{d=await r.json();}catch{/* not json */}return {s:r.status,d};};
const outbox=async to=>(await (await fetch(base+'/api/test/outbox?to='+encodeURIComponent(to))).json()).mails;
const login=(email,password)=>fetch(base+'/api/auth/login',{method:'POST',headers:same,body:JSON.stringify({email,password})});
const run=Date.now().toString(36),email=`reg-${run}@example.invalid`,pw='Ein langer Testsatz 2036!';
const apply={contribution:'Zehn Jahre Spielleitung und Weltenbau',motivation:'Ideen für die Regie und Tests am Spieltisch',discordName:'weltenbauer_42',unpaid:true,joinDiscord:true};
let passed=0;const ok=(cond,msg)=>{assert.ok(cond,msg);passed++;console.log('PASS '+msg);};

ok((await (await fetch(base+'/api/auth/features')).json()).registration===true,'registration is open in this instance');
ok((await (await fetch(base+'/anmelden')).text()).includes('href="/registrieren"'),'login page links to registration');
ok((await (await fetch(base+'/registrieren')).text()).includes('Bewerbung absenden'),'registration page shows the application form');
for(const [field,value,label] of [['contribution','zu kurz','a justification of at least 20 characters is required'],['motivation','','what the applicant wants to bring in is required'],['discordName','','a Discord name is required'],['discordName','nope nope','an invalid Discord name is refused'],['unpaid',false,'unpaid collaboration must be confirmed'],['joinDiscord',false,'joining the Discord planning must be confirmed']])ok((await post('/api/auth/register',{email,displayName:'Neu',...apply,[field]:value,password:pw,confirmation:pw,acceptPrivacy:true})).s===400,label);
ok((await post('/api/auth/register',{email,displayName:'Neu',...apply,password:pw,confirmation:pw,acceptPrivacy:false})).s===400,'consent is required');
ok((await post('/api/auth/register',{email,displayName:'Neu',...apply,password:pw,confirmation:pw,acceptPrivacy:true,campaignId:'chronik-von-kleve'})).s===400,'no campaign can be chosen');
ok((await post('/api/auth/register',{email,displayName:'Neu',...apply,password:pw,confirmation:pw,acceptPrivacy:true},{Origin:'https://evil.example'})).s===403,'foreign origin refused');
const first=await post('/api/auth/register',{email:' '+email.toUpperCase(),displayName:'Neu Reg',...apply,password:pw,confirmation:pw,acceptPrivacy:true});
ok(first.s===202,'registration accepted (202)');
ok((await login(email,pw)).status===401,'no sign-in before confirmation');
const mail=(await outbox(email)).at(-1),token=mail?.text.match(/\/registrieren\/bestaetigen#([A-Za-z0-9_-]{43})/)?.[1];
ok(Boolean(token)&&mail.html.includes('E-Mail bestätigen')&&mail.text.includes('discord.gg/')&&!mail.text.includes(pw),'confirmation mail with fragment link and without the password');
const dupe=await post('/api/auth/register',{email:'command-admin@example.invalid',displayName:'Fake',...apply,password:pw,confirmation:pw,acceptPrivacy:true});
ok(dupe.s===202&&dupe.d.message===first.d.message,'existing address gets the identical answer');
ok((await outbox('command-admin@example.invalid')).at(-1)?.subject==='Dein ChroniPlay-Konto','existing address gets a hint mail, no confirmation link');
ok((await post('/api/auth/register/verify',{token})).s===200,'confirmation creates the account');
ok((await post('/api/auth/register/verify',{token})).s===400,'confirmation link works once');
const signIn=await login(email,pw);ok(signIn.status===200,'confirmed account signs in');
const cookie={Cookie:signIn.headers.get('set-cookie').split(';')[0]};
ok((await fetch(base+'/api/entities',{headers:cookie})).status===403,'new player sees no campaign data');
ok((await fetch(base+'/api/admin/metrics',{headers:cookie})).status===404,'new player has no operator access');
ok((await post('/api/auth/register',{email,displayName:'Nochmal',...apply,password:pw,confirmation:pw,acceptPrivacy:true})).s===202,'registering again for a confirmed address answers neutrally');
let last=0;for(let i=0;i<4;i++)last=(await post('/api/auth/register',{email:`flood${i}-${run}@example.invalid`,displayName:'Flood',...apply,password:pw,confirmation:pw,acceptPrivacy:true})).s;
ok(last===429,'registration flood is throttled (5 per 15 minutes)');
// Google never creates accounts: new people apply through the form first and connect Google later in the profile.
const g=await startFakeGoogle();
try{
  g.identity({sub:'g-open-'+run,email:`google-${run}@example.invalid`,name:'Google Neu'});
  const r=await (await googleDance(base)).finish();
  ok(r.location==='/anmelden?google=signup'&&!r.session,'Google sign-in for an unknown address sends to the application form, no account');
  ok((await login(`google-${run}@example.invalid`,'irgendein Passwort 1')).status===401,'no account was created via Google');
  g.identity({sub:'g-other-'+run,email:'command-admin@example.invalid'});
  ok((await (await googleDance(base)).finish()).location==='/anmelden?google=exists','existing operator address is not taken over via Google');
}finally{await g.close();}
console.log(`registration-open: ${passed} checks passed`);
