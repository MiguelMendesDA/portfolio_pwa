// Accounting helpers. Amounts are rounded at the cash boundary, not during return calculations.
const roundMoney=value=>Math.round((Number(value)+Number.EPSILON)*100)/100;
// Average acquisition cost includes purchase fees already carried in invested.
function saleByUnits(position, quantity, amount, fee=0){
  const held=Number(position?.units), sold=Number(quantity), capital=Number(position?.invested);
  if(!position||position.costBasisUnknown||position.units==null||position.invested==null||!Number.isFinite(held)||held<=0||!Number.isFinite(sold)||sold<=0||sold>held||!Number.isFinite(capital)||capital<0)return null;
  const costBasisReleased=sold===held?roundMoney(capital):roundMoney(capital*sold/held);
  return {costBasisReleased,remainingCapital:roundMoney(capital-costBasisReleased),averageBuy:capital/held,averageSell:Number(amount)/sold,realized:roundMoney(Number(amount)-Number(fee)-costBasisReleased)};
}
function transactionRealized(t){
  if(t.excludedFromCalculations)return 0;
  if(t.type==='realized-adjustment')return Number(t.amount)||0;
  if(!['sell','withdrawal'].includes(t.type))return 0;
  if(t.costBasisReleased==null)return null;
  return roundMoney(Number(t.amount)-(t.type==='sell'?(Number(t.cost)||0):0)-Number(t.costBasisReleased));
}
function latestDailyReturn(history=[]){
  const byDate=new Map();
  (history||[]).forEach((entry,index)=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(entry.date||'')||!Number.isFinite(Number(entry.total))||Number(entry.total)<0)return;
    const previous=byDate.get(entry.date),stamp=String(entry.recordedAt||'');
    // Several asset valuations can be saved on the same day. Keep the final
    // saved total for that date, which represents the completed portfolio.
    if(!previous||stamp>previous.stamp||(stamp===previous.stamp&&index>previous.index))byDate.set(entry.date,{entry,stamp,index});
  });
  const records=[...byDate.values()].map(item=>item.entry).sort((a,b)=>b.date.localeCompare(a.date));
  if(records.length<2)return null;
  const latest=records[0],previous=records[1],difference=roundMoney(Number(latest.total)-Number(previous.total));
  return {latest,previous,difference,percentage:Number(previous.total)>0?difference/Number(previous.total)*100:null};
}
function transactionCash(t){
  if(t.excludedFromCalculations)return 0;
  if(['dividend','rent'].includes(t.type))return t.settlement==='cash'?Number(t.amount):0;
  if(t.type==='deposit')return Number(t.amount);
  if(t.type==='cash-withdrawal')return -Number(t.amount);
  if(t.settlement!=='cash')return 0;
  return roundMoney(t.type==='buy'?-(Number(t.amount)+(Number(t.cost)||0)):t.type==='sell'?Number(t.amount)-(Number(t.cost)||0):0);
}
function transactionExternal(t){
  if(t.excludedFromCalculations)return 0;
  if(['dividend','rent'].includes(t.type))return t.settlement==='cash'?0:-Number(t.amount);
  if(t.type==='deposit')return Number(t.amount);
  if(t.type==='cash-withdrawal')return -Number(t.amount);
  if(t.settlement==='cash')return 0;
  if(t.type==='buy')return Number(t.amount)+(Number(t.cost)||0);
  if(t.type==='sell')return -(Number(t.amount)-(Number(t.cost)||0));
  if(t.type==='withdrawal')return -Number(t.amount);
  return 0;
}
function accountingTotals(positions,archived=[],confirmedCapital){
  const transactions=[...positions.flatMap(p=>p.transactions||[]),...archived].filter(t=>!t.excludedFromCalculations);
  const missing=transactions.filter(t=>transactionRealized(t)===null).length;
  const realized=roundMoney(transactions.reduce((sum,t)=>sum+(transactionRealized(t)||0),0));
  const unrealized=roundMoney(positions.reduce((sum,p)=>sum+Number(p.current||0)-Number(p.invested||0),0));
  const invested=roundMoney(positions.reduce((sum,p)=>sum+Number(p.invested||0),0));
  const unresolved=transactions.filter(t=>transactionRealized(t)===null);
  const resultKnown=unresolved.every(t=>t.basisUnallocated===true)&&!archived.some(t=>!t.excludedFromCalculations&&t.basisUnallocated);
  const unallocated=unresolved.filter(t=>t.basisUnallocated).reduce((sum,t)=>sum+Number(t.amount)-(t.type==='sell'?Number(t.cost)||0:0),0);
  const basisUnknown=positions.some(p=>p.costBasisUnknown===true);
  const dividends=roundMoney(transactions.filter(t=>['dividend','rent'].includes(t.type)).reduce((sum,t)=>sum+Number(t.amount||0),0));
  const retainedDividends=transactions.filter(t=>['dividend','rent'].includes(t.type)&&t.settlement==='cash').reduce((sum,t)=>sum+Number(t.amount||0),0);
  const historicalResultOnly=transactions.some(t=>t.type==='realized-adjustment');
  if(Number.isFinite(confirmedCapital)){
    const externalIncome=transactions.filter(t=>['dividend','rent'].includes(t.type)&&t.settlement!=='cash').reduce((sum,t)=>sum+Number(t.amount),0);
    return {realized,unrealized,basisUnknown,missing,resultKnown:true,dividends,historicalResultOnly:false,result:roundMoney(positions.reduce((sum,p)=>sum+Number(p.current||0),0)-confirmedCapital+externalIncome),netCapital:confirmedCapital,confirmedCapital:true};
  }
  return {realized,unrealized,basisUnknown,missing,resultKnown,dividends,historicalResultOnly,result:roundMoney(realized+unrealized+unallocated+dividends),netCapital:!resultKnown||historicalResultOnly?null:roundMoney(invested-realized-unallocated-retainedDividends)};
}
function confirmedPortfolioCapital(portfolios,currency){
  if(!portfolios.length||!portfolios.every(p=>Number.isFinite(p.confirmedNetCapital)&&(!currency||currency===(p.confirmedCapitalCurrency||'EUR'))))return undefined;
  return roundMoney(portfolios.reduce((sum,p)=>sum+p.confirmedNetCapital+[...(p.positions||[]).flatMap(a=>a.transactions||[]),...(p.archivedTransactions||[])].filter(t=>t.date>p.confirmedCapitalDate&&!['dividend','realized-adjustment'].includes(t.type)).reduce((n,t)=>n+transactionExternal(t),0),0));
}
function dividendMetrics(positions,records,now=new Date()){
  const today=now.toISOString().slice(0,10),start=new Date(now);start.setUTCFullYear(start.getUTCFullYear()-1);
  const dividends=roundMoney(records.filter(t=>['dividend','rent'].includes(t.type)&&t.date>start.toISOString().slice(0,10)&&t.date<=today).reduce((sum,t)=>sum+Number(t.amount||0),0));
  const current=positions.reduce((sum,p)=>sum+Number(p.current||0),0),cost=positions.reduce((sum,p)=>sum+Number(p.invested||0),0);
  return {dividends,yield:current>0?dividends/current*100:null,yieldOnCost:cost>0&&!positions.some(p=>p.costBasisUnknown)?dividends/cost*100:null};
}
function availableCash(currency='EUR'){
  return state.positions.find(p=>p.accountingCash===true&&p.currency===currency);
}
function applyCash(delta,currency,date){
  if(!delta)return;
  let cash=availableCash(currency);
  if(roundMoney(Number(cash?.current||0)+delta)<0)throw new Error('Dinheiro disponível insuficiente. Escolhe capital externo ou regista primeiro a entrada de dinheiro.');
  if(!cash){cash={id:crypto.randomUUID(),name:'Dinheiro disponível ('+currency+')',type:'cash',sector:'Outro',currency,accountingCash:true,invested:0,current:0,date,purchaseDate:date,transactions:[]};state.positions.push(cash)}
  cash.current=roundMoney(Number(cash.current)+delta);cash.invested=cash.current;cash.date=date;
}
