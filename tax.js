(() => {
  const tools=document.querySelector('.holdings-tools');if(!tools)return;
  const button=document.createElement('button');button.type='button';button.className='ghost-btn';button.textContent='€ Simular mais-valias';tools.appendChild(button);
  const dialog=document.createElement('dialog');dialog.className='valuation-dialog tax-dialog';dialog.setAttribute('aria-labelledby','tax-title');dialog.innerHTML='<h2 id="tax-title">Simular mais-valias</h2><p>Estimativa para uma venda de ações pelo critério FIFO, usando vendas e resultados antigos do mesmo ano.</p><form><label>Ação<select name="asset" required></select></label><div class="form-row"><label>Quantidade de ações<input name="units" type="number" min="0.000001" step="any" required></label><label>Valor total da venda<input name="amount" type="number" min="0.01" step="0.01" required></label></div><div class="form-row"><label>Custos da venda<input name="cost" type="number" min="0" step="0.01" value="0"></label><label>Data da venda<input name="date" type="date" required></label></div><label>Taxa estimada (%)<input name="rate" type="number" min="0" max="100" step="0.1" value="28"></label><p class="tax-result" data-result hidden></p><p class="valuation-error" data-error role="alert" hidden></p><div class="valuation-actions"><button type="button" class="ghost-btn" data-cancel>Cancelar</button><button type="submit" class="primary-btn">Calcular</button></div></form></div>';
  document.body.appendChild(dialog);
  const form=dialog.querySelector('form'),asset=form.elements.asset,units=form.elements.units,amount=form.elements.amount,cost=form.elements.cost,date=form.elements.date,rate=form.elements.rate,result=dialog.querySelector('[data-result]'),error=dialog.querySelector('[data-error]');
  const fmt=value=>currencyMoney(Number(value)||0,'EUR'),esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const positions=()=>state.portfolios.flatMap(p=>(p.positions||[]).filter(x=>x.type==='stock'||x.type==='fund').map(x=>({position:x,portfolio:p})));
  function lotsFor(position){
    const lots=[],unknown=[];
    for(const t of (position.transactions||[]).filter(x=>!x.excludedFromCalculations).slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.recordedAt||a.id||'').localeCompare(String(b.recordedAt||b.id||'')))){
      if(t.type==='buy'){
        const quantity=Number(t.units),value=Number(t.amount),fee=Number(t.cost)||0;
        if(quantity>0&&Number.isFinite(value))lots.push({date:t.date,units:quantity,costPerUnit:(value+fee)/quantity});else unknown.push(t);
      }else if(t.type==='sell'){
        const quantity=Number(t.units),sale=Number(t.amount),fee=Number(t.cost)||0;
        if(!(quantity>0)||!Number.isFinite(sale)){unknown.push(t);continue}
        let remaining=quantity;
        for(const lot of lots){if(remaining<=0)break;const used=Math.min(remaining,lot.units);lot.units-=used;remaining-=used}
        if(remaining>1e-8)unknown.push(t);
      }
    }
    return {lots,unknown};
  }
  function calculateFifo(position,quantity,saleValue,saleCost){
    const data=lotsFor(position),lots=data.lots.map(x=>({...x}));let remaining=quantity,basis=0;const matches=[];
    for(const lot of lots){if(remaining<=1e-8)break;const used=Math.min(remaining,lot.units);basis+=lot.costPerUnit*used;matches.push({date:lot.date,units:used,cost:lot.costPerUnit*used});remaining-=used}
    if(remaining>1e-8)return {error:'A quantidade indicada excede as UP disponíveis em compras registadas com FIFO.',unknown:data.unknown};
    const gain=saleValue-saleCost-basis;return {gain,basis,matches,unknown:data.unknown};
  }
  function annualSales(year,throughDate){
    let total=0,unknown=0;
    for(const item of positions()){
      const lots=[];
      for(const t of (item.position.transactions||[]).filter(x=>!x.excludedFromCalculations).slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.recordedAt||a.id||'').localeCompare(String(b.recordedAt||b.id||'')))){
        if(t.type==='buy'){const quantity=Number(t.units),value=Number(t.amount);if(quantity>0&&Number.isFinite(value))lots.push({date:t.date,units:quantity,costPerUnit:(value+(Number(t.cost)||0))/quantity});else unknown++}
        if(t.type==='realized-adjustment'){if(t.date<=throughDate&&String(t.date).slice(0,4)===String(year)){const value=Number(t.amount);if(Number.isFinite(value))total+=value;else unknown++}continue}
        if(t.type!=='sell'||t.date>throughDate)continue;const quantity=Number(t.units),sale=Number(t.amount);if(!(quantity>0)||!Number.isFinite(sale)){if(String(t.date).slice(0,4)===String(year)){const recordedBasis=Number(t.costBasisReleased);if(Number.isFinite(recordedBasis))total+=sale-(Number(t.cost)||0)-recordedBasis;else unknown++}continue}let remaining=quantity,basis=0;for(const lot of lots){if(remaining<=1e-8)break;const used=Math.min(remaining,lot.units);lot.units-=used;remaining-=used;basis+=used*lot.costPerUnit}if(remaining>1e-8){if(String(t.date).slice(0,4)===String(year)){const recordedBasis=Number(t.costBasisReleased);if(Number.isFinite(recordedBasis))total+=sale-(Number(t.cost)||0)-recordedBasis;else unknown++}continue}if(String(t.date).slice(0,4)===String(year))total+=sale-(Number(t.cost)||0)-basis;
      }
    }
    for(const portfolio of state.portfolios){for(const t of portfolio.archivedTransactions||[]){if(t.excludedFromCalculations||t.date>throughDate||String(t.date).slice(0,4)!==String(year))continue;if(t.type==='realized-adjustment'){const value=Number(t.amount);if(Number.isFinite(value))total+=value;else unknown++;continue}if(t.type!=='sell')continue;const basis=Number(t.costBasisReleased);if(Number.isFinite(basis))total+=Number(t.amount)-Number(t.cost||0)-basis;else unknown++}}
    return {total,unknown};
  }
  function refresh(){
    const values=positions();asset.innerHTML=values.length?values.map(x=>`<option value="${esc(x.position.id)}">${esc(x.position.name)} · ${esc(x.portfolio.name)}</option>`).join(''):'<option value="">Sem ações registadas</option>';asset.disabled=!values.length;date.value=new Date().toLocaleDateString('en-CA');
  }
  button.onclick=()=>{if(combinedView){toast('Seleciona um portfólio individual para simular uma venda.');return}refresh();error.hidden=true;result.hidden=true;dialog.showModal()};dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  form.onsubmit=event=>{event.preventDefault();const item=positions().find(x=>x.position.id===asset.value),quantity=Number(units.value),saleValue=Number(amount.value),saleCost=Number(cost.value)||0,saleDate=date.value,percentage=Number(rate.value);error.hidden=true;result.hidden=true;if(!item||!(quantity>0)||!(saleValue>=0)||!(percentage>=0)||!saleDate){error.textContent='Preenche todos os campos com valores válidos.';error.hidden=false;return}const fifo=calculateFifo(item.position,quantity,saleValue,saleCost);if(fifo.error){error.textContent=fifo.error;error.hidden=false;return}const year=saleDate.slice(0,4),previous=annualSales(year,saleDate),balance=previous.total+fifo.gain,taxable=Math.max(0,balance),tax=taxable*percentage/100,lossUsed=Math.min(Math.max(0,-previous.total),Math.max(0,fifo.gain));result.innerHTML=`<strong>Imposto estimado: ${fmt(tax)}</strong><span>Mais-valia desta venda: ${fmt(fifo.gain)}</span><span>Saldo de vendas anteriores no ano: ${fmt(previous.total)}</span><span>Saldo anual após menos-valias: ${fmt(balance)}</span><span>Menos-valias usadas: ${fmt(lossUsed)}</span><small>FIFO: ${fifo.matches.map(x=>`${x.units} UP de ${dateFmt(x.date)}`).join(', ')}${previous.unknown||fifo.unknown.length?' · Há operações sem UP/dados FIFO, pelo que o resultado pode estar incompleto.':''}</small>`;result.hidden=false};
})();
