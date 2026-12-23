/**
 * Measures of the table. The middle is 0/0, x runs to the right, z towards the players, y up.
 * Pure numbers without DOM or renderer: the 3D table, the mapping of stored places and the tests share them.
 */
export const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));
/** The scene picture lies on the table. Its depth is stretched against the slanted view, so it does not look squashed. */
export const sheet={width:29,stretch:1.16,x:0,z:-.75};
/** Footprint of a picture with this aspect ratio on the table: width, depth. */
export function sheetSize(aspect){const width=aspect>=1.45?sheet.width:sheet.width*aspect/1.45;return {width,depth:width/aspect*sheet.stretch};}
/** Without a scene picture the shared sketch covers the part of the table everybody sees. */
export const openSketch={x:0,z:-.6,width:20,depth:12};
export const sketchArea=aspect=>aspect?{x:sheet.x,z:sheet.z,...sheetSize(aspect)}:openSketch;
/** Tall screens (phones) and narrow tables get their own arrangement. */
export const isTall=(width,height)=>width/height<.8;
/** The free area beside the dice tray. Stored places are shares of it, so they fit every screen and both tray sides. */
export function freeArea(tall,traySide){return tall?{x:-4.3,z:-6.2,width:8.6,depth:9.6}:{x:traySide<0?-2.6:-8.6,z:-5.6,width:11.2,depth:8.8};}
export const toTable=(area,u,v)=>[area.x+u*area.width,area.z+v*area.depth];
export const toShare=(area,x,z)=>[(x-area.x)/area.width,(z-area.z)/area.depth];
/** The dice tray: size on the table and the room it needs beside the figures. */
export const tray={scale:.8,near:5.2,far:8.6,back:-3,front:2.3};
/** Where the tray lands when it is let go: beside the figures, never on them. */
export function fitTraySpot(x,z){return {x:(x<0?-1:1)*clamp(Math.abs(x),tray.near,tray.far),z:clamp(z,tray.back,tray.front)};}
