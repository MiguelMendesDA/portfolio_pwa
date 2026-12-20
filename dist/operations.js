(() => {
  const form = document.querySelector('#position-form');
  const invested = document.querySelector('#asset-invested');
  const current = document.querySelector('#asset-current');
  current.closest('label').firstChild.textContent = 'Valor atual total da posição';
  const fields = document.createElement('div');
  fields.innerHTML = `<label>Operação<select id="operation-kind"><option value="buy">Compra</option><option value="sell">Venda</option><option value="withdrawal">Levantamento</option><option value="edit">Atualizar posição</option></select></label><div class="form-row"><label>Registar por<select id="operation-mode"><option value="value">Valor</option><option value="units">UP</option></select></label><label id="operation-units-label">Quantidade de UP<input id="operation-units" type="number" min="0.000001" step="any" inputmode="decimal"></label></div><label id="operation-value-label">Valor total da operação<input id="operation-value" type="number" min="0.01" step="0.01" inputmode="decimal"></label><p id="operation-help" style="font-size:12px;color:#758076;margin:0"></p>`;
  fields.style.display='grid'; fields.style.gap='15px';
  const costLabel=document.createElement('label');costLabel.textContent='Custos da operação';const cost=document.createElement('input');cost.type='number';cost.min='0';cost.step='0.01';cost.inputMode='decimal';cost.placeholder='0,00';costLabel.appendChild(cost);fields.appendChild(costLabel);
  const dateLabel=document.createElement('label');dateLabel.textContent='Data da operação';dateLabel.htmlFor='operation-date';const operationDate=document.createElement('input');operationDate.id='operation-date';operationDate.name='operationDate';operationDate.type='date';operationDate.required=true;dateLabel.appendChild(operationDate);fields.querySelector('#operation-kind').closest('label').after(dateLabel);
  invested.closest('.form-row').before(fields);
  const kind=fields.querySelector('#operation-kind'), mode=fields.querySelector('#operation-mode'), units=fields.querySelector('#operation-units'), amount=fields.querySelector('#operation-value');
  const settlementLabel=document.createElement('label');settlementLabel.innerHTML='Origem / destino do dinheiro<select id="operation-settlement"><option value="external">Capital externo / retirar do portfólio</option><option value="cash">Dinheiro disponível no portfólio</option></select>';fields.querySelector('#operation-kind').closest('label').after(settlementLabel);
  const settlement=settlementLabel.querySelector('select');
  const balance=document.createElement('p');balance.id='operation-cash-balance';balance.setAttribute('aria-live','polite');settlementLabel.after(balance);
  function apartmentMode(){const position=state.positions.find(p=>p.id===document.querySelector('#position-id').value),apartment=position?.type==='apartment';const buyOption=kind.querySelector('[value="buy"]');if(buyOption)buyOption.textContent=apartment?'Pagamento de tranche':'Compra';return apartment}
  function showBalance(){const currency=document.querySelector('#asset-currency').value,amount=Number(availableCash(currency)?.current||0);balance.hidden=kind.value==='edit'||kind.value==='withdrawal';balance.textContent='Disponível neste portfólio: '+currencyMoney(amount,currency)+(kind.value==='buy'&&settlement.value==='cash'&&amount===0?' · Se a venda já foi registada, corrige o destino do dinheiro em Histórico → Editar registo.':'')}
  settlement.onchange=showBalance;document.querySelector('#asset-currency').addEventListener('change',showBalance);
  const investedLabel=invested.closest('label').firstChild;
  const oldOpen=openModal;
  let automaticBasis=false;
  const salePreview=document.createElement('p');salePreview.id='operation-sale-preview';salePreview.setAttribute('aria-live','polite');salePreview.hidden=true;fields.appendChild(salePreview);
  function updateSaleBasis(){
    const old=state.positions.find(p=>p.id===document.querySelector('#position-id').value);
    const calculation=kind.value==='sell'&&mode.value==='units'?saleByUnits(old,units.value,amount.value,Number(cost.value)||0):null;
    if(automaticBasis&&!calculation)invested.value='';
    automaticBasis=!!calculation;salePreview.hidden=!calculation;
    if(!calculation)return;
    invested.value=calculation.remainingCapital.toFixed(2);invested.readOnly=true;
    investedLabel.textContent='Capital investido restante (calculado pelas UP)';
    const format=value=>currencyMoney(value,document.querySelector('#asset-currency').value,{maximumFractionDigits:4});
    salePreview.textContent='Preço médio de compra: '+format(calculation.averageBuy)+'/UP · Preço de venda: '+format(calculation.averageSell)+'/UP · Ganho / perda após custos: '+format(calculation.realized);
    fields.querySelector('#operation-help').textContent='O custo das UP vendidas é calculado pelo preço médio de aquisição, incluindo custos de compra. O resultado da venda desconta também os custos desta operação. Confirma o valor atual total da posição restante.';
  }

  function refresh(){
    showBalance();
    const edit=kind.value==='edit',sale=kind.value==='sell',withdrawal=kind.value==='withdrawal';
    dateLabel.hidden=edit;operationDate.disabled=edit;operationDate.required=!edit;
    // A transaction has one date. The initial purchase and valuation dates belong to position editing.
    ['#asset-purchase-date','#asset-date'].forEach(selector=>{const input=document.querySelector(selector);input.closest('label').hidden=!edit;input.required=edit});
    settlement.options[0].textContent=sale?'Retirar valor líquido do portfólio':'Novo capital externo';settlement.options[1].textContent=sale?'Manter dinheiro disponível no portfólio':'Usar dinheiro disponível no portfólio';
    settlementLabel.hidden=edit||withdrawal;settlement.disabled=edit||withdrawal;
    if(withdrawal)mode.value='value';
    fields.querySelector('#operation-units-label').style.display=edit||withdrawal||mode.value!=='units'?'none':'';
    fields.querySelector('#operation-value-label').style.display=edit?'none':'';
    units.required=!edit&&!withdrawal&&mode.value==='units';amount.required=!edit;current.required=edit||sale||withdrawal;
    investedLabel.textContent=sale?'Capital investido restante (opcional)':withdrawal?'Capital investido restante':edit?'Capital investido':'Capital investido após compra';
    invested.required=!sale;invested.placeholder=sale?'Opcional — deixa vazio se não souberes':'0,00';
    invested.readOnly=!edit&&!sale&&!withdrawal;
    fields.querySelector('#operation-help').textContent=sale?'Introduz o capital investido restante após a venda.':withdrawal?'O capital investido é reduzido proporcionalmente para não contar o levantamento como desvalorização.':edit?'Atualiza o capital e o valor total da posição.':'O capital investido inclui o valor da compra e os custos.';
    const old=state.positions.find(p=>p.id===document.querySelector('#position-id').value);
    if(!edit&&!sale&&!withdrawal)invested.value=((Number(old?.invested)||0)+(Number(amount.value)||0)).toFixed(2);
    if(withdrawal&&old){
      const oldCurrent=Number(old.current)||0;
      const outflow=Math.min(oldCurrent,(Number(amount.value)||0)+(Number(cost.value)||0));
      current.value=Math.max(0,oldCurrent-outflow).toFixed(2);
      const remainingInvested=oldCurrent?((Number(old.invested)||0)*(oldCurrent-outflow)/oldCurrent):0;
      invested.value=Math.max(0,remainingInvested).toFixed(2);
    }
  }
  const refreshWithCosts=()=>{const apartment=apartmentMode();refresh();costLabel.style.display=kind.value==='edit'?'none':'';if(kind.value==='buy'){invested.value=(Number(invested.value)+(Number(cost.value)||0)).toFixed(2);fields.querySelector('#operation-value-label').firstChild.textContent=apartment?'Valor da tranche':'Valor total da operação';fields.querySelector('#operation-help').textContent=apartment?'Regista cada pagamento do apartamento como uma tranche. O capital investido será a soma das tranches.':'O capital investido inclui a compra e os custos. Sem avaliação, o valor atual será o anterior mais a compra.'}else if(kind.value==='sell'){fields.querySelector('#operation-value-label').firstChild.textContent='Valor total da operação';fields.querySelector('#operation-help').textContent='Se não souberes o capital investido restante, deixa o campo vazio. A divisão entre resultado realizado e por realizar fica por apurar. Confirma o valor atual após a venda. Escolhe se o valor líquido fica disponível no portfólio ou sai para o exterior. O lucro/perda realizado será preservado.'}else if(kind.value==='withdrawal'){fields.querySelector('#operation-help').textContent='O levantamento reduz o valor e o capital proporcionalmente; não é uma perda do fundo.'}updateSaleBasis()};
  kind.onchange=()=>{automaticBasis=false;settlement.value=kind.value==='sell'?'cash':availableCash(document.querySelector('#asset-currency').value)?.current>0?'cash':'external';const old=state.positions.find(p=>p.id===document.querySelector('#position-id').value);current.value=kind.value==='buy'?'':old?.current??'';invested.value=kind.value==='sell'?'':old?.invested??'';refreshWithCosts();current.placeholder=kind.value==='buy'?'Opcional: avaliação total após a compra':'Valor total da posição';if(kind.value==='buy')fields.querySelector('#operation-help').textContent='Reforço: o valor da compra e os custos são somados ao capital existente. Sem avaliação, o valor atual será o anterior mais a compra (sem custos).'};mode.onchange=refreshWithCosts;units.oninput=refreshWithCosts;amount.oninput=()=>{refreshWithCosts();if(kind.value==='sell'){const old=state.positions.find(p=>p.id===document.querySelector('#position-id').value);if(old)current.value=Math.max(0,Number(old.current)-(Number(amount.value)||0)).toFixed(2)}};cost.oninput=refreshWithCosts;
  document.querySelector('#asset-type').addEventListener('change',refreshWithCosts);
  openModal=function(id){automaticBasis=false;oldOpen(id);kind.value=id?'edit':'buy';kind.querySelector('[value="sell"]').disabled=!id;kind.querySelector('[value="withdrawal"]').disabled=!id;kind.querySelector('[value="edit"]').disabled=!id;mode.value='value';units.value='';amount.value='';cost.value='';settlement.value=availableCash(document.querySelector('#asset-currency').value)?.current>0?'cash':'external';operationDate.value=new Date().toLocaleDateString('en-CA');refreshWithCosts()};
  document.querySelector('#asset-purchase-date').addEventListener('change',()=>{if(!document.querySelector('#position-id').value)operationDate.value=document.querySelector('#asset-purchase-date').value});
  const previousSubmit=form.onsubmit;
  form.onsubmit=function(event){if(kind.value==='sell')updateSaleBasis();const id=document.querySelector('#position-id').value, old=state.positions.find(p=>p.id===id), operation=kind.value, value=Number(amount.value), qty=Number(units.value), fee=Number(cost.value)||0;if(operation==='buy'&&!current.value)current.value=(old?Number(old.current)+value:value).toFixed(2);if((operation==='sell'||operation==='withdrawal')&&!old){event.preventDefault();return}if(operation==='withdrawal'&&value+fee>Number(old.current)){event.preventDefault();amount.setCustomValidity('O levantamento e os custos não podem exceder o valor atual da posição.');amount.reportValidity();amount.setCustomValidity('');return}if(operation==='sell'&&Number(invested.value)>Number(old.invested)){event.preventDefault();invested.setCustomValidity('O capital restante não pode ser superior ao capital anterior.');invested.reportValidity();invested.setCustomValidity('');return}if(operation==='sell'&&mode.value==='units'&&old.units!=null&&qty>old.units){event.preventDefault();units.setCustomValidity('A quantidade vendida excede as UP registadas.');units.reportValidity();units.setCustomValidity('');return}if(operation!=='edit'){document.querySelector('#asset-date').value=operationDate.value;if(old){document.querySelector('#asset-purchase-date').value=old.purchaseDate||old.date}else{document.querySelector('#asset-purchase-date').value=operationDate.value}}const currency=document.querySelector('#asset-currency').value;
    if(operation==='sell'&&fee>value){event.preventDefault();toast('Os custos não podem exceder o valor da venda.');return}
    const transaction={id:crypto.randomUUID(),recordedAt:new Date().toISOString(),type:operation,subtype:operation==='buy'&&(old?.type||document.querySelector('#asset-type').value)==='apartment'?'tranche':undefined,mode:mode.value,units:mode.value==='units'?qty:null,amount:value,cost:fee,date:operationDate.value,currency,settlement:operation==='withdrawal'?'external':settlement.value,accountingVersion:1};
    const unknownBasis=operation==='sell'&&invested.value==='';
    if(operation==='sell'||operation==='withdrawal')transaction.costBasisReleased=unknownBasis||old?.costBasisUnknown?null:roundMoney(Number(old.invested)-Number(invested.value));
    if(unknownBasis){transaction.basisUnallocated=true;invested.value=old.invested}

    const cashDelta=transactionCash(transaction);
    if(operation!=='edit'&&Number(availableCash(currency)?.current||0)+cashDelta<-.001){event.preventDefault();toast('Saldo interno insuficiente. Se a venda já existe, corrige o destino em Histórico → Editar registo → Dinheiro disponível no portfólio.');return}
    const priorTransactions=Array.isArray(old?.transactions)?old.transactions.slice():[], priorUnits=old?.units;previousSubmit.call(form,event);const saved=id?state.positions.find(p=>p.id===id):state.positions[0];if(!saved)return;saved.transactions=priorTransactions;if(operation==='sell'){saved.costBasisUnknown=unknownBasis;if(old.costBasisUnknown&&!unknownBasis)saved.transactions.forEach(t=>delete t.basisUnallocated)}else if(operation==='edit'&&Number(saved.invested)!==Number(old.invested)){saved.costBasisUnknown=false;saved.transactions.forEach(t=>{if(t.basisUnallocated)delete t.basisUnallocated})}if(priorUnits!=null)saved.units=priorUnits;if(operation!=='edit'){saved.transactions.push(transaction);applyCash(cashDelta,currency,operationDate.value);if(operation==='withdrawal'){saved.invested=Number(invested.value);delete saved.units}if(mode.value==='units'&&(priorUnits!=null||!old)&&operation!=='withdrawal'){saved.units=(priorUnits||0)+(operation==='buy'?qty:-qty)}else if(mode.value==='value'&&old&&operation!=='withdrawal'){delete saved.units}if(state.history?.[0]){const title=operation==='buy'?(saved.type==='apartment'?'Tranche':'Compra'):operation==='sell'?'Venda':'Levantamento';state.history[0].transactionId=saved.transactions[saved.transactions.length-1].id;state.history[0].date=operationDate.value;state.history[0].title=`${title} · ${saved.name}`;state.history[0].detail=`${formatMoney(value)}${mode.value==='units'?' · '+qty+' UP':''}${fee?' · Custos: '+formatMoney(fee):''}`}if(state.history?.[0])state.history[0].total=state.positions.reduce((sum,p)=>sum+Number(p.current||0),0)}save();render()};
  const commitOperation=form.onsubmit;
  form.onsubmit=function(event){
    const before=JSON.stringify(state);
    try{commitOperation.call(form,event)}catch(error){
      event.preventDefault();state=JSON.parse(before);const portfolio=activePortfolio();state.positions=portfolio.positions;state.history=portfolio.history;
      try{localStorage.setItem(KEY,before)}catch{}
      toast('A operação não foi guardada. '+error.message);
    }
  };
})();
