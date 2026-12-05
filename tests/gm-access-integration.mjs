// Plattform-Öffnung Phase 1 (05.12.2026): SL access request (profile) and decision (Betreiber-Dashboard).
// Runs after accountAccessIntegration, which gives the synthetic 'platformOnly' account the platform_admin role.
export async function gmAccessIntegration({req:fixtureReq,check,base,testPassword,testPasswordHash,localSql,sqlQuote}){
  const same={Origin:base};
  // Earlier suites block or reset the fixture players, so this suite brings its own synthetic player and signs in afresh.
  localSql(`INSERT INTO members(id,campaign_id,email,name,status,created_at) VALUES('gmreq-player','chronik-von-kleve','gmreq@sprint.invalid','Player B','active','now');
    INSERT INTO campaign_memberships(campaign_id,user_id,role,status,source,created_at,updated_at) VALUES('chronik-von-kleve','gmreq-player','player','active','manual','now','now');
    INSERT INTO auth_users(id,email,email_normalized,display_name,password_hash,email_verified_at,status,created_at,updated_at) VALUES('auth-gmreq','gmreq@sprint.invalid','gmreq@sprint.invalid','Player B',${sqlQuote(testPasswordHash)},'now','active','now','now');
    INSERT INTO auth_member_links(auth_user_id,member_id,approved_by,approval_reference,linked_at) VALUES('auth-gmreq','gmreq-player','isolated-test-operator','TEST_DATA:gmreq','now');`);
  const emails={b:'gmreq@sprint.invalid',gm:'alpha-gm@sprint.invalid',platformOnly:'alpha-platform@sprint.invalid'};
  const ids={};
  for(const [who,email] of Object.entries(emails)){
    const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email,password:testPassword})});
    check(r.status===200,'GM ACCESS test sign-in for '+who+' (got '+r.status+')');
    ids[who]={Cookie:r.headers.get('set-cookie').split(';')[0]};
  }
  const req=async(path,who,method='GET',body,extra={})=>{
    if(!who)return fixtureReq(path,undefined,method,body,extra);
    const r=await fetch(base+path,{method,headers:{...ids[who],...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined});
    return {s:r.status,d:await r.json()};
  };
  // Not signed in: no state, no request, no dashboard data.
  check((await req('/api/gm-access')).s===401,'GM ACCESS not signed in: GET own state -> 401');
  check((await req('/api/gm-access',undefined,'POST',{action:'request',message:''},same)).s===401,'GM ACCESS not signed in: request -> 401');
  check((await req('/api/admin/gm-access')).s===404,'GM ACCESS not signed in: admin list -> 404');
  check((await req('/api/admin/gm-access',undefined,'POST',{action:'approve',id:'x',version:1,reason:''},same)).s===404,'GM ACCESS not signed in: decide -> 404');
  const anonymousPage=await fetch(base+'/admin',{redirect:'manual'});
  const anonymousHtml=await anonymousPage.text();
  check(!anonymousHtml.includes('Betreiber-Dashboard')||anonymousPage.status>=300,'ADMIN DASHBOARD anonymous request gets no dashboard (HTTP '+anonymousPage.status+')');
  // Betreiber step-up (05.12.2026): the listed operator must re-enter the password; until then everything stays locked.
  check((await req('/api/admin/gm-access','platformOnly')).s===403,'OPERATOR locked: admin list -> 403 before unlocking');
  check((await req('/api/admin/metrics','platformOnly')).s===403,'OPERATOR locked: metrics -> 403 before unlocking');
  const lockedPage=await fetch(base+'/admin',{headers:ids.platformOnly,redirect:'manual'}),lockedHtml=await lockedPage.text();
  check(lockedPage.status===200&&lockedHtml.includes('Bitte bestätigen')&&!lockedHtml.includes('registrierte Konten'),'OPERATOR locked page asks for the password and shows no data');
  check((await req('/api/admin/unlock','platformOnly','POST',{password:'wrong-password-123'},same)).s===401,'OPERATOR wrong password does not unlock');
  check((await req('/api/admin/unlock','b','POST',{password:testPassword},same)).s===404,'OPERATOR a player cannot unlock (404)');
  check((await req('/api/admin/unlock',undefined,'POST',{password:testPassword},same)).s===404,'OPERATOR not signed in cannot unlock (404)');
  check((await req('/api/admin/unlock','platformOnly','POST',{password:testPassword},{})).s===200,'OPERATOR correct password unlocks for 30 minutes');
  check((await req('/api/admin/unlock','platformOnly','POST',{password:testPassword},{Origin:'https://evil.example'})).s===403,'OPERATOR unlock from a foreign origin is refused');
  const metrics=await req('/api/admin/metrics','platformOnly');
  check(metrics.s===200&&typeof metrics.d.platform.accounts.total==='number'&&metrics.d.platform.signupsPerDay.length===30&&metrics.d.cloud.configured===false,'OPERATOR metrics: aggregated platform figures, Cloudflare not configured locally');
  check(!JSON.stringify(metrics.d).includes('@sprint.invalid')&&!JSON.stringify(metrics.d).includes('session_hash'),'OPERATOR metrics contain no e-mail or session material');
  for(const who of ['b','gm'])check((await req('/api/admin/metrics',who)).s===404,'OPERATOR '+who+': metrics -> 404');
  check((await req('/api/admin/metrics')).s===404,'OPERATOR not signed in: metrics -> 404');
  const prof=await req('/api/profile','platformOnly'),bProf=await req('/api/profile','b');
  check(prof.d.operator===true&&bProf.d.operator===false,'OPERATOR the dashboard link appears only in the operator profile');
  // Players and campaign SL never reach the operator tools.
  for(const who of ['b','gm']){
    {const r=await req('/api/admin/gm-access',who);check(r.s===404,'GM ACCESS '+who+': admin list -> 404 (got '+r.s+' '+JSON.stringify(r.d)+')');}
    check((await req('/api/admin/gm-access',who,'POST',{action:'approve',id:'x',version:1,reason:''},same)).s===404,'GM ACCESS '+who+': decide -> 404');
  }
  // Player B asks; a second open request is refused; the state is visible only to A.
  const before=await req('/api/gm-access','b');
  check(before.s===200&&before.d.state==='can_request','GM ACCESS player starts without SL access (got '+before.d.state+')');
  check((await req('/api/gm-access','b','POST',{action:'request',message:'x'.repeat(1001)},same)).s===400,'GM ACCESS overlong message is refused');
  check((await req('/api/gm-access','b','POST',{action:'request',message:'SYNTHETISCH',memberId:'sprint1-other-campaign'},same)).s===400,'GM ACCESS request for someone else is refused');
  const asked=await req('/api/gm-access','b','POST',{action:'request',message:'SYNTHETISCH – eigene Testrunde'},same);
  check(asked.s===200&&asked.d.id,'GM ACCESS player sends a request (got '+asked.s+')');
  check((await req('/api/gm-access','b','POST',{action:'request',message:''},same)).s===409,'GM ACCESS a second open request -> 409');
  const pending=await req('/api/gm-access','b');
  check(pending.d.state==='pending'&&pending.d.request.message==='SYNTHETISCH – eigene Testrunde','GM ACCESS player sees the open request');
  check((await req('/api/gm-access','gm')).d.state==='can_request','GM ACCESS another account does not see the request');
  // The operator sees it without e-mail addresses.
  const list=await req('/api/admin/gm-access','platformOnly');
  const open=list.d.requests?.find(r=>r.id===asked.d.id);
  check(list.s===200&&open?.status==='pending'&&open.displayName==='Player B','GM ACCESS admin lists the open request (got '+list.s+')');
  check(!JSON.stringify(list.d).includes('@sprint.invalid')&&!JSON.stringify(list.d).includes('password'),'GM ACCESS admin list contains no e-mail or credential material');
  const page=async who=>{const r=await fetch(base+'/admin',{headers:ids[who],redirect:'manual'});return {s:r.status,html:await r.text()};};
  const adminPage=await page('platformOnly');
  check(adminPage.s===200&&adminPage.html.includes('Betreiber-Dashboard')&&adminPage.html.includes('registrierte Konten')&&adminPage.html.includes('Neue Konten'),'ADMIN DASHBOARD unlocked operator opens /admin with figures and charts (got '+adminPage.s+')');
  check(!adminPage.html.includes('@sprint.invalid'),'ADMIN DASHBOARD page contains no e-mail addresses');
  for(const who of ['b','gm']){const p=await page(who);check(p.s===404&&!p.html.includes('registrierte Konten'),'ADMIN DASHBOARD '+who+' gets 404 without data (got '+p.s+')');}
  // Rejection needs a reason; a stale version is refused; the reason reaches the player.
  check((await req('/api/admin/gm-access','platformOnly','POST',{action:'reject',id:asked.d.id,version:1,reason:''},same)).s===400,'GM ACCESS rejection without reason -> 400');
  check((await req('/api/admin/gm-access','platformOnly','POST',{action:'reject',id:asked.d.id,version:7,reason:'SYNTHETISCH'},same)).s===409,'GM ACCESS decision with stale version -> 409');
  check((await req('/api/admin/gm-access','platformOnly','POST',{action:'reject',id:asked.d.id,version:1,reason:'SYNTHETISCH – bitte später'},same)).s===200,'GM ACCESS admin rejects with a reason');
  const rejected=await req('/api/gm-access','b');
  check(rejected.d.state==='can_request'&&rejected.d.request.status==='rejected'&&rejected.d.request.decisionReason==='SYNTHETISCH – bitte später','GM ACCESS player sees the rejection and its reason');
  check((await req('/api/admin/gm-access','platformOnly','POST',{action:'approve',id:asked.d.id,version:2,reason:''},same)).s===409,'GM ACCESS a decided request cannot be decided again');
  // Withdraw works only for the own open request.
  const second=await req('/api/gm-access','b','POST',{action:'request',message:''},same);
  check(second.s===200,'GM ACCESS player may ask again after a rejection');
  check((await req('/api/gm-access','gm','POST',{action:'withdraw',id:second.d.id,version:1},same)).s===409,'GM ACCESS another account cannot withdraw it');
  check((await req('/api/gm-access','b','POST',{action:'withdraw',id:second.d.id,version:1},same)).s===200,'GM ACCESS player withdraws the own request');
  // Approval grants the entitlement atomically; it gives no campaign role.
  const third=await req('/api/gm-access','b','POST',{action:'request',message:'SYNTHETISCH – dritter Versuch'},same);
  const approved=await req('/api/admin/gm-access','platformOnly','POST',{action:'approve',id:third.d.id,version:1,reason:''},same);
  check(approved.s===200,'GM ACCESS admin approves (got '+approved.s+')');
  const entitled=await req('/api/gm-access','b');
  check(entitled.d.state==='entitled','GM ACCESS player now has SL access');
  check((await req('/api/gm-access','b','POST',{action:'request',message:''},same)).s===409,'GM ACCESS no new request once entitled');
  check((await req('/api/display-assets','b')).s===403,'GM ACCESS the entitlement grants no SL rights in Chronik von Kleve');
  const entry=(await req('/api/admin/gm-access','platformOnly')).d.entitlements.find(e=>e.memberId==='gmreq-player');
  check(entry?.status==='active'&&entry.version===1,'GM ACCESS admin sees the active entitlement');
  // Revocation needs a reason and the current version.
  check((await req('/api/admin/gm-access','platformOnly','POST',{action:'revoke',memberId:'gmreq-player',version:1,reason:''},same)).s===400,'GM ACCESS revoke without reason -> 400');
  check((await req('/api/admin/gm-access','platformOnly','POST',{action:'revoke',memberId:'gmreq-player',version:3,reason:'SYNTHETISCH'},same)).s===409,'GM ACCESS revoke with stale version -> 409');
  check((await req('/api/admin/gm-access','platformOnly','POST',{action:'revoke',memberId:'gmreq-player',version:1,reason:'SYNTHETISCH – Testende'},same)).s===200,'GM ACCESS admin revokes');
  check((await req('/api/gm-access','b')).d.state==='can_request','GM ACCESS after revocation the player may ask again');
  // Campaign assignment (05.12.2026): the operator assigns existing accounts to campaigns and pauses them there.
  const mPath='/api/admin/memberships',other='phase-b-other-campaign';
  const assign={action:'assign',accountId:'auth-gmreq',campaignId:other,role:'player',reason:'SYNTHETISCH – Zuordnung'};
  check((await req(mPath,undefined,'POST',assign,same)).s===404,'ASSIGN not signed in -> 404');
  check((await req(mPath,'b','POST',assign,same)).s===404&&(await req(mPath,'gm','POST',assign,same)).s===404,'ASSIGN player and campaign SL -> 404');
  check((await req(mPath,'platformOnly','POST',{...assign,role:'campaign_owner'},same)).s===400,'ASSIGN owner role is refused');
  check((await req(mPath,'platformOnly','POST',{...assign,reason:''},same)).s===400,'ASSIGN without reason is refused');
  check((await req(mPath,'platformOnly','POST',{...assign,campaignId:'campaign-does-not-exist'},same)).s===404,'ASSIGN unknown campaign -> 404');
  check((await req(mPath,'platformOnly','POST',{...assign,accountId:'auth-platformOnly'},same)).s===400,'ASSIGN own account stays protected');
  check((await req(mPath,'platformOnly','POST',assign,same)).s===200,'ASSIGN admin assigns the account to a second campaign');
  check((await req(mPath,'platformOnly','POST',assign,same)).s===409,'ASSIGN a second assignment -> 409');
  const row=()=>localSql(`SELECT role,status,version,granted_by FROM campaign_memberships WHERE campaign_id='${other}' AND user_id='gmreq-player'`,true)[0];
  const assigned=row();
  check(assigned?.role==='player'&&assigned.status==='active'&&assigned.version===1&&assigned.granted_by==='auth-platformOnly','ASSIGN membership is active, versioned and names the operator');
  const kleve=localSql("SELECT role,status FROM campaign_memberships WHERE campaign_id='chronik-von-kleve' AND user_id='gmreq-player'",true)[0];
  check(kleve?.role==='player'&&kleve.status==='active','ASSIGN the Kleve membership stays unchanged');
  const pause={action:'set_status',accountId:'auth-gmreq',campaignId:other,status:'blocked',version:1,reason:'SYNTHETISCH – Pause'};
  check((await req(mPath,'gm','POST',pause,same)).s===404,'PAUSE campaign SL cannot use the operator tool');
  check((await req(mPath,'platformOnly','POST',{...pause,version:4},same)).s===409,'PAUSE stale version -> 409');
  check((await req(mPath,'platformOnly','POST',pause,same)).s===200&&row().status==='blocked','PAUSE admin pauses the membership');
  check((await req(mPath,'platformOnly','POST',{...pause,version:2},same)).s===409,'PAUSE an already paused membership -> 409');
  check((await req(mPath,'platformOnly','POST',{...pause,status:'active',version:2},same)).s===200&&row().status==='active'&&row().version===3,'PAUSE admin restores the membership');
  const audit=localSql("SELECT action FROM auth_security_events WHERE subject_user_id='auth-gmreq' AND action LIKE 'campaign_membership.%' ORDER BY created_at",true).map(e=>e.action);
  check(audit.join()==='campaign_membership.assigned,campaign_membership.status_changed,campaign_membership.status_changed','ASSIGN every change is in the security log ('+audit.join()+')');
  // A second platform admin who is not the listed operator never reaches the dashboard, and locking works.
  localSql("INSERT INTO platform_roles(user_id,role,status,granted_by,created_at,updated_at) VALUES('gmreq-player','platform_admin','active','isolated-test-operator','now','now')");
  check((await req('/api/admin/unlock','b','POST',{password:testPassword},same)).s===404,'OPERATOR an unlisted platform admin cannot unlock (404)');
  check((await page('b')).s===404&&(await req('/api/admin/gm-access','b')).s===404,'OPERATOR an unlisted platform admin gets 404 for page and API');
  check((await req('/api/profile','b')).d.operator===false,'OPERATOR an unlisted platform admin has no dashboard link');
  localSql("UPDATE platform_roles SET status='revoked' WHERE user_id='gmreq-player'");
  check((await req('/api/admin/unlock','platformOnly','DELETE',undefined,same)).s===200,'OPERATOR lock ends the unlock');
  check((await req('/api/admin/gm-access','platformOnly')).s===403,'OPERATOR after locking the API is closed again');
  const unlocks=localSql("SELECT count(*) AS n FROM auth_security_events WHERE action='operator.unlocked' AND actor_id='auth-platformOnly'",true)[0].n;
  check(unlocks===1,'OPERATOR each unlock is in the security log ('+unlocks+')');
}
