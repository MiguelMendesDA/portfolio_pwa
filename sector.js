const sectorColors=['#172018','#a6bd92','#d1a56f','#7d9bb3','#b78cab','#d28b6f','#9da58f','#d7c66e','#8d8a82'];
let allocationMode='type';
const defaultSector=x=>x.sector||({insurance:'Seguros',apartment:'Imobiliário',cash:'Outro',stock:'Tecnologia'}[x.type]||'Outro');
state.positions.forEach(x=>{x.sector=defaultSector(x)});
const originalRender=render;
render=function(){originalRender();renderAllocation()};
function allocationGroups(positions,mode){
  const groups=new Map();
  const types={stock:'Ações',insurance:'Seguros',cash:'Dinheiro',apartment:'Apartamentos'};
  for(const position of positions){
    const name=mode==='company'?String(position.allocationName||position.name||'Sem nome').trim().replace(/\s+/g,' '):mode==='sector'?defaultSector(position):types[position.type]||'Outros';
    const key=mode==='company'?name.normalize('NFC').toLocaleLowerCase('pt-PT'):name;
    const group=groups.get(key)||{name,value:0};group.value+=Number(position.current)||0;groups.set(key,group);
  }
  return [...groups.values()].filter(group=>group.value>0).sort((a,b)=>b.value-a.value);
}
function renderAllocation(){
  const portfolios=combinedView?combinedPortfolios():[activePortfolio()],positions=portfolios.flatMap(portfolio=>(portfolio.positions||[]).map(position=>{
    const latest=(portfolio.history||[]).filter(entry=>entry.assetId===position.id&&!entry.transactionId&&/^(Atualizado|Adicionado) · /.test(entry.title||'')&&/^\d{4}-\d{2}-\d{2}$/.test(entry.date||'')&&Number.isFinite(Number(entry.value))).sort((a,b)=>b.date.localeCompare(a.date)||String(b.recordedAt||'').localeCompare(String(a.recordedAt||'')))[0];
    return latest&&(!position.date||latest.date>=position.date)?{...position,current:Number(latest.value)}:position;
  })),positionsTotal=positions.reduce((sum,x)=>sum+(Number(x.current)||0),0),portfolio=portfolios.length===1?portfolios[0]:null,today=new Date().toISOString().slice(0,10),globalTitle=portfolio?`Valorização global · ${portfolio.name}`:'',globalEntry=portfolio?(portfolio.history||[]).filter(entry=>entry.title===globalTitle&&/^\d{4}-\d{2}-\d{2}$/.test(entry.date||'')&&entry.date<=today&&Number.isFinite(Number(entry.total))).sort((a,b)=>b.date.localeCompare(a.date)||String(b.recordedAt||'').localeCompare(String(a.recordedAt||'')))[0]:null,positionDates=(portfolio?.positions||[]).map(position=>position.date).filter(date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'')&&date<=today),completePositionDate=positionDates.length?positionDates.sort()[0]:null,positionRecordTime=Math.max(0,...(portfolio?.history||[]).filter(entry=>entry.date===completePositionDate&&entry.assetId&&Number.isFinite(Date.parse(entry.recordedAt))).map(entry=>Date.parse(entry.recordedAt))),globalRecordTime=Date.parse(globalEntry?.recordedAt||'')||0,manualIsNewest=!!globalEntry&&(!completePositionDate||globalEntry.date>completePositionDate||(globalEntry.date===completePositionDate&&globalRecordTime>positionRecordTime)),total=manualIsNewest?Number(globalEntry.total):positionsTotal;
  const entries=allocationGroups(positions,allocationMode);
  if(total>positionsTotal+0.005)entries.push({name:'Por distribuir',value:total-positionsTotal,unallocated:true});
  document.querySelector('#allocation-title').textContent={type:'Alocação por tipo',sector:'Alocação por setor',company:'Alocação por empresa'}[allocationMode];
  let cursor=0;
  const stops=entries.map(({value},i)=>{const start=total?cursor/total*100:0;cursor+=value;return `${sectorColors[i%sectorColors.length]} ${start}% ${total?cursor/total*100:0}%`}).join(',');
  document.querySelector('#donut').style.background=`conic-gradient(${stops||'#e0e9ce 0 100%'})`;
  document.querySelector('#legend').innerHTML=entries.length?entries.map(({name,value,unallocated},i)=>{const interactive=allocationMode!=='type'&&!unallocated,tag=interactive?'button':'div',attrs=interactive?` type="button" class="legend-row company-trigger" data-${allocationMode}="${esc(name)}"`:' class="legend-row"';return `<${tag}${attrs}><i style="background:${sectorColors[i%sectorColors.length]}"></i><span>${esc(name)} <small>${total?Math.round(value/total*100):0}%</small></span><strong>${money(value)}</strong></${tag}>`}).join(''):'<div class="legend-row"><span>Sem posições</span></div>';
}
document.querySelectorAll('[data-allocation]').forEach(button=>button.onclick=()=>{allocationMode=button.dataset.allocation;document.querySelectorAll('[data-allocation]').forEach(x=>{x.classList.toggle('active',x===button);x.setAttribute('aria-pressed',String(x===button))});renderAllocation()});
const form=document.querySelector('#position-form');const originalSubmit=form.onsubmit;form.onsubmit=e=>{originalSubmit(e);const id=document.querySelector('#position-id').value;const position=id?state.positions.find(x=>x.id===id):state.positions[0];if(position){position.sector=document.querySelector('#asset-sector').value;save();render()}};
const originalOpenModal=openModal;openModal=function(id){originalOpenModal(id);const x=id?state.positions.find(p=>p.id===id):null;document.querySelector('#asset-sector').value=defaultSector(x||{type:document.querySelector('#asset-type').value})};
document.querySelector('#asset-type').addEventListener('change',e=>{document.querySelector('#asset-sector').value=defaultSector({type:e.target.value})});
render();
