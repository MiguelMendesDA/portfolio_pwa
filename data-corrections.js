// Explicit user-confirmed correction, scoped to the exact archived transaction.
// Keep the record for audit; do not infer invalidity from hiddenFromHistory.
function correctConfirmedTransactions(data){
  for(const p of data.portfolios||[]){
    if(p.id==='0d3d7e6e-0c95-45db-9cd9-7b45ded1366c'&&p.confirmedNetCapital===undefined){p.confirmedNetCapital=125000;p.confirmedCapitalCurrency='EUR';p.confirmedCapitalDate='2026-12-16'}
    for(const t of [...(p.positions||[]).flatMap(a=>a.transactions||[]),...(p.archivedTransactions||[])])if(t.hiddenFromHistory){t.excludedFromCalculations=true;t.exclusionReason='Registo eliminado pelo utilizador.'}
    for(const t of p.archivedTransactions||[]){
      if(t.id==='184ff10a-8934-4ee3-be43-13c47e0f5772'&&t.type==='buy'){
        t.excludedFromCalculations=true;
        t.exclusionReason='Operação inexistente, anulada por confirmação do utilizador.';
      }
    }
  }
}
// A deleted cash operation used to be excluded from history without reversing
// its effect on the automatic cash position. Reconcile that legacy difference
// once, while keeping future deletions idempotent.
function correctDeletedCashBalances(data){
  let changed=false;
  for(const portfolio of data.portfolios||[]){
    for(const cash of (portfolio.positions||[]).filter(position=>position.accountingCash)){
      const excluded=(cash.transactions||[]).filter(t=>t.excludedFromCalculations||t.hiddenFromHistory).reduce((sum,t)=>sum+(Number(transactionCash({...t,excludedFromCalculations:false}))||0),0);
      const adjusted=Number(cash.excludedCashAdjusted||0),difference=roundMoney(excluded-adjusted);
      if(!difference)continue;
      cash.current=Math.max(0,roundMoney(Number(cash.current||0)-difference));
      cash.invested=cash.current;
      cash.excludedCashAdjusted=excluded;
      changed=true;
    }
  }
  return changed;
}
correctConfirmedTransactions(state);
correctDeletedCashBalances(state);
const renderBeforeCorrections=render;
render=function(){correctConfirmedTransactions(state);correctDeletedCashBalances(state);renderBeforeCorrections()};
render();
