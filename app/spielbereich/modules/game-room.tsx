"use client";

import {useEffect,useState,type CSSProperties,type ReactNode} from "react";
import {Backpack,BookOpen,Images,Mail,Moon,NotebookPen,Scale,Store,Wallet} from "lucide-react";
import {api} from "./api-client";
import {clanSymbolFor,havenFor,roomKey} from "./clan-symbol";
import {readPlayerData,requestPlayerData} from "./player-data-cache";
import s from "./game-room.module.css";

const rooms = [
  {id:"charaktere",title:"Charakterdossier",label:"Charakter",icon:BookOpen},
  {id:"postfach",title:"Postfach",label:"Postfach",icon:Mail},
  {id:"notizen",title:"Notizbuch",label:"Notizbuch",icon:NotebookPen},
  {id:"galerie",title:"Galerie",label:"Galerie",icon:Images},
  {id:"inventar",title:"Ausrüstung",label:"Ausrüstung",icon:Backpack},
  {id:"haendler",title:"Händler",label:"Händler",icon:Store},
  {id:"wirtschaft",title:"Konto",label:"Konto",icon:Wallet},
  {id:"auftraege",title:"Nachtgeschäfte",label:"Aufträge",icon:Moon},
  {id:"gefallen",title:"Gefallen & Schulden",label:"Gefallen",icon:Scale},
];
export const isRoom = (section:string) => rooms.some(room=>room.id===section);
type Props = {section:string;scope:string;characterId:string|null;navigate:(id:string)=>void;children:ReactNode};
type Identity = {campaignName:string;character:{title:string;body:{clan?:unknown}}|null};

export function GameRoom(props:Props) {
  return isRoom(props.section) ? <Interior {...props}/> : <>{props.children}</>;
}

function Interior({section,scope,characterId,navigate,children}:Props) {
  const key=characterId ? "/api/dashboard?characterId="+encodeURIComponent(characterId) : "/api/dashboard";
  const [loaded,setLoaded]=useState<{scope:string;key:string;value:Identity}|null>(null);
  const data=loaded?.scope===scope && loaded.key===key ? loaded.value : readPlayerData<Identity>(scope,key)?.value;
  useEffect(()=>{
    let active=true;
    requestPlayerData(scope,key,()=>api<Identity>(key)).then(value=>{
      if(active)setLoaded({scope,key,value});
    }).catch(()=>{/* Decorative context may fail independently of the working area. */});
    return ()=>{active=false;};
  },[scope,key,section]);
  const raw=data?.character?.body.clan;
  const clan=typeof raw==="string"?raw.trim():"";
  const emblem=clanSymbolFor(clan);
  const title=rooms.find(r=>r.id===section)?.title;
  return <div className={s.room} data-room={section} data-clan={roomKey(clan)} data-kleve={/kleve/i.test(data?.campaignName||"")||undefined}
    style={{"--room-art":`url("${havenFor(clan)}")`} as CSSProperties}>
    <header className={s.horizon}>
      <div className={s.caption}>
        <p>{data?.campaignName || "ChroniPlay"}</p>
        <Filigree clan={roomKey(clan)}/>
        <h1>{title}</h1>
        {data?.character && <span>{[data.character.title,clan].filter(Boolean).join(" · ")}</span>}
      </div>
      {clan && <div className={s.standard} aria-hidden="true">
        {emblem ? <i style={{maskImage:`url("${emblem}")`}}/> : <span>{clan}</span>}
      </div>}
    </header>
    <nav className={s.rail} aria-label="Persönliche Bereiche">
      {rooms.map(({id,label,icon:Icon})=><button type="button" key={id} aria-current={section===id?"page":undefined}
        onClick={()=>{if(id!==section)navigate(id)}}><Icon size={19} aria-hidden="true"/>{label}</button>)}
    </nav>
    <div className={s.content}>{children}</div>
  </div>;
}

// Decorative linework only. The pennant always uses the character's actual emblem.
const lines:Record<string,string>={
 toreador:"M0 15Q25 15 36 8T60 15Q69 24 74 13Q66 8 60 15M35 9Q42 0 51 4Q46 11 35 9M75 15Q89 4 100 15",
 tremere:"M0 15H42L58 3L74 15H100M46 8H70L58 26ZM58 0V29",
 gangrel:"M0 15Q44 20 73 6L100 15M28 16L18 5M42 15L33 25M52 13L44 2M65 10L57 23M74 7L82 1",
 ventrue:"M0 15H36L46 6V18H56V2L65 18H76V6L86 15H100M46 23H77",
 nosferatu:"M0 15H31L38 21L45 9H78L85 15H100M48 15H74M54 20H68M60 6V24",
 malkavian:"M0 15H39L52 4L59 23L72 10L81 15H100M45 24L64 1L68 19L79 26",
 brujah:"M0 15H36L62 4L50 19L77 9L68 22L87 15H100",
 lasombra:"M0 15H30Q46 15 58 1Q70 15 86 15H100M42 15Q55 18 58 28Q61 18 74 15",
 giovanni:"M0 15H35V9H78V15H100M41 21H72M45 10V20M52 10V20M61 10V20M68 10V20",
 "the-ministry":"M0 15H28C45 15 45 0 58 9S70 25 83 15H100M29 15C46 15 49 28 61 19S71 6 83 15",
 "banu-haqim":"M0 15H36L58 2L80 15H100M36 15L58 28L80 15M46 5L70 25V5L46 25Z",
 ravnos:"M0 15H43A14 14 0 1 1 71 15A14 14 0 1 1 43 15M71 15H100M47 5L67 25M47 25L67 5M57 1V29",
 tzimisce:"M0 15Q45 15 54 2Q51 13 62 15Q51 17 54 28Q45 15 0 15M62 15Q75 2 82 15H100M62 15Q75 28 82 15",
 salubri:"M0 15H30Q57 38 84 15H100M30 15Q57 -8 84 15M50 15A7 7 0 1 0 64 15A7 7 0 1 0 50 15",
 caitiff:"M0 15H42L53 6M48 20L61 9M57 23L68 15H100",
 thinblood:"M0 15H43L49 9L55 22L61 4L67 15H100",
};
function Filigree({clan}:{clan:string}){
 const d=lines[clan]||"M0 15H45L58 6L71 15H100M45 15L58 24L71 15";
 return <svg className={s.filigree} aria-hidden="true" viewBox="0 0 280 30" fill="none" stroke="currentColor" strokeWidth="1.5">
   <path d={d}/><path d={d} transform="translate(280) scale(-1 1)"/>
   <path d="M100 15H180M133 15L140 8L147 15L140 22Z" fill="currentColor"/>
 </svg>;
}
