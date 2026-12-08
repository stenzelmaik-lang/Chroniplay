"use client";
import styles from './table-help.module.css';

type Key={keys:string[];label:string;who?:'player'|'gm'};
/** The same keys the stage registers (stage.tsx useHotkeys). Keep both lists in step. */
export const tableKeys:Key[]=[
 {keys:['W'],label:'Würfel öffnen'},
 {keys:['K'],label:'Weltkarte'},
 {keys:['D'],label:'Dokumente',who:'player'},
 {keys:['E'],label:'Eingesteckt (ausgespielte Gegenstände)',who:'player'},
 {keys:['G'],label:'Gemeinsam zeichnen'},
 {keys:['Z'],label:'Notizzettel'},
 {keys:['N'],label:'Notizbuch'},
 {keys:['P'],label:'Spielpause'},
 {keys:['H','?'],label:'Diese Hilfe'},
 {keys:['Esc'],label:'Offenes Fenster schließen'},
];

const areas=(gm:boolean)=>[
 {n:'01',title:'Oben',text:gm?'Abend und laufende Szene, die Runde mit Anwesenheit und Sprachchat, rechts Sprachchat, Regie im zweiten Fenster, Verlassen und Abend beenden.':'Abend und laufende Szene, die Runde mit Anwesenheit und Sprachchat. Ein Klick auf einen Namen öffnet Profil, Galerie, Charakterbogen, Inventar und Nachrichten; bei dir selbst auch AFK.'},
 {n:'02',title:'Links',text:gm?'Werkzeuge am Tisch: zeichnen, Notizzettel, Notizbuch, Spielpause. Szenen, Material und Figuren steuerst du in der Regie.':'Bei mir: Dokumente und Eingesteckt. Am Tisch: zeichnen, Notizzettel, Notizbuch. Darunter die Spielpause.'},
 {n:'03',title:'Mitte',text:'Die gemeinsame Bühne: Hintergrund, Erzählung, Bilder, Handouts, Figuren und ausgespielte Gegenstände. Objekte öffnest du mit einem Klick.'},
 {n:'04',title:'Unten',text:gm?'Würfel und Weltkarte. Links unten die Zustände der Runde, rechts unten der Druck (Gruppe und Maskerade).':'Würfel und Weltkarte. Links unten dein Charakter (Gesundheit, Blut, Willenskraft), rechts unten der Druck.'},
];

export function TableHelp({gm}:{gm:boolean}){
 return <div className={styles.help}>
  <p className={styles.lead}>Die Bühne gehört eurer Runde. Was du hier öffnest, siehst nur du, bis jemand etwas bewusst zeigt.</p>
  <h2>So ist der Tisch aufgebaut</h2>
  <ol className={styles.areas}>{areas(gm).map(a=><li key={a.n}><span>{a.n}</span><div><strong>{a.title}</strong><p>{a.text}</p></div></li>)}</ol>
  <h2>Tasten</h2>
  <dl className={styles.keys}>{tableKeys.filter(k=>!k.who||(k.who==='gm')===gm).map(k=><div key={k.label}><dt>{k.keys.map(key=><kbd key={key}>{key}</kbd>)}</dt><dd>{k.label}</dd></div>)}</dl>
  <h2>{gm?'Ausspielen als Spielleitung':'Wenn die SL etwas ausspielt'}</h2>
  {gm?<ul className={styles.tips}>
   <li>Szenen, Erzählung, Material, NSCs und Proben spielst du in der Regie aus (oben „Regie im zweiten Fenster“). Lesen in der Regie veröffentlicht nichts.</li>
   <li>Alles, was du auflegst, liegt zuerst nur für dich auf dem Tisch („nur SL“). Erst „Für Zielgruppe zeigen“ macht es sichtbar.</li>
   <li>Objekte ziehst du mit der Maus, Pfeiltasten verschieben, + und − ändern die Größe, [ und ] drehen.</li>
   <li>Würfe bleiben sichtbar, bis du sie für alle schließt.</li>
  </ul>:<ul className={styles.tips}>
   <li>Gegenstände aus deinem Inventar legst du über „Allen zeigen“ oder „Einsetzen“ als Karte auf den Tisch. Alle sehen sie, bis du oder die SL sie wieder abnehmt.</li>
   <li>Ausgespielte Gegenstände der SL kannst du einstecken. Sie liegen dann unter „Eingesteckt“ (Taste E) und lassen sich dort wieder ausspielen.</li>
   <li>Dokumente liest du in deiner eigenen Lesefassung. Notizzettel bleiben über Szenenwechsel erhalten, das Notizbuch ist dasselbe wie im Spielerbereich.</li>
   <li>Fordert die SL eine Probe an, erscheint ein Hinweis. „Würfeln“ öffnet deinen Charakterbogen mit der passenden Probe.</li>
  </ul>}
 </div>;
}
