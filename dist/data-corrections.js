// Explicit user-confirmed correction, scoped to the exact archived transaction.
// Keep the record for audit; do not infer invalidity from hiddenFromHistory.
function correctConfirmedTransactions(data){
  for(const p of data.portfolios||[]){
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
