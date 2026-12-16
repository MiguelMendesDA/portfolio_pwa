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
correctConfirmedTransactions(state);
const renderBeforeCorrections=render;
render=function(){correctConfirmedTransactions(state);renderBeforeCorrections()};
render();
