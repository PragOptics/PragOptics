// Provider-return presentation only. Authority and credentials stay on the server.
export function shippoAuthorizationUrl(answer, mode) {
  try {
    const oauth = new URL(answer.url);
    if (oauth.origin !== 'https://goshippo.com' || oauth.pathname !== '/oauth/authorize' || oauth.username || oauth.password || oauth.hash || !oauth.searchParams.get('state')) return '';
    if (mode === 'discover') return oauth.href;
    if (mode !== 'new') return '';
    const signup = new URL(answer.signupUrl);
    if (signup.origin !== 'https://apps.goshippo.com' || signup.pathname !== '/join' || signup.username || signup.password || signup.hash ||
        signup.searchParams.size !== 1 || signup.searchParams.get('next') !== answer.url) return '';
    return signup.href;
  } catch { return ''; }
}

export function shippoCanBuy(connection) {
  const d = connection?.detail;
  if (connection?.provider === 'shippo' && !d?.managed) return connection.status === 'ACTIVE';   // the customer's own pasted key (2026-12-27)
  return connection?.status === 'ACTIVE' && d?.oauthStage === 'connected' && d.identityVerified === true && !d.historyOnly &&
    d.requiresAccountConfirmation !== true && !!d.shippoAccountId && d.confirmedAccountId === d.shippoAccountId &&
    !!d.shippoAccountEmail && d.confirmedAccountEmail === d.shippoAccountEmail;
}

// WHEN SHIPPO'S OWN PAGE FAILS WHILE IT MAKES THE ACCOUNT (Cameron, 2026-12-27, connecting a customer's Shippo: its create-account page showed an error, and on the second
// press said the account already exists; it had made the account while showing a failure. What worked: Log in on that page with the same account, then approve. His order:
// "ANNOTATE OUR CONNECTED ACCOUNT, AT LEAST FOR SHIPPO ... IN THE SPACE WHERE THE USER SEES THE CONNECTED ACCOUNT FOR SHIPPO ON OUR PLATFORM, TO GUIDE THEM THROUGH THIS").
// The last step in his words: "THE PAGE THAT THE USER CLICKS TO AUTHORIZE SHIPPO". The first wording said "approve PragOptics"; his correction: "its not pragoptics getting
// approved, its shippo. its their stuff".
// Said on the Shippo row while it waits for the authorization, which is where a person stands when they come back from Shippo's page. Seen once; so "may".
export const SHIPPO_ACCOUNT_MADE_NOTE = 'If Shippo shows an error while you create the account, or says the account already exists, the account may have been created all the same: choose Log in on Shippo’s page, sign in with that account, and authorize Shippo.';

