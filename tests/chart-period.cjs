const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context={};vm.createContext(context);vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../chart.js'),'utf8').split('const chartOriginalRender=')[0],context);
const now=new Date('2026-12-11T12:00:00'),positions=[{current:160,date:'2026-12-11'}];
const history=[{date:'2026-12-04',total:200},{date:'2026-11-11',total:100},{date:'2025-12-11',total:80},{date:'2024-01-01',total:50}];
for(const [range,expected] of [['week',-20],['month',60],['1y',100],['ytd',100],['all',220]])assert(Math.abs(context.portfolioPeriod(positions,history,range,now).change-expected)<1e-9);
assert.equal(context.portfolioPeriod(positions,[],'week',now).change,null);
assert.equal(context.portfolioPeriod([{date:'2026-12-11',current:0}],history,'week',now).change,-100);
assert.equal(context.portfolioPeriod(positions,[{date:'2026-12-04',total:0}],'week',now).change,null);
assert.equal(context.portfolioPeriod(positions,[{date:'2026-12-07',total:100}],'week',now).partial,true);
assert.equal(context.portfolioPeriod(positions,[{date:'2026-12-07',total:100}],'week',now).change,null);
assert.equal(context.portfolioPeriod(positions,[{date:'2027-01-01',total:999},...history],'week',now).change,-20);
assert.equal(context.portfolioPeriod(positions,[{date:'2026-12-04',total:160},...history],'week',now).change,0);
assert.equal(context.portfolioPeriod([{date:'2026-03-31',current:150}],[{date:'2026-02-28',total:100}],'month',new Date('2026-03-31T12:00:00')).change,50);
assert.equal(context.portfolioPeriod([{date:'2026-11-01',current:100}],[{date:'2026-10-01',total:50}],'week',now).change,null);
const insufficient=context.portfolioPeriod([{date:'2026-12-16',current:100}],[{date:'2026-12-16',total:100}],'1y',new Date('2026-12-16T12:00:00'));
assert.equal(insufficient.change,null);assert.match(insufficient.reason,/faltam avaliações/);
const partial=context.portfolioPeriod([{date:'2026-12-15',current:110}],[{date:'2026-12-11',total:100}],'1y',new Date('2026-12-16T12:00:00'));
assert.equal(partial.change,null);assert.equal(partial.partial,true);assert.equal(partial.baseline.date,'2026-12-11');
console.log('PASS: range baselines, positive/negative/zero, missing and partial history, duplicate/future dates, calendar month and stale data');
const heatmap=context.monthlyReturns([{current:1100,date:'2026-03-31',transactions:[]}],[{date:'2025-12-31',total:1000},{date:'2026-01-31',total:1050},{date:'2026-02-28',total:1000},{date:'2026-03-31',total:1100}],new Date('2026-03-31T12:00:00'));
assert.equal(heatmap[0].value,5);assert.equal(heatmap[1].value,-(50/1050)*100);assert.equal(heatmap[2].value,10);assert.equal(heatmap[3].value,null);
console.log('PASS: monthly heatmap returns and empty months');
const reconstructed=context.datedPortfolioHistory([
  {positions:[{id:'a',current:120,date:'2026-12-14'}],history:[{assetId:'a',title:'Atualizado · A',value:100,date:'2026-12-11',total:99999},{assetId:'a',transactionId:'buy',title:'Compra · A',value:100,date:'2025-01-01',total:88888}]},
  {positions:[{id:'b',current:220,date:'2026-12-13'}],history:[{assetId:'b',title:'Atualizado · B',value:200,date:'2026-12-11'}]}
]);
assert.equal(reconstructed.find(h=>h.date==='2026-12-14').total,340);
assert.equal(reconstructed.find(h=>h.date==='2026-12-13').total,320);
assert.equal(reconstructed.find(h=>h.date==='2026-12-11').total,300);
assert.equal(reconstructed.some(h=>h.date==='2025-01-01'),false);
console.log('PASS reconstruction: ignores contaminated totals and carries each combined portfolio valuation');
const imported=context.datedPortfolioHistory([{name:'Ações',positions:[{id:'a',current:120,date:'2026-12-14'}],history:[
  {date:'2025-10-02',title:'Valorização global · Ações',total:100},
  {date:'2026-12-11',title:'Valorização global · Ações',total:110},
  {date:'2026-12-14',assetId:'a',title:'Atualizado · A',value:120,total:99999},
  {date:'2025-09-01',assetId:'a',transactionId:'buy',title:'Compra · A',total:99999}
]}]);
assert.deepEqual(Array.from(imported,x=>[x.date,x.total]),[['2026-12-14',120],['2026-12-11',110],['2025-10-02',100]]);
assert.equal(context.portfolioPeriod([{date:'2026-12-14',current:120}],imported,'1y',new Date('2026-12-14T12:00:00')).change,null);
assert.equal(context.portfolioPeriod([{date:'2026-12-14',current:120}],imported,'week',new Date('2026-12-14T12:00:00')).change,null);
console.log('PASS: explicit global valuations extend portfolio history without operation totals');
const base=[{date:'2026-12-04',total:1000}];
const result=(current,transactions)=>context.portfolioPeriod([{date:'2026-12-11',current,transactions}],base,'week',now);
assert.equal(result(2000,[{type:'buy',amount:1000,date:'2026-12-07'}]).change,0);
assert.equal(result(500,[{type:'sell',amount:500,date:'2026-12-07'}]).change,0);
assert.equal(result(1000,[{type:'sell',amount:500,date:'2026-12-07'},{type:'buy',amount:500,date:'2026-12-07'}]).change,0);
assert.equal(result(700,[{type:'withdrawal',amount:300,date:'2026-12-07'}]).change,0);
assert(result(990,[{type:'sell',amount:500,cost:10,date:'2026-12-07'},{type:'buy',amount:490,date:'2026-12-07'}]).change<0);
console.log('PASS: contributions, sales, reinvestment, withdrawals and fees');
