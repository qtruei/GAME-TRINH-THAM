// Only explicit, available actions can commit a verdict.
export function resolveFinale(trial, action, ledger) {
  if (!trial.active || trial.ended) return null;
  if (trial.phase === 'wrong_accusation_rebuttal')
    return action === 'accept_wrong_verdict' ? trial.pendingWrongEndingId : null;
  if (trial.phase !== 'finale_choice') return null;
  if (ledger === 'held') {
    if (action === 'burn_ledger') return 'ending-1-true';
    if (['secret_bargain', 'blackmail_bargain'].includes(action)) return 'ending-2-secret';
  }
  if (ledger === 'surrendered' && action === 'refuse_offer') return 'ending-1-true';
  return null;
}
