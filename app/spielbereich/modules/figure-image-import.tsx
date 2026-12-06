"use client";
import {useRef,useState} from 'react';
import {Upload,Loader2} from 'lucide-react';
import {FIGURE_TYPES} from '@/domain/standard-figures';
import s from './material-library.module.css';

type Role='portrait'|'fullbody';
const known=new Set(FIGURE_TYPES.map(t=>t.id));
const roleText:Record<Role,string>={portrait:'Halbkörperbilder (nur für dich in Vorbereitung und Regie)',fullbody:'Ganzkörperbilder (für den Tisch, erst beim Ausspielen)'};

/** Gallery section "Gegnerfiguren" (GM only): store catalogue pictures named by figure id, one after the other. */
export function FigureImageImport({onDone}:{onDone:()=>void}){
 const [busy,setBusy]=useState(''),[report,setReport]=useState(''),[error,setError]=useState('');
 const pickers={portrait:useRef<HTMLInputElement>(null),fullbody:useRef<HTMLInputElement>(null)};
 async function upload(role:Role,files:File[]){
  setError('');setReport('');
  const id=(f:File)=>f.name.replace(/\.[a-z0-9]+$/i,'');
  const usable=files.filter(f=>known.has(id(f))),unknown=files.filter(f=>!known.has(id(f))).map(f=>f.name);
  let stored=0,same=0;const failed:string[]=[];
  for(const [i,f] of usable.entries()){
   setBusy(`${i+1} von ${usable.length} …`);
   try{
    const form=new FormData();form.set('file',f);form.set('role',role);form.set('typeId',id(f));
    const r=await fetch('/api/figure-images',{method:'POST',body:form,credentials:'same-origin'});
    const d=await r.json().catch(()=>({})) as {unchanged?:boolean;error?:string};
    if(!r.ok)throw new Error(d.error||'Fehler '+r.status);
    if(d.unchanged)same++;else stored++;
   }catch(e){failed.push(`${f.name}: ${(e as Error).message}`);}
  }
  setBusy('');onDone();
  setReport(`${stored} gespeichert, ${same} unverändert.`);
  if(unknown.length||failed.length)setError([unknown.length?`Keine Figuren-ID: ${unknown.slice(0,8).join(', ')}${unknown.length>8?' …':''}`:'',failed.length?'Nicht gespeichert: '+failed.slice(0,5).join('; '):''].filter(Boolean).join(' '));
 }
 return <div className={s.dropzone} aria-label="Katalogbilder der Gegnerfiguren">
  <Upload size={22} aria-hidden="true"/>
  <div><strong>{busy?'Lade '+busy:'Katalogbilder der Gegnerfiguren'}</strong><small>Dateiname = Figuren-ID, z. B. animal_wolf.webp. Alles bleibt SL-intern; Spieler sehen ein Ganzkörperbild erst, wenn du die Figur an den Tisch spielst.</small>
   {report&&<small role="status">{report}</small>}{error&&<small role="alert">{error}</small>}</div>
  {(['portrait','fullbody'] as Role[]).map(role=><span key={role}>
   <button className={s.primary} disabled={!!busy} title={roleText[role]} onClick={()=>pickers[role].current?.click()}>{busy?<Loader2 size={17} className={s.spin}/>:<Upload size={17}/>}{role==='portrait'?'Halbkörper':'Ganzkörper'}</button>
   <input ref={pickers[role]} hidden type="file" multiple accept="image/webp,image/png,image/jpeg" aria-label={roleText[role]} onChange={e=>{const list=[...(e.target.files||[])];e.target.value='';if(list.length)void upload(role,list);}}/>
  </span>)}
 </div>;
}
