(() => {
  const toggle=document.querySelector('#privacy-toggle');
  if(!toggle)return;
  const markMoneyInputs=()=>document.querySelectorAll('input[type="number"]').forEach(input=>{
    const label=(input.closest('label')?.textContent||'').toLocaleLowerCase('pt-PT');
    if(/valor|investid|custo|capital|montante|preço/.test(label)&&!/quantidade|unidades|\bup\b|taxa|percentagem|%/.test(label))input.dataset.moneyField='';
  });
  markMoneyInputs();
  new MutationObserver(markMoneyInputs).observe(document.body,{childList:true,subtree:true});
  toggle.checked=hideCurrencyValues;
  document.body.classList.toggle('privacy-active',hideCurrencyValues);
  toggle.addEventListener('change',()=>{
    hideCurrencyValues=toggle.checked;
    localStorage.setItem(PRIVACY_KEY,String(hideCurrencyValues));
    document.body.classList.toggle('privacy-active',hideCurrencyValues);
    render();
    toast(hideCurrencyValues?'Valores monetários ocultos':'Valores monetários visíveis');
  });
})();
