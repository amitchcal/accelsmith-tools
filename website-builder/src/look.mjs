// Colours, fonts and layouts (WB-0502, WB-0503). Every value is a name in one place, and text contrast is worked out, not guessed.
import { createHash } from 'node:crypto';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c) => `#${c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, t) => toHex(hex(a).map((x, i) => x + (hex(b)[i] - x) * t));
const lum = (h) => { const [r, g, b] = hex(h).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** Moves a colour towards black or white until text on the background can be read. */
export function readable(c, bg, need = 4.5) { const to = lum(bg) > 0.4 ? '#000000' : '#ffffff'; let x = c; for (let i = 0; i < 40 && contrast(x, bg) < need; i++) x = mix(x, to, 0.06); return x; }

export const COLOUR_SETS = {
  leaf: { name: 'Leaf and brass', main: '#1f4d3a', second: '#c0862c', bg: '#fbf9f2' },
  harbour: { name: 'Harbour blue', main: '#1d3f5e', second: '#cf6636', bg: '#f5f8fa' },
  brick: { name: 'Brick and lake', main: '#8c3b24', second: '#2f5d62', bg: '#fbf7f3' },
  plum: { name: 'Plum and straw', main: '#5a2a4d', second: '#b98a2e', bg: '#faf7f9' },
  slate: { name: 'Slate and rust', main: '#2b3640', second: '#c04f2b', bg: '#f5f6f6' },
  lagoon: { name: 'Lagoon and amber', main: '#0f5a5e', second: '#d08a30', bg: '#f3f8f7' },
  saffron: { name: 'Burnt saffron', main: '#944600', second: '#274c56', bg: '#fdf9f1' },
  indigo: { name: 'Indigo and coral', main: '#33408c', second: '#c8603f', bg: '#f6f6fb' },
};
export const FONT_PAIRS = {
  fraunces: { name: 'Fraunces with Figtree', head: 'Fraunces', body: 'Figtree', headFile: 'fraunces', bodyFile: 'figtree', weight: 560, art: 'fraunces', track: '-.018em', serif: true },
  newsreader: { name: 'Newsreader with Instrument Sans', head: 'Newsreader', body: 'Instrument Sans', headFile: 'newsreader', bodyFile: 'instrument-sans', weight: 480, art: 'newsreader', track: '-.02em', serif: true },
  bricolage: { name: 'Bricolage Grotesque with DM Sans', head: 'Bricolage Grotesque', body: 'DM Sans', headFile: 'bricolage-grotesque', bodyFile: 'dm-sans', weight: 680, art: 'bricolage-grotesque', track: '-.025em' },
  grotesk: { name: 'Space Grotesk with Work Sans', head: 'Space Grotesk', body: 'Work Sans', headFile: 'space-grotesk', bodyFile: 'work-sans', weight: 600, art: 'space-grotesk', track: '-.03em' },
  marcellus: { name: 'Marcellus with Mulish', head: 'Marcellus', body: 'Mulish', headFile: 'marcellus', bodyFile: 'mulish', static: { marcellus: [400], mulish: [400, 700] }, weight: 400, art: 'marcellus', track: '-.005em', serif: true },
  young: { name: 'Young Serif with Karla', head: 'Young Serif', body: 'Karla', headFile: 'young-serif', bodyFile: 'karla', static: { 'young-serif': [400] }, weight: 400, art: 'young-serif', track: '-.015em', serif: true },
  archivo: { name: 'Archivo with IBM Plex Sans', head: 'Archivo', body: 'IBM Plex Sans', headFile: 'archivo', bodyFile: 'ibm-plex-sans', static: { 'ibm-plex-sans': [400, 600] }, weight: 700, art: 'archivo', track: '-.02em' },
  zilla: { name: 'Zilla Slab with Instrument Sans', head: 'Zilla Slab', body: 'Instrument Sans', headFile: 'zilla-slab', bodyFile: 'instrument-sans', static: { 'zilla-slab': [600] }, weight: 600, art: 'zilla-slab', track: '-.015em', serif: true },
};
export const HEROES = { a: 'Words left, picture right', b: 'Large words across, picture as a band below', c: 'Dark panel with a card of key facts', d: 'Words in a frame over the drawing' };
export const LAYOUTS = { a: 'Even grid', b: 'Heading left, content right', c: 'Large list with lines' };
export const MOTIFS = { petal: 'Petals of a flower', braid: 'A braid line', plan: 'A floor plan', measure: 'A measuring line', path: 'A path with steps', plate: 'Plates and rims', weave: 'A woven pattern', blocks: 'Stacked blocks' };
const TRADE = { SAL: ['petal', 'braid'], REA: ['plan', 'blocks'], INT: ['measure', 'weave'], CON: ['path', 'blocks'], FOD: ['plate', 'weave'] };

const NAMED = { 'deep green': '#1f4d3a', 'dark green': '#1f4d3a', 'olive': '#5a6330', green: '#2c6b4a', 'navy blue': '#1c3557', navy: '#1c3557', 'dark blue': '#1d3f6e', 'royal blue': '#2747a0', 'sky blue': '#3b7fb5', blue: '#24528f', teal: '#0f5a5e', turquoise: '#16757a', maroon: '#6e1f2b', burgundy: '#6b2034', red: '#a82a2a', terracotta: '#a34e32', copper: '#9a5a33', rust: '#96431f', orange: '#b4530f', saffron: '#a65200', mustard: '#96700f', gold: '#94731c', yellow: '#8a6d00', brown: '#5f3f2a', purple: '#55317c', violet: '#54398a', lavender: '#62538f', pink: '#a83c67', grey: '#4a525a', gray: '#4a525a', black: '#22262a', charcoal: '#2b3036' };
const GROUND = { cream: '#fbf8ef', ivory: '#fcfaf2', beige: '#f8f3ea', white: '#ffffff', 'off white': '#faf9f6' };
/** Reads "Use deep green and cream. Avoid pink." */
export function coloursFromWords(text) {
  const use = [], avoid = []; let ground = '';
  for (const part of String(text || '').toLowerCase().split(/[.;\n]|,(?=\s*(?:avoid|no|not|never))/)) {
    const no = /\b(avoid|no|not|never|without)\b/.test(part); let t = part;
    for (const [w, h] of Object.entries(GROUND)) if (t.includes(w) && !no) ground ||= h;
    for (const [w, h] of Object.entries(NAMED).sort((a, b) => b[0].length - a[0].length)) if (new RegExp(`\\b${w}\\b`).test(t)) { (no ? avoid : use).push([w, h]); t = t.replace(w, ' '); }
    for (const m of part.matchAll(/#[0-9a-f]{6}\b/g)) (no ? avoid : use).push([m[0], m[0]]);
  }
  return { use, avoid, ground };
}
const hue = (h) => { const [r, g, b] = hex(h).map((x) => x / 255), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (d < 0.08) return null; return ((mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60); };
const near = (a, b) => { const x = hue(a), y = hue(b); if (x == null || y == null) return false; const d = Math.abs(x - y); return Math.min(d, 360 - d) < 28; };

/** The full set of colours for a site, worked out from two colours and a background. */
export function palette({ main, second, bg }) {
  const m = readable(main, '#ffffff', 5.2), onMain = contrast('#ffffff', m) >= 4.5 ? '#ffffff' : '#111111';
  const ink = mix(m, '#101214', 0.78);
  return { bg, card: mix(bg, '#ffffff', 0.7), band: mix(bg, m, 0.075), line: mix(bg, ink, 0.16), ink, soft: readable(mix(ink, bg, 0.32), mix(bg, m, 0.075)), main: m, mainDark: mix(m, '#000000', 0.22), onMain, second, secondText: readable(second, mix(bg, m, 0.075)), deep: mix(m, '#0c0e10', 0.45), onDeep: '#ffffff', onDeepSoft: readable(mix('#ffffff', mix(m, '#0c0e10', 0.45), 0.2), mix(m, '#0c0e10', 0.45)) };
}
export const SHOWN_PAIRS = [['ink', 'bg'], ['ink', 'card'], ['ink', 'band'], ['soft', 'bg'], ['soft', 'card'], ['soft', 'band'], ['main', 'bg'], ['main', 'card'], ['main', 'band'], ['secondText', 'bg'], ['secondText', 'band'], ['onMain', 'main'], ['onMain', 'mainDark'], ['onDeep', 'deep'], ['onDeepSoft', 'deep']];
export const contrastFaults = (p) => SHOWN_PAIRS.filter(([a, b]) => contrast(p[a], p[b]) < 4.5).map(([a, b]) => `${a} on ${b}: ${contrast(p[a], p[b]).toFixed(1)}`);

export function coloursOf(look) {
  if (look.colour_set === 'client' && look.client_colours) return palette(look.client_colours);
  return palette(COLOUR_SETS[look.colour_set] || COLOUR_SETS.harbour);
}

/** wish = what the AI or the owner chose; others = looks of other projects. */
export function settleLook({ key, packId, wish = {}, words = '', logo = [], others = [] }) {
  const n = parseInt(createHash('sha256').update(key).digest('hex').slice(0, 8), 16), w = coloursFromWords(words);
  const pick = (obj, v, i) => { if (obj[v]) return v; const byName = Object.entries(obj).find(([, x]) => (x.name || x).toLowerCase() === String(v || '').toLowerCase()); return byName ? byName[0] : Object.keys(obj)[i % Object.keys(obj).length]; };
  const main = w.use[0]?.[1] || logo.find((c) => !w.avoid.some(([, a]) => near(a, c)));
  const look = { colour_set: '', font_pair: '', hero: '', motif: '', idea: wish.idea || '', reason: wish.reason || '' };
  if (main) {
    const second = w.use.slice(1).map((x) => x[1]).find((c) => !near(c, main)) || logo.find((c) => c !== main && !near(c, main) && !w.avoid.some(([, a]) => near(a, c))) || (near(main, '#c0862c') ? '#2f5d62' : '#c0862c');
    look.client_colours = { main, second, bg: w.ground && w.ground !== '#ffffff' ? w.ground : mix('#ffffff', main, 0.035) };
  }
  look.colour_set = wish.colour_set === 'client' && look.client_colours ? 'client' : wish.colour_set && pick(COLOUR_SETS, wish.colour_set, -1) in COLOUR_SETS && (COLOUR_SETS[wish.colour_set] || Object.values(COLOUR_SETS).some((c) => c.name.toLowerCase() === String(wish.colour_set).toLowerCase())) ? pick(COLOUR_SETS, wish.colour_set, 0) : look.client_colours ? 'client' : Object.keys(COLOUR_SETS).filter((k) => !w.avoid.some(([, a]) => near(a, COLOUR_SETS[k].main)))[n % 5];
  look.font_pair = pick(FONT_PAIRS, wish.font_pair, n);
  look.hero = pick(HEROES, wish.hero, Math.floor(n / 8));
  look.motif = MOTIFS[wish.motif] ? wish.motif : (TRADE[packId] || Object.keys(MOTIFS))[Math.floor(n / 32) % (TRADE[packId]?.length || 8)];
  if (!wish.font_pair && others.some((o) => o.hero === look.hero && o.font_pair === look.font_pair)) look.font_pair = Object.keys(FONT_PAIRS)[(Object.keys(FONT_PAIRS).indexOf(look.font_pair) + 1) % Object.keys(FONT_PAIRS).length];
  return look;
}
/** The list for the prompt. */
export const lookList = (client) => `colour_set: ${client ? `client (the client's own colours ${client.main} and ${client.second}), ` : ''}${Object.entries(COLOUR_SETS).map(([k, v]) => `${k} (${v.name})`).join(', ')}
font_pair: ${Object.entries(FONT_PAIRS).map(([k, v]) => `${k} (${v.name})`).join(', ')}
hero: ${Object.entries(HEROES).map(([k, v]) => `${k} (${v})`).join(', ')}
section layout: ${Object.entries(LAYOUTS).map(([k, v]) => `${k} (${v})`).join(', ')}`;

/* ---------- drawings from the trade, made of a few plain shapes (one visual idea, used with restraint) ---------- */
const P = (n) => Math.round(n * 10) / 10;
export function motif(kind, c, w = 640, h = 640, at = 0.5) {
  if (at > 0.6 && !['weave', 'petal', 'braid'].includes(kind)) return motif(kind, c, h, h).replace(/^<svg[^>]*>(<rect[^>]*>)/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect width="${w}" height="${h}" fill="${c.main}"/><g transform="translate(${P(w - h * 1.02)} 0)">`).replace('</svg>', '</g></svg>');
  const cx = w * at, cy = h / 2, r = Math.min(w, h) / 2; let s = '';
  if (kind === 'petal') {
    const petal = (len, wide, a, f, o) => `<path transform="rotate(${P(a)} ${P(cx)} ${P(cy + r * 0.42)})" d="M${P(cx)} ${P(cy + r * 0.42)}C${P(cx - wide)} ${P(cy + r * 0.42 - len * 0.35)} ${P(cx - wide * 0.7)} ${P(cy + r * 0.42 - len * 0.85)} ${P(cx)} ${P(cy + r * 0.42 - len)}C${P(cx + wide * 0.7)} ${P(cy + r * 0.42 - len * 0.85)} ${P(cx + wide)} ${P(cy + r * 0.42 - len * 0.35)} ${P(cx)} ${P(cy + r * 0.42)}Z" fill="${f}" fill-opacity="${o}"/>`;
    for (const a of [-78, 78, -56, 56]) s += petal(r * 0.98, r * 0.2, a, c.bg, 0.35);
    for (const a of [-36, 36, -18, 18]) s += petal(r * 1.12, r * 0.21, a, c.bg, 0.55);
    s += petal(r * 1.2, r * 0.22, 0, c.bg, 0.92);
    for (const k of [0, 1, 2]) s += `<path d="M${P(cx - r * (0.95 - k * 0.2))} ${P(cy + r * (0.52 + k * 0.13))}h${P(r * 2 * (0.95 - k * 0.2))}" stroke="${c.second}" stroke-width="2" stroke-opacity="${1 - k * 0.25}"/>`;
  } else if (kind === 'braid') {
    // a plait: leaves laid left and right, each over the one before; lying down in a wide space
    const wide = w > h * 1.6 && at === 0.5, len = wide ? w : h, size = wide ? h * 0.3 : r * 0.42, step = size * 0.72; let k = 0;
    const leaf = (x, y, a, f) => `<path transform="translate(${P(x)} ${P(y)}) rotate(${a})" d="M0 ${P(-size)}C${P(size * 0.62)} ${P(-size * 0.5)} ${P(size * 0.62)} ${P(size * 0.5)} 0 ${P(size)}C${P(-size * 0.62)} ${P(size * 0.5)} ${P(-size * 0.62)} ${P(-size * 0.5)} 0 ${P(-size)}Z" fill="${f}" stroke="${c.main}" stroke-width="${P(size * 0.09)}"/>`;
    for (let y = -size; y < len + size; y += step / 2, k++) s += leaf((wide ? cy : cx) + (k % 2 ? 1 : -1) * size * 0.46, y, k % 2 ? 42 : -42, k % 6 === 1 ? c.second : c.bg);
    if (wide) s = `<g transform="translate(0 ${h}) rotate(-90)">${s}</g>`;
  } else if (kind === 'plan') {
    const x = P(w * 0.14), y = P(h * 0.16), W = P(w * 0.72), H = P(h * 0.68);
    s += `<g fill="none" stroke="${c.bg}" stroke-width="5"><path d="M${x} ${y}h${W}v${H}h${-W}z"/><path d="M${P(x + W * 0.55)} ${y}v${P(H * 0.42)}M${P(x + W * 0.55)} ${P(y + H * 0.6)}v${P(H * 0.4)}M${x} ${P(y + H * 0.6)}h${P(W * 0.32)}M${P(x + W * 0.55)} ${P(y + H * 0.42)}h${P(W * 0.45)}"/></g><g fill="none" stroke="${c.second}" stroke-width="3"><path d="M${P(x + W * 0.32)} ${P(y + H * 0.6)}a${P(W * 0.23)} ${P(W * 0.23)} 0 0 1 ${P(W * 0.23)} ${P(W * 0.23)}"/><path d="M${x} ${P(y + H + 34)}h${W}m0 -9v18m${-W} -18v18"/><path d="M${P(x + W + 34)} ${y}v${H}m-9 0h18m-18 ${-H}h18"/></g>`;
  } else if (kind === 'measure') {
    for (let i = 0; i <= 40; i++) s += `<path d="M${P(w * 0.08 + (w * 0.84 * i) / 40)} ${P(h * 0.62)}v${i % 10 ? (i % 5 ? 18 : 30) : 48}" stroke="${c.bg}" stroke-width="2.5"/>`;
    s += `<path d="M${P(w * 0.08)} ${P(h * 0.62)}h${P(w * 0.84)}" stroke="${c.bg}" stroke-width="3"/><rect x="${P(w * 0.08)}" y="${P(h * 0.2)}" width="${P(w * 0.5)}" height="${P(h * 0.36)}" fill="${c.bg}" fill-opacity=".2"/><rect x="${P(w * 0.6)}" y="${P(h * 0.31)}" width="${P(w * 0.32)}" height="${P(h * 0.25)}" fill="${c.second}" fill-opacity=".85"/>`;
  } else if (kind === 'path') {
    const pts = [[0.14, 0.8], [0.36, 0.62], [0.55, 0.66], [0.72, 0.4], [0.88, 0.2]].map(([a, b]) => [P(a * w), P(b * h)]);
    s += `<path d="M${pts.map((p) => p.join(' ')).join('L')}" fill="none" stroke="${c.bg}" stroke-width="5" stroke-linejoin="round"/>` + pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${16 + i * 5}" fill="${i === 4 ? c.second : c.main}" stroke="${c.bg}" stroke-width="5"/>`).join('');
  } else if (kind === 'plate') {
    for (const [a, b, q] of [[0.42, 0.44, 0.34], [0.8, 0.76, 0.2], [0.82, 0.2, 0.13]]) s += `<circle cx="${P(a * w)}" cy="${P(b * h)}" r="${P(q * r * 2)}" fill="${c.bg}" fill-opacity=".92"/><circle cx="${P(a * w)}" cy="${P(b * h)}" r="${P(q * r * 1.5)}" fill="none" stroke="${c.second}" stroke-width="3"/>`;
  } else if (kind === 'weave') {
    const n = 8, q = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < Math.ceil(h / q); j++) s += `<path d="M${P(i * q + q * 0.12)} ${P(j * q + q / 2)}h${P(q * 0.76)}" transform="rotate(${(i + j) % 2 ? 90 : 0} ${P(i * q + q / 2)} ${P(j * q + q / 2)})" stroke="${(i * 3 + j) % 7 ? c.bg : c.second}" stroke-opacity="${(i * 3 + j) % 7 ? 0.5 : 1}" stroke-width="${P(q * 0.2)}"/>`;
  } else {
    [[0.12, 0.5, 0.22, 0.4], [0.37, 0.28, 0.22, 0.62], [0.62, 0.4, 0.26, 0.5]].forEach(([x, y, a, b], i) => { s += `<rect x="${P(x * w)}" y="${P(y * h)}" width="${P(a * w)}" height="${P(b * h)}" fill="${i === 1 ? c.second : c.bg}" fill-opacity="${i === 1 ? 0.9 : 0.8 - i * 0.2}"/>`; });
    s += `<path d="M0 ${P(h * 0.9)}h${w}" stroke="${c.bg}" stroke-width="4"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect width="${w}" height="${h}" fill="${c.main}"/>${s}</svg>`;
}
