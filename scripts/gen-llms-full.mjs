// llms-full.txt (2026-12-11): the full text of the pages an AI model should read about PragOptics, in one Markdown file, made
// from the pages themselves so it can never say something they do not: llms.txt's summary and key facts, the What is
// PragOptics page, the post-quantum page, the guide for AI assistants, then llms.txt's hardware, HART and contact sections.
// tests/llms-full.test.mjs fails when the file and a fresh generation differ. Generate: node scripts/gen-llms-full.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&middot;': '·', '&rarr;': '→', '&trade;': '™', '&copy;': '©', '&nbsp;': ' ' };
const decode = s => s.replace(/&[a-z#0-9]+;/g, e => ENTITIES[e] ?? e);
const abs = href => (href.startsWith('/') ? 'https://pragoptics.com' + href : href);

/** An article's HTML as plain Markdown: headings, paragraphs, lists, tables, code, links. */
export function articleMarkdown(html, demote = 1) {
  const a = html.indexOf('<article'), b = html.indexOf('</article>');
  let t = html.slice(html.indexOf('>', a) + 1, b);
  const inline = s => decode(s
    .replace(/<code>([\s\S]*?)<\/code>/g, '`$1`')
    .replace(/<strong>([\s\S]*?)<\/strong>/g, '**$1**')
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (m, h, x) => '[' + x.replace(/<[^>]+>/g, '') + '](' + abs(h) + ')')
    .replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
  const out = [];
  t = t.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/g, (m, inner) => {
    const rows = [...inner.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map(c => inline(c[1]).replace(/\|/g, '\\|')));
    if (!rows.length) return '';
    const md = ['| ' + rows[0].join(' | ') + ' |', '|' + rows[0].map(() => '---').join('|') + '|', ...rows.slice(1).map(r => '| ' + r.join(' | ') + ' |')];
    return '\n<!--TABLE-->' + md.join('\n') + '<!--/TABLE-->\n';
  });
  const re = /<!--TABLE-->([\s\S]*?)<!--\/TABLE-->|<h([1-3])[^>]*>([\s\S]*?)<\/h\2>|<p[^>]*>([\s\S]*?)<\/p>|<li>([\s\S]*?)<\/li>|<pre><code>([\s\S]*?)<\/code><\/pre>/g; let m;
  while ((m = re.exec(t))) {
    if (m[1]) out.push(m[1], '');
    else if (m[2]) out.push('#'.repeat(Math.min(6, +m[2] + demote)) + ' ' + inline(m[3]), '');
    else if (m[4] !== undefined) { const p = inline(m[4]); if (p) out.push(p, ''); }
    else if (m[5] !== undefined) out.push('- ' + inline(m[5]));
    else if (m[6] !== undefined) out.push('```', decode(m[6]).trim(), '```', '');
  }
  return out.join('\n').replace(/(\n- [^\n]*)\n(?!- |\n)/g, '$1\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function llmsFull() {
  const llms = read('llms.txt');
  const head = llms.slice(0, llms.indexOf('## The platform')).trim();
  const tail = llms.slice(llms.indexOf('## Bringing an idea to life')).trim();
  const guide = read('agent/guide.md').replace(/^# .*\n+/, '').replace(/^(#+) /gm, '$1## ');
  return [
    head, '',
    'This file holds the full text of the pages an AI model should read about PragOptics, made from the pages themselves. The short index is https://pragoptics.com/llms.txt.', '',
    '## What is PragOptics? (https://pragoptics.com/what-is-pragoptics/)', '',
    articleMarkdown(read('what-is-pragoptics/index.html'), 1).replace(/^## .*\n\n/, ''),
    '## Post-quantum TLS at PragOptics (https://pragoptics.com/post-quantum/)', '',
    articleMarkdown(read('post-quantum/index.html'), 1).replace(/^## .*\n\n/, ''),
    '## The guide for AI assistants to pragoptics.com (https://pragoptics.com/agent/)', '',
    guide.trim(), '',
    tail, ''
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(ROOT, 'llms-full.txt'), llmsFull());
  console.log('llms-full.txt written: ' + Buffer.byteLength(llmsFull()) + ' bytes');
}
