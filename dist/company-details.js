(() => {
  const normalise=name=>String(name||'Sem nome').trim().replace(/\s+/g,' ').normalize('NFC').toLocaleLowerCase('pt-PT');
  const dialog=document.createElement('dialog');dialog.className='valuation-dialog company-dialog';dialog.setAttribute('aria-labelledby','company-title');
  dialog.innerHTML='<div class="company-heading"><h2 id="company-title"></h2><button type="button" class="ghost-btn" aria-label="Fechar detalhes">✕</button></div><p data-company-scope></p><div data-company-content></div>';
  document.body.appendChild(dialog);dialog.querySelector('button').onclick=()=>dialog.close();
  const amount=(value,currency)=>new Intl.NumberFormat('pt-PT',{style:'currency',currency}).format(value);
  function metrics(positions,currency){
    const current=positions.reduce((sum,p)=>sum+Number(p.current||0),0),invested=positions.reduce((sum,p)=>sum+Number(p.invested||0),0),gain=current-invested;
    const accounting=accountingTotals(positions),profit=value=>amount(value,currency);
    const items=[['Valor atual',profit(current)],['Capital nas posições',profit(invested)],['Ganho / perda por realizar',profit(gain)],['Rentabilidade das posições atuais',invested>0?pct(gain/invested*100):'—'],['Resultado realizado registado',accounting.missing?'Por reconciliar':profit(accounting.realized)],['Resultado registado total',accounting.missing?'Por reconciliar':profit(accounting.result)]];
    return '<dl class="company-metrics">'+items.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')+'</dl>';
  }
  document.querySelector('#legend').addEventListener('click',event=>{
    const button=event.target.closest('[data-company],[data-sector]');if(!button)return;
    const sector=button.hasAttribute('data-sector');
    const name=sector?button.dataset.sector:button.dataset.company,portfolios=combinedView?state.portfolios.filter(p=>p.includeCombined===true):[activePortfolio()];
    const matches=portfolios.flatMap(portfolio=>(portfolio.positions||[]).filter(p=>sector?defaultSector(p)===name:normalise(p.name)===normalise(name)).map(position=>({portfolio,position})));
    if(!matches.length)return;
    dialog.querySelector('#company-title').textContent=sector?'Setor · '+name:name;
    dialog.querySelector('[data-company-scope]').textContent=(combinedView?'Portfólios incluídos no combinado':activePortfolio().name)+' · '+matches.length+' posições';
    const currencies=[...new Set(matches.map(({position:p})=>p.currency||'EUR'))];
    dialog.querySelector('[data-company-content]').innerHTML=currencies.map(currency=>{
      const rows=matches.filter(({position:p})=>(p.currency||'EUR')===currency);
      return `<section><h3>${esc(currency)}</h3>${metrics(rows.map(r=>r.position),currency)}<h3>Por portfólio</h3>${rows.map(({portfolio,position:p})=>{
        const units=Number(p.units),avg=p.units!=null&&units>0?amount(Number(p.invested||0)/units,currency):'—';
        return `<article class="company-position"><h4>${esc(portfolio.name)}</h4><p>${esc(p.name)} · ${esc(defaultSector(p))}</p>${metrics([p],currency)}<p>UP: ${p.units==null?'—':esc(p.units)} · Preço médio / UP: ${esc(avg)}</p><p>Última avaliação: ${p.date?esc(dateFmt(p.date)):'Sem data'}</p></article>`;
      }).join('')}</section>`;
    }).join('')+'<p class="company-footnote">A rentabilidade compara o valor atual com o capital das posições listadas. Os resultados realizados são apresentados separadamente e incluem os custos registados. Posições eliminadas não estão incluídas neste detalhe. Moedas diferentes são apresentadas separadamente.</p>';
    dialog.showModal();dialog.querySelector('button').focus();
  });
})();
