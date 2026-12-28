import test from 'node:test';
import assert from 'node:assert/strict';
import { shippoConnectionWords, shippoReturnWords, SHIPPO_ACCOUNT_MADE_NOTE } from '../src/account/shippoConnection.js';

test('authorization recovery shows the existing grant instead of inviting another signup', () => {
  for (const stage of ['processing', 'verifying']) {
    const words = shippoConnectionWords({status:'PENDING',detail:{oauthStage:stage}});
    assert.equal(words.canAuthorize,false);
    assert.equal(words.canCheck,true);
    assert.match(words.label,/processing|verifying/);
    assert.match(words.needs,/Check the connection again/i);
  }
});
test('connected account uses provider-verified identity and preserves a later read warning', () => {
  const words=shippoConnectionWords({status:'ACTIVE',lastError:'Shippo temporarily unavailable. Check again.',detail:{identityVerified:true,shippoAccountEmail:'different+owner@example.test',shippoAccountId:'merchant-1',carrierAccounts:14}});
  assert.equal(words.label,'confirmation needed');
  assert.match(words.identity,/different\+owner@example.test/);
  assert.match(words.needs,/temporarily unavailable/);
  assert.equal(words.canAuthorize,false);
});
test('a historical active row does not pretend a carrier list establishes the account identity', () => {
  const words=shippoConnectionWords({status:'ACTIVE',detail:{carrierAccounts:12,shippoAccountEmail:'unverified@example.test'}});
  assert.match(words.identity,/has not been verified/);
  assert.doesNotMatch(words.identity,/unverified@example/);
  assert.match(words.needs,/which Shippo account/);
});
test('provider error and diagnostic remain visible after return',()=>{
  const words=shippoConnectionWords({status:'PENDING',lastError:'Shippo rejected the authorization code.',detail:{oauthStage:'failed',oauthErrorCode:'invalid_grant',oauthHttpStatus:400}});
  assert.match(words.needs,/rejected.*invalid_grant.*400/);
  assert.equal(words.label,'authorization failed');
  assert.match(shippoReturnWords('failed'),/retains the diagnostic/);
  assert.match(shippoReturnWords('processing'),/still being processed/);
});
test('a successful retry still explains the earlier provider failure',()=>{
 const words=shippoConnectionWords({status:'ACTIVE',detail:{identityVerified:true,shippoAccountEmail:'owner@example.test',authorizedAt:'2026-11-28T04:46:08Z',lastAuthorizationFailure:{at:'2026-11-28T04:45:46Z',stage:'exchange',code:'invalid_grant',httpStatus:400}}});
 assert.equal(words.label,'confirmation needed');assert.match(words.needs,/Earlier authorization attempt: invalid_grant \(HTTP 400\).*later authorization completed successfully/);
});

// SHIPPO MADE THE ACCOUNT WHILE ITS PAGE SHOWED A FAILURE (Cameron, 2026-12-27, on a customer's environment): "could not complete the request", then "the account already exists".
// Logging in with that account worked. The row that waits for the authorization says so, because that is where the person stands when they come back from Shippo's page.
test('a Shippo row that waits for the authorization says what to do when Shippo fails while creating the account: log in with it; a row that is further along does not', () => {
  for (const waiting of [{ status: 'PENDING', detail: {} }, { status: 'PENDING', detail: { oauthStage: 'authorizing', oauthMode: 'discover' } }, { status: 'PENDING', detail: { oauthStage: 'authorizing', oauthMode: 'new' } }]) {
    const words = shippoConnectionWords(waiting); assert.equal(words.canAuthorize, true); assert.equal(words.kind, 'pending');
    assert.equal(words.needs, 'At Shippo, sign in or create the account you want this environment to use. If Shippo shows an error while you create the account, or says the account already exists, the account may have been created all the same: choose Log in on Shippo\u2019s page, sign in with that account, and authorize Shippo.');
  }
  assert.match(SHIPPO_ACCOUNT_MADE_NOTE, /account already exists.*choose Log in on Shippo\u2019s page, sign in with that account, and authorize Shippo\.$/);
  // Cameron, the same evening, on the first wording ("and approve PragOptics"): "its not pragoptics getting approved, its shippo. its their stuff"
  assert.doesNotMatch(SHIPPO_ACCOUNT_MADE_NOTE, /approve PragOptics/);
  const connected = shippoConnectionWords({ status: 'ACTIVE', detail: { oauthStage: 'connected', identityVerified: true, shippoAccountId: 'a1', confirmedAccountId: 'a1', shippoAccountEmail: 'shop@example.test', confirmedAccountEmail: 'shop@example.test', lastCheckSucceeded: true } });
  assert.equal(connected.label, 'Connected'); assert.doesNotMatch(connected.needs, /already exists/);
  for (const stage of ['processing', 'verifying', 'awaiting_confirmation']) assert.doesNotMatch(shippoConnectionWords({ status: 'PENDING', detail: { oauthStage: stage } }).needs, /already exists/, stage);
});
