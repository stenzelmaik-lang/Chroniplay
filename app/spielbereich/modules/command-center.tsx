"use client";
import type { Actor } from '@/domain/types';
import type { Entry } from '@/domain/legacy';
import { commandCenterAllowed } from '@/domain/command-center';
import { LiveSession } from './live-session';
import { Storyboard } from './storyboard';
import { XpAccess } from './xp-access';

/** Preparation is the Storyboard. The classic preparation view was retired on 29.11.2026; its remaining tools
 * (EP-Abrechnung, Buch-Akte, Archiv) live in the Storyboard. Old links with ?ansicht=klassisch simply open it. */
export function CommandCenter(props: { entries: Entry[]; a: Actor; onRefresh: () => void; preparation?: boolean; onPreparationDirty?: (dirty:boolean)=>void; engagementAvailable?: boolean }) {
  if (props.preparation && commandCenterAllowed(props.a)) return <Storyboard key={props.a.campaignId+':'+props.a.id} a={props.a} onDirty={props.onPreparationDirty} chronicleTools={<XpAccess entries={props.entries} engagementAvailable={props.engagementAvailable}/>}/>;
  return <LiveSession key={props.a.campaignId+':'+props.a.id} a={props.a}/>;
}
