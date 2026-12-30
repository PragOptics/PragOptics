// WHAT AN ARCHIVE CARRIES, AND HOW THE CARD SAYS IT (PragOpticsBE auth/archive.js). The store came in on 2026-12-30: until then an archive held a shop's website, tables and
// files, and nothing of its orders and customers.
export const ARCHIVE_PARTS = [
  ['projects', 'layers', 'Projects', 'Every project and its latest draft'],
  ['stores', 'cart', 'Store', 'Products, orders, customers with their points, batches and settings; never a password'],
  ['tables', 'database', 'Tables', 'Every table, every row, up to 20,000 a table'],
  ['files', 'folder', 'Files', 'Every file up to 5 MB, 60 MB in all'],
  ['modules', 'puzzle', 'Installs', 'The installed builds and their settings, never a secret'],
  ['connections', 'plug', 'Connected accounts', 'Which accounts are connected, never a credential']
];
const many = (n, one, more) => `${Number(n || 0).toLocaleString('en-US')} ${Number(n) === 1 ? one : more}`;

/** One run in words: what went, and what was left out, which nobody would look for. */
export function archivedWords(counts = {}) {
  const c = counts || {}, out = [many(c.projects, 'project', 'projects')];
  if (Number(c.stores)) out.push(`${many(c.stores, 'store', 'stores')} with ${many(c.storeRows, 'record', 'records')}`);
  out.push(many(c.rows, 'table row', 'table rows'), many(c.files, 'file', 'files'));
  return out.join(', ') + (Number(c.filesSkipped) ? `; ${many(c.filesSkipped, 'file was', 'files were')} left out, over 5 MB or past 60 MB in all` : '');
}
