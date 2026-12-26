function portfolioAllTimeHigh(portfolios,currency){
  const scoped=portfolios.map(portfolio=>{
    const actions=isActionsScope(portfolio);
    return {...portfolio,positions:(portfolio.positions||[]).filter(position=>(position.currency||'EUR')===currency&&(!actions||!(position.accountingCash||position.type==='cash')))};
  });
  return datedPortfolioHistory(scoped).reduce((highest,entry)=>!highest||Number(entry.total)>Number(highest.total)?entry:highest,null);
}
function portfolioBestDailyReturn(portfolios,currency){
  const scoped=portfolios.map(portfolio=>{
    const valued=valuationPortfolio(portfolio);
    return {...valued,positions:(valued.positions||[]).filter(position=>(position.currency||'EUR')===currency)};
  });
  const positions=scoped.flatMap(portfolio=>portfolio.positions||[]);
  if(!positions.length)return null;
  const history=datedPortfolioHistory(scoped);
  const records=dailyReturnSeries([...positions,{current:0,transactions:scoped.flatMap(portfolio=>portfolio.archivedTransactions||[])}],history);
  return records.filter(entry=>Number.isFinite(entry.difference)&&Number.isFinite(entry.value)).reduce((best,entry)=>!best||entry.value>best.value?entry:best,null);
}
function portfolioStatistics(portfolios){
  const rows=portfolios.flatMap(portfolio=>(portfolio.positions||[]).map(position=>({portfolio,position})));
  return [...new Set([...rows.map(r=>r.position.currency||'EUR'),...portfolios.flatMap(p=>(p.archivedTransactions||[]).map(t=>t.currency||'EUR'))])].sort().map(currency=>{
    const selected=rows.filter(r=>(r.position.currency||'EUR')===currency);
    const total=selected.reduce((sum,r)=>sum+Number(r.position.current||0),0);
    const ranked=selected.map(({portfolio,position:p})=>({name:p.name,portfolio:portfolio.name,current:Number(p.current||0),gain:p.costBasisUnknown?null:roundMoney(Number(p.current||0)-Number(p.invested||0)),percent:!p.costBasisUnknown&&Number(p.invested)>0?(Number(p.current)-Number(p.invested))/Number(p.invested)*100:null,weight:total>0?Number(p.current)/total*100:null}));
    const largest=ranked.slice().sort((a,b)=>b.current-a.current);
    const performance=ranked.filter(r=>r.gain!==null).sort((a,b)=>b.gain-a.gain);
    const totals=accountingTotals(selected.map(r=>r.position),portfolios.flatMap(p=>p.archivedTransactions||[]).filter(t=>(t.currency||'EUR')===currency),confirmedPortfolioCapital(portfolios,currency));
    const includesCash=selected.some(({position})=>position.accountingCash||position.type==='cash');
    return {currency,total,ranked,largest,performance,totals,ath:portfolioAllTimeHigh(portfolios,currency),bestDaily:portfolioBestDailyReturn(portfolios,currency),includesCash,topFive:total>0?largest.slice(0,5).reduce((sum,r)=>sum+r.current,0)/total*100:null,positive:ranked.filter(r=>r.gain>0).length,negative:ranked.filter(r=>r.gain<0).length,neutral:ranked.filter(r=>r.gain===0).length,unknown:ranked.filter(r=>r.gain===null).length};
  });
}
(() => {
  const view=document.createElement('section');view.id='statistics-view';view.className='view';
  view.innerHTML='<div class="overview-scope"><div><p class="eyebrow">ANÁLISE DO PATRIMÓNIO</p><h2>Estatísticas</h2><p data-stats-scope></p></div><label>Visualizar<select aria-label="Portfólio das estatísticas"></select></label></div><div data-stats-content></div>';
  document.querySelector('.main-content').appendChild(view);
  for(const [selector,cls] of [['.main-nav','nav-item'],['.mobile-nav','mobile-nav-item']]){
    const button=document.createElement('button');button.className=cls;button.dataset.view='statistics';button.innerHTML=cls==='nav-item'?'<span aria-hidden="true">📈</span> Estatísticas':'<span aria-hidden="true">📈</span><small>Estatísticas</small>';
    document.querySelector(selector+' [data-view="holdings"]').after(button);
    button.onclick=()=>{draw();nav('statistics');document.querySelector('#page-title').textContent='Estatísticas'};
  }
  const select=view.querySelector('select');
  select.onchange=()=>{const scope=document.querySelector('#portfolio-select');scope.value=select.value;scope.dispatchEvent(new Event('change'));nav('statistics');document.querySelector('#page-title').textContent='Estatísticas';draw()};
  function draw(){
    const scope=document.querySelector('#portfolio-select');select.innerHTML=scope.innerHTML;select.value=scope.value;
    const portfolios=combinedView?combinedPortfolios():[activePortfolio()];
    view.querySelector('[data-stats-scope]').textContent=combinedView?(activeCombination()?.name||'Combinado')+' · '+portfolios.length+' portfólios':activePortfolio().name;
    const data=portfolioStatistics(portfolios);
    const content=view.querySelector('[data-stats-content]');
    if(!data.length){content.innerHTML='<section class="panel"><h3>Ainda não há ativos</h3><p>Adiciona ativos a este portfólio para consultar as estatísticas.</p></section>';return}
    content.innerHTML=data.map(group=>{
      const format=n=>currencyMoney(n,group.currency),percent=n=>n===null?'—':pct(n,false);
      const metric=(label,value)=>`<article class="panel"><span class="muted-text">${esc(label)}</span><strong class="stats-number">${esc(value)}</strong></article>`;
      const list=(title,rows,concentration=false)=>`<section class="panel"><h3>${title}</h3>${rows.length?'<ol class="stats-list">'+rows.map(r=>`<li><div><strong>${esc(r.name)}</strong><small>${esc(r.portfolio)}</small></div><div><strong>${esc(concentration?percent(r.weight):format(r.gain))}</strong><small>${esc(concentration?format(r.current):percent(r.percent))}</small></div></li>`).join('')+'</ol>':'<p>Sem posições com resultado apurado.</p>'}</section>`;
      const athLabel=group.ath?.date?`ATH do fundo · ${dateFmt(group.ath.date)}`:'ATH do fundo';
      const bestDaily=group.bestDaily?`${format(group.bestDaily.difference)} · ${percent(group.bestDaily.value)}`:'Por apurar';
      const bestDailyLabel=group.bestDaily?.date?`Maior retorno diário · ${dateFmt(group.bestDaily.date)}`:'Maior retorno diário';
      const currentLabel=group.includesCash?'Valor atual · inclui cash':'Valor atual';
      return `<section class="stats-currency"><h3>${esc(group.currency)}</h3><div class="stats-grid">${metric(currentLabel,format(group.total))}${metric(athLabel,group.ath?format(group.ath.total):'Por apurar')}${metric(bestDailyLabel,bestDaily)}${metric('Posições',String(group.ranked.length))}${metric('Maior posição',percent(group.largest[0]?.weight??null))}${metric('Peso das 5 maiores',percent(group.topFive))}${metric('Resultado acumulado',group.totals.resultKnown?format(group.totals.result):'Por apurar')}${metric('Realizado nas vendas',group.totals.missing?'Por apurar':format(group.totals.realized))}</div><section class="panel stats-distribution"><h3>Ganhos e perdas nas posições atuais</h3><p>${group.positive} positivas · ${group.negative} negativas · ${group.neutral} sem variação · ${group.unknown} por apurar</p></section><div class="stats-lists">${list('Maiores posições',group.largest.slice(0,5),true)}${list('Melhores resultados em euros',group.performance.slice(0,5))}${list('Piores resultados em euros',group.performance.slice().reverse().slice(0,5))}</div></section>`;
    }).join('')+'<p class="subcopy stats-footnote">Os rankings comparam o valor atual com o capital restante e incluem os custos de compra registados. A percentagem é sobre esse capital. Cada posição é apresentada com o seu portfólio; moedas diferentes são analisadas separadamente.</p>';
    const panel=document.createElement('section');panel.className='panel stats-months';panel.innerHTML='<h3>Melhores e piores meses</h3>';
    const history=datedPortfolioHistory(portfolios),now=new Date(),years=[...new Set(history.map(h=>Number(h.date.slice(0,4))))].filter(y=>y<=now.getFullYear());
    const positions=portfolios.flatMap(p=>p.positions||[]);
    const months=data.length===1?years.flatMap(year=>monthlyReturns(positions,history,year===now.getFullYear()?now:new Date(year,11,31,12)).filter(m=>m.value!==null&&m.date?.slice(0,7)<chartDate(now).slice(0,7)).map(m=>({...m,year}))).sort((a,b)=>b.value-a.value):[];
    const note=document.createElement('p');note.className='subcopy';note.textContent=months.length?`Melhor: ${months[0].label} ${months[0].year} · ${pct(months[0].value)}. Pior: ${months.at(-1).label} ${months.at(-1).year} · ${pct(months.at(-1).value)}. Estimativas com base nas avaliações disponíveis; o mês em curso fica excluído.`:data.length>1?'Os retornos mensais não são agregados entre moedas diferentes.':'Ainda não há histórico suficiente para comparar meses anteriores.';panel.appendChild(note);
    const button=document.createElement('button');button.className='ghost-btn';button.textContent='Ver retornos mensais';button.onclick=()=>{nav('overview');document.querySelector('.monthly-heatmap-panel').scrollIntoView({block:'start',behavior:'smooth'})};panel.appendChild(button);content.appendChild(panel);
  }
  const previousRender=render;render=function(){previousRender();draw()};draw();
})();
