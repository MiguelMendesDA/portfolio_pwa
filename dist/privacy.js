(() => {
  const toggle=document.querySelector('#privacy-toggle');
  const quick=document.querySelector('#privacy-quick-toggle');
  const moneyPattern=/[+-]?\s*(?:\d[\d.\s]*,\d{2}\s*(?:€|EUR|USD)|(?:€|EUR|USD)\s*[+-]?\s*\d[\d.\s]*,\d{2})/g;
  const applyBlur=()=>{
    document.body.classList.toggle('privacy-active',hideCurrencyValues);
    if(!hideCurrencyValues)return;
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode(node){
      const parent=node.parentElement;
      if(!parent||parent.closest('script,style,input,textarea,.privacy-money')||!moneyPattern.test(node.nodeValue||''))return NodeFilter.FILTER_REJECT;
      moneyPattern.lastIndex=0;return NodeFilter.FILTER_ACCEPT;
    }});
    const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
    for(const node of nodes){
      const text=node.nodeValue||'';moneyPattern.lastIndex=0;let last=0;const fragment=document.createDocumentFragment();let match;
      while((match=moneyPattern.exec(text))){if(match.index>last)fragment.append(text.slice(last,match.index));const span=document.createElement('span');span.className='privacy-money';span.textContent=match[0];fragment.append(span);last=moneyPattern.lastIndex}
      if(last<text.length)fragment.append(text.slice(last));node.parentNode.replaceChild(fragment,node);
    }
  };
  const sync=()=>{if(toggle)toggle.checked=hideCurrencyValues;if(quick){quick.setAttribute('aria-pressed',String(hideCurrencyValues));quick.setAttribute('aria-label',hideCurrencyValues?'Mostrar valores':'Ocultar valores');quick.textContent=hideCurrencyValues?'◉':'◌'}applyBlur()};
  const markMoneyInputs=()=>document.querySelectorAll('input[type="number"]').forEach(input=>{
    const label=(input.closest('label')?.textContent||'').toLocaleLowerCase('pt-PT');
    if(/valor|investid|custo|capital|montante|preço/.test(label)&&!/quantidade|unidades|\bup\b|taxa|percentagem|%/.test(label))input.dataset.moneyField='';
  });
  markMoneyInputs();
  let applying=false;
  new MutationObserver(()=>{if(applying)return;markMoneyInputs();applying=true;applyBlur();applying=false}).observe(document.body,{childList:true,subtree:true});
  const change=()=>{
    hideCurrencyValues=toggle?toggle.checked:!hideCurrencyValues;
    localStorage.setItem(PRIVACY_KEY,String(hideCurrencyValues));
    sync();
    render();
    toast(hideCurrencyValues?'Valores monetários ocultos':'Valores monetários visíveis');
  };
  if(toggle)toggle.addEventListener('change',()=>{
    hideCurrencyValues=toggle.checked;
    localStorage.setItem(PRIVACY_KEY,String(hideCurrencyValues));
    sync();
    render();
    toast(hideCurrencyValues?'Valores monetários ocultos':'Valores monetários visíveis');
  });
  if(quick)quick.addEventListener('click',change);
  sync();
})();
