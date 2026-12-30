// A site that is not online yet: a zip with index.html at the top. Read as if it were served at the live address. Nothing is ever written to disk or served.
import JSZip from 'jszip';

export const ZIP = { bytes: 100 * 1024 * 1024, files: 2000 };
const TYPE = { html: 'text/html', htm: 'text/html', xml: 'application/xml', txt: 'text/plain', css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon', woff2: 'font/woff2', pdf: 'application/pdf' };

/** Unpacks into memory. Counts while unpacking, because a zip can lie about its size. */
export async function openZip(bytes, limit = ZIP) {
  let z; try { z = await JSZip.loadAsync(bytes); } catch { throw new Error('This file is not a zip, or it is damaged.'); }
  const list = Object.values(z.files), files = new Map(); let n = 0;
  if (list.filter((f) => !f.dir).length > limit.files) throw new Error(`The zip holds more than ${limit.files.toLocaleString('en-IN')} files.`);
  for (const f of list) {
    const name = f.unsafeOriginalName || f.name;
    if (/(^|[\\/])\.\.([\\/]|$)/.test(name) || /^[\\/]|^[A-Za-z]:|\0/.test(name)) throw new Error(`The zip holds a path that leaves its folder: ${name.slice(0, 80)}. It was not opened.`);
    if (typeof f.unixPermissions === 'number' && (f.unixPermissions & 0xf000) === 0xa000) throw new Error(`The zip holds a link to another place: ${name.slice(0, 80)}. It was not opened.`);
    if (f.dir) continue;
    files.set(f.name.replace(/\\/g, '/'), await new Promise((ok, no) => {
      const parts = [], s = f.nodeStream();
      s.on('data', (c) => { n += c.length; if (n > limit.bytes) { s.destroy(); s.pause?.(); no(new Error(`Unpacked, the zip is larger than ${Math.round(limit.bytes / 1048576)} MB.`)); } else parts.push(c); });
      s.on('end', () => ok(Buffer.concat(parts))); s.on('error', () => no(new Error('The zip is damaged.')));
    }));
  }
  if (!files.has('index.html')) {
    const top = [...new Set([...files.keys()].map((k) => k.split('/')[0]))]; // many programs put one folder around everything
    if (top.length === 1 && files.has(`${top[0]}/index.html`)) return new Map([...files].map(([k, v]) => [k.slice(top[0].length + 1), v]));
    throw new Error('There is no index.html at the top of the zip. Pack the content of the site folder, not a folder around it.');
  }
  return files;
}
/** Answers like a plain web server at https://{domain}. */
export class ZipReader {
  constructor(files, domain) { this.files = files; this.domain = domain; this.count = 0; }
  #file(path) {
    let p; try { p = decodeURIComponent(path); } catch { return { status: 404 }; }
    const f = p.replace(/^\/+/, '');
    if (/(^|\/)\./.test(f)) return { status: 404 };
    if (f === '' || f.endsWith('/')) return this.files.has(`${f}index.html`) ? { status: 200, name: `${f}index.html` } : { status: 404 };
    if (this.files.has(f)) return { status: 200, name: f };
    if (this.files.has(`${f}/index.html`)) return { status: 301, to: `${path}/` };
    return { status: 404 };
  }
  async get(url) {
    this.count++; const steps = []; let at = url;
    for (;;) {
      const u = new URL(at), r = this.#file(u.pathname);
      if (r.status === 301) { const to = `${u.origin}${r.to}${u.search}`; steps.push({ from: at, status: 301, to }); at = to; continue; }
      const body = r.status === 200 ? this.files.get(r.name) : this.files.get('404.html') || Buffer.from('Not found'), ext = (r.name || '404.html').split('.').pop().toLowerCase();
      return { asked: url, final: at, steps, status: r.status, headers: { 'content-type': TYPE[ext] || 'application/octet-stream' }, body, bytes: body.length, cut: false };
    }
  }
}
