(() => {
  const date=document.querySelector('.topbar .eyebrow');
  date.textContent=new Intl.DateTimeFormat('pt-PT',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date()).toLocaleUpperCase('pt-PT');
  const last=document.querySelector('#last-updated');
  const hint=document.createElement('span');hint.className='chart-hint';document.querySelector('.total-card').appendChild(hint);
  let filter='all';
  const filters=[...document.querySelectorAll('.filter-row .filter')];
  const original=render;
  function updateDashboard(){
    document.querySelector('#count-cash').textContent=state.positions.filter(x=>x.type==='cash').length;
    document.querySelector('#count-apartment').textContent=state.positions.filter(x=>x.type==='apartment').length;
    const dates=state.positions.map(x=>x.date).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')).sort();
    last.textContent=dates.length?'Última atualização: '+dateFmt(dates[dates.length-1]):'Sem atualizações';
    const invested=state.positions.reduce((s,x)=>s+Number(x.invested||0),0), current=state.positions.reduce((s,x)=>s+Number(x.current||0),0);
    ['#total-gain','#variation-value','#variation-chip'].forEach(sel=>document.querySelector(sel).classList.toggle('negative',current<invested));
    const points=(state.history||[]).filter(x=>Number.isFinite(x.total));
    hint.textContent=points.length<2?'Histórico insuficiente':'';
    document.querySelectorAll('#holdings-body tr').forEach(row=>{const btn=row.querySelector('[data-edit]');const pos=btn&&state.positions.find(x=>x.id===btn.dataset.edit);row.hidden=!!pos&&filter!=='all'&&pos.type!==filter});
  }
  render=function(){original();updateDashboard()};
  filters.forEach((button,i)=>button.addEventListener('click',()=>{filter=['all','stock','insurance','cash','apartment'][i];filters.forEach(x=>x.classList.toggle('active',x===button));updateDashboard()}));
  document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.mobile-nav-item').forEach(x=>{const active=x.dataset.view===button.dataset.view;x.classList.toggle('active',active);if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')})}));
  document.querySelector('.mobile-nav-item.active').setAttribute('aria-current','page');
  const more=document.querySelector('.allocation-panel .more-btn');if(more)more.remove();
  updateDashboard();
})();
