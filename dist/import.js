function preparePortfolioImport(data){
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const fail=message=>{throw new Error(message)};
  if(!object(data))fail('O ficheiro não é um backup de portfólio.');
  const list=(value,label)=>{if(!Array.isArray(value))fail(label+' deve ser uma lista.');return value};
  const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'));
  const number=value=>typeof value==='number'&&Number.isFinite(value);
  const ids=(items,label)=>{const seen=new Set();for(const item of items){if(!object(item)||typeof item.id!=='string'||!item.id||seen.has(item.id))fail(label+': identificador inválido ou duplicado.');seen.add(item.id)}};
  if(data.portfolios===undefined){list(data.positions,'Ativos');data.portfolios=[{id:'portfolio-main',name:'Portfólio principal',positions:data.positions,history:data.history||[],notes:data.notes||''}];data.activePortfolioId='portfolio-main'}
  const portfolios=list(data.portfolios,'Portfólios');if(!portfolios.length)fail('O backup não contém portfólios.');ids(portfolios,'Portfólios');
  for(const p of portfolios){
    if(typeof p.name!=='string'||!p.name.trim())fail('Nome de portfólio inválido.');
    list(p.positions,'Ativos de '+p.name);ids(p.positions,'Ativos de '+p.name);
    for(const a of p.positions){if(typeof a.name!=='string'||!a.name||!number(a.current)||a.current<0||!number(a.invested)||a.invested<0||!date(a.date))fail('Valores ou data inválidos no ativo '+(a.name||'sem nome')+'.');if(!['EUR','USD'].includes(a.currency))fail('Moeda inválida no ativo '+a.name+'.');if(a.transactions!==undefined)list(a.transactions,'Transações de '+a.name)}
    p.history=p.history??[];list(p.history,'Histórico de '+p.name);for(const h of p.history)if(!object(h)||!date(h.date)||!number(h.value)||typeof h.title!=='string')fail('Registo de histórico inválido em '+p.name+'.');
    p.archivedTransactions=p.archivedTransactions??[];list(p.archivedTransactions,'Operações arquivadas');
    for(const t of [...p.positions.flatMap(a=>a.transactions||[]),...p.archivedTransactions])if(!object(t)||!date(t.date)||!number(t.amount)||typeof t.type!=='string')fail('Operação inválida em '+p.name+'.');
    if(Array.isArray(p.notes)&&p.notes.length===0)p.notes='';
    p.notes=p.notes??'';if(typeof p.notes!=='string')fail('Notas inválidas em '+p.name+'.');
  }
  data.combinations=data.combinations??[{id:'combined-main',name:'Combinado principal',portfolioIds:portfolios.filter(p=>p.includeCombined===true).map(p=>p.id)}];
  list(data.combinations,'Combinados');ids(data.combinations,'Combinados');
  for(const c of data.combinations){if(typeof c.name!=='string')fail('Nome de combinado inválido.');list(c.portfolioIds,'Portfólios do combinado');c.portfolioIds=[...new Set(c.portfolioIds.filter(id=>portfolios.some(p=>p.id===id)))]}
  const active=portfolios.find(p=>p.id===data.activePortfolioId)||portfolios[0];data.activePortfolioId=active.id;data.positions=active.positions;data.history=active.history;data.notes=active.notes;
  data.activeCombinationId=data.combinations.find(c=>c.id===data.activeCombinationId)?.id||data.combinations[0]?.id||null;
  return data;
}
(() => {
  const input=document.querySelector('#import-file'),button=document.querySelector('#import-btn');
  const status=document.createElement('p');status.className='valuation-error';status.setAttribute('role','status');status.hidden=true;document.querySelector('.holdings-tools').after(status);
  let busy=false;
  input.onchange=async()=>{
    const file=input.files[0];if(!file||busy)return;busy=true;button.disabled=true;status.hidden=true;
    try{
      const imported=preparePortfolioImport(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
      const count=imported.portfolios.reduce((sum,p)=>sum+p.positions.length,0);
      if(!confirm(`Importar ${imported.portfolios.length} portfólios e ${count} ativos? Os dados atuais serão substituídos pelos do backup.`))return;
      const previous=state,previousCombined=combinedView,stored=localStorage.getItem(KEY);
      try{localStorage.setItem(KEY,JSON.stringify(imported));state=imported;combinedView=false;document.querySelector('#notes').value=state.notes;render();nav('holdings')}
      catch(cause){state=previous;combinedView=previousCombined;try{if(stored===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,stored);document.querySelector('#notes').value=state.notes||'';render()}catch{}throw new Error('Não foi possível aplicar o backup. Os dados anteriores foram repostos. '+cause.message)}
      status.textContent=`Importação concluída: ${imported.portfolios.length} portfólios e ${count} ativos.`;status.hidden=false;toast('Dados importados');
    }catch(cause){status.textContent=cause instanceof SyntaxError?'JSON inválido. Usa o ficheiro criado por Exportar dados.':cause.message;status.hidden=false}
    finally{input.value='';busy=false;button.disabled=false}
  };
})();
