(() => {
  const summary=document.createElement('section');summary.className='accounting-summary panel';
  summary.innerHTML='<h3>Resultado do portfólio</h3><div class="accounting-metrics"><div><span>Realizado nas vendas</span><strong data-realized></strong></div><div><span>Por realizar</span><strong data-unrealized></strong></div><div><span>Capital externo líquido · reconstituído</span><strong data-capital></strong></div></div><p data-accounting-status></p>';
  document.querySelector('#overview-view .summary-grid').after(summary);
  const dividendCell=document.createElement('div');dividendCell.innerHTML='<span>Dividendos líquidos acumulados</span><strong data-dividends></strong>';summary.querySelector('.accounting-metrics').appendChild(dividendCell);
  const dailyReturnElement=document.createElement('div');dailyReturnElement.id='daily-return';dailyReturnElement.className='daily-return';dailyReturnElement.setAttribute('aria-live','polite');dailyReturnElement.textContent='Diário: aguardando 2 registos';document.querySelector('#total-gain').after(dailyReturnElement);
  const controls=document.createElement('section');controls.className='panel cash-controls';
  controls.innerHTML='<div><h3>Dinheiro disponível</h3><p>As vendas internas creditam este saldo. As compras com este saldo não são novos aportes.</p><strong data-cash></strong></div><button class="ghost-btn" data-manage-cash>Entrada / saída de dinheiro</button>';
  document.querySelector('#holdings-view .holdings-tools').after(controls);
  const dialog=document.createElement('dialog');dialog.className='valuation-dialog';dialog.setAttribute('aria-label','Movimentar dinheiro');
  dialog.innerHTML='<h2>Dinheiro disponível</h2><form><label>Movimento<select name="kind"><option value="deposit">Entrada de capital externo</option><option value="cash-withdrawal">Retirar dinheiro do portfólio</option></select></label><label>Moeda<select name="currency"><option>EUR</option><option>USD</option></select></label><label>Valor<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Data<input name="date" type="date" required></label><p class="valuation-error" role="alert" hidden></p><div class="valuation-actions"><button type="button" class="ghost-btn">Cancelar</button><button type="submit" class="primary-btn">Guardar movimento</button></div></form>';
  document.body.appendChild(dialog);
  const form=dialog.querySelector('form'),field=name=>form.elements.namedItem(name),error=dialog.querySelector('.valuation-error');
  function openCash(){if(combinedView){toast('Seleciona um portfólio em Ativos.');return}field('amount').value='';field('date').value=chartDate(new Date());error.hidden=true;dialog.showModal()}
  controls.querySelector('button').onclick=openCash;dialog.querySelector('[type=button]').onclick=()=>dialog.close();
  form.onsubmit=event=>{event.preventDefault();if(combinedView||!form.reportValidity())return;
    const amount=Number(field('amount').value),type=field('kind').value,currency=field('currency').value,date=field('date').value;
    if(!Number.isFinite(amount)||amount<=0)return;
    const before=JSON.stringify(state);
    try{
      applyCash(type==='deposit'?amount:-amount,currency,date);
      const cash=availableCash(currency),t={id:crypto.randomUUID(),type,amount,cost:0,date,currency,settlement:'external',accountingVersion:1};cash.transactions.push(t);
      state.history.unshift({id:crypto.randomUUID(),assetId:cash.id,transactionId:t.id,title:type==='deposit'?'Entrada de capital externo':'Saída de dinheiro',detail:currency,value:amount,date,total:state.positions.reduce((s,p)=>s+Number(p.current||0),0)});
      save();dialog.close();render();toast('Movimento guardado');
    }catch(cause){state=JSON.parse(before);const p=activePortfolio();state.positions=p.positions;state.history=p.history;error.textContent=cause.message;error.hidden=false}
  };
  const originalOpen=openModal;openModal=function(id){if(state.positions.find(p=>p.id===id)?.accountingCash){openCash();return}originalOpen(id)};
  document.querySelector('#holdings-body').addEventListener('click',event=>{const b=event.target.closest('[data-valuation]');if(b&&state.positions.find(p=>p.id===b.dataset.valuation)?.accountingCash){event.preventDefault();event.stopImmediatePropagation();openCash()}},true);
  function update(){
    const portfolios=combinedView?combinedPortfolios():[activePortfolio()];
    const archive=portfolios.flatMap(p=>p.archivedTransactions||[]),totals=accountingTotals(state.positions,archive,confirmedPortfolioCapital(portfolios));
    const formatted=value=>(value>=0?'+ ':'')+money(value);
    summary.querySelector('[data-realized]').textContent=totals.missing?'Por reconciliar':formatted(totals.realized);
    summary.querySelector('[data-unrealized]').textContent=totals.basisUnknown?'Por apurar':formatted(totals.unrealized);
    summary.querySelector('[data-capital]').textContent=totals.netCapital===null?'—':money(totals.netCapital);
    summary.querySelector('[data-dividends]').textContent=formatted(totals.dividends);
    summary.querySelector('[data-capital]').previousElementSibling.textContent=totals.confirmedCapital?'Capital externo líquido · confirmado':'Capital externo líquido · reconstituído';
    summary.querySelector('[data-accounting-status]').textContent=totals.missing?`${totals.missing} vendas/levantamentos sem custo de aquisição. Em Histórico → Editar registo, indica o custo da parte vendida. A divisão entre realizado e por realizar fica por apurar; o resultado conjunto é mostrado quando o capital total está identificado.`:'Resultado acumulado = realizado + por realizar. O reinvestimento preserva o resultado da venda.';
    summary.querySelector('[data-accounting-status]').textContent+=' Os dividendos líquidos integram o resultado acumulado.'+(totals.historicalResultOnly?' As vendas antigas têm apenas o resultado registado: o retorno percentual desde o início fica por apurar por faltar o capital dessas operações.':'');
    if(totals.confirmedCapital)summary.querySelector('[data-accounting-status]').textContent='Resultado acumulado = valor atual − capital externo líquido confirmado + dividendos recebidos fora do portfólio. As transferências entre ativos não são novas entradas de capital. A divisão entre realizado e por realizar depende dos custos registados.';
    if(totals.basisUnknown)document.querySelector('#invested-value').textContent='Por apurar';
    document.querySelectorAll('#holdings-body tr,#positions-body tr').forEach(row=>{const p=state.positions.find(p=>p.id===row.dataset.positionId);if(!p?.costBasisUnknown)return;[...row.cells].forEach(cell=>{if(['INVESTIDO','GANHO / PERDA','VARIAÇÃO'].includes(cell.dataset.label)){cell.textContent='Por apurar';cell.classList.remove('positive','negative')}})});
    const actionScope=!combinedView&&String(activePortfolio()?.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()==='acoes',valuationPositions=state.positions.filter(p=>!actionScope||!(p.accountingCash||p.type==='cash')),summaryText=document.querySelector('#total-value')?.textContent||'',summaryNumber=Number(summaryText.replace(/[^0-9,-]/g,'').replace(',','.')),valuationTotal=Number.isFinite(summaryNumber)?summaryNumber:valuationPositions.reduce((sum,p)=>sum+Number(p.current||0),0),valuationCapital=valuationPositions.reduce((sum,p)=>sum+Number(p.invested||0),0),valuationGain=valuationTotal-valuationCapital,gain=document.querySelector('#total-gain');gain.textContent=(valuationGain>=0?'+ ':'')+money(valuationGain)+' · valorização total';gain.classList.toggle('negative',valuationGain<0);
    const dailyPortfolios=combinedView?combinedPortfolios().map(valuationPortfolio):[valuationPortfolio(activePortfolio())],portfolioHistory=datedPortfolioHistory(dailyPortfolios),dailyPositions=dailyPortfolios.flatMap(p=>p.positions||[]),dailySeries=dailyReturnSeries([...dailyPositions,{current:0,transactions:dailyPortfolios.flatMap(p=>p.archivedTransactions||[])}],portfolioHistory),daily=dailySeries.at(-1);
    dailyReturnElement.textContent=daily?`Diário: ${formatted(daily.difference)} · ${daily.value===null?'—':pct(daily.value)}`:'Diário: aguardando 2 registos';dailyReturnElement.classList.toggle('negative',!!daily&&daily.difference<0);dailyReturnElement.classList.toggle('positive',!!daily&&daily.difference>=0);dailyReturnElement.title=daily?`Diferença entre ${dateFmt(daily.previousDate)} e ${dateFmt(daily.date)}`:'São necessários dois registos com valor total.';
    controls.querySelector('[data-cash]').textContent=['EUR','USD'].map(currency=>currency+': '+(hideCurrencyValues?'••••':new Intl.NumberFormat('pt-PT',{minimumFractionDigits:2}).format(Number(availableCash(currency)?.current||0)))).join(' · ');
    controls.querySelector('button').disabled=combinedView;
  }
  const originalRender=render;render=function(){originalRender();update()};update();
})();
