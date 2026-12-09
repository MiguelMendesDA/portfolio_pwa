(() => {
  const form = document.querySelector('#position-form');
  const invested = document.querySelector('#asset-invested');
  const current = document.querySelector('#asset-current');
  current.closest('label').firstChild.textContent = 'Valor atual total da posição';
  const fields = document.createElement('div');
  fields.innerHTML = `<label>Operação<select id="operation-kind"><option value="buy">Compra</option><option value="sell">Venda</option><option value="withdrawal">Levantamento</option><option value="edit">Atualizar posição</option></select></label><div class="form-row"><label>Registar por<select id="operation-mode"><option value="value">Valor</option><option value="units">UP</option></select></label><label id="operation-units-label" hidden>Quantidade de UP<input id="operation-units" type="number" min="0.000001" step="any" inputmode="decimal"></label></div><label id="operation-value-label">Valor total da operação<input id="operation-value" type="number" min="0.01" step="0.01" inputmode="decimal"></label><p id="operation-help" style="font-size:12px;color:#758076;margin:0"></p>`;
  fields.style.display='grid'; fields.style.gap='15px';
  const costLabel=document.createElement('label');costLabel.textContent='Custos da operação';const cost=document.createElement('input');cost.type='number';cost.min='0';cost.step='0.01';cost.inputMode='decimal';cost.placeholder='0,00';costLabel.appendChild(cost);fields.appendChild(costLabel);
  const dateLabel=document.createElement('label');dateLabel.textContent='Data da operação';const operationDate=document.createElement('input');operationDate.type='date';operationDate.required=true;dateLabel.appendChild(operationDate);fields.appendChild(dateLabel);
  invested.closest('.form-row').before(fields);
  const kind=fields.querySelector('#operation-kind'), mode=fields.querySelector('#operation-mode'), units=fields.querySelector('#operation-units'), amount=fields.querySelector('#operation-value');
  const investedLabel=invested.closest('label').firstChild;
  const oldOpen=openModal;
  function refresh(){
    const edit=kind.value==='edit',sale=kind.value==='sell',withdrawal=kind.value==='withdrawal';
    if(withdrawal)mode.value='value';
    fields.querySelector('#operation-units-label').style.display=edit||withdrawal||mode.value!=='units'?'none':'';
    fields.querySelector('#operation-value-label').style.display=edit?'none':'';
    units.required=!edit&&!withdrawal&&mode.value==='units';amount.required=!edit;current.required=edit||sale||withdrawal;
    investedLabel.textContent=sale||withdrawal?'Capital investido restante':edit?'Capital investido':'Capital investido após compra';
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
  const refreshWithCosts=()=>{refresh();costLabel.style.display=kind.value==='edit'?'none':'';if(kind.value==='buy'){invested.value=(Number(invested.value)+(Number(cost.value)||0)).toFixed(2);fields.querySelector('#operation-help').textContent='O capital investido inclui o valor da compra e os custos.'}else if(kind.value==='sell'){fields.querySelector('#operation-help').textContent='Introduz o capital investido restante. Os custos da venda ficam registados na operação.'}else if(kind.value==='withdrawal'){fields.querySelector('#operation-help').textContent='O levantamento reduz o valor e o capital proporcionalmente; não é uma perda do fundo.'}};
  kind.onchange=refreshWithCosts;mode.onchange=refreshWithCosts;amount.oninput=refreshWithCosts;cost.oninput=refreshWithCosts;
  openModal=function(id){oldOpen(id);kind.value=id?'edit':'buy';kind.querySelector('[value="sell"]').disabled=!id;kind.querySelector('[value="withdrawal"]').disabled=!id;kind.querySelector('[value="edit"]').disabled=!id;mode.value='value';units.value='';amount.value='';cost.value='';operationDate.value=new Date().toLocaleDateString('en-CA');refreshWithCosts()};
  const previousSubmit=form.onsubmit;
  form.onsubmit=function(event){const id=document.querySelector('#position-id').value, old=state.positions.find(p=>p.id===id), operation=kind.value, value=Number(amount.value), qty=Number(units.value), fee=Number(cost.value)||0;if(operation==='buy'&&!current.value)current.value=invested.value||((value||0)+fee).toFixed(2);if((operation==='sell'||operation==='withdrawal')&&!old){event.preventDefault();return}if(operation==='withdrawal'&&value+fee>Number(old.current)){event.preventDefault();amount.setCustomValidity('O levantamento e os custos não podem exceder o valor atual da posição.');amount.reportValidity();amount.setCustomValidity('');return}if(operation==='sell'&&Number(invested.value)>Number(old.invested)){event.preventDefault();invested.setCustomValidity('O capital restante não pode ser superior ao capital anterior.');invested.reportValidity();invested.setCustomValidity('');return}if(operation==='sell'&&mode.value==='units'&&old.units!=null&&qty>old.units){event.preventDefault();units.setCustomValidity('A quantidade vendida excede as UP registadas.');units.reportValidity();units.setCustomValidity('');return}const priorTransactions=Array.isArray(old?.transactions)?old.transactions.slice():[], priorUnits=old?.units;previousSubmit.call(form,event);const saved=id?state.positions.find(p=>p.id===id):state.positions[0];if(!saved)return;saved.transactions=priorTransactions;if(priorUnits!=null)saved.units=priorUnits;if(operation!=='edit'){saved.transactions.push({type:operation,mode:mode.value,units:mode.value==='units'?qty:null,amount:value,cost:fee,date:operationDate.value});if(operation==='withdrawal')saved.invested=Number(invested.value);if(mode.value==='units'&&(priorUnits!=null||!old)&&operation!=='withdrawal'){saved.units=(priorUnits||0)+(operation==='buy'?qty:-qty)}else if(mode.value==='value'&&old&&operation!=='withdrawal'){delete saved.units}if(state.history?.[0]){const title=operation==='buy'?'Compra':operation==='sell'?'Venda':'Levantamento';state.history[0].title=`${title} · ${saved.name}`;state.history[0].detail=`${money(value)}${mode.value==='units'?' · '+qty+' UP':''}${fee?' · Custos: '+money(fee):''}`}}save();render()};
})();
