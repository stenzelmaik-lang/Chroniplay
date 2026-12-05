// Minimal stand-in for Google's OAuth endpoints, for isolated local tests only (127.0.0.1).
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
export async function startFakeGoogle({port=Number(process.env.CVK_GOOGLE_FAKE_PORT||8869),clientId='local-test-client.apps.googleusercontent.com',clientSecret='local-test-only-not-a-secret'}={}){
  const base=`http://127.0.0.1:${port}`,codes=new Map();
  let next={sub:'g-default',email:'default@example.invalid',email_verified:true,name:'Default'},tamper={};
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,base);
    if(req.method==='GET'&&url.pathname==='/o/oauth2/v2/auth'){
      const p=url.searchParams;
      if(p.get('client_id')!==clientId||p.get('response_type')!=='code'||p.get('code_challenge_method')!=='S256'||p.get('scope')!=='openid email profile'){res.writeHead(400).end('bad request');return;}
      const code=randomBytes(16).toString('hex');
      codes.set(code,{nonce:p.get('nonce'),challenge:p.get('code_challenge'),redirect:p.get('redirect_uri'),identity:{...next},tamper:{...tamper}});
      res.writeHead(302,{Location:`${p.get('redirect_uri')}?code=${code}&state=${encodeURIComponent(p.get('state'))}`}).end();return;
    }
    if(req.method==='POST'&&url.pathname==='/token'){
      let body='';for await(const c of req)body+=c;const p=new URLSearchParams(body),entry=codes.get(p.get('code'));codes.delete(p.get('code'));
      const verifierOk=entry&&createHash('sha256').update(p.get('code_verifier')||'').digest('base64url')===entry.challenge;
      if(!entry||!verifierOk||p.get('client_secret')!==clientSecret||p.get('redirect_uri')!==entry.redirect||p.get('grant_type')!=='authorization_code'){res.writeHead(400,{'Content-Type':'application/json'}).end('{"error":"invalid_grant"}');return;}
      const now=Math.floor(Date.now()/1000);
      const claims={iss:base,aud:clientId,azp:clientId,iat:now,exp:now+3600,nonce:entry.nonce,...entry.identity,...entry.tamper};
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({access_token:'x',token_type:'Bearer',expires_in:3600,id_token:`${b64({alg:'RS256',typ:'JWT'})}.${b64(claims)}.sig`}));return;
    }
    res.writeHead(404).end();
  });
  await new Promise(r=>server.listen(port,'127.0.0.1',r));
  return {base,identity(i){next={email_verified:true,...i};tamper={};},tamper(t){tamper=t;},close:()=>new Promise(r=>server.close(r))};
}
// Runs the browser side of the redirect dance with fetch; returns the final redirect and cookies.
export async function googleDance(appBase,{cookie='',startPath='/api/auth/google/start',startUrl,fakeState}={}){
  let flowCookie='',authorize=startUrl;
  if(!authorize){const s=await fetch(appBase+startPath,{redirect:'manual',headers:cookie?{Cookie:cookie}:{}});authorize=s.headers.get('location');flowCookie=(s.headers.getSetCookie?.()||[]).find(c=>c.startsWith('chroniplay_oauth='))?.split(';')[0]||'';}
  const a=await fetch(authorize,{redirect:'manual'});let callback=a.headers.get('location');
  if(fakeState)callback=callback.replace(/state=[^&]+/,'state='+fakeState);
  return {authorize,flowCookie,callback,finish:async(extraCookie=flowCookie)=>{const c=await fetch(callback,{redirect:'manual',headers:{Cookie:[cookie,extraCookie].filter(Boolean).join('; ')}});const set=c.headers.getSetCookie?.()||[];return {status:c.status,location:c.headers.get('location'),session:set.find(x=>x.startsWith('chroniplay_session=')&&!x.startsWith('chroniplay_session=;'))?.split(';')[0]||null,clearsFlow:set.some(x=>x.startsWith('chroniplay_oauth=;'))};}};
}
