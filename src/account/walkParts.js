/* THE PARTS OF A WALK (2027-01-01, out of storeSetup.js, which drew them first): whose turn it is, the line of steps, and what stands. They are the shipping window's status and steps and the licensing wizard's list.
 * The Store card (storeSetup.js) and the walk through Google (googleWalk.js) draw with them, so a walk looks the same wherever somebody meets one. */
import { esc } from '../ui/words.js';
import { ico } from './cards.js';

export const spin = '<span class="way-spin st-spin" aria-hidden="true"></span>';
/** Whose turn it is: an icon, one line over the title, the title, a sentence, and a tag at the side. */
export const banner = (icon, eyebrow, title, words, tag) => `<div class="shipment-status st-status"><span class="shipment-status-icon">${icon}</span><div><span class="shipment-eyebrow">${esc(eyebrow)}</span><h4>${esc(title)}</h4><p>${esc(words)}</p></div>${tag ? `<span class="shipment-status-tag">${esc(tag)}</span>` : ''}</div>`;
/** The steps in a line, each with its number until it is done. steps: [{ label, done }] */
export const strip = (steps) => { const at = steps.findIndex(x => !x.done); return `<ol class="shipment-progress st-progress" style="grid-template-columns:repeat(${steps.length},minmax(0,1fr))">${steps.map((x, i) => `<li class="${x.done ? 'is-complete' : i === at ? 'is-current' : ''}"${i === at ? ' aria-current="step"' : ''}><span>${x.done ? '✓' : i + 1}</span>${esc(x.label)}</li>`).join('')}</ol>`; };
/** What stands and what does not yet. lines: [{ ok, words }] */
export const lines = (list) => `<ul class="lic-wiz-steps">${list.map(l => `<li class="lic-wiz-step ${l.ok ? 'is-done' : ''}">${l.ok ? ico('check', 14) : '<span class="lic-wiz-dot"></span>'}<span>${esc(l.words)}</span></li>`).join('')}</ul>`;
