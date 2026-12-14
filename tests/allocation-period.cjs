const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const ctx={};vm.createContext(ctx);
for(const [file,split] of [['accounting.js',null],['chart.js','const chartOriginalRender='],['company-details.js','(() => {']]){let source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');vm.runInContext(split?source.split(split)[0]:source,ctx)}
const now=new Date('2026-12-14T12:00:00');
const position={id:'a',name:'Empresa',current:160,date:'2026-12-14',transactions:[]};
const portfolio={positions:[position],history:[['2021-12-14',80],['2023-12-14',100],['2025-12-14',120],['2026-11-14',130],['2026-12-07',150]].reverse().map(([date,value])=>({assetId:'a',date,value,total:99999}))};
for(const [range,start] of [['5y',80],['3y',100],['1y',120],['ytd',120],['month',130],['week',150]]){const result=ctx.allocationPeriod([{portfolio,position}],range,now);assert.equal(result.baseline.value,start);assert(Math.abs(result.change-(160-start)/start*100)<1e-8)}
const empty={id:'b',name:'Outra',date:'2026-12-14',current:100};assert.equal(ctx.allocationPeriod([{portfolio,position},{portfolio,position:empty}],'week',now).change,null);
const snapshot=JSON.stringify(portfolio);ctx.allocationPeriod([{portfolio,position}],'3y',now);assert.equal(JSON.stringify(portfolio),snapshot);
console.log('PASS: YTD, month, week, 1Y/3Y/5Y use asset valuations, missing joint history and immutable source data');
