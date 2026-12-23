import {useEffect,useRef,useState} from 'react';
import {FastForward,Users,X} from 'lucide-react';
import {v20OutcomeLabel} from '@/domain/w10';
import type {DiceEvent} from '../types';
import type {Hand,RollPhase} from './use-table-dice';
import {diceMarks} from './use-table-dice';
import css from './tabletop.module.css';

const typing=()=>{const el=window.document.activeElement;return el instanceof HTMLElement&&(el.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));};
const dieCount=(n:number)=>n+' W10';
const sums=(e:DiceEvent)=>({outcome:v20OutcomeLabel[e.result.outcome],net:e.result.netSuccesses+(e.result.netSuccesses===1?' Erfolg':' Erfolge'),gone:e.result.cancelled});

/**
 * The words to the dice: what is thrown, a button for everybody who does not flick, and afterwards the stored result.
 * The values come from the server; this card and the 3D dice only show them.
 */
export function ThrowCard({hand,shown,phase,waiting,still,onThrow,onPutBack,onFinish,onClose,onCloseShared,onNext}:{
  hand:Hand|null;shown:DiceEvent|undefined;phase:RollPhase|undefined;waiting:DiceEvent[];still:boolean;
  onThrow:()=>void;onPutBack:()=>void;onFinish:()=>void;onClose:()=>void;onCloseShared?:()=>Promise<void>;onNext:()=>void;
}){
 const main=useRef<HTMLButtonElement>(null),[closing,setClosing]=useState(false),[error,setError]=useState('');
 const moving=!!shown&&(phase==='preparing'||phase==='rolling')&&!still,holding=!shown&&hand?.phase==='ready',step=shown?shown.id+(moving?':moving':':lying'):hand?hand.id+':'+hand.phase:'';
 // The next key press belongs to the dice, unless somebody is writing.
 useEffect(()=>{if(!typing())main.current?.focus({preventScroll:true});},[step]);
 useEffect(()=>{
  const escape=(event:KeyboardEvent)=>{
   if(event.key!=='Escape'||event.defaultPrevented||window.document.querySelector('dialog[open]'))return;
   if(!moving&&!shown&&!holding)return;event.preventDefault();event.stopPropagation();if(moving)onFinish();else if(shown)onClose();else onPutBack();
  };
  window.document.addEventListener('keydown',escape);return()=>window.document.removeEventListener('keydown',escape);
 },[moving,shown,holding,onFinish,onClose,onPutBack]);

 if(!shown){
  if(!hand)return null;const {count,target,title}=hand;
  return <section className={css.card} data-cover="bottom" data-hand={hand.phase} role="region" aria-label="Eigener Wurf">
   <header><div><h2>{title||'Freier Wurf'}</h2><p>{dieCount(count)} · Erfolg ab {target}</p></div></header>
   {hand.error&&<p className={css.problem} role="alert">Der Wurf kam nicht an: {hand.error}</p>}
   {holding?<><p className={css.hint}>{hand.error?'Wirf noch einmal. Es zählt nur ein Wurf.':count===1?'Nimm den Würfel in die Hand und lass ihn los.':'Nimm die Würfel in die Hand und lass sie los.'}</p>
    <div className={css.row}><button type="button" ref={main} className={css.main} onClick={onThrow}>Werfen</button><button type="button" className={css.quiet} onClick={onPutBack}>Zurücklegen</button></div></>
    :<p className={css.hint} role="status">{count===1?'Der Würfel fällt …':'Die Würfel fallen …'}</p>}
  </section>;
 }

 const {roll:{dice,target}}=shown,marks=diceMarks(shown),{outcome,net,gone}=sums(shown),next=waiting.at(-1);
 return <section className={css.card} data-cover="bottom" role="region" aria-label="Gemeinsamer Würfelwurf" data-roll-id={shown.id} data-phase={phase} data-fallback={phase==='fallback'} data-end-values={moving?undefined:dice.join(',')} data-large={dice.length>12||undefined}>
  <header><div><h2>{shown.checkRef?.title||'Freier Wurf'}</h2><p><span>{shown.authorName}</span> · {dieCount(dice.length)} · Erfolg ab {target}</p></div>
   {moving?<button type="button" ref={main} className={css.quiet} onClick={onFinish}><FastForward size={16} aria-hidden="true"/> Ergebnis zeigen</button>:<button type="button" className={css.round} onClick={onClose} aria-label="Würfelansicht nur für mich schließen" title="Nur für mich schließen"><X size={18}/></button>}
  </header>
  {!moving&&<>
   <p className={css.outcome} data-outcome={shown.result.outcome}><strong>{outcome}</strong><span>{net}</span>{gone>0&&<small>{gone} durch Einsen aufgehoben</small>}</p>
   <ol className={css.values} aria-label="Feststehende W10-Einzelergebnisse" aria-live="polite">{dice.map((value,i)=><li key={i} aria-label={'Würfel '+(i+1)+': '+value} data-value={value} data-mark={marks[i]}>{value}</li>)}</ol>
   {phase==='fallback'&&<p className={css.hint}>Die Würfel sind hier nicht als Bild zu sehen. Das Ergebnis gilt.</p>}
   {error&&<p className={css.problem} role="alert">{error}</p>}
   <div className={css.row}>
    <button type="button" ref={main} className={css.main} onClick={onClose}>Weiter</button>
    {onCloseShared&&<button type="button" className={css.quiet} disabled={closing} onClick={async()=>{setClosing(true);setError('');try{await onCloseShared();}catch(issue){setError((issue as Error).message);}finally{setClosing(false);}}}><Users size={16} aria-hidden="true"/> Für alle schließen</button>}
    {next&&<button type="button" className={css.quiet} onClick={onNext}>Neuer Wurf: {next.authorName}{next.checkRef?.title?' · '+next.checkRef.title:''}{waiting.length>1?' (+'+(waiting.length-1)+')':''}</button>}
   </div>
  </>}
 </section>;
}
