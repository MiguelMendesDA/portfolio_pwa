// Transactions are the source for operation dates; activity entries retain valuations.
function portfolioHistoryEntries(positions, history) {
  const used = new Set(), entries = [];
  const titles = {buy:'Compra',sell:'Venda',withdrawal:'Levantamento'};
  for (const asset of positions) {
    for (const transaction of asset.transactions || []) {
      if(transaction.hiddenFromHistory||transaction.excludedFromCalculations)continue;
      const title = `${transaction.subtype === 'tranche' ? 'Tranche' : titles[transaction.type] || 'Operação'} · ${asset.name}`;
      const activity = history.find(h => !used.has(h) && (
        transaction.id && h.transactionId === transaction.id ||
        !h.transactionId && h.title === title && h.date === transaction.date &&
        h.detail?.startsWith(formatMoney(transaction.amount))
      ));
      if (activity) used.add(activity);
      entries.push({asset,transaction,activity,date:transaction.date,title,
      detail:`${money(transaction.amount)} · Custos: ${money(transaction.cost)}${transaction.units != null ? ` · ${transaction.units} UP` : ''}${['sell','withdrawal'].includes(transaction.type)?' · Resultado realizado: '+(transactionRealized(transaction)===null?'por reconciliar':money(transactionRealized(transaction))):''}`});
    }
  }
  for (const activity of history) {
    if (used.has(activity)||positions.some(p=>(p.transactions||[]).some(t=>t.hiddenFromHistory&&t.id===activity.transactionId))) continue;
    const matches = positions.filter(p => activity.assetId ? p.id === activity.assetId : activity.title?.endsWith(' · '+p.name));
    entries.push({asset:matches.length === 1 ? matches[0] : null,activity,date:activity.date,
      title:activity.title,detail:`${activity.detail || ''} · ${money(activity.value)}`});
  }
  return entries.sort((a,b) => String(b.date).localeCompare(String(a.date)));
}

