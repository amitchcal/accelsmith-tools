// Reads a sitemap strictly: it must be valid XML with urlset or sitemapindex.
import { SaxesParser } from 'saxes';
import { gunzipSync } from 'node:zlib';

export function parseSitemap(bytes) {
  let b = bytes; if (b[0] === 0x1f && b[1] === 0x8b) { try { b = gunzipSync(b, { maxOutputLength: 60 * 1024 * 1024 }); } catch { return { ok: false, error: 'The packed file cannot be opened.', urls: [], maps: [] }; } }
  const urls = [], maps = [], path = []; let root = '', error = '', text = '';
  const p = new SaxesParser({ xmlns: false });
  p.on('error', (e) => { error ||= e.message.replace(/^\d+:\d+:\s*/, (m) => `Line ${m.split(':')[0]}: `); });
  p.on('opentag', (t) => { const n = t.name.replace(/^.*:/, ''); if (!path.length) root = n; path.push(n); text = ''; });
  p.on('text', (t) => { text += t; }); p.on('cdata', (t) => { text += t; });
  p.on('closetag', () => { const n = path.join('/'); if (n === 'urlset/url/loc') urls.push(text.trim()); if (n === 'sitemapindex/sitemap/loc') maps.push(text.trim()); path.pop(); text = ''; });
  try { p.write(b.toString('utf8').replace(/^\uFEFF/, '')).close(); } catch (e) { error ||= String(e.message); }
  if (!error && !['urlset', 'sitemapindex'].includes(root)) error = `It begins with <${root || 'nothing'}> and not with <urlset> or <sitemapindex>.`;
  if (!error && urls.length + maps.length > 50000) error = `It lists ${urls.length + maps.length} addresses. At most 50,000 are allowed in one file.`;
  return { ok: !error, error, root, urls: urls.filter(Boolean), maps: maps.filter(Boolean) };
}
