import {HttpError,type Actor} from './access';
import {readSetting,mutateSetting} from './settings-store';
import {liveMembers,roomCrew,type LiveRoom} from './live-game';
import {vitalsWithSeats} from './live-vitals';
import {readTabletop,changeTabletop,tabletopView,type TabletopCommand,type TabletopState} from '@/domain/live-tabletop';

/**
 * Places of the player figures and the dice trays of one evening, in the existing `settings` table (no migration,
 * not reachable through the records API). Ending or restarting the evening keeps them; there is no delete command.
 */
const tabletopKey=(campaignId:string,sessionId:string)=>`live-tabletop:${campaignId}:${sessionId}`;
/** `null`: something is stored that this version cannot read. The table then shows default places and refuses changes. */
export async function storedTabletop(a:Actor,sessionId:string):Promise<TabletopState|null>{return readTabletop(await readSetting(tabletopKey(a.campaignId,sessionId)));}

export async function changeTable(a:Actor,room:LiveRoom,runId:string,c:TabletopCommand){
 if(room.runId!==runId)throw new HttpError(409,'Der Spielabend wurde neu gestartet. Bitte aktualisieren.');
 const [{vitals,seats},members]=await Promise.all([vitalsWithSeats(a,room),liveMembers(a)]);
 if(c.action==='placeFigure'){
  // Exactly the figures this person sees in the round; a hidden one does not exist for them.
  const figure=vitals.round.find(entry=>entry.id===c.characterId);
  if(!figure)throw new HttpError(404,'Diese Figur steht nicht auf dem Tisch.');
  if(!a.gm&&!figure.own)throw new HttpError(403,'Diese Figur bewegt nur, wer sie spielt, oder die Spielleitung.');
 }
 const next=await mutateSetting(tabletopKey(a.campaignId,room.sessionId),raw=>{
  const state=readTabletop(raw);if(!state)throw new HttpError(409,'Die Plätze am Tisch sind nicht lesbar. Vorhandene Daten bleiben erhalten.');return state;
 },state=>changeTabletop(state,a.id,c),'Am Tisch wurde gleichzeitig etwas verschoben. Bitte versuche es noch einmal.');
 return {tabletop:tabletopView(next,a.id,vitals.round.map(entry=>entry.id),seats,roomCrew(room,members).map(m=>m.id))};
}
