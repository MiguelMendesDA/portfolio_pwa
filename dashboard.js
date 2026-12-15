(() => {
  const date=document.querySelector('.topbar .eyebrow');
  date.textContent=new Intl.DateTimeFormat('pt-PT',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date()).toLocaleUpperCase('pt-PT');
  const last=document.querySelector('#last-updated');
  const hint=document.createElement('span');hint.className='chart-hint';document.querySelector('.total-card').appendChild(hint);
  const heatmap=document.createElement('section');heatmap.className='panel monthly-heatmap-panel';heatmap.innerHTML='<div class="panel-heading"><div><h3>Retorno mensal</h3><p>Variação estimada de cada mês, ajustada aos movimentos registados</p></div><strong class="heatmap-year"></strong></div><div class="monthly-heatmap" role="list" aria-label="Retornos mensais"></div><p class="heatmap-note">Cada célula compara o último registo do mês com o registo anterior disponível.</p>';document.querySelector('.content-grid').after(heatmap);
  let filter='all';
  const toolbar=document.createElement('div');toolbar.className='asset-toolbar';toolbar.innerHTML='<label>Pesquisar ativos<input type="search" placeholder="Nome, setor ou símbolo" aria-label="Pesquisar ativos"></label><label>Ordenar<select aria-label="Ordenar ativos"><option value="name">Nome A–Z</option><option value="value">Maior valor atual</option><option value="gain">Maior ganho</option></select></label>';
  document.querySelector('.filter-row').before(toolbar);
  const search=toolbar.querySelector('input'),sort=toolbar.querySelector('select');
  const results=document.createElement('p');results.className='asset-results';results.setAttribute('role','status');toolbar.after(results);
  const normalise=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  search.oninput=()=>updateDashboard();sort.onchange=()=>updateDashboard();
  const filters=[...document.querySelectorAll('.filter-row .filter')];
  const original=render;
  function updateDashboard(){
    document.querySelector('#count-cash').textContent=state.positions.filter(x=>x.type==='cash').length;
    document.querySelector('#count-apartment').textContent=state.positions.filter(x=>x.type==='apartment').length;
    const dates=state.positions.map(x=>x.date).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')).sort();
    last.textContent=dates.length?'Última atualização: '+dateFmt(dates[dates.length-1]):'Sem atualizações';
    const invested=state.positions.reduce((s,x)=>s+Number(x.invested||0),0), current=state.positions.reduce((s,x)=>s+Number(x.current||0),0);
    ['#total-gain'].forEach(sel=>document.querySelector(sel).classList.toggle('negative',current<invested));
    drawPortfolioChart();
    const heatmapGrid=heatmap.querySelector('.monthly-heatmap'),year=new Date().getFullYear();heatmap.querySelector('.heatmap-year').textContent=combinedView?'':String(year);heatmap.hidden=combinedView;
    if(!combinedView){heatmapGrid.innerHTML=monthlyReturns(state.positions,state.history).map(item=>{const cls=item.value===null?'empty':item.value>=0?'up':'down',label=item.value===null?'—':pct(item.value);return `<div class="heatmap-cell ${cls}" role="listitem" title="${item.label} ${year}: ${item.value===null?'Sem dois registos comparáveis':label}"><span>${item.label}</span><strong>${label}</strong></div>`}).join('')}
    const body=document.querySelector('#holdings-body');let visible=0;
    const rows=[...body.querySelectorAll('tr')].map(row=>({row,pos:state.positions.find(x=>x.id===row.querySelector('[data-edit]')?.dataset.edit)}));
    rows.sort((a,b)=>{if(!a.pos||!b.pos)return 0;if(sort.value==='value')return Number(b.pos.current)-Number(a.pos.current);if(sort.value==='gain')return (b.pos.current-b.pos.invested)-(a.pos.current-a.pos.invested);return a.pos.name.localeCompare(b.pos.name,'pt')});
    rows.forEach(({row,pos})=>{row.hidden=!!pos&&((filter!=='all'&&pos.type!==filter)||!normalise([pos.name,pos.ticker,pos.sector].join(' ')).includes(normalise(search.value)));if(pos&&!row.hidden)visible++;body.appendChild(row)});
    results.textContent=state.positions.length?(visible?visible+' de '+state.positions.length+' ativos':'Nenhum ativo corresponde à pesquisa ou ao filtro.'): 'Este portfólio ainda não tem ativos. Usa “Adicionar posição” para começar.';
  }
  render=function(){original();updateDashboard()};
  filters.forEach((button,i)=>button.addEventListener('click',()=>{filter=['all','stock','insurance','cash','apartment'][i];filters.forEach(x=>x.classList.toggle('active',x===button));updateDashboard()}));
  document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.mobile-nav-item').forEach(x=>{const active=x.dataset.view===button.dataset.view;x.classList.toggle('active',active);if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')})}));
  document.querySelector('.mobile-nav-item.active').setAttribute('aria-current','page');
  const more=document.querySelector('.allocation-panel .more-btn');if(more)more.remove();
  updateDashboard();
})();
