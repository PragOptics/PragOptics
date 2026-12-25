// A LONG LIST DRAWN AGAIN PUTS BACK ONLY WHAT CHANGED (2026-12-25, src/account/longList.js). With the 2,000 people of a team
// on the page a press wrote and laid out every row again. What must hold: the rows that read the same keep their elements,
// and what is on the page is, letter for letter, what a whole drawing gives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { smallPage } from './small-page.mjs';
import { putHtml, LONG } from '../src/account/longList.js';

const N = LONG + 60;
const role = (id, has) => `<select id="r-${id}">${['viewer', 'member', 'admin'].map(r => `<option value="${r}"${r === has ? ' selected' : ''}>${r}</option>`).join('')}</select>`;
const row = ({ id, has = 'member', asks = '' }) => `<tr data-id="${id}"><td>Person ${id}</td><td>${role(id, has)}<input type="checkbox" id="c-${id}"></td></tr>${asks ? `<tr class="ev-note-row"><td colspan="2">${asks}</td></tr>` : ''}`;
const panel = (people, { title = 'Members', tone = 'calm', foot = '', head = 'Role' } = {}) => `<p>${title}</p><section class="card ${tone}"${foot ? ' data-foot="1"' : ''}><h5>${title} ${people.length}</h5><div class="adm-table-scroll"><table><thead><tr><th>Name</th><th>${head}</th></tr></thead><tbody>${people.map(row).join('')}</tbody></table></div>${foot ? `<p>${foot}</p>` : ''}</section><div class="invite"><table><tbody><tr><td>An invite</td></tr></tbody></table><input id="who" value=""></div>`;
const team = (n = N) => Array.from({ length: n }, (_, i) => ({ id: i }));
const host = () => { const page = smallPage('<div id="a"></div><div id="b"></div>'); return { page, a: page.one('#a'), whole: html => { page.one('#b').innerHTML = html; return page.one('#b').innerHTML; } }; };
const rows = el => new Map(el.querySelectorAll('tr[data-id]').map(tr => [tr.getAttribute('data-id'), tr]));

test('a question opened under one row leaves every row its element', () => {
  const { a, whole } = host(), people = team();
  putHtml(a, panel(people));
  const was = rows(a), frame = a.querySelector('.adm-table-scroll'); frame.scrollLeft = 40;
  people[7].asks = 'Suspend Person 7?';
  putHtml(a, panel(people));
  assert.equal(a.innerHTML, whole(panel(people)));
  assert.equal([...rows(a)].filter(([id, tr]) => was.get(id) !== tr).length, 0);
  assert.equal(a.querySelector('.adm-table-scroll'), frame); assert.equal(frame.scrollLeft, 40);
});

test('a person who changed, one who left and one who came: the rest keep their elements, and the count around them is new', () => {
  const { a, whole } = host(), people = team();
  putHtml(a, panel(people));
  const was = rows(a);
  people[3].has = 'admin'; people.splice(100, 1); people.splice(150, 0, { id: 'new' });
  const next = panel(people, { tone: 'warn', foot: 'One change.' });
  putHtml(a, next);
  assert.equal(a.innerHTML, whole(next));
  assert.deepEqual([...rows(a)].filter(([id, tr]) => was.get(id) !== tr).map(([id]) => id), ['3', 'new']);
});

test('whatever changed, the page reads as a whole drawing would', () => {
  const { a, whole } = host();
  let seed = 7, kept = 0; const any = n => (seed = (seed * 48271) % 2147483647) % n;
  let people = team(), look = {}, fresh = 1000;
  putHtml(a, panel(people));
  for (let round = 0; round < 60; round++) {
    const was = new Set(rows(a).values());
    for (let k = any(5); k >= 0; k--) {
      const at = any(people.length), what = any(7);
      if (what === 0) people.splice(at, 1);
      else if (what === 1) people.splice(at, 0, { id: fresh++ });
      else if (what === 2) people[at] = { ...people[at], has: ['viewer', 'member', 'admin'][any(3)] };
      else if (what === 3) people[at] = { ...people[at], asks: people[at].asks ? '' : `Ask ${round}?` };
      else if (what === 4) people.push(...people.splice(at, 3));
      else if (what === 5) look = { ...look, title: `Members ${round}`, tone: any(2) ? 'warn' : 'calm' };
      else look = { ...look, foot: any(2) ? `Foot ${round}` : '' };
    }
    if (round % 20 === 19) people.reverse();
    const next = panel(people, look);
    putHtml(a, next);
    assert.equal(a.innerHTML, whole(next), `round ${round}`);
    kept += [...rows(a).values()].filter(tr => was.has(tr)).length;
  }
  assert.ok(kept > 60 * N * .9, `${kept} rows kept their elements`);
});

test('a role picked and not saved, and a box ticked, go back to what the page says', () => {
  const { page, a } = host(), people = team();
  people[30].asks = '<input id="cap" type="number" value="5">';
  putHtml(a, panel(people));
  page.one('#cap').value = '77';
  page.one('#r-9').value = 'admin'; page.one('#c-9').checked = true; page.one('#who').value = 'half typed';
  people[20].asks = 'Remove Person 20?';
  putHtml(a, panel(people));
  assert.equal(page.one('#r-9').value, 'member'); assert.equal(page.one('#c-9').checked, false); assert.equal(page.one('#who').value, ''); assert.equal(page.one('#cap').value, '5');
});

test('rows that read the same: as many are left as the text has', () => {
  const { a, whole } = host(), same = Array.from({ length: N }, () => ({ id: 1 }));
  for (const n of [N, N - 3, N - 1]) { putHtml(a, panel(same.slice(0, n))); assert.equal(a.innerHTML, whole(panel(same.slice(0, n)))); }
});

test('a short list, other columns and a page that something else drew meanwhile are drawn whole', () => {
  const { a, whole } = host();
  const short = team(LONG - 1);
  putHtml(a, panel(short)); let was = rows(a); putHtml(a, panel(short));
  assert.notEqual(rows(a).get('5'), was.get('5'));
  const people = team();
  putHtml(a, panel(people)); was = rows(a); putHtml(a, panel(people, { head: 'Standing' }));
  assert.notEqual(rows(a).get('5'), was.get('5')); assert.equal(a.innerHTML, whole(panel(people, { head: 'Standing' })));
  people[8].asks = '<table><tbody><tr><td>Its own table</td></tr></tbody></table>';
  for (const title of ['One', 'Two']) { putHtml(a, panel(people, { title })); assert.equal(a.innerHTML, whole(panel(people, { title }))); }
  people[8].asks = '';
  putHtml(a, panel(people));
  a.innerHTML = '<p>Could not load your team.</p>';
  putHtml(a, panel(people)); assert.equal(a.innerHTML, whole(panel(people)));
  a.querySelector('tr[data-id="5"]').remove();
  putHtml(a, panel(people)); assert.equal(a.innerHTML, whole(panel(people)));
});
