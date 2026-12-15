// Reconstruct only totals supported by an observation for every selected position.
function allocationPeriod(rows,range,now=new Date()){
  const today=chartDate(now),series=rows.map(({portfolio,position:p})=>{
    const values=new Map();
    for(const h of portfolio.history||[]){
      const match=h.assetId?h.assetId===p.id:(portfolio.positions||[]).filter(x=>x.name===p.name).length===1&&h.title?.endsWith(' · '+p.name);
      if(match&&h.date<=today&&Number.isFinite(h.value)&&!values.has(h.date)&&!(p.accountingCash&&h.transactionId))values.set(h.date,h.value);
    }
    if(p.date&&p.date<=today)values.set(p.date,Number(p.current)||0);
    return [...values].sort((a,b)=>a[0].localeCompare(b[0]));
  });
  const dates=[...new Set(series.flatMap(s=>s.map(p=>p[0])))].sort();
  const history=dates.flatMap(date=>{
    const observations=series.map(s=>s.filter(p=>p[0]<=date).at(-1));
    return observations.every(Boolean)?[{date,total:observations.reduce((sum,p)=>sum+p[1],0)}]:[];
  }).reverse();
  const positions=rows.map(({portfolio,position:p})=>({...p,transactions:(p.transactions||[]).map(t=>({...t,settlement:rows.some(r=>r.portfolio===portfolio&&r.position.accountingCash&&r.position.currency===p.currency)?t.settlement:'external'}))}));
  const period=portfolioPeriod(positions,history,range,now);
  const sales=rows.flatMap(r=>r.position.transactions||[]).filter(t=>['sell','withdrawal'].includes(t.type)&&t.date>=period.cutoff&&t.date<=today);
  period.realized=sales.some(t=>transactionRealized(t)===null)?null:sales.reduce((sum,t)=>sum+transactionRealized(t),0);
  period.profit=period.reason?null:period.end.value-period.baseline.value-period.netFlows;
  return period;
}
(() => {
  const normalise=name=>String(name||'Sem nome').trim().replace(/\s+/g,' ').normalize('NFC').toLocaleLowerCase('pt-PT');
  const dialog=document.createElement('dialog');dialog.className='valuation-dialog company-dialog';dialog.setAttribute('aria-labelledby','company-title');
  dialog.innerHTML='<div class="company-heading"><h2 id="company-title"></h2><button type="button" class="ghost-btn" aria-label="Fechar detalhes">✕</button></div><p data-company-scope></p><div class="company-ranges" aria-label="Período dos detalhes"></div><div data-company-content></div>';
  document.body.appendChild(dialog);dialog.querySelector('button').onclick=()=>dialog.close();
  const amount=(value,currency)=>new Intl.NumberFormat('pt-PT',{style:'currency',currency}).format(value);
  let selectedRange='current',selectedMatches=[];
  const ranges={current:'Posição atual',ytd:'YTD',month:'Mês',week:'Semana','1y':'1Y','3y':'3Y','5y':'5Y'};
  const rangeControls=dialog.querySelector('.company-ranges');
  rangeControls.innerHTML=Object.entries(ranges).map(([key,label])=>`<button type="button" class="ghost-btn" data-detail-range="${key}" aria-pressed="${key===selectedRange}">${label}</button>`).join('');
  rangeControls.onclick=event=>{const b=event.target.closest('[data-detail-range]');if(!b)return;selectedRange=b.dataset.detailRange;rangeControls.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button===b)));drawDetails()};
  function metrics(rows,currency){
    const positions=rows.map(r=>r.position);
    if(selectedRange!=='current'){
      const period=allocationPeriod(rows,selectedRange),format=value=>value===null?'—':amount(value,currency);
      const items=[['Valor na primeira avaliação do período',period.baseline?format(period.baseline.value):'—'],['Valor na última avaliação',period.end?format(period.end.value):'—'],['Resultado ajustado aos movimentos',format(period.profit)],['Rentabilidade estimada · '+ranges[selectedRange],period.change===null?'—':pct(period.change)],['Realizado no período selecionado',period.realized===null?'Por reconciliar':format(period.realized)]];
      const status=period.reason||`${dateFmt(period.baseline.date)} → ${dateFmt(period.end.date)}${period.partial?' · Histórico parcial':''}`;
      return '<p class="company-period-status">'+esc(status)+'</p><dl class="company-metrics">'+items.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')+'</dl>';
    }
    const current=positions.reduce((sum,p)=>sum+Number(p.current||0),0),invested=positions.reduce((sum,p)=>sum+Number(p.invested||0),0),gain=current-invested;
    const accounting=accountingTotals(positions),profit=value=>amount(value,currency);
    const items=[['Valor atual',profit(current)],['Capital nas posições',accounting.basisUnknown?'Por apurar':profit(invested)],['Ganho / perda por realizar',accounting.basisUnknown?'Por apurar':profit(gain)],['Rentabilidade das posições atuais',!accounting.basisUnknown&&invested>0?pct(gain/invested*100):'—'],['Resultado realizado registado',accounting.missing?'Por reconciliar':profit(accounting.realized)],['Resultado registado total',!accounting.resultKnown?'Por reconciliar':profit(accounting.result)]];
    return '<dl class="company-metrics">'+items.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')+'</dl>';
  }
  function drawDetails(){
    const currencies=[...new Set(selectedMatches.map(({position:p})=>p.currency||'EUR'))];
    dialog.querySelector('[data-company-content]').innerHTML=currencies.map(currency=>{
      const rows=selectedMatches.filter(({position:p})=>(p.currency||'EUR')===currency);
      return `<section><h3>${esc(currency)}</h3>${metrics(rows,currency)}<h3>Por portfólio</h3>${rows.map(({portfolio,position:p})=>{
        const units=Number(p.units),avg=!p.costBasisUnknown&&p.units!=null&&units>0?amount(Number(p.invested||0)/units,currency):'—';
        return `<article class="company-position"><h4>${esc(portfolio.name)}</h4><p>${esc(p.name)} · ${esc(defaultSector(p))}</p>${metrics([{portfolio,position:p}],currency)}<p>UP: ${p.units==null?'—':esc(p.units)} · Preço médio / UP: ${esc(avg)}</p><p>Última avaliação: ${p.date?esc(dateFmt(p.date)):'Sem data'}</p></article>`;
      }).join('')}</section>`;
    }).join('')+'<p class="company-footnote">Na posição atual, a rentabilidade compara valor e capital. Nos períodos, é estimada com ajuste aos movimentos e depende das avaliações guardadas. Mês e semana são períodos móveis. UP e preço médio referem-se à posição atual. Os resultados realizados são apresentados separadamente e incluem os custos registados. Posições eliminadas não estão incluídas neste detalhe. Moedas diferentes são apresentadas separadamente.</p>';
  }
  document.querySelector('#legend').addEventListener('click',event=>{
    const button=event.target.closest('[data-company],[data-sector]');if(!button)return;
    const sector=button.hasAttribute('data-sector');
    const name=sector?button.dataset.sector:button.dataset.company,portfolios=combinedView?combinedPortfolios():[activePortfolio()];
    const matches=portfolios.flatMap(portfolio=>(portfolio.positions||[]).filter(p=>sector?defaultSector(p)===name:normalise(p.name)===normalise(name)).map(position=>({portfolio,position})));
    if(!matches.length)return;
    dialog.querySelector('#company-title').textContent=sector?'Setor · '+name:name;
    dialog.querySelector('[data-company-scope]').textContent=(combinedView?'Portfólios incluídos no combinado':activePortfolio().name)+' · '+matches.length+' posições';
    selectedMatches=matches;drawDetails();
    dialog.showModal();dialog.querySelector('button').focus();
  });
})();
