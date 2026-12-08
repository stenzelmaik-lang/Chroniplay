"use client";
import type { Actor } from '@/domain/types';
import type { Entry } from '@/domain/legacy';
import { commandCenterAllowed } from '@/domain/command-center';
import { LiveSession } from './live-session';
import { Storyboard } from './storyboard';

/** Preparation is the Storyboard. The classic preparation view was retired on 29.11.2026; its remaining tools
 * (Buch-Akte, Archiv) live in the Storyboard; EP-Abrechnung is its own Command-Center module. Old links with ?ansicht=klassisch simply open it. */
export function CommandCenter(props: { entries: Entry[]; a: Actor; onRefresh: () => void; preparation?: boolean; onPreparationDirty?: (dirty:boolean)=>void; engagementAvailable?: boolean }) {
  if (props.preparation && commandCenterAllowed(props.a)) return <Storyboard key={props.a.campaignId+':'+props.a.id} a={props.a} onDirty={props.onPreparationDirty}/>;
  return <LiveSession key={props.a.campaignId+':'+props.a.id} a={props.a}/>;
}
