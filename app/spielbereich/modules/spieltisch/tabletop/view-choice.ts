/** Which table this device shows: the 3D table or the previous flat stage. A view preference only, nothing on the server depends on it. */
export type TableView='neu'|'bisher';
export type TrayWish={cloth?:string;metal?:string};
const viewKey='chroniplay:tisch-ansicht',regieKey='chroniplay:regie-ansicht',trayKey='chroniplay:wuerfelschale',soundKey='chroniplay:wuerfelton',planKey='chroniplay:regie-tischkarte',roundKey='chroniplay:tisch-runde';
const read=(key:string)=>{try{return window.localStorage.getItem(key);}catch{return null;}};
const write=(key:string,value:string)=>{try{window.localStorage.setItem(key,value);}catch{/* A view preference is optional. */}};
export const storedTableView=():TableView=>read(viewKey)==='bisher'?'bisher':'neu';
export const storeTableView=(view:TableView)=>write(viewKey,view);
/** Somebody chose the 3D table on this very device. Then it also runs without a graphics card, although slowly. */
export const wantsTable3d=()=>read(viewKey)==='neu';
/** The Regie window has a choice of its own: whoever prefers the previous desk keeps the 3D table, and the other way round. */
export const regieViewKey=regieKey;
export const storedRegieView=():TableView=>read(regieKey)==='bisher'?'bisher':'neu';
export const storeRegieView=(view:TableView)=>write(regieKey,view);
/** The own tray follows a person from evening to evening on this device. */
export function storedTray():TrayWish{try{const wish=JSON.parse(read(trayKey)||'{}');return {...typeof wish?.cloth==='string'?{cloth:wish.cloth}:{},...typeof wish?.metal==='string'?{metal:wish.metal}:{}};}catch{return {};}}
export const storeTray=(wish:TrayWish)=>write(trayKey,JSON.stringify(wish));
export const storedDiceSound=()=>read(soundKey)!=='aus';
export const storeDiceSound=(on:boolean)=>write(soundKey,on?'an':'aus');
/** Reduced motion from the system, from the profile or from the test address. */
export const stillTable=()=>{try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches||!!window.document.querySelector('.user-reduced-motion')||new URLSearchParams(window.location.search).get('testMotion')==='reduce';}catch{return true;}};
/** The plan of the table in the Regie can be folded away; the choice stays on this device. */
export const storedPlanOpen=()=>read(planKey)!=='zu';
export const storePlanOpen=(open:boolean)=>write(planKey,open?'auf':'zu');
/** Whether the others stand open below the own condition on the 3D table; null until somebody decides on this device. */
export const storedRoundOpen=():boolean|null=>{const choice=read(roundKey);return choice===null?null:choice!=='zu';};
export const storeRoundOpen=(open:boolean)=>write(roundKey,open?'auf':'zu');
