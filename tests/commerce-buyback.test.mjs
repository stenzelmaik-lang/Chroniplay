import test from 'node:test';
import assert from 'node:assert/strict';
import {buybackValue} from '../domain/commerce-buyback.ts';
test('buyback never exceeds the lower verified acquisition and current merchant price',()=>{
 assert.deepEqual(buybackValue({originalUnitPriceMinor:1500,currentUnitPriceMinor:2500,basisPoints:5000,quantity:2}),{unitPriceMinor:750,totalMinor:1500});
 assert.deepEqual(buybackValue({originalUnitPriceMinor:1500,currentUnitPriceMinor:900,basisPoints:5000,quantity:2}),{unitPriceMinor:450,totalMinor:900});
 assert.equal(buybackValue({originalUnitPriceMinor:101,currentUnitPriceMinor:101,basisPoints:3333,quantity:3}).totalMinor,99);
 assert.equal(buybackValue({originalUnitPriceMinor:9000000000000,currentUnitPriceMinor:9000000000000,basisPoints:9999,quantity:1}).totalMinor,8999100000000);
 assert.equal(buybackValue({originalUnitPriceMinor:1,currentUnitPriceMinor:1,basisPoints:0,quantity:1}).totalMinor,0);
});
test('invalid money, percentages, quantities and overflowing totals fail before any booking',()=>{
 const valid={originalUnitPriceMinor:100,currentUnitPriceMinor:100,basisPoints:5000,quantity:1};
 for(const patch of [{originalUnitPriceMinor:0},{currentUnitPriceMinor:NaN},{basisPoints:10001},{basisPoints:-1},{quantity:0},{quantity:1.5},{originalUnitPriceMinor:9000000000000,currentUnitPriceMinor:9000000000000,basisPoints:10000,quantity:2}])assert.throws(()=>buybackValue({...valid,...patch}));
});
