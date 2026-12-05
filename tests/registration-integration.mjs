// Plattform-Öffnung Phase 2 (05.12.2026): self-registration, mail confirmation, password reset by mail, invitation mail.
// Mails are read from the local test outbox (only on loopback with AUTH_ACCESS_ENVIRONMENT=local-test, no mail binding).
import {createHash,randomBytes} from 'node:crypto';
import {googleDance,startFakeGoogle} from './fixtures/fake-google.mjs';
export async function registrationIntegration({check,base,testPassword,testPasswordHash,localSql,sqlQuote}){
  const same={Origin:base,'Content-Type':'application/json'};
  const post=async(path,body,headers={})=>{const r=await fetch(base+path,{method:'POST',headers:{...same,...headers},body:JSON.stringify(body)});let d={};try{d=await r.json();}catch{/* not json */}return {s:r.status,d,r};};
  const outbox=async to=>(await (await fetch(base+'/api/test/outbox?to='+encodeURIComponent(to))).json()).mails;
  const tokenFrom=(mail,path)=>mail?.text.match(new RegExp(path.replace('/','\\/')+'#([A-Za-z0-9_-]{43})'))?.[1];
  const login=async(email,password)=>fetch(base+'/api/auth/login',{method:'POST',headers:same,body:JSON.stringify({email,password})});
  const one=sql=>{const row=localSql(sql,true)[0];return row?String(Object.values(row)[0]??''):'';};
  const email='neu-reg@sprint.invalid',pw='Ein langer Testsatz 2036!';

  // Closed alpha (default, also in production until REGISTRATION_OPEN=1): no public sign-up.
  const features=await (await fetch(base+'/api/auth/features')).json();
  check(features.registration===false&&features.selfReset===true&&features.inviteMail===true,'REG default: registration closed, reset and invitation mail available via mail');
  check((await post('/api/auth/register',{email,displayName:'Neu Reg',password:pw,confirmation:pw,contribution:'Zehn Jahre Spielleitung und Weltenbau',motivation:'Ideen für die Regie und Tests am Spieltisch',discordName:'weltenbauer_42',unpaid:true,joinDiscord:true,acceptPrivacy:true})).s===404,'REG closed: complete registration -> 404');
  check((await outbox(email)).length===0&&!one(`SELECT id FROM auth_email_tokens WHERE email_normalized='${email}'`),'REG closed: no mail and no token');
  check((await (await fetch(base+'/registrieren')).text()).includes('noch geschlossen'),'REG closed: page says registration is closed');
  check(!(await (await fetch(base+'/anmelden')).text()).includes('href="/registrieren"'),'REG closed: login page does not advertise registration');

  // Confirmation (registration opened earlier): seeded pending entry with a known token; only its hash is stored.
  const token=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(token).digest('hex');
  localSql(`INSERT INTO auth_email_tokens(id,token_hash,purpose,environment,email_normalized,display_name,password_hash,contribution,motivation,discord_name,created_at,expires_at) VALUES('reg-seed',${sqlQuote(hash)},'register','local-test',${sqlQuote(email)},'Neu Reg',${sqlQuote(testPasswordHash)},'Zehn Jahre Spielleitung und Weltenbau','Ideen für die Regie und Tests am Spieltisch','weltenbauer_42','${new Date().toISOString()}','${new Date(Date.now()+3600000).toISOString()}');
    INSERT INTO auth_email_tokens(id,token_hash,purpose,environment,email_normalized,display_name,password_hash,created_at,expires_at) VALUES('reg-expired',${sqlQuote(createHash('sha256').update('C'.repeat(43)).digest('hex'))},'register','local-test','expired@sprint.invalid','Alt',${sqlQuote(testPasswordHash)},'2026-01-01T00:00:00.000Z','2026-01-02T00:00:00.000Z');`);
  check((await login(email,testPassword)).status===401,'REG cannot sign in before confirmation');
  check((await post('/api/auth/register/verify',{token:'B'.repeat(43)})).s===400,'REG unknown token -> 400');
  check((await post('/api/auth/register/verify',{token:'C'.repeat(43)})).s===400,'REG expired token -> 400');
  check((await post('/api/auth/register/verify',{token},{Origin:'https://evil.example'})).s===403,'REG confirmation from a foreign origin -> 403');
  const verified=await post('/api/auth/register/verify',{token});
  check(verified.s===200,'REG confirmation creates the account (got '+verified.s+')');
  check((await post('/api/auth/register/verify',{token})).s===400,'REG token works only once');
  const account=one(`SELECT m.campaign_id||'|'||l.approved_by||'|'||(SELECT count(*) FROM campaign_memberships cm WHERE cm.user_id=m.id)||'|'||(SELECT count(*) FROM platform_roles p WHERE p.user_id=m.id)||'|'||(SELECT count(*) FROM platform_entitlements e WHERE e.member_id=m.id)||'|'||(u.email_verified_at IS NOT NULL) FROM auth_users u JOIN auth_member_links l ON l.auth_user_id=u.id JOIN members m ON m.id=l.member_id WHERE u.email_normalized='${email}'`);
  check(account==='plattform|self-registration|0|0|0|1','REG new account is a plain verified player: no campaign, no admin role, no SL right ('+account+')');
  check(one("SELECT password_hash||display_name||coalesce(contribution,'')||coalesce(motivation,'')||coalesce(discord_name,'') FROM auth_email_tokens WHERE id='reg-seed'")==='--','REG pending password hash, name and application copy are wiped after confirmation');
  const application=one(`SELECT c.status||'|'||c.discord_name||'|'||c.version FROM contributor_profiles c JOIN auth_users u ON u.id=c.user_id WHERE u.email_normalized='${email}'`);
  check(application==='new|weltenbauer_42|1','REG confirmed application lands as new contributor profile ('+application+')');

  // Contributor applications in the Betreiber-Dashboard: operator only, step-up required, no e-mail in the answer.
  const applicantId=one(`SELECT id FROM auth_users WHERE email_normalized='${email}'`);
  const opLogin=await login('alpha-platform@sprint.invalid',testPassword);
  check(opLogin.status===200,'CONTRIB operator test sign-in');
  const op={Cookie:opLogin.headers.get('set-cookie').split(';')[0]};
  check((await fetch(base+'/api/admin/contributors')).status===404,'CONTRIB not signed in: list -> 404');
  check((await post('/api/admin/contributors',{userId:applicantId,status:'invited',version:1})).s===404,'CONTRIB not signed in: decide -> 404');
  check((await fetch(base+'/api/admin/contributors',{headers:op})).status===403,'CONTRIB locked operator: list -> 403 before unlocking');
  check((await post('/api/admin/unlock',{password:testPassword},op)).s===200,'CONTRIB operator unlocks with the password');
  const list=await (await fetch(base+'/api/admin/contributors',{headers:op})).json();
  const mine=(list.applications??[]).find(a=>a.id===applicantId);
  check(Boolean(mine)&&mine.status==='new'&&mine.discordName==='weltenbauer_42'&&mine.contribution.includes('Weltenbau'),'CONTRIB operator sees the application with justification and Discord name');
  check(!JSON.stringify(list).includes('@sprint.invalid')&&!JSON.stringify(list).includes('password'),'CONTRIB list contains no e-mail and no password material');
  check((await post('/api/admin/contributors',{userId:applicantId,status:'invited',version:1},{...op,Origin:'https://evil.example'})).s===403,'CONTRIB decision from a foreign origin -> 403');
  check((await post('/api/admin/contributors',{userId:applicantId,status:'hired',version:1},op)).s===400,'CONTRIB unknown status -> 400');
  const invited=await post('/api/admin/contributors',{userId:applicantId,status:'invited',version:1},op);
  check(invited.s===200,'CONTRIB operator marks the applicant as invited to a Discord talk (got '+invited.s+')');
  check((await post('/api/admin/contributors',{userId:applicantId,status:'declined',version:1},op)).s===409,'CONTRIB stale version -> 409');
  check(one(`SELECT count(*) FROM auth_security_events WHERE action='contributor.status_changed' AND subject_user_id='${applicantId}'`)==='1','CONTRIB status change is audited');
  const signIn=await login(email,testPassword);check(signIn.status===200,'REG confirmed account can sign in');
  const cookie={Cookie:signIn.headers.get('set-cookie').split(';')[0]};
  check((await fetch(base+'/api/entities',{headers:cookie})).status===403,'REG new player has no access to Kleve campaign data');
  check((await fetch(base+'/api/admin/metrics',{headers:cookie})).status===404,'REG new player cannot see the operator dashboard');
  check((await fetch(base+'/api/gm-access',{headers:cookie})).status===200,'REG new player can open the SL request in the profile');
  const profile=await (await fetch(base+'/api/profile',{headers:cookie})).json();
  check(profile.operator!==true&&!(profile.platformRoles??[]).length,'REG new player profile has no operator link and no platform role');
  const pw2=testPassword;

  // Password reset by mail.
  const unknown=await post('/api/auth/password/forgot',{email:'nobody@sprint.invalid'});
  const known=await post('/api/auth/password/forgot',{email});
  check(unknown.s===202&&known.s===202&&unknown.d.message===known.d.message,'RESET identical answer for known and unknown addresses');
  check((await outbox('nobody@sprint.invalid')).length===0,'RESET no mail to unknown addresses');
  const resetMail=(await outbox(email)).at(-1),resetToken=tokenFrom(resetMail,'/passwort-vergessen');
  check(Boolean(resetToken),'RESET mail with fragment link');
  check((await post('/api/auth/password/forgot/confirm',{token:resetToken,password:'neu neu neu neu 1',confirmation:'anders anders 22'})).s===400,'RESET mismatching passwords -> 400');
  const newPw='Ein neuer Testsatz 2037!';
  check((await post('/api/auth/password/forgot/confirm',{token:resetToken,password:newPw,confirmation:newPw})).s===200,'RESET sets the new password');
  check((await fetch(base+'/api/gm-access',{headers:cookie})).status===401,'RESET ends all earlier sessions');
  check((await post('/api/auth/password/forgot/confirm',{token:resetToken,password:newPw,confirmation:newPw})).s===400,'RESET token works only once');
  check((await login(email,pw2)).status===401&&(await login(email,newPw)).status===200,'RESET old password fails, new one works');
  check((await outbox(email)).at(-1)?.subject.includes('geändert'),'RESET notification mail after the change');
  check(one(`SELECT count(*) FROM auth_security_events WHERE action IN ('registration.verified','password.reset_requested','password.reset_by_mail') AND subject_user_id=(SELECT id FROM auth_users WHERE email_normalized='${email}')`)==='3','RESET and registration are audited');

  // Invitation by mail from the SL.
  const gm=await login('alpha-gm@sprint.invalid',testPassword);
  if(gm.status===200){
    const gmCookie={Cookie:gm.headers.get('set-cookie').split(';')[0]};
    const inv=await post('/api/alpha/access',{action:'invite',campaignId:'chronik-von-kleve',memberId:null,email:'mail-invite@sprint.invalid',days:3,sendMail:true},gmCookie);
    check(inv.s===200&&inv.d.mailed===true,'INVITE MAIL SL can send the invitation by mail');
    const invMail=(await outbox('mail-invite@sprint.invalid')).at(-1);
    check(tokenFrom(invMail,'/einladung')===inv.d.token&&invMail.subject.includes('Einladung'),'INVITE MAIL contains the personal fragment link');
    const noMail=await post('/api/alpha/access',{action:'invite',campaignId:'chronik-von-kleve',memberId:null,email:'link-invite@sprint.invalid',days:1},gmCookie);
    check(noMail.s===200&&noMail.d.mailed===false&&(await outbox('link-invite@sprint.invalid')).length===0,'INVITE MAIL without the option only the link is created');
  }else check(false,'INVITE MAIL GM sign-in failed ('+gm.status+')');


  // Google sign-in against a local fake Google (no real Google, no real secrets).
  const g=await startFakeGoogle();
  try{
    const loginPage=await (await fetch(base+'/anmelden')).text();
    check(loginPage.includes('/api/auth/google/start'),'GOOGLE login page offers the Google button when configured');
    const start=await fetch(base+'/api/auth/google/start',{redirect:'manual'}),auth=new URL(start.headers.get('location'));
    check(start.status===302&&auth.searchParams.get('scope')==='openid email profile'&&auth.searchParams.get('code_challenge_method')==='S256'&&auth.searchParams.get('nonce')&&auth.searchParams.get('state'),'GOOGLE start uses PKCE, state, nonce and only openid email profile');
    check(auth.searchParams.get('redirect_uri')===base+'/api/auth/google/callback'&&!auth.toString().includes('local-test-only'),'GOOGLE start sends the exact callback and never the secret');
    const flowSet=(start.headers.getSetCookie?.()||[]).find(c=>c.startsWith('chroniplay_oauth='))||'';
    check(/HttpOnly/i.test(flowSet)&&/SameSite=Lax/i.test(flowSet)&&/Path=\/api\/auth\/google/.test(flowSet)&&/Max-Age=600/.test(flowSet),'GOOGLE flow cookie is HttpOnly, Lax, narrow path, 10 minutes');

    g.identity({sub:'g-new-1',email:'brand-new@sprint.invalid',name:'Neu Google'});
    let r=await (await googleDance(base)).finish();
    check(r.location==='/anmelden?google=closed'&&!r.session&&r.clearsFlow,'GOOGLE unknown account while registration is closed -> no account');
    check(!one("SELECT id FROM auth_users WHERE email_normalized='brand-new@sprint.invalid'"),'GOOGLE closed: nothing created');

    g.identity({sub:'g-gm',email:'alpha-gm@sprint.invalid',name:'Fake GM'});
    r=await (await googleDance(base)).finish();
    check(r.location==='/anmelden?google=exists'&&!r.session,'GOOGLE existing e-mail is never linked automatically');
    check(!one("SELECT id FROM auth_identities WHERE provider='google' AND provider_subject='g-gm'"),'GOOGLE no identity created for an existing e-mail');

    g.identity({sub:'g-x',email:'x@sprint.invalid'});
    r=await (await googleDance(base,{fakeState:'forged'})).finish();
    check(r.location==='/anmelden?google=invalid'&&!r.session,'GOOGLE forged state -> refused');
    const noCookie=await googleDance(base);r=await noCookie.finish('');
    check(r.location==='/anmelden?google=invalid'&&!r.session,'GOOGLE callback without the flow cookie (other browser) -> refused');
    g.tamper({nonce:'wrong'});r=await (await googleDance(base)).finish();
    check(r.location==='/anmelden?google=invalid','GOOGLE wrong nonce -> refused');
    g.identity({sub:'g-x',email:'x@sprint.invalid',email_verified:false});r=await (await googleDance(base)).finish();
    check(r.location==='/anmelden?google=invalid','GOOGLE unverified Google e-mail -> refused');
    g.identity({sub:'g-x',email:'x@sprint.invalid'});g.tamper({aud:'someone-else'});r=await (await googleDance(base)).finish();
    check(r.location==='/anmelden?google=invalid','GOOGLE token for another client -> refused');
    g.tamper({exp:Math.floor(Date.now()/1000)-3600});r=await (await googleDance(base)).finish();
    check(r.location==='/anmelden?google=busy','GOOGLE sixth failed callback from one address is throttled');
    // Test housekeeping: the throttle above would block the next steps for 15 minutes.
    localSql("DELETE FROM auth_rate_limits");
    g.tamper({exp:Math.floor(Date.now()/1000)-3600});r=await (await googleDance(base)).finish();
    check(r.location==='/anmelden?google=invalid','GOOGLE expired token -> refused');
    check((await fetch(base+'/api/auth/google/callback?error=access_denied&state=x',{redirect:'manual'})).headers.get('location')==='/anmelden?google=cancelled','GOOGLE cancelled at Google -> friendly message');

    // Linking needs a session and the current password.
    const me=await login(email,newPw);const meCookie=me.headers.get('set-cookie').split(';')[0];
    check((await post('/api/auth/google/link',{password:newPw})).s===401,'GOOGLE link without session -> 401');
    check((await post('/api/auth/google/link',{password:'falsches Passwort 1'},{Cookie:meCookie})).s===401,'GOOGLE link with wrong password -> 401');
    check((await post('/api/auth/google/link',{password:newPw},{Cookie:meCookie,Origin:'https://evil.example'})).s===403,'GOOGLE link from a foreign origin -> 403');
    const link=await fetch(base+'/api/auth/google/link',{method:'POST',headers:{...same,Cookie:meCookie},body:JSON.stringify({password:newPw})});
    const linkUrl=(await link.json()).url,linkFlow=(link.headers.getSetCookie?.()||[]).find(c=>c.startsWith('chroniplay_oauth=')).split(';')[0];
    g.identity({sub:'g-reg',email:'private.google@sprint.invalid',name:'Neu Reg'});
    r=await (await googleDance(base,{cookie:meCookie,startUrl:linkUrl})).finish(linkFlow);
    check(r.location==='/profil?google=linked','GOOGLE link completes back in the profile');
    const state=await (await fetch(base+'/api/auth/google/link',{headers:{Cookie:meCookie}})).json();
    check(state.linked===true&&state.googleEmail==='private.google@sprint.invalid'&&state.hasPassword===true,'GOOGLE profile shows the linked Google account');

    r=await (await googleDance(base)).finish();
    check(r.location==='/spielbereich'&&Boolean(r.session),'GOOGLE linked account signs in with Google');
    const gCookie={Cookie:r.session};
    check((await fetch(base+'/api/entities',{headers:gCookie})).status===403&&(await fetch(base+'/api/admin/metrics',{headers:gCookie})).status===404,'GOOGLE sign-in grants no campaign, SL or operator rights');

    // The same Google account cannot be attached to a second ChroniPlay account.
    const gm=await login('alpha-gm@sprint.invalid',testPassword),gmCookie=gm.headers.get('set-cookie').split(';')[0];
    const gmLink=await fetch(base+'/api/auth/google/link',{method:'POST',headers:{...same,Cookie:gmCookie},body:JSON.stringify({password:testPassword})});
    const gmUrl=(await gmLink.json()).url,gmFlow=(gmLink.headers.getSetCookie?.()||[]).find(c=>c.startsWith('chroniplay_oauth=')).split(';')[0];
    r=await (await googleDance(base,{cookie:gmCookie,startUrl:gmUrl})).finish(gmFlow);
    check(r.location==='/profil?google=taken','GOOGLE an already linked Google account cannot be linked twice');
    // A link flow cannot be finished by a different signed-in account.
    const meLink2=await fetch(base+'/api/auth/google/link',{method:'POST',headers:{...same,Cookie:gmCookie},body:JSON.stringify({password:testPassword})});
    const url2=(await meLink2.json()).url,flow2=(meLink2.headers.getSetCookie?.()||[]).find(c=>c.startsWith('chroniplay_oauth=')).split(';')[0];
    g.identity({sub:'g-gm-own',email:'gm.google@sprint.invalid'});
    r=await (await googleDance(base,{cookie:r.session||meCookie,startUrl:url2})).finish(flow2);
    check(r.location==='/anmelden?google=invalid'&&!one("SELECT id FROM auth_identities WHERE provider_subject='g-gm-own'"),'GOOGLE link flow bound to the account that started it');

    check((await fetch(base+'/api/auth/google/link',{method:'DELETE',headers:{...same,Cookie:meCookie},body:JSON.stringify({password:'falsch falsch 12'})})).status===401,'GOOGLE unlink needs the password');
    check((await fetch(base+'/api/auth/google/link',{method:'DELETE',headers:{...same,Cookie:meCookie},body:JSON.stringify({password:newPw})})).status===200,'GOOGLE unlink works with the password');
    g.identity({sub:'g-reg',email:'private.google@sprint.invalid'});r=await (await googleDance(base)).finish();
    check(r.location==='/anmelden?google=closed'&&!r.session,'GOOGLE after unlinking the Google account no longer signs in');
    check(one(`SELECT count(*) FROM auth_security_events WHERE action IN ('google.linked','google.login','google.unlinked') AND subject_user_id=(SELECT id FROM auth_users WHERE email_normalized='${email}')`)==='3','GOOGLE link, login and unlink are audited');
  }finally{await g.close();}
}
