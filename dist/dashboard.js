(() => {
  const date=document.querySelector('.topbar .eyebrow');
  date.textContent=new Intl.DateTimeFormat('pt-PT',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date()).toLocaleUpperCase('pt-PT');
  const last=document.querySelector('#last-updated');
  const hint=document.createElement('span');hint.className='chart-hint';document.querySelector('.total-card').appendChild(hint);
  const heatmap=document.createElement('section');heatmap.className='panel monthly-heatmap-panel';heatmap.innerHTML='<div class="panel-heading"><div><h3 data-heatmap-title>Retorno mensal</h3><p data-heatmap-subtitle>Variação estimada de cada mês, ajustada aos movimentos registados</p></div><div class="heatmap-controls"><button type="button" class="ghost-btn heatmap-back" hidden>← Meses</button><label class="heatmap-year-picker">Ano<select aria-label="Ano do heatmap"></select></label></div></div><div class="monthly-heatmap" role="list" aria-label="Retornos mensais"></div><p class="heatmap-note" data-heatmap-note>Clica num mês para ver os retornos diários.</p>';document.querySelector('.content-grid').after(heatmap);
  let heatmapYear=new Date().getFullYear(),heatmapMonth=null;const heatmapYearSelect=heatmap.querySelector('select'),heatmapBack=heatmap.querySelector('.heatmap-back');heatmapYearSelect.onchange=()=>{heatmapYear=Number(heatmapYearSelect.value);heatmapMonth=null;updateDashboard()};heatmapBack.onclick=()=>{heatmapMonth=null;updateDashboard()};
  let filter='all';
  const toolbar=document.createElement('div');toolbar.className='asset-toolbar';toolbar.innerHTML='<label>Pesquisar ativos<input type="search" placeholder="Nome, setor ou símbolo" aria-label="Pesquisar ativos"></label><label>Ordenar<select aria-label="Ordenar ativos"><option value="name">Nome A–Z</option><option value="value">Maior valor atual</option><option value="gain">Maior ganho</option></select></label>';
  document.querySelector('.filter-row').before(toolbar);
  const search=toolbar.querySelector('input'),sort=toolbar.querySelector('select');
  const pickerLabel=document.createElement('label');pickerLabel.textContent='Selecionar ativo';
  const picker=document.createElement('select');picker.setAttribute('aria-label','Selecionar ativo');pickerLabel.appendChild(picker);search.closest('label').after(pickerLabel);toolbar.classList.add('asset-search-options');
  let selectedAsset='',pickerScope='';
  picker.onchange=()=>{selectedAsset=picker.value;search.value='';updateDashboard()};
  const results=document.createElement('p');results.className='asset-results';results.setAttribute('role','status');toolbar.after(results);
  const normalise=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  search.oninput=()=>{selectedAsset='';updateDashboard()};sort.onchange=()=>updateDashboard();
  const filters=[...document.querySelectorAll('.filter-row .filter')];
  const original=render;
  function updateDashboard(){
    const scope=combinedView?'combined:'+activeCombination()?.id:state.activePortfolioId;
    if(scope!==pickerScope){selectedAsset='';pickerScope=scope}
    const choices=state.positions.filter(p=>filter==='all'||p.type===filter).slice().sort((a,b)=>a.name.localeCompare(b.name,'pt'));
    if(!choices.some(p=>p.id===selectedAsset))selectedAsset='';
    picker.replaceChildren(new Option('Todos os ativos',''),...choices.map(p=>new Option(p.name,p.id)));picker.value=selectedAsset;picker.disabled=!choices.length;
    document.querySelector('#count-cash').textContent=state.positions.filter(x=>x.type==='cash').length;
    document.querySelector('#count-apartment').textContent=state.positions.filter(x=>x.type==='apartment').length;
    const dates=state.positions.map(x=>x.date).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')).sort();
    last.textContent=dates.length?'Última atualização: '+dateFmt(dates[dates.length-1]):'Sem atualizações';
    const invested=state.positions.reduce((s,x)=>s+Number(x.invested||0),0), current=state.positions.reduce((s,x)=>s+Number(x.current||0),0);
    ['#total-gain'].forEach(sel=>document.querySelector(sel).classList.toggle('negative',current<invested));
    drawPortfolioChart();
    const included=combinedView?combinedPortfolios():[activePortfolio()],heatmapPositions=[...(combinedView?included.flatMap(p=>p.positions||[]):state.positions),{current:0,transactions:included.flatMap(p=>p.archivedTransactions||[])}];
    const heatmapHistory=datedPortfolioHistory(included);
    if(!combinedView&&included.length===1){const portfolio=included[0],today=new Date().toISOString().slice(0,10),globalTitle=`Valorização global · ${portfolio.name}`,globalEntry=(portfolio.history||[]).filter(h=>h.title===globalTitle&&/^\d{4}-\d{2}-\d{2}$/.test(h.date||'')&&h.date<=today&&Number.isFinite(Number(h.total))).sort((a,b)=>b.date.localeCompare(a.date)||String(b.recordedAt||'').localeCompare(String(a.recordedAt||'')))[0],latestPositions=heatmapHistory.find(entry=>entry.date<=today),positionRecordTime=Math.max(0,...(portfolio.history||[]).filter(h=>h.date===latestPositions?.date&&h.assetId&&Number.isFinite(Date.parse(h.recordedAt))).map(h=>Date.parse(h.recordedAt))),globalRecordTime=Date.parse(globalEntry?.recordedAt||'')||0,globalIsNewer=!!globalEntry&&!!latestPositions&&globalEntry.date===latestPositions.date&&globalRecordTime>positionRecordTime,usePositions=!!latestPositions&&(!globalEntry||latestPositions.date>globalEntry.date||(latestPositions.date===globalEntry.date&&!globalIsNewer)),total=usePositions?latestPositions.total:globalEntry?Number(globalEntry.total):state.positions.reduce((sum,p)=>sum+Number(p.current||0),0),invested=state.positions.reduce((sum,p)=>sum+Number(p.invested||0),0),gain=total-invested;document.querySelector('#total-value').textContent=money(total);document.querySelector('#total-gain').innerHTML=`${gain>=0?'+ ':''}${money(gain)} <span>${usePositions?'soma das posições · '+latestPositions.date:globalEntry?'último total global · '+globalEntry.date:'soma das posições'}</span>`}
    const years=[...new Set([...heatmapHistory.map(entry=>Number(entry.date.slice(0,4))),...heatmapPositions.map(p=>Number(String(p.date||'').slice(0,4))).filter(Number.isFinite),new Date().getFullYear()])].filter(Number.isFinite).sort((a,b)=>b-a);if(!years.includes(heatmapYear))heatmapYear=years[0]||new Date().getFullYear();heatmapYearSelect.innerHTML=years.map(year=>`<option value="${year}">${year}</option>`).join('');heatmapYearSelect.value=String(heatmapYear);
    const heatmapGrid=heatmap.querySelector('.monthly-heatmap'),periodDate=heatmapYear===new Date().getFullYear()?new Date():new Date(heatmapYear,11,31,12),heatmapData=monthlyReturns(heatmapPositions,heatmapHistory,periodDate);heatmap.hidden=false;
    heatmapBack.hidden=heatmapMonth===null;heatmapYearSelect.disabled=heatmapMonth!==null;
    if(heatmapMonth===null){heatmap.querySelector('[data-heatmap-title]').textContent='Retorno mensal';heatmap.querySelector('[data-heatmap-subtitle]').textContent='Variação estimada de cada mês, ajustada aos movimentos registados';heatmap.querySelector('[data-heatmap-note]').textContent='Clica num mês para ver os retornos diários.';heatmapGrid.setAttribute('aria-label','Retornos mensais');heatmapGrid.innerHTML=heatmapData.map(item=>{const cls=item.value===null?'empty':item.value>=0?'up':'down',label=item.value===null?'—':pct(item.value),disabled=item.value===null?'disabled':'';return `<button type="button" class="heatmap-cell ${cls}" ${disabled} data-heatmap-month="${item.month}" title="${item.label} ${heatmapYear}: ${item.value===null?'Sem dois registos comparáveis':label}"><span>${item.label}</span><strong>${label}</strong></button>`}).join('');heatmapGrid.querySelectorAll('[data-heatmap-month]').forEach(button=>button.onclick=()=>{heatmapMonth=Number(button.dataset.heatmapMonth);updateDashboard()})}
    else {const daily=dailyReturns(heatmapPositions,heatmapHistory,heatmapYear,heatmapMonth),label=new Intl.DateTimeFormat('pt-PT',{month:'long',year:'numeric'}).format(new Date(heatmapYear,heatmapMonth,1));heatmap.querySelector('[data-heatmap-title]').textContent='Retorno diário';heatmap.querySelector('[data-heatmap-subtitle]').textContent=`${label.charAt(0).toUpperCase()+label.slice(1)} · ajustado aos movimentos registados`;heatmap.querySelector('[data-heatmap-note]').textContent='Cada célula compara o registo do dia com o registo anterior disponível.';heatmapGrid.setAttribute('aria-label','Retornos diários de '+label);heatmapGrid.innerHTML=daily.length?daily.map(item=>{const cls=item.value===null?'empty':item.value>=0?'up':'down',value=item.value===null?'—':pct(item.value),day=item.date.slice(-2);return `<div class="heatmap-cell ${cls}" role="listitem" title="${item.date}: ${value}"><span>${day}/${String(heatmapMonth+1).padStart(2,'0')}</span><strong>${value}</strong></div>`}).join(''):'<p class="heatmap-empty">Não existem dois registos comparáveis neste mês.</p>'}
    const body=document.querySelector('#holdings-body');let visible=0;
    const rows=[...body.querySelectorAll('tr')].map(row=>({row,pos:state.positions.find(x=>x.id===row.querySelector('[data-edit]')?.dataset.edit)}));
    rows.sort((a,b)=>{if(!a.pos||!b.pos)return 0;if(sort.value==='value')return Number(b.pos.current)-Number(a.pos.current);if(sort.value==='gain')return (b.pos.current-b.pos.invested)-(a.pos.current-a.pos.invested);return a.pos.name.localeCompare(b.pos.name,'pt')});
    rows.forEach(({row,pos})=>{row.hidden=!!pos&&((filter!=='all'&&pos.type!==filter)||(selectedAsset&&pos.id!==selectedAsset)||!normalise([pos.name,pos.ticker,pos.sector].join(' ')).includes(normalise(search.value)));if(pos&&!row.hidden)visible++;body.appendChild(row)});
    results.textContent=state.positions.length?(visible?visible+' de '+state.positions.length+' ativos':'Nenhum ativo corresponde à pesquisa ou ao filtro.'): 'Este portfólio ainda não tem ativos. Usa “Adicionar posição” para começar.';
  }
  render=function(){original();updateDashboard()};
  filters.forEach((button,i)=>button.addEventListener('click',()=>{filter=['all','stock','insurance','cash','apartment'][i];filters.forEach(x=>x.classList.toggle('active',x===button));updateDashboard()}));
  document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.mobile-nav-item').forEach(x=>{const active=x.dataset.view===button.dataset.view;x.classList.toggle('active',active);if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')})}));
  document.querySelector('.mobile-nav-item.active').setAttribute('aria-current','page');
  const more=document.querySelector('.allocation-panel .more-btn');if(more)more.remove();
  updateDashboard();
})();
