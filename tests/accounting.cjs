const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../accounting.js'),'utf8'),ctx);
const sale={type:'sell',amount:800,cost:0,costBasisReleased:1000,settlement:'cash'};
assert.equal(ctx.transactionRealized(sale),-200);assert.equal(ctx.transactionCash(sale),800);assert.equal(ctx.transactionExternal(sale),0);
let result=ctx.accountingTotals([{current:0,invested:0,transactions:[sale]},{current:800,invested:800}]);assert.equal(result.result,-200);assert.equal(result.netCapital,1000);
result=ctx.accountingTotals([{current:800,invested:800}], [sale]);assert.equal(result.result,-200);assert.equal(result.netCapital,1000);
assert.equal(ctx.transactionRealized({...sale,amount:1200,cost:10}),190);
assert.equal(ctx.transactionRealized({...sale,amount:800,cost:10,costBasisReleased:600}),190);
assert.equal(ctx.transactionCash({type:'buy',amount:790,cost:10,settlement:'cash'}),-800);
assert.equal(ctx.transactionExternal({type:'buy',amount:790,cost:10,settlement:'cash'}),0);
assert.equal(ctx.transactionExternal({type:'buy',amount:790,cost:10,settlement:'external'}),800);
assert.equal(ctx.transactionRealized({type:'withdrawal',amount:100,cost:10,costBasisReleased:110}),-10);
assert.equal(ctx.accountingTotals([{current:800,invested:800,transactions:[{type:'sell',amount:800}]}]).missing,1);
console.log('PASS accounting: realized losses/gains, reinvestment, fees, archived sales, external/internal cash and legacy uncertainty');
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../chart.js'),'utf8').split('const chartOriginalRender=')[0],ctx);
const period=ctx.portfolioPeriod([{date:'2026-12-11',current:800,transactions:[{...sale,date:'2026-12-07'},{type:'buy',amount:800,cost:0,settlement:'cash',date:'2026-12-07'}]}],[{date:'2026-12-04',total:1000}],'week',new Date('2026-12-11T12:00:00'));
assert.equal(period.change,-20);assert.equal(period.netFlows,0);
console.log('PASS period: internal loss-making sale and reinvestment preserve -20% return');

const unknownSale={type:'sell',amount:24000,cost:0,costBasisReleased:null,basisUnallocated:true,settlement:'cash'};
const source={current:83000,invested:100000,costBasisUnknown:true,transactions:[unknownSale]};
for(const target of [{current:24000,invested:24000,accountingCash:true},{current:24000,invested:24000,transactions:[{type:'buy',amount:24000,cost:0,settlement:'cash'}]}]){
  const total=ctx.accountingTotals([source,target]);
  assert.equal(total.result,7000);assert.equal(total.netCapital,100000);assert.equal(total.resultKnown,true);assert.equal(total.basisUnknown,true);assert.equal(total.missing,1);
}
assert.equal(ctx.accountingTotals([{...source,transactions:[{...unknownSale,cost:10}]},{current:23990,invested:23990}]).result,6990);
assert.equal(ctx.accountingTotals([], [unknownSale]).resultKnown,false);
assert.equal(ctx.accountingTotals([{...source,transactions:[{...unknownSale,basisUnallocated:false}]}]).resultKnown,false);
console.log('PASS unknown basis: total gain preserved through sale, fees and reinvestment; incomplete legacy/archive remains unknown');

const partial=ctx.saleByUnits({units:100,invested:1010},40,480,5);
assert.equal(partial.averageBuy,10.1);assert.equal(partial.averageSell,12);
assert.equal(partial.costBasisReleased,404);assert.equal(partial.remainingCapital,606);assert.equal(partial.realized,71);
assert.equal(ctx.saleByUnits({units:60,invested:606},60,500,5).realized,-111);
assert.equal(ctx.saleByUnits({units:3,invested:100},3,110).remainingCapital,0);
assert.equal(ctx.saleByUnits({units:2.5,invested:100},0.5,25).costBasisReleased,20);
assert.equal(ctx.saleByUnits({units:100,invested:1010},101,1200),null);
assert.equal(ctx.saleByUnits({invested:1010},40,480),null);
assert.equal(ctx.saleByUnits({units:100,invested:1010,costBasisUnknown:true},40,480),null);
assert.equal(ctx.saleByUnits({units:100,invested:1010},0,480),null);
console.log('PASS average cost: partial/full/fractional sales, fees, losses and unavailable basis');
const daily=ctx.latestDailyReturn([
  {date:'2026-12-10',total:1000,recordedAt:'2026-12-10T18:00:00Z'},
  {date:'2026-12-11',total:1040,recordedAt:'2026-12-11T18:00:00Z'},
  {date:'2026-12-11',total:1030,recordedAt:'2026-12-11T12:00:00Z'}
]);
assert.equal(daily.difference,10);assert.equal(daily.percentage,10/1030*100);assert.equal(ctx.latestDailyReturn([{date:'2026-12-11',total:1040}]),null);
console.log('PASS daily return: compares the two latest saved total valuations');
const dividend={type:'dividend',amount:50,date:'2026-06-01',settlement:'external'};
let income=ctx.accountingTotals([{current:1100,invested:1000}],[dividend,{type:'realized-adjustment',amount:-25}]);
assert.equal(income.result,125);assert.equal(income.dividends,50);assert.equal(income.realized,-25);assert.equal(income.netCapital,null);
income=ctx.accountingTotals([{current:1100,invested:1000},{current:50,invested:50}],[{...dividend,settlement:'cash'}]);
assert.equal(income.result,150);assert.equal(income.netCapital,1000);
assert.equal(ctx.transactionExternal(dividend),-50);assert.equal(ctx.transactionCash({...dividend,settlement:'cash'}),50);
const yields=ctx.dividendMetrics([{current:2000,invested:1000}],[dividend,{...dividend,date:'2024-01-01'},{...dividend,date:'2027-01-01'}],new Date('2026-12-16T12:00:00Z'));
assert.equal(yields.dividends,50);assert.equal(yields.yield,2.5);assert.equal(yields.yieldOnCost,5);
console.log('PASS historic gains/losses, internal/external dividends, no double count and trailing yields');
