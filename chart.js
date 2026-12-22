let chartRange='1y';
const isActionsScope=portfolio=>String(portfolio?.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()==='acoes';
const valuationPortfolio=portfolio=>isActionsScope(portfolio)?{...portfolio,positions:(portfolio.positions||[]).filter(p=>!p.accountingCash)}:portfolio;
// Rebuild observations from individual valuations and explicit portfolio totals.
// Legacy operation history.total values may contain today's portfolio stamped
// with a backdated operation date, so they are excluded.
function datedPortfolioHistory(portfolios){
  const series=portfolios.flatMap(portfolio=>(portfolio.positions||[]).map(p=>{
    const values=new Map();
    const firstActivityDate=(p.transactions||[]).filter(t=>!t.excludedFromCalculations&&['buy','deposit'].includes(t.type)&&/^\d{4}-\d{2}-\d{2}$/.test(t.date||'')).map(t=>t.date).sort()[0]||null;
    for(const h of portfolio.history||[]){
      if(h.assetId!==p.id||h.transactionId||!/^(Atualizado|Adicionado) · /.test(h.title||'')||!Number.isFinite(h.value)||values.has(h.date))continue;
      values.set(h.date,h.value);
    }
    if(p.date&&Number.isFinite(Number(p.current)))values.set(p.date,Number(p.current));
    return {p,values:[...values].sort((a,b)=>a[0].localeCompare(b[0])),firstActivityDate};
  }));
  const dates=[...new Set(series.flatMap(s=>s.values.map(v=>v[0])))].sort();
  const reconstructed=dates.flatMap(date=>{
    let total=0;
    for(const {p,values,firstActivityDate} of series){
      const observation=values.filter(v=>v[0]<=date).at(-1);
      if(!observation&&(!firstActivityDate||date>=firstActivityDate))return [];
      let value=observation?observation[1]:0;
      for(const t of p.transactions||[]){
        if(t.excludedFromCalculations)continue;
        if((observation&&t.date<=observation[0])||t.date>date)continue;
        if(t.type==='buy')value+=Number(t.amount);
        else if(t.type==='sell')value-=Number(t.amount);
        else if(t.type==='withdrawal')value-=Number(t.amount)+Number(t.cost||0);
        else if(p.accountingCash)value+=transactionCash(t);
      }
      total+=value;
    }
    return series.length?[{date,total}]:[];
  });
  // Explicit portfolio totals imported from a statement/Excel are actual
  // dated observations. Operation entries' legacy totals are not snapshots.
  if(portfolios.length===1){
    const portfolio=portfolios[0],byDate=new Map();
    for(const entry of reconstructed)byDate.set(entry.date,entry);
    for(const entry of portfolio.history||[]){
      if(entry.assetId||entry.transactionId||entry.title!==`Valorização global · ${portfolio.name}`||!Number.isFinite(entry.total)||entry.total<0)continue;
      // An individual valuation on the same date is the more granular source.
      // The manual global total only fills dates without a reconstructed sum.
      if(!byDate.has(entry.date))byDate.set(entry.date,{date:entry.date,total:entry.total});
    }
    return [...byDate.values()].sort((a,b)=>b.date.localeCompare(a.date));
  }
  return reconstructed.reverse();
}
const chartRangeLabels={'1y':'1 ano','3y':'3 anos','5y':'5 anos',ytd:'YTD',month:'Mês',week:'Semana',all:'Desde o início'};
function chartDate(date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')}
function portfolioPeriod(positions,history,range,now=new Date()){
  const today=chartDate(now),start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  if(range==='week')start.setDate(start.getDate()-7);
  if(range==='ytd')start.setMonth(0,1);
  if(range==='month'||['1y','3y','5y'].includes(range)){
    const day=start.getDate();start.setDate(1);
    if(range==='month')start.setMonth(start.getMonth()-1);else start.setFullYear(start.getFullYear()-Number(range.slice(0,-1)));
    const lastDay=new Date(start.getFullYear(),start.getMonth()+1,0).getDate();start.setDate(Math.min(day,lastDay));
  }
  const cutoff=range==='all'?'0000-01-01':chartDate(start),byDate=new Map();
  const validDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'')&&date<=today;
  // History is newest first: retain the latest saved valuation for each day, including zero.
  for(const entry of history||[]){if(validDate(entry.date)&&typeof entry.total==='number'&&Number.isFinite(entry.total)&&entry.total>=0&&!byDate.has(entry.date))byDate.set(entry.date,{date:entry.date,value:entry.total})}
  const dates=positions.map(p=>p.date).filter(validDate).sort();
  const currentDate=dates.at(-1),total=positions.reduce((sum,p)=>sum+(Number(p.current)||0),0);
  if(currentDate&&!byDate.has(currentDate))byDate.set(currentDate,{date:currentDate,value:total});
  const all=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  let baseline=range==='all'?all[0]:all.filter(p=>p.date<=cutoff).at(-1);
  // An old valuation cannot stand in for the start of a requested period.
  const maxLagDays=range==='week'?3:range==='month'?7:30;
  if(range!=='all'&&baseline&&(new Date(cutoff+'T12:00:00Z')-new Date(baseline.date+'T12:00:00Z'))/86400000>maxLagDays)baseline=null;
  baseline=baseline||all.find(p=>p.date>=cutoff);
  const points=baseline?all.filter(p=>p.date>=baseline.date):[];
  const end=points.at(-1),partial=range!=='all'&&baseline?.date>cutoff;
  // An observation after the requested start only describes the shorter
  // available interval. It cannot establish the return for the chosen range.
  const sufficient=!partial&&points.length>=2&&end.date>=cutoff;
  // Modified Dietz: remove recorded cash flows and weight their time invested.
  // Daily snapshots represent end-of-day values; flows on the baseline day are already included.
  const transactions=positions.flatMap(p=>p.transactions||[]);
  let netFlows=0,weightedFlows=0;
  if(sufficient){
    const time=date=>new Date(date+'T12:00:00Z').getTime(),duration=time(end.date)-time(baseline.date);
    for(const t of transactions){
      if(!validDate(t.date)||t.date<=baseline.date||t.date>end.date)continue;
      const amount=Number(t.amount),cost=Number(t.cost)||0;
      if(!Number.isFinite(amount)||amount<0)continue;
      const flow=typeof transactionExternal==='function'?transactionExternal(t):t.type==='buy'?amount+cost:(t.type==='sell'||t.type==='withdrawal')?-(amount-(t.type==='sell'?cost:0)):0;
      netFlows+=flow;weightedFlows+=flow*(time(end.date)-time(t.date))/duration;
    }
  }
  const denominator=sufficient?baseline.value+weightedFlows:0;
  const change=sufficient&&denominator>0?(end.value-baseline.value-netFlows)/denominator*100:null;
  const durationDays=baseline&&end?(new Date(end.date+'T12:00:00Z')-new Date(baseline.date+'T12:00:00Z'))/86400000:0;
  const annualized=change!==null&&durationDays>0&&change>-100?(Math.pow(1+change/100,365.25/durationDays)-1)*100:null;
  const reason=partial?`Histórico completo apenas desde ${baseline.date}; faltam avaliações para este período`:!sufficient?'Histórico insuficiente':denominator<=0?'Capital de referência insuficiente':'';
  return {points,baseline,end,partial,change,annualized,netFlows,cutoff,reason};
}
function monthlyReturns(positions,history,now=new Date()){
  const year=now.getFullYear(),today=chartDate(now),validDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'')&&date<=today,records=[];
  for(const entry of history||[])if(validDate(entry.date)&&Number.isFinite(Number(entry.total))&&Number(entry.total)>=0)records.push({date:entry.date,value:Number(entry.total)});
  const currentDate=positions.map(p=>p.date).filter(validDate).sort().at(-1),current=positions.reduce((sum,p)=>sum+Number(p.current||0),0);
  if(currentDate&&!records.some(record=>record.date===currentDate))records.push({date:currentDate,value:current});
  records.sort((a,b)=>a.date.localeCompare(b.date));
  const months=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'],transactions=positions.flatMap(p=>p.transactions||[]),result=[];
  for(let month=0;month<12;month++){
    const start=`${year}-${String(month+1).padStart(2,'0')}-01`,end=`${year}-${String(month+1).padStart(2,'0')}-${String(new Date(year,month+1,0).getDate()).padStart(2,'0')}`;
    const finish=records.filter(r=>r.date>=start&&r.date<=end).at(-1),previous=records.filter(r=>r.date<start).at(-1);
    let value=null;
    if(finish&&previous&&finish.date>previous.date){
      const time=date=>new Date(date+'T12:00:00Z').getTime(),duration=time(finish.date)-time(previous.date);let net=0,weighted=0;
      for(const t of transactions){if(!validDate(t.date)||t.date<=previous.date||t.date>finish.date)continue;const amount=Number(t.amount),cost=Number(t.cost)||0;if(!Number.isFinite(amount)||amount<0)continue;const flow=typeof transactionExternal==='function'?transactionExternal(t):0;net+=flow;weighted+=flow*(time(finish.date)-time(t.date))/duration}
      const denominator=previous.value+weighted;if(denominator>0)value=(finish.value-previous.value-net)/denominator*100;
    }
    result.push({month,label:months[month],value,date:finish?.date||null});
  }
  return result;
}
function dailyReturnSeries(positions,history){
  const validDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||''),byDate=new Map();
  for(const [index,entry] of (history||[]).entries())if(validDate(entry.date)&&Number.isFinite(Number(entry.total))&&Number(entry.total)>=0){const previous=byDate.get(entry.date),stamp=String(entry.recordedAt||'');if(!previous||stamp>previous.stamp||(stamp===previous.stamp&&index>previous.index))byDate.set(entry.date,{record:{date:entry.date,value:Number(entry.total)},stamp,index})}
  const records=[...byDate.values()].map(item=>item.record);
  const currentDate=positions.map(p=>p.date).filter(validDate).sort().at(-1),current=positions.reduce((sum,p)=>sum+Number(p.current||0),0);
  if(currentDate&&!records.some(record=>record.date===currentDate))records.push({date:currentDate,value:current});
  records.sort((a,b)=>a.date.localeCompare(b.date));
  const transactions=positions.flatMap(p=>p.transactions||[]),result=[];
  const time=date=>new Date(date+'T12:00:00Z').getTime();
  for(let index=1;index<records.length;index++){
    const finish=records[index],previous=records[index-1];if(finish.date===previous.date)continue;
    const duration=time(finish.date)-time(previous.date);let net=0,weighted=0;
    for(const t of transactions){if(!validDate(t.date)||t.date<=previous.date||t.date>finish.date)continue;const amount=Number(t.amount),cost=Number(t.cost)||0;if(!Number.isFinite(amount)||amount<0)continue;const flow=typeof transactionExternal==='function'?transactionExternal(t):0;net+=flow;weighted+=flow*(time(finish.date)-time(t.date))/duration}
    const difference=finish.value-previous.value-net,denominator=previous.value+weighted,value=denominator>0?difference/denominator*100:null;
    result.push({date:finish.date,previousDate:previous.date,total:finish.value,difference:roundMoney(difference),value});
  }
  return result;
}
function dailyReturns(positions,history,year,month){
  const prefix=`${year}-${String(month+1).padStart(2,'0')}-`;
  return dailyReturnSeries(positions,history).filter(entry=>entry.date.startsWith(prefix));
}
const chartOriginalRender=render;
render=function(){chartOriginalRender();drawPortfolioChart()};
function drawPortfolioChart(){
  const line=document.querySelector('#chart-line'),area=document.querySelector('#chart-area');if(!line||!area)return;
  const rawSelected=combinedView?combinedPortfolios():[activePortfolio()],selected=rawSelected.map(valuationPortfolio),history=datedPortfolioHistory(selected),valuationPositions=selected.flatMap(p=>p.positions||[]),chartPositions=[...valuationPositions,{current:0,transactions:selected.flatMap(p=>p.archivedTransactions||[])}],basePeriod=portfolioPeriod(chartPositions,history,chartRange),availablePeriod=portfolioPeriod(chartPositions,history,'all'),period=combinedView&&basePeriod.change===null&&basePeriod.points.length>=2?{...availablePeriod,partial:true,reason:`Histórico parcial: retorno calculado desde ${availablePeriod.baseline.date}`} : basePeriod,totals=accountingTotals(valuationPositions,selected.flatMap(p=>p.archivedTransactions||[]),confirmedPortfolioCapital(selected));
  const simple=chartRange==='all',valuationTotal=valuationPositions.reduce((sum,p)=>sum+Number(p.current||0),0),valuationCapital=valuationPositions.reduce((sum,p)=>sum+Number(p.invested||0),0),totalValuationChange=valuationCapital>0?(valuationTotal-valuationCapital)/valuationCapital*100:null,valuationDays=availablePeriod.baseline&&availablePeriod.end?(new Date(availablePeriod.end.date+'T12:00:00Z')-new Date(availablePeriod.baseline.date+'T12:00:00Z'))/86400000:0,annualizedValuation=totalValuationChange!==null&&valuationDays>0&&totalValuationChange>-100?(Math.pow(1+totalValuationChange/100,365.25/valuationDays)-1)*100:null;
  const change=combinedView?totalValuationChange:simple?(period.change!==null?period.change:(totals.resultKnown&&totals.netCapital>0?totals.result/totals.netCapital*100:null)):period.change;
  const label=document.querySelector('#variation-label'),note=document.querySelector('#variation-note');
  label.textContent=combinedView?'VARIAÇÃO · DESDE O INÍCIO':'VARIAÇÃO · '+chartRangeLabels[chartRange].toLocaleUpperCase('pt-PT');
  const explanation=combinedView?'Valorização total = valor atual − capital real investido':simple?(period.change!==null?'Rendibilidade desde o início · ajustada aos movimentos registados':totals.historicalResultOnly?'Resultado em euros inclui vendas antigas; falta o capital original para calcular a percentagem.':'Resultado acumulado ÷ capital externo líquido'):period.reason||`${dateFmt(period.baseline.date)} → ${dateFmt(period.end.date)}${period.partial?' · Histórico parcial: retorno apenas neste intervalo':''}`;
  document.querySelector('.variation-description').textContent=combinedView?'Valorização total do portfólio · anualizado estimado: '+(annualizedValuation===null?'—':pct(annualizedValuation,false))+'/ano':simple&&period.annualized!==null?'Retorno total desde o início · anualizado: '+pct(period.annualized)+'/ano':simple&&period.change!==null?'Rendibilidade estimada · ajustada a movimentos':simple?'Resultado simples · capital original insuficiente':period.partial?'Histórico parcial · retorno desde o primeiro registo':'Rendibilidade estimada · ajustada a movimentos';
  note.textContent=explanation;
  for(const selector of ['#variation-value','#variation-chip']){
    const element=document.querySelector(selector);element.textContent=change===null?'—':pct(change);
    element.classList.toggle('positive',change!==null&&change>=0);element.classList.toggle('negative',change!==null&&change<0);
    element.title=explanation+(combinedView||simple?'':'. Rendibilidade estimada pelo método Modified Dietz. Depende de um histórico completo.');
  }
  const hint=document.querySelector('.chart-hint');if(hint)hint.textContent=period.reason||(period.partial?'Histórico parcial':combinedView?'Variação combinada':'');
  const points=period.points;
  if(!points.length){line.setAttribute('d','');area.setAttribute('d','');return}
  const values=points.map(p=>p.value),min=Math.min(...values),max=Math.max(...values),spread=max-min||1;
  const first=new Date(points[0].date+'T12:00:00').getTime(),last=new Date(points.at(-1).date+'T12:00:00').getTime();
  const coords=points.map(p=>[last===first?150:(new Date(p.date+'T12:00:00').getTime()-first)/(last-first)*300,55-(p.value-min)/spread*42]);
  const d=coords.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
  line.setAttribute('d',d);area.setAttribute('d',d+' L 300 65 L 0 65 Z');
}
document.querySelectorAll('[data-chart-range]').forEach(button=>button.onclick=()=>{chartRange=button.dataset.chartRange;document.querySelectorAll('[data-chart-range]').forEach(x=>{x.classList.toggle('active',x===button);x.setAttribute('aria-pressed',String(x===button))});drawPortfolioChart()});
const chartForm=document.querySelector('#position-form');const chartSubmit=chartForm.onsubmit;chartForm.onsubmit=e=>{chartSubmit(e);if(state.history?.[0]){state.history[0].total=state.positions.reduce((a,x)=>a+ +x.current,0);save();drawPortfolioChart()}};
drawPortfolioChart();
