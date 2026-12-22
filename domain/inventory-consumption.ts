/** Explicit catalog units, not rounds, doses, healing or automatic blood points. */
export const medicalConsumables=new Set([
 'item.mullbinden','item.druckverband-israeli','item.haemostyptische-gaze','item.sterile-kompressen','item.klammerpflaster','item.tape-kinesio',
 'item.schmerztabletten-ibu','item.opioid-rezeptpflichtig','item.beruhigungsmittel','item.antibiotikum','item.antihistaminikum','item.adrenalin-autoinjektor','item.naloxon-nasenspray','item.koffeintabletten','item.eisenpraeparat',
 'item.drogenschnelltest','item.blutkonserve-0neg','item.blutkonserve-tierisch','item.transfusionsbesteck','item.blutentnahme-set','item.desinfektionsmittel','item.make-up-abdeckend','item.wundsalbe','item.skalpell-einweg','item.infusionsbeutel-nacl','item.lokalanaesthetikum','item.kaeltepack-sofort','item.augenspuelflasche',
]);
const reusableConsumableCategory=new Set(['item.thermoskanne-kaffee','item.flachmann-gefuellt','item.e-zigarette','item.sturmfeuerzeug','item.putztuecher-mikrofaser']);
export function catalogConsumable(item:{id:string;category:string;subcategory:string;container:unknown}|undefined):boolean{
 return !!item&&!item.container&&(medicalConsumables.has(item.id)||item.subcategory==='Munition'||item.subcategory==='Wurfkörper'||(item.category==='Verbrauchsgegenstand'&&!reusableConsumableCategory.has(item.id)));
}
