import assert from 'node:assert/strict';
const base='http://127.0.0.1:8898';
const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({email:'command-a@example.invalid',password:'ChroniPlay-Demo-2036!'})});
assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
async function api(path,method='GET',body){const r=await fetch(base+path,{method,headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const data=await r.json();assert.ok(r.ok,path+' '+JSON.stringify(data));return data;}
const title='TEST – Bewusste Finanzübernahme 06.12.';
const own=(await api('/api/records?kind=charaktere')).records;
let character=own.find(c=>c.title===title);
if(!character){const template=own.find(c=>c.body&&!c.body.archived);assert.ok(template);const saved=await api('/api/records','POST',{kind:'charaktere',title,visibility:'private',body:{...template.body,testData:true}});character={id:saved.id};}
let source=(await api('/api/records?kind=wirtschaft')).records.find(r=>r.title===title);
if(!source)source=await api('/api/records','POST',{kind:'wirtschaft',title,visibility:'private',body:{balance:125.555,notes:'PRIVATE_FINANCE_BROWSER_SENTINEL',unknown:{preserve:true},testData:true}});
console.log(JSON.stringify({purpose:'synthetic-local-finance-mapping',sourceId:source.id,characterId:character.id,explicitAmountToEnter:'220,00',originalAmbiguousAmount:'125.555'}));
