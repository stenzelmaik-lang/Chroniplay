"use client";

import type {ReactNode} from 'react';

export type TileProps = {title:string; children:ReactNode; area?:string; open?:boolean};

/** Marks one tool of the Live-Regie; RegieStudio decides where it lives (reading zone or play zone). */
export function Block(props:TileProps){return <>{props.children}</>;}
