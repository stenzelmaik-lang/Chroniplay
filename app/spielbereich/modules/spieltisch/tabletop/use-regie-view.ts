import {useSyncExternalStore} from 'react';
import {regieViewKey,storedRegieView,storeRegieView,type TableView} from './view-choice';

/** Chosen in this window; counts even if the browser refuses to store it. */
let chosen:TableView|null=null;
const listeners=new Set<()=>void>();
const follow=(event:StorageEvent)=>{if(event.key===regieViewKey){chosen=null;listeners.forEach(tell=>tell());}};
function subscribe(tell:()=>void){
 if(!listeners.size)window.addEventListener('storage',follow);
 listeners.add(tell);
 return()=>{listeners.delete(tell);if(!listeners.size)window.removeEventListener('storage',follow);};
}
const current=()=>chosen??storedRegieView(),onServer=():TableView=>'neu';
export function chooseRegieView(view:TableView){chosen=view;storeRegieView(view);listeners.forEach(tell=>tell());}
/** Which look the Regie window has on this device. A second Regie window on the same device follows at once. */
export const useRegieView=()=>useSyncExternalStore(subscribe,current,onServer);
