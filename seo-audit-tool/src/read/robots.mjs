// robots.txt after RFC 9309: the group for that crawler, else "*". The longest matching path wins, and Allow wins a tie.
export function parseRobots(text) {
  const groups = [], sitemaps = []; let cur = null, open = false;
  String(text).replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).forEach((full, i) => {
    const m = /^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*$/.exec(full.replace(/#.*$/, '')); if (!m) return;
    const k = m[1].toLowerCase(), v = m[2];
    if (k === 'sitemap') { if (v) sitemaps.push({ url: v, line: i + 1 }); return; }
    if (k === 'user-agent') { if (!open) { cur = { agents: [], rules: [], delay: 0 }; groups.push(cur); open = true; } cur.agents.push(v.toLowerCase().split('/')[0].trim()); return; }
    if (!['allow', 'disallow', 'crawl-delay'].includes(k)) return;
    open = false; if (!cur) return;
    if (k === 'crawl-delay') cur.delay = Number(v) || 0; else if (v) cur.rules.push({ allow: k === 'allow', path: v, line: i + 1 });
  });
  return { groups, sitemaps };
}
const same = (s) => { try { return encodeURI(decodeURI(s)); } catch { return s; } };
const matches = (rule, path) => { const end = rule.endsWith('$'), re = same(end ? rule.slice(0, -1) : rule).split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*'); return new RegExp(`^${re}${end ? '$' : ''}`).test(same(path)); };

export function groupFor(robots, agent) {
  const a = agent.toLowerCase(), own = robots.groups.filter((g) => g.agents.includes(a)), use = own.length ? own : robots.groups.filter((g) => g.agents.includes('*'));
  return { own: !!own.length, rules: use.flatMap((g) => g.rules), delay: Math.max(0, ...use.map((g) => g.delay)) };
}
/** Returns { allowed, rule } where rule is the line that decided. */
export function decide(robots, agent, path) {
  if (path === '/robots.txt') return { allowed: true, rule: null };
  let best = null; for (const r of groupFor(robots, agent).rules) if (matches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  return { allowed: !best || best.allow, rule: best };
}
