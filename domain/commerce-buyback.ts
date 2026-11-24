/** Internal valuation only. Callers must verify the original receipt against
 * the actual owned item in the database before using this calculation. */
export function buybackValue(input:{originalUnitPriceMinor:number;currentUnitPriceMinor:number;basisPoints:number;quantity:number}){
 const moneyMax=9_000_000_000_000;
 const integer=(value:number,min:number,max:number)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
 if(!integer(input.originalUnitPriceMinor,1,moneyMax)||!integer(input.currentUnitPriceMinor,1,moneyMax)||!integer(input.basisPoints,0,10000)||!integer(input.quantity,1,100000))throw Error('Ungültige Rückkaufbewertung.');
 // Integer arithmetic avoids rounding upward through binary floating point,
 // including at the maximum allowed monetary amount.
 const unit=BigInt(Math.min(input.originalUnitPriceMinor,input.currentUnitPriceMinor))*BigInt(input.basisPoints)/BigInt(10000);
 const total=unit*BigInt(input.quantity);
 if(total>BigInt(moneyMax))throw Error('Der Rückkaufbetrag ist zu groß.');
 return {unitPriceMinor:Number(unit),totalMinor:Number(total)};
}
