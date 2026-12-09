(() => {
  const select=document.querySelector('#portfolio-select'), add=document.querySelector('#new-portfolio-btn');
  function sync(){select.innerHTML=state.portfolios.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');select.value=state.activePortfolioId}
  function load(id){save();const target=state.portfolios.find(p=>p.id===id);if(!target)return;state.activePortfolioId=id;state.positions=target.positions||[];state.history=target.history||[];state.notes=target.notes||'';document.querySelector('#notes').value=state.notes;save();sync();render();toast('Portfólio alterado')}
  select.onchange=()=>load(select.value);
  add.onclick=()=>{const name=prompt('Nome do novo portfólio:','Novo portfólio')?.trim();if(!name)return;save();const id='portfolio-'+Date.now();state.portfolios.push({id,name,positions:[],history:[],notes:''});state.activePortfolioId=id;state.positions=[];state.history=[];state.notes='';save();sync();render();toast('Portfólio criado')};
  sync();
})();
