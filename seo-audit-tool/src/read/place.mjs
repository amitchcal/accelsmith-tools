// Where a site lives: turns addresses into paths that count from the site's own home page, and back.
const bare = (h) => String(h || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
export { bare as bareHost };

export class Place {
  /** base = address of the home page. live = the domain the site has, or will have, online. */
  constructor(base, live, preview) { this.set(base); this.live = bare(live || this.host); this.preview = preview; }
  set(base) { const u = new URL(base); this.origin = u.origin; this.host = bare(u.hostname); this.port = u.port; this.folder = u.pathname.replace(/[^/]*$/, ''); }
  url(path) { return `${this.origin}${this.folder}${path.replace(/^\//, '')}`; }
  /** The address a visitor of the live site would see. */
  liveUrl(path) { return `https://${this.live}${path}`; }
  /** Path of an address on this site, or null if it belongs to another site. The live domain and the preview are the same site. */
  path(url) {
    let u; try { u = new URL(url); } catch { return null; }
    if (!/^https?:$/.test(u.protocol)) return null; const h = bare(u.hostname), rest = u.pathname + u.search;
    if (h === this.host && u.port === this.port) return u.pathname.startsWith(this.folder) ? `/${rest.slice(this.folder.length)}` : u.pathname + '/' === this.folder ? '/' : this.preview ? rest : null;
    if (h === this.host && !this.preview) return rest; // http and https with their own ports
    return h === this.live && !u.port ? rest : null;
  }
}
