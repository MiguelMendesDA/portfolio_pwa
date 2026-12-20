(() => {
  const bodies=['positions-body','holdings-body'];
  for(const id of bodies){
    const body=document.getElementById(id);
    const header=body.closest('table').querySelector('thead tr');
    const cell=document.createElement('th');
    cell.textContent='PREÇO MÉDIO / UP';
    cell.title='Capital investido restante dividido pelas UP registadas, incluindo custos de compra';
    header.insertBefore(cell,id==='positions-body'?header.lastElementChild:header.lastElementChild.previousElementSibling);
  }
  function updateAveragePrices(){
    for(const id of bodies){
      document.querySelectorAll('#'+id+' tr').forEach(row=>{
        const edit=row.querySelector('[data-edit]');
        if(!row.dataset.positionId){const empty=row.querySelector('[colspan]');if(empty)empty.colSpan=id==='positions-body'?6:8;return}
        const position=state.positions.find(x=>x.id===row.dataset.positionId);
        const units=Number(position?.units), invested=Number(position?.invested);
        const valid=position&&!position.costBasisUnknown&&(position.type==='stock'||position.type==='insurance')&&Number.isFinite(units)&&units>0&&Number.isFinite(invested)&&invested>=0;
        const cell=document.createElement('td');cell.className='value';
        const currency=['EUR','USD'].includes(position?.currency)?position.currency:'EUR';
        cell.textContent=position?.type==='apartment'?'':valid?currencyMoney(invested/units,currency,{minimumFractionDigits:2,maximumFractionDigits:4}):'—';
        cell.title=position?.type==='apartment'?'':valid?'Capital investido restante ÷ UP registadas':'Preço médio indisponível: quantidade de UP não registada';
        row.insertBefore(cell,id==='positions-body'?row.lastElementChild:row.lastElementChild.previousElementSibling);
        const headers=[...row.closest('table').querySelectorAll('thead th')];
        [...row.cells].forEach((td,i)=>{td.dataset.label=headers[i]?.textContent||''});
        if(edit){edit.textContent='Editar';edit.setAttribute('aria-label','Editar '+position.name)}
      });
    }
  }
  const oldRender=render;
  render=function(){oldRender();updateAveragePrices()};
  updateAveragePrices();
})();
