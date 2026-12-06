/**
 * Pictures of the standard figures (Gegnerkatalog). The files live in the campaign's private gallery (R2 + `files`, visibility "sl");
 * the link from a figure type to its files is the existing asset list `standard-figure-assets:<campaign>` in `settings`.
 * Two roles matter here: "portrait" (half body) orients the GM in preparation and Regie, "fullbody" (cut out) is the picture
 * that goes on the table, and only when the GM deliberately plays the figure there. Nothing is shown to players automatically.
 */
export type FigureImageLink={typeId:string;tierId:string|null;fileId:string;role:string;catalog?:boolean};
export const FIGURE_IMAGE_ROLES={portrait:'Halbkörper (SL)',fullbody:'Ganzkörper (Tisch)',token:'Spielmarke',scene:'Szenenbild'} as const;
/** Gallery section of imported catalogue pictures (storage key users/<owner>/figuren/<id>). */
export const FIGURE_IMAGE_SECTION='figuren';

/** File id of a figure type's picture in one role: a link for exactly this tier wins over one for every tier. */
export function figureImage(links:readonly FigureImageLink[],typeId:string,tierId:string|null,role:'portrait'|'fullbody'){
 const own=links.filter(l=>l.typeId===typeId&&l.role===role);
 return (own.find(l=>tierId!==null&&l.tierId===tierId)||own.find(l=>l.tierId===null))?.fileId||'';
}
/** Table picture from the catalogue: only links stored as catalogue pictures stand in for a figure without an own picture,
 *  so pictures the GM merely remembered for a type keep working as before (chosen per figure). */
export const catalogFullbody=(links:readonly FigureImageLink[],typeId:string,tierId:string|null)=>figureImage(links.filter(l=>l.catalog),typeId,tierId,'fullbody');
/** Both pictures of a figure type: half body for the GM, catalogue full body for the table. */
export const figureImages=(links:readonly FigureImageLink[],typeId:string,tierId:string|null)=>({
 portrait:figureImage(links,typeId,tierId,'portrait'),fullbody:catalogFullbody(links,typeId,tierId),
});
