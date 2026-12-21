// tests/plain-address.test.mjs: the plain address (src/runtime/plainAddress.js) and the lane an address gets
// (src/runtime/config.js), 2026-12-21. Shopify's reviewer met "Sign in to PragOptics — Dev" and "Failed to fetch" on
// 2026-12-16. Reproduced on the live site on 2026-12-21: https://pragoptics.com./ (a period after .com) is the same
// site to the internet and another site to a browser, so config.js, which sent every hostname but two exact names to
// the Dev backend, sent it to Dev, and neither backend lets that address sign in. Two rules close it. A hostname that
// ends in a period is replaced with the same address without it, before anything else on the page runs. And a
// hostname the site does not know is Live; the Dev default is for localhost alone. Cameron, that morning: "so dumbass
// people can not do dumbass things, and so they CAN NOT REJECT MY APP AGAIN".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const PLAIN = new URL('../src/runtime/plainAddress.js', import.meta.url);
const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

// The page's own location, as a browser gives it for an address.
function at(address) {
  const u = new URL(address), replaced = [];
  const location = { href: u.href, protocol: u.protocol, hostname: u.hostname, port: u.port, pathname: u.pathname, search: u.search, hash: u.hash, replace: (to) => replaced.push(to) };
  const context = { location };
  vm.createContext(context);
  vm.runInContext(readFileSync(PLAIN, 'utf8'), context);
  return replaced;
}

test('an address with a period after the name is replaced with the same address without it, and nothing else of it changes', () => {
  assert.ok(existsSync(PLAIN), 'src/runtime/plainAddress.js');
  assert.deepEqual(at('https://pragoptics.com./'), ['https://pragoptics.com/']);
  assert.deepEqual(at('https://www.pragoptics.com./'), ['https://www.pragoptics.com/']);
  assert.deepEqual(at('https://pragoptics.com./#account?section=environment'), ['https://pragoptics.com/#account?section=environment']);
  assert.deepEqual(at('https://pragoptics.com./tracking/?t=abc#x'), ['https://pragoptics.com/tracking/?t=abc#x']);
  assert.deepEqual(at('https://localhost.:8443/#account'), ['https://localhost:8443/#account'], 'the port is kept');
});

test('a plain address is left alone', () => {
  for (const address of ['https://pragoptics.com/', 'https://www.pragoptics.com/#account', 'https://localhost:8443/', 'https://pragoptics.com/tracking/?t=abc'])
    assert.deepEqual(at(address), [], address);
});

test('the script decides from the hostname alone, with no storage, clock or network, and a failure leaves the page as it was', () => {
  const src = readFileSync(PLAIN, 'utf8');
  assert.doesNotMatch(src, /localStorage|sessionStorage|fetch\(|setTimeout|Date\.now|document\./);
  const context = { location: { get hostname() { throw new Error('denied'); }, replace() { throw new Error('must not be reached'); } } };
  vm.createContext(context);
  assert.doesNotThrow(() => vm.runInContext(src, context));
});

test('every page that talks to the platform loads it first, as a classic script of the site', () => {
  const index = read('index.html'), head = index.slice(0, index.indexOf('</head>'));
  assert.match(head, /<script src="\.\/src\/runtime\/plainAddress\.js"><\/script>/, 'a classic external script: the policy allows no inline script');
  const first = head.indexOf('<script');
  assert.equal(head.indexOf('<script src="./src/runtime/plainAddress.js"></script>'), first, 'the first script of index.html');
  assert.ok(first < head.indexOf('rel="stylesheet"'), 'before every stylesheet');
  const tracking = read('tracking/index.html');
  assert.match(tracking, /<script src="\.\.\/src\/runtime\/plainAddress\.js"><\/script>/);
  assert.equal(tracking.indexOf('<script src="../src/runtime/plainAddress.js"></script>'), tracking.indexOf('<script'), 'the first script of the tracking page');
});

// config.js reads the page's location as it loads; each case loads its own copy under the address given.
async function laneAt(hostname, n, hash = '') {
  const store = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  globalThis.location = { hostname, hash };
  globalThis.sessionStorage = store();
  globalThis.localStorage = store();
  const m = await import(`../src/runtime/config.js?case=${n}`);
  return { lane: m.LANE, api: m.PRAG_API_BASE };
}

test('a hostname the site does not know is Live; the Dev default is for localhost alone', async () => {
  const LIVE = { lane: 'live', api: 'https://api.pragoptics.com/api/v1' }, DEV = { lane: 'dev', api: 'https://dev.api.pragoptics.com/api/v1' };
  let n = 0;
  for (const hostname of ['pragoptics.com', 'www.pragoptics.com', 'pragoptics.com.', 'www.pragoptics.com.', 'pragoptics.github.io', 'PRAGOPTICS.COM', 'localhost.', ''])
    assert.deepEqual(await laneAt(hostname, n++), LIVE, JSON.stringify(hostname));
  assert.deepEqual(await laneAt('localhost', n++), DEV, 'the local development server keeps its Dev default');
});

// A transfer link's own lane word used to choose the backend for that load (2026-12-21, the second gap of that day):
// /#handoff=<any 32 letters>&lane=dev loaded the page on Dev before anything was proven. The address never chooses Dev,
// whatever comes after the #; the code is redeemed on the lane it names and only a proven session moves the tab
// (tests/lane-entry.test.mjs).
test('nothing after the # chooses the lane: a transfer link marked Dev still loads the page on Live', async () => {
  const LIVE = { lane: 'live', api: 'https://api.pragoptics.com/api/v1' };
  let n = 100;
  for (const hash of ['#handoff=' + 'A'.repeat(36) + '&lane=dev', '#handoff=' + 'a'.repeat(64) + '&to=account&lane=dev', '#lane=dev', '#account?lane=dev'])
    assert.deepEqual(await laneAt('pragoptics.com', n++, hash), LIVE, hash);
});
