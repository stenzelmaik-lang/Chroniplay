"use client";
import type {Entry} from '@/domain/legacy';
import {CommercePanel} from './commerce-panel';
export function MerchantPanel({onRefresh,activeCharacterId,onActiveCharacterChange}:{entries:Entry[];onRefresh:()=>void;activeCharacterId:string|null;onActiveCharacterChange:(id:string|null)=>void}){
  return <CommercePanel mode="merchant" characterId={activeCharacterId} onCharacterChange={onActiveCharacterChange} onRefresh={onRefresh}/>;
}
