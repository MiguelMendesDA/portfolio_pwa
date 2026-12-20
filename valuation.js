(() => {
  function restoreLatest(position,history){
    const candidates=history.filter(h=>!h.transactionId&&(h.assetId===position.id||(!h.assetId&&h.title?.endsWith(' · '+position.name)))&&/^(Atualizado|Adicionado) · /.test(h.title||'')&&typeof h.value==='number'&&Number.isFinite(h.value)&&h.date>position.date).sort((a,b)=>b.date.localeCompare(a.date));
    if(!candidates.length)return false;
    position.current=candidates[0].value;position.date=candidates[0].date;return true;
  }
  // Repair values overwritten by older app versions using dated valuation records.
  let repaired=false;
  for(const portfolio of state.portfolios)for(const position of portfolio.positions||[])if(restoreLatest(position,portfolio.history||[]))repaired=true;
  if(repaired)save();
  const dialog=document.createElement('dialog');
  dialog.className='valuation-dialog';
  dialog.setAttribute('aria-labelledby','valuation-title');
  dialog.innerHTML='<h2 id="valuation-title">Atualizar valor</h2><p id="valuation-name"></p><form><label>Valor total atual <input id="valuation-value" type="number" min="0" step="0.01" inputmode="decimal" required></label><label>Data da avaliação <input id="valuation-date" type="date" required></label><p class="valuation-error" role="alert" hidden></p><div class="valuation-actions"><button type="button" class="ghost-btn" data-cancel>Cancelar</button><button type="submit" class="primary-btn">Guardar valor</button></div></form>';
  document.body.appendChild(dialog);
  const globalDialog=document.createElement('dialog');
  globalDialog.className='valuation-dialog';
  globalDialog.setAttribute('aria-labelledby','global-valuation-title');
  globalDialog.innerHTML='<h2 id="global-valuation-title">Atualizar total do portfólio</h2><p>Introduz os valores das partes do portfólio. A app soma-os e guarda o total na data indicada.</p><form><section class="valuation-calculator"><button type="button" class="ghost-btn" data-global-sum-toggle>Somar vários valores</button><div data-global-sum-fields hidden><div data-global-sum-rows></div><button type="button" class="text-btn" data-global-sum-add>+ Adicionar valor</button><output aria-live="polite" data-global-sum-result></output></div></section><label>Valor total do portfólio <input data-global-value type="number" min="0" step="0.01" inputmode="decimal" required></label><label>Data da avaliação <input type="date" required></label><p class="valuation-error" role="alert" hidden></p><div class="valuation-actions"><button type="button" class="ghost-btn" data-global-cancel>Cancelar</button><button type="submit" class="primary-btn">Guardar total</button></div></form>';
  document.body.appendChild(globalDialog);
  const globalButton=document.createElement('button');globalButton.type='button';globalButton.className='ghost-btn';globalButton.textContent='↗ Atualizar total do portfólio';
  document.querySelector('.holdings-tools').appendChild(globalButton);
  const globalForm=globalDialog.querySelector('form'),globalValue=globalForm.querySelector('[data-global-value]'),globalDate=globalForm.querySelector('input[type=date]'),globalError=globalDialog.querySelector('.valuation-error'),globalToggle=globalDialog.querySelector('[data-global-sum-toggle]'),globalSumFields=globalDialog.querySelector('[data-global-sum-fields]'),globalSumRows=globalDialog.querySelector('[data-global-sum-rows]'),globalSumOutput=globalDialog.querySelector('[data-global-sum-result]');let globalSumming=false;
  function addGlobalValue(){const row=document.createElement('div');row.className='valuation-sum-row';row.innerHTML='<label>Valor<input type="number" min="0" step="0.01" inputmode="decimal" required></label><button type="button" class="ghost-btn" aria-label="Remover valor">×</button>';globalSumRows.appendChild(row);const input=row.querySelector('input');input.oninput=sumGlobalValues;row.querySelector('button').onclick=()=>{row.remove();if(!globalSumRows.children.length)addGlobalValue();sumGlobalValues()};return input}
  function sumGlobalValues(){const inputs=[...globalSumRows.querySelectorAll('input')],valid=inputs.length>0&&inputs.every(input=>input.value!==''&&input.validity.valid&&Number.isFinite(Number(input.value))),cents=inputs.reduce((sum,input)=>sum+Math.round(Number(input.value)*100),0);globalValue.value=valid&&Number.isSafeInteger(cents)?(cents/100).toFixed(2):'';globalSumOutput.textContent=globalValue.value===''?'Preenche os valores para calcular o total.':'Soma: '+currencyMoney(Number(globalValue.value),'EUR')}
  globalToggle.onclick=()=>{globalSumming=!globalSumming;globalSumFields.hidden=!globalSumming;globalValue.readOnly=globalSumming;globalToggle.textContent=globalSumming?'Introduzir apenas o total':'Somar vários valores';if(globalSumming){globalSumRows.replaceChildren();addGlobalValue();const second=addGlobalValue();sumGlobalValues();second.focus()}else{globalSumRows.replaceChildren();globalValue.readOnly=false;globalValue.focus()}};
  globalDialog.querySelector('[data-global-sum-add]').onclick=()=>addGlobalValue().focus();
  globalButton.onclick=()=>{if(combinedView){toast('Seleciona primeiro um portfólio individual.');return}globalSumming=false;globalSumFields.hidden=true;globalValue.readOnly=false;globalSumRows.replaceChildren();globalToggle.textContent='Somar vários valores';globalSumOutput.textContent='';globalValue.value=Number(state.positions.reduce((sum,p)=>sum+Number(p.current||0),0)).toFixed(2);globalDate.value=previousBusinessDay();globalError.hidden=true;globalDialog.showModal();globalValue.focus();globalValue.select()};
  globalDialog.querySelector('[data-global-cancel]').onclick=()=>globalDialog.close();
  globalForm.onsubmit=event=>{event.preventDefault();const amount=Number(globalValue.value),date=globalDate.value;if(!Number.isFinite(amount)||amount<0||!date){globalError.textContent='Introduz um valor e uma data válidos.';globalError.hidden=false;return}const portfolio=activePortfolio(),entry={id:crypto.randomUUID(),recordedAt:new Date().toISOString(),title:'Valorização global · '+portfolio.name,detail:'Avaliação global manual · total do portfólio',value:amount,total:amount,date};state.history=state.history||[];state.history.unshift(entry);save();globalDialog.close();render();toast('Total do portfólio guardado')};
  const form=dialog.querySelector('form'), value=dialog.querySelector('#valuation-value'), date=dialog.querySelector('#valuation-date'), error=dialog.querySelector('.valuation-error');
  let selectedId=null;
  const calculator=document.createElement('section');calculator.className='valuation-calculator';
  calculator.innerHTML='<button type="button" class="ghost-btn" data-sum-toggle>Somar vários valores</button><div data-sum-fields hidden><p>Introduz os valores a somar. Só o total será guardado nesta posição.</p><div data-sum-rows></div><button type="button" class="text-btn" data-sum-add>+ Adicionar valor</button><output aria-live="polite" data-sum-result></output></div>';
  value.closest('label').before(calculator);
  const rows=calculator.querySelector('[data-sum-rows]'),sumFields=calculator.querySelector('[data-sum-fields]'),toggle=calculator.querySelector('[data-sum-toggle]');
  let summing=false,originalValue='';
  function calculate(){
    const inputs=[...rows.querySelectorAll('input')];
    const valid=inputs.every(input=>input.value!==''&&input.validity.valid&&Number.isFinite(Number(input.value)));
    const cents=inputs.reduce((sum,input)=>sum+Math.round(Number(input.value)*100),0);
    value.value=valid&&Number.isSafeInteger(cents)?(cents/100).toFixed(2):'';
    const currency=state.positions.find(p=>p.id===selectedId)?.currency||'EUR';
    calculator.querySelector('[data-sum-result]').textContent=value.value===''?'Preenche os valores para calcular o total.':'Soma: '+currencyMoney(Number(value.value),currency);
  }
  function addValue(){
    const row=document.createElement('div');row.className='valuation-sum-row';
    row.innerHTML='<label>Valor <input type="number" min="0" step="0.01" inputmode="decimal" required></label><button type="button" class="ghost-btn" aria-label="Remover valor">×</button>';
    rows.appendChild(row);row.querySelector('input').oninput=calculate;
    row.querySelector('button').onclick=()=>{row.remove();if(!rows.children.length)addValue();calculate()};
    calculate();return row.querySelector('input');
  }
  toggle.onclick=()=>{
    summing=!summing;sumFields.hidden=!summing;value.readOnly=summing;
    toggle.textContent=summing?'Introduzir apenas o total':'Somar vários valores';
    if(summing){originalValue=value.value;rows.replaceChildren();const first=addValue();addValue();first.focus()}
    else{if(value.value==='')value.value=originalValue;rows.replaceChildren();value.focus()}
  };
  calculator.querySelector('[data-sum-add]').onclick=()=>addValue().focus();
  function resetCalculator(){summing=false;sumFields.hidden=true;value.readOnly=false;rows.replaceChildren();toggle.textContent='Somar vários valores';calculator.querySelector('[data-sum-result]').textContent=''}
  const historyButton=document.createElement('button');historyButton.type='button';historyButton.className='ghost-btn';historyButton.textContent='Ver histórico';dialog.querySelector('.valuation-actions').prepend(historyButton);historyButton.onclick=()=>{dialog.close();showAssetHistory(selectedId)};
  const transact=document.createElement('button');transact.type='button';transact.className='ghost-btn';transact.textContent='Reforçar / nova transação';
  dialog.querySelector('.valuation-actions').prepend(transact);
  transact.onclick=()=>{if(combinedView)return;const position=state.positions.find(p=>p.id===selectedId);dialog.close();openModal(selectedId);const kind=document.querySelector('#operation-kind');kind.value='buy';kind.dispatchEvent(new Event('change'));document.querySelector('#modal-title').textContent=position?.type==='apartment'?'Adicionar tranche':'Nova transação';document.querySelector('#operation-value').focus()};
  const deletionError=document.createElement('p');deletionError.className='valuation-error';deletionError.setAttribute('role','alert');deletionError.hidden=true;document.querySelector('#position-form .form-actions').before(deletionError);
  function deletionFailure(message){error.textContent=message;error.hidden=false;deletionError.textContent=message;deletionError.hidden=false;deletionError.scrollIntoView({block:'nearest'});return false}
  function removeAsset(id){
    if(combinedView)return deletionFailure('Seleciona primeiro o portfólio do ativo.');
    const position=state.positions.find(x=>x.id===id);
    if(!position)return deletionFailure('Este ativo já não está disponível.');
    if(position.accountingCash)return deletionFailure('Este é o saldo automático. Gere-o em Ativos → Dinheiro disponível.');
    if(!confirm('Eliminar “'+position.name+'” de “'+activePortfolio().name+'”? O ativo deixa de contar no valor atual. As operações e avaliações anteriores são mantidas para preservar o histórico e os resultados realizados. Esta ação não regista uma venda nem altera o dinheiro disponível.'))return false;
    const previous=state.positions,previousArchive=activePortfolio().archivedTransactions;
    activePortfolio().archivedTransactions=[...(previousArchive||[]),...(position.transactions||[])];
    state.positions=state.positions.filter(x=>x.id!==id);
    try{save()}catch(error){state.positions=previous;activePortfolio().positions=previous;activePortfolio().archivedTransactions=previousArchive;return deletionFailure('Não foi possível guardar a eliminação. O ativo foi mantido. Tenta novamente.')}
    render();toast('Ativo eliminado');return true;
  }
  const remove=document.createElement('button');remove.type='button';remove.className='ghost-btn danger-btn';remove.textContent='Eliminar ativo';
  dialog.querySelector('.valuation-actions').prepend(remove);
  remove.onclick=()=>{if(removeAsset(selectedId))dialog.close()};
  const editRemove=remove.cloneNode(true);
  document.querySelector('#position-form .form-actions').prepend(editRemove);
  const previousOpen=openModal;
  openModal=function(id){previousOpen(id);deletionError.hidden=true;editRemove.hidden=!state.positions.some(x=>x.id===id)};
  editRemove.onclick=()=>{if(removeAsset(document.querySelector('#position-id').value))closeModal()};
  function makeButtons(){document.querySelectorAll('#holdings-body tr').forEach(row=>{const edit=row.querySelector('[data-edit]'), name=row.querySelector('.asset div');if(!edit||!name||name.querySelector('.valuation-trigger'))return;const position=state.positions.find(x=>x.id===edit.dataset.edit);if(!position)return;const button=document.createElement('button');button.type='button';button.className='valuation-trigger';button.dataset.valuation=position.id;button.setAttribute('aria-label','Atualizar valor de '+position.name);while(name.firstChild)button.appendChild(name.firstChild);name.appendChild(button)})}
  const oldRender=render;
  render=function(){oldRender();makeButtons()};
  document.querySelector('#holdings-body').addEventListener('click',event=>{const button=event.target.closest('[data-valuation]');if(!button)return;const position=state.positions.find(x=>x.id===button.dataset.valuation);if(!position)return;selectedId=position.id;resetCalculator();dialog.querySelector('#valuation-name').textContent=position.name+' · Valor total da posição';value.value=position.current;date.value=previousBusinessDay();error.hidden=true;dialog.showModal();value.focus();value.select()});
  dialog.querySelector('[data-cancel]').addEventListener('click',()=>dialog.close());
  form.addEventListener('submit',event=>{
    event.preventDefault();if(summing)calculate();
    const position=state.positions.find(x=>x.id===selectedId);
    if(!position){error.textContent='Este ativo já não está disponível.';error.hidden=false;return}
    const amount=Number(value.value);
    if(value.value===''||!Number.isFinite(amount)||amount<0||!date.value){error.textContent='Introduz um valor válido e uma data.';error.hidden=false;return}
    state.history=state.history||[];
    // Recover a newer manual valuation even if a previous retroactive entry overwrote the position.
    restoreLatest(position,state.history);
    const retroactive=!!position.date&&date.value<position.date;
    if(!retroactive){position.current=amount;position.date=date.value}
    const entry={id:crypto.randomUUID(),assetId:position.id,recordedAt:new Date().toISOString(),title:'Atualizado · '+position.name,detail:'Avaliação manual',value:amount,date:date.value};
    // Today's portfolio total is not a historical snapshot for a backdated valuation.
    if(!retroactive)entry.total=state.positions.reduce((sum,x)=>sum+Number(x.current||0),0);
    state.history.unshift(entry);save();dialog.close();render();toast(retroactive?'Avaliação guardada no histórico. O valor atual mantém a data mais recente.':'Valor atualizado');
  });
  const positionForm=document.querySelector('#position-form'),submitPosition=positionForm.onsubmit;
  positionForm.onsubmit=function(event){
    const old=state.positions.find(p=>p.id===document.querySelector('#position-id').value),previous=old?{current:old.current,date:old.date}:null;
    const editing=document.querySelector('#operation-kind').value==='edit';
    submitPosition.call(this,event);
    const saved=old&&state.positions.find(p=>p.id===old.id);
    if(editing&&saved){if(previous.date>saved.date){saved.current=previous.current;saved.date=previous.date;delete state.history[0]?.total}restoreLatest(saved,state.history);save();render()}
  };
  if(repaired)render();else makeButtons();
})();