let showAssetHistory;
(() => {
  const toolbar = document.createElement('div');
  toolbar.className = 'asset-toolbar history-toolbar';
  toolbar.innerHTML = '<label>Ativo<select aria-label="Filtrar histórico por ativo"></select></label><p class="asset-results" aria-live="polite"></p>';
  document.querySelector('#history-list').before(toolbar);
  const filter = toolbar.querySelector('select');
  let portfolioId, entries = [], selected;
  const dialog = document.createElement('dialog');
  dialog.className = 'valuation-dialog';
  dialog.setAttribute('aria-labelledby','history-edit-title');
  dialog.innerHTML = `<h2 id="history-edit-title">Editar registo</h2><p class="history-edit-name"></p>
    <form><label><span id="history-date-label">Data da operação</span><input name="date" type="date" required></label>
    <label>Valor do registo<input name="amount" type="number" min="0" step="0.01" required></label>
    <label data-transaction>Custos da operação<input name="cost" type="number" min="0" step="0.01"></label>
    <label data-units>Quantidade de UP da operação<input name="units" type="number" min="0.000001" step="any"></label>
    <label data-sale-settlement>Destino do dinheiro da venda<select name="settlement"><option value="keep">Manter registo antigo</option><option value="cash">Dinheiro disponível no portfólio</option><option value="external">Dinheiro retirado do portfólio</option></select><small>Ao mudar uma saída para dinheiro interno, o valor líquido é creditado no saldo disponível. Não altera a posição vendida.</small></label><label data-cost-basis>Custo de aquisição da parte vendida<input name="costBasis" type="number" min="0" step="0.01"><small>Inclui os custos de compra atribuídos à parte vendida. Obrigatório para apurar o resultado realizado.</small></label><label>Notas<input name="note" maxlength="500"></label>
    <p>Esta edição corrige o histórico. Confirma abaixo o capital, as UP e o valor atual após a correção. Nas operações internas, a diferença é também aplicada ao dinheiro disponível.</p>
    <label data-position>Capital investido atual<input name="invested" type="number" min="0" step="0.01"></label>
    <label data-position-value>Valor atual da posição<input name="positionValue" type="number" min="0" step="0.01"></label><label data-current-units>UP atuais<input name="positionUnits" type="number" min="0" step="any"></label>
    <p class="valuation-error" role="alert" hidden></p>
    <div class="valuation-actions"><button type="button" class="ghost-btn danger-btn" data-delete-history>Eliminar registo</button><button type="button" class="ghost-btn" data-cancel>Cancelar</button><button type="submit" class="primary-btn">Guardar alterações</button></div></form>`;
  document.body.appendChild(dialog);
  const form = dialog.querySelector('form');
  const input = name => form.elements.namedItem(name);
  const error = dialog.querySelector('.valuation-error');
  function draw() {
    if (portfolioId !== state.activePortfolioId) {filter.value='';portfolioId=state.activePortfolioId}
    const value = filter.value;
    filter.innerHTML = '<option value="">Todos os ativos</option>'+state.positions.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    filter.value = state.positions.some(p=>p.id===value) ? value : '';
    entries = portfolioHistoryEntries(state.positions,state.history || []);
    for(const t of activePortfolio().archivedTransactions||[]){if(t.excludedFromCalculations||t.hiddenFromHistory||t.manualIncome)continue;entries.push({transaction:t,archived:true,date:t.date,title:'Operação arquivada · '+({buy:'Compra',sell:'Venda',withdrawal:'Levantamento'}[t.type]||t.type),detail:money(t.amount)})}
    entries=entries.filter(e=>!filter.value||e.asset?.id===filter.value).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    toolbar.querySelector('p').textContent = `${entries.length} registos · Mais recentes primeiro`;
    document.querySelector('#history-list').innerHTML = entries.length ? entries.map((e,i)=>`<article class="history-entry"><div class="history-date"><small>${e.transaction?'Data da operação':'Data do registo'}</small><strong>${esc(e.date ? dateFmt(e.date) : 'Sem data')}</strong></div><div class="history-marker"></div><div><h4>${esc(e.title)}</h4><p>${esc(displayCurrencyText(e.detail))}</p>${e.transaction?.note?`<p>${esc(displayCurrencyText(e.transaction.note))}</p>`:''}<button type="button" class="text-btn" data-history-edit="${i}">Editar registo</button> <button type="button" class="text-btn danger-btn" data-history-delete="${i}">Eliminar registo</button></div></article>`).join('') : '<p>Ainda não existem registos para este ativo.</p>';
  }
  function removeEntry(entry) {
    if(combinedView || !entry)return;
    const {asset,transaction,activity}=entry;
    if(transaction&&!entry.archived && (!state.positions.includes(asset) || !asset.transactions?.includes(transaction)))return;
    if(!transaction && !(state.history || []).includes(activity))return;
    if(!confirm(`Eliminar “${entry.title}” de ${entry.date ? dateFmt(entry.date) : 'data desconhecida'}?\n\nA operação deixa de contar no histórico e no retorno. Se afetar o dinheiro disponível, o saldo será também revertido.`))return;
    const previousHistory=state.history, previousTransactions=asset?.transactions;
    const previousHidden=transaction?.hiddenFromHistory,previousExcluded=transaction?.excludedFromCalculations;
    const cash=transaction&&typeof availableCash==='function'?availableCash(transaction.currency||asset?.currency):null;
    const previousCash=cash?{current:cash.current,invested:cash.invested,date:cash.date,excludedCashAdjusted:cash.excludedCashAdjusted}:null;
    if(transaction&&cash){
      const delta=Number(transactionCash(transaction))||0;
      if(delta){cash.current=Math.max(0,roundMoney(Number(cash.current||0)-delta));cash.invested=cash.current;cash.excludedCashAdjusted=roundMoney(Number(cash.excludedCashAdjusted||0)+delta)}
    }
    if(transaction){transaction.hiddenFromHistory=true;transaction.excludedFromCalculations=true}
    state.history=(state.history || []).filter(h=>h!==activity && !(transaction?.id && h.transactionId===transaction.id));
    try {save()} catch {
      state.history=previousHistory;
      if(transaction){if(asset)asset.transactions=previousTransactions;transaction.hiddenFromHistory=previousHidden;transaction.excludedFromCalculations=previousExcluded;}
      if(cash&&previousCash)Object.assign(cash,previousCash);
      activePortfolio().history=previousHistory;
      toast('Não foi possível guardar a eliminação. Tenta novamente.');return;
    }
    if(selected===entry){selected=null;dialog.close()}
    render();toast('Registo eliminado');
  }
  dialog.querySelector('[data-delete-history]').onclick=()=>removeEntry(selected);
  filter.onchange = draw;
  showAssetHistory = id => {if(combinedView)return;nav('history');draw();filter.value=id;draw()};
  document.querySelector('#history-list').addEventListener('click', event => {
    const remove=event.target.closest('[data-history-delete]');
    if(remove){removeEntry(entries[Number(remove.dataset.historyDelete)]);return}
    const button = event.target.closest('[data-history-edit]');
    if (!button || combinedView) return;
    selected = entries[Number(button.dataset.historyEdit)];
    if(selected?.archived){toast('Operação de um ativo eliminado. Podes eliminar este registo ou registar o resultado correto em Ativos.');return}
    const {transaction:t,activity:h,asset} = selected;
    dialog.querySelector('.history-edit-name').textContent = selected.title;
    dialog.querySelector('#history-date-label').textContent = t ? 'Data da operação' : 'Data do registo';
    input('date').value = selected.date || '';
    input('amount').value = t ? t.amount : h.value;
    input('cost').value = t?.cost || 0;
    input('costBasis').value=t?.costBasisReleased??'';
    dialog.querySelector('[data-sale-settlement]').hidden=t?.type!=='sell';input('settlement').disabled=t?.type!=='sell';input('settlement').value=t?.settlement||'keep';
    const needsBasis=!!t&&['sell','withdrawal'].includes(t.type);dialog.querySelector('[data-cost-basis]').hidden=!needsBasis;input('costBasis').disabled=!needsBasis;input('costBasis').required=false;
    input('units').value = t?.units ?? '';
    input('note').value = t ? t.note || '' : h.detail || '';
    input('invested').value = asset?.invested ?? '';
    input('positionValue').value=asset?.current??'';
    input('positionUnits').value = asset?.units ?? '';
    for(const [selector,visible] of [['[data-transaction]',!!t],['[data-units]',t?.units!=null],['[data-position]',!!asset&&!asset.accountingCash],['[data-current-units]',asset?.units!=null],['[data-position-value]',!!asset&&!asset.accountingCash]]) {
      const label=dialog.querySelector(selector);label.hidden=!visible;label.querySelector('input').disabled=!visible;
    }
    error.hidden=true;dialog.showModal();input('date').focus();
  });
  dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    if(combinedView || !selected || !form.reportValidity())return;
    const {transaction:t,activity:h,asset} = selected;
    if(asset && !state.positions.includes(asset))return;
    const numbers=['amount','cost','units','invested','positionUnits','positionValue'].filter(k=>!input(k).disabled);
    if(numbers.some(k=>input(k).value==='' || !Number.isFinite(Number(input(k).value)) || Number(input(k).value)<0)) {
      error.textContent='Preenche os valores com números válidos.';error.hidden=false;return;
    }
    let remainingBasis=Number(input('invested').value);
    if(t?.basisUnallocated&&input('costBasis').value!==''&&remainingBasis===Number(asset.invested)){remainingBasis-=Number(input('costBasis').value);if(remainingBasis<0){error.textContent='O custo da parte vendida excede o capital registado.';error.hidden=false;return}}
    const manualBasisChange=asset&&Number(input('invested').value)!==Number(asset.invested);
    const date=input('date').value, amount=Number(input('amount').value), note=input('note').value.trim();
    const settlement=t?.type==='sell'&&input('settlement').value!=='keep'?input('settlement').value:t?.settlement;
    if(t?.type==='sell'&&Number(input('cost').value)>amount){error.textContent='Os custos não podem exceder o valor da venda.';error.hidden=false;return}
    if(t?.accountingVersion||(t?.type==='sell'&&settlement==='cash')){
      const revised={...t,amount,cost:Number(input('cost').value),settlement};
      try{applyCash(transactionCash(revised)-transactionCash(t),t.currency||asset.currency,date)}catch(cause){error.textContent=cause.message;error.hidden=false;return}
    }
    if(t) {
      if(t.type==='sell'&&settlement){t.settlement=settlement;if(settlement==='cash'){t.accountingVersion=1;t.currency=t.currency||asset.currency}}
      if(!input('costBasis').disabled){t.costBasisReleased=input('costBasis').value===''?null:Number(input('costBasis').value);if(t.costBasisReleased!==null)delete t.basisUnallocated;}
      Object.assign(t,{date,amount,cost:Number(input('cost').value),note,editedAt:new Date().toISOString()});
      if(t.units!=null)t.units=Number(input('units').value);
      if(h){h.date=date;h.detail=`${formatMoney(amount)} · Custos: ${formatMoney(t.cost)}${t.units!=null?' · '+t.units+' UP':''}`}
    } else {h.date=date;h.value=amount;h.detail=note;h.editedAt=new Date().toISOString()}
    // A snapshot total cannot be reconstructed from a corrected historical record.
    if(h)delete h.total;
    if(asset&&!asset.accountingCash){asset.costBasisUnknown=(asset.transactions||[]).some(t=>transactionRealized(t)===null);asset.current=Number(input('positionValue').value);asset.invested=remainingBasis;if(manualBasisChange){asset.costBasisUnknown=false;(asset.transactions||[]).forEach(t=>delete t.basisUnallocated)}if(asset.units!=null)asset.units=Number(input('positionUnits').value);
      if(t?.type==='buy' && asset.purchaseDate===selected.date)asset.purchaseDate=(asset.transactions||[]).filter(x=>x.type==='buy').map(x=>x.date).sort()[0] || date;
    }
    save();dialog.close();render();toast('Registo corrigido');
  };
  const commitHistory=form.onsubmit;
  form.onsubmit=function(event){const before=JSON.stringify(state);try{commitHistory.call(form,event)}catch(cause){event.preventDefault();state=JSON.parse(before);const portfolio=activePortfolio();state.positions=portfolio.positions;state.history=portfolio.history;try{localStorage.setItem(KEY,before)}catch{}error.textContent='Não foi possível guardar a correção. Fecha e volta a abrir este registo.';error.hidden=false;selected=null;}};
  const previousRender=render;
  render=function(){previousRender();draw()};
  draw();
})();