export function shippoConnectionWords(connection = {}) {
  const detail = connection.detail || {};
  const active = connection.status === 'ACTIVE';
  const stage = String(detail.oauthStage || '');
  const working = !active && ['processing', 'verifying', 'awaiting_confirmation'].includes(stage);
  const failed = !active && (stage === 'failed' || detail.failed === true);
  const disconnected = connection.status === 'REJECTED' || detail.disconnected === true;
  const verifiedIdentity = detail.identityVerified === true;
  const historyOnly = detail.historyOnly === true;
  const confirmed = shippoCanBuy(connection);
  const review = !historyOnly && !confirmed && (active || ['verifying', 'awaiting_confirmation'].includes(stage));
  const rejected = stage === 'account_rejected';
  const newAttempt = ['account_mismatch', 'identity_unavailable', 'intent_required'].includes(stage);
  // a connection from before the account choice existed, which a check on our side moved to label history without asking Shippo (2026-12-29); the same button brings it back
  const endedByCheck = active && historyOnly && stage === 'intent_required';
  const intended = String(detail.intendedEmail || '').trim().toLowerCase();
  const matchesIntent = !!intended && intended === String(detail.shippoAccountEmail || '').trim().toLowerCase();
  const discovered = ['discover', 'new'].includes(detail.oauthMode);
  const canConfirm = review && stage === 'awaiting_confirmation' && !!detail.confirmationId && verifiedIdentity &&
    detail.lastCheckSucceeded === true && !!detail.shippoAccountId && !!detail.shippoAccountEmail &&
    (discovered || matchesIntent || (active && !intended)) && (!detail.confirmedAccountId || detail.confirmedAccountId === detail.shippoAccountId);
  const identity = active || stage === 'awaiting_confirmation' || (stage === 'verifying' && verifiedIdentity)
    ? (verifiedIdentity && (detail.shippoAccountEmail || detail.shippoAccountId)
      ? [detail.shippoAccountEmail, detail.shippoAccountId].filter(Boolean).join(' · ')
      : 'Shippo account identity has not been verified')
    : (stage === 'verifying' ? 'Authorization received; checking the Shippo account' : 'Shippo account not yet confirmed');
  const count = Number(detail.carrierAccounts);
  const summary = active && Number.isFinite(count) ? `${count} carrier ${count === 1 ? 'account' : 'accounts'}` : '';
  const fallback = stage === 'processing' ? 'Shippo is processing the authorization. Check the connection again if this continues.'
    : stage === 'verifying' ? 'Shippo account verification is pending. Check the connection again to retry.'
      : disconnected ? 'This Shippo authorization is no longer available. Connect the account again.'
        : failed ? 'Shippo authorization did not finish. Review the diagnostic before trying again.'
          : `At Shippo, sign in or create the account you want this environment to use. ${SHIPPO_ACCOUNT_MADE_NOTE}`;
  const notices = endedByCheck ? ['Our own check ended this connection by mistake. Press Check status and it comes back.'] : [String(connection.lastError || '').trim(), active && !verifiedIdentity ? String(detail.identityWarning || 'Check which Shippo account is connected before purchasing a label.') : ''].filter(Boolean);
  const diagnostic = String(detail.oauthErrorCode || '').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 80);
  if (diagnostic && !active && !notices.some(text => text.includes(diagnostic))) notices.push(`Shippo diagnostic: ${diagnostic}${Number(detail.oauthHttpStatus) ? ` (HTTP ${Number(detail.oauthHttpStatus)})` : ''}.`);
  const previous = detail.lastAuthorizationFailure;
  const previousCode = String(previous?.code || '').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 80);
  if (active && previousCode && Number.isFinite(Date.parse(previous?.at)) && Date.parse(detail.authorizedAt) > Date.parse(previous.at)) {
    notices.push(`Earlier authorization attempt: ${previousCode}${Number(previous.httpStatus) ? ` (HTTP ${Number(previous.httpStatus)})` : ''}. A later authorization completed successfully.`);
  }
  if (historyOnly) notices.push('Past labels stay available in Shipping.');
  else if (rejected) notices.push('You declined this billing account. Connect Shippo to choose another account.');
  else if (newAttempt) notices.push(shippoReturnWords(stage));
  else if (stage === 'preparing_storage') notices.push('PragOptics is preparing secure storage for this connection. Retry secure setup to continue to Shippo.');
  else if (!active && stage === 'awaiting_confirmation' && !discovered && !matchesIntent) notices.push('Choose a different account to restart authorization.');
  else if (review && stage !== 'verifying' && !discovered) notices.push(verifiedIdentity && detail.confirmationId
    ? 'Confirm the Shippo account that should pay for new shipping labels.'
    : 'Check the connection again for the provider account details needed to confirm new label purchases.');
  return {
    identity: [identity, summary].filter(Boolean).join(' · '),
    label: historyOnly ? 'label history only' : confirmed ? 'Connected' : stage === 'verifying' ? 'verifying account' : review ? 'confirmation needed' : stage === 'account_mismatch' ? 'account mismatch' : newAttempt ? 'account selection needed' : rejected ? 'choose another account' : stage === 'preparing_storage' ? 'preparing secure connection' : stage === 'processing' ? 'processing authorization' : disconnected ? 'disconnected' : failed ? 'authorization failed' : detail.declined ? 'declined' : 'awaiting authorization',
    kind: confirmed ? 'verified' : disconnected || failed ? 'bad' : 'pending',
    needs: [...new Set(notices)].join(' ') || (active || canConfirm ? '' : fallback),
    canAuthorize: !active && !working && !historyOnly,
    canConfirm,
    canCreateNew: canConfirm && discovered && connection.status === 'PENDING',
    canReject: review && !!detail.confirmationId,
    canCheck: endedByCheck || (stage !== 'preparing_storage' && !newAttempt && !rejected)
  };
}

export function shippoReturnWords(outcome) {
  if (outcome === 'account_rejected') return 'You declined this billing account. Connect Shippo to choose another account.';
  if (outcome === 'preparing_storage') return 'PragOptics is preparing secure storage for this connection.';
  if (outcome === 'account_mismatch') return 'Shippo did not authorize the requested account.';
  if (outcome === 'identity_unavailable') return 'Shippo could not verify the account email. Connect Shippo to retry.';
  if (outcome === 'intent_required') return 'Connect Shippo to start a new authorization.';
  if (outcome === 'awaiting_confirmation' || outcome === 'confirmation') return 'Review the Shippo account below and choose whether to use it for new labels.';
  if (outcome === 'failed') return 'Shippo authorization did not finish. The connection below retains the diagnostic.';
  if (outcome === 'processing') return 'Shippo authorization is still being processed. Check the connection below; do not start another signup.';
  if (outcome === 'verifying') return 'Shippo authorization was received. Check the connection below to finish account verification.';
  if (outcome === 'declined') return 'Shippo authorization was declined.';
  return 'Returned from Shippo. Checking the connected account and its identity…';
}
