// One stylesheet for each site. All colours, fonts, spaces and corners are named at the top.
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from '../config.mjs';
import { FONT_PAIRS, coloursOf } from '../look.mjs';

/** The font files a pair needs: { name in the site: bytes } */
export function fontFiles(pairId) {
  const f = FONT_PAIRS[pairId], out = {}, seen = [];
  for (const [family, file] of [[f.head, f.headFile], [f.body, f.bodyFile]]) {
    for (const w of f.static?.[file] || [null]) for (const part of ['latin', 'latin-ext']) {
      const name = `${file}-${part}${w ? `-${w}` : ''}.woff2`;
      out[name] = fs.readFileSync(path.join(ASSETS, 'fonts', name)); seen.push({ family, name, part, w });
    }
  }
  return { files: out, seen };
}
const RANGE = { latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD', 'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF' };

export function siteCss(look) {
  const c = coloursOf(look), f = FONT_PAIRS[look.font_pair], faces = fontFiles(look.font_pair).seen, r = { a: 6, b: 14, c: 0, d: 10 }[look.hero] ?? 8;
  return `/* Made by the website builder. Changes are made in the builder, because the next build writes this file again. */
${faces.map((x) => `@font-face{font-family:"${x.family}";src:url(fonts/${x.name}) format("woff2");font-weight:${x.w || '300 800'};font-style:normal;font-display:swap;unicode-range:${RANGE[x.part]}}`).join('\n')}
:root{
--bg:${c.bg};--card:${c.card};--band:${c.band};--line:${c.line};--ink:${c.ink};--soft:${c.soft};--main:${c.main};--main-dark:${c.mainDark};--on-main:${c.onMain};--second:${c.second};--second-text:${c.secondText};--deep:${c.deep};--on-deep:${c.onDeep};--on-deep-soft:${c.onDeepSoft};
--head:"${f.head}",${f.serif ? 'Georgia,"Times New Roman",serif' : 'system-ui,sans-serif'};--body:"${f.body}",system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Bengali","Nirmala UI",sans-serif;--weight:${f.weight};--track:${f.track};
--r:${r}px;--gap:24px;--pad:clamp(56px,8vw,112px);--side:clamp(20px,4vw,40px);--ease:cubic-bezier(.22,1,.36,1)}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-padding-top:96px}
body{margin:0;background:var(--bg);color:var(--ink);font:400 1.0625rem/1.65 var(--body);overflow-wrap:break-word}
img,svg{display:block;max-width:100%;height:auto}
h1,h2,h3,.display{font-family:var(--head);font-weight:var(--weight);letter-spacing:var(--track);line-height:1.12;margin:0;text-wrap:balance}
.display{font-size:clamp(2.35rem,1.5rem + 3.9vw,4.5rem);line-height:1.04}
h1{font-size:clamp(2rem,1.4rem + 2.6vw,3.25rem)}
h2{font-size:clamp(1.6rem,1.25rem + 1.5vw,2.35rem)}
h3{font-size:1.25rem;line-height:1.3;letter-spacing:0}
p{margin:0 0 1em;max-width:64ch}p:last-child{margin-bottom:0}
a{color:var(--main);text-underline-offset:.18em;text-decoration-thickness:1px}a:hover{text-decoration-thickness:2px}
:focus-visible{outline:3px solid var(--second-text);outline-offset:3px;border-radius:2px}
.wrap{width:100%;max-width:1180px;margin:0 auto;padding-left:var(--side);padding-right:var(--side)}
.skip{position:absolute;left:12px;top:-80px;background:var(--main);color:var(--on-main);padding:12px 18px;z-index:20}.skip:focus{top:12px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:10px 22px;border-radius:calc(var(--r) * .7 + 3px);border:1px solid var(--main);background:var(--main);color:var(--on-main);font:600 1rem/1.25 var(--body);text-decoration:none;cursor:pointer}
.btn:hover{background:var(--main-dark);border-color:var(--main-dark)}.btn.second{background:transparent;color:var(--main);border-color:var(--main)}.btn.second:hover{background:var(--band)}
.confirm{background:#ffe9a8;color:#3a2a00;padding:.05em .4em;border-radius:3px;font-weight:600}
/* head */
.top{position:sticky;top:0;z-index:10;background:var(--bg);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:12px clamp(12px,2.4vw,28px);flex-wrap:wrap;padding-top:12px;padding-bottom:12px}
.brand{font-family:var(--head);font-weight:var(--weight);font-size:1.3rem;line-height:1.15;letter-spacing:var(--track);color:var(--ink);text-decoration:none;margin-right:auto;min-height:44px;display:flex;align-items:center;max-width:62%}.brand img{max-height:52px;width:auto}
.menu{display:flex;flex-wrap:wrap;gap:2px 22px;list-style:none;margin:0;padding:0}.menu a{display:flex;align-items:center;min-height:44px;color:var(--ink);text-decoration:none;font-size:1rem}.menu a:hover{color:var(--main)}.menu a[aria-current]{color:var(--main);box-shadow:inset 0 -2px 0 var(--second)}
.menu-button{display:none}
@media(max-width:900px){.js .menu-button{display:inline-flex}.js .top nav{display:none;order:9;width:100%}.js .top nav.open{display:block}.js .menu{flex-direction:column}.js .menu li+li{border-top:1px solid var(--line)}.js .menu a[aria-current]{box-shadow:none;font-weight:600}}
@media(max-width:560px){.top .act{display:none}.brand{font-size:1.2rem}}
/* first screen */
.hero{padding:clamp(40px,6vw,88px) 0 clamp(48px,7vw,96px)}.hero .sub{font:400 clamp(1.15rem,1.05rem + .4vw,1.4rem)/1.4 var(--body);letter-spacing:0;margin-top:20px;color:var(--ink);text-wrap:pretty}
.hero .lead{margin-top:16px;color:var(--soft)}.actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:28px}
.art{overflow:hidden;border-radius:var(--r);background:var(--main);min-width:0}.art svg,.art img{width:100%;height:100%;object-fit:cover}
.hero-a .wrap{display:grid;gap:40px;align-items:center}.hero-a .art{aspect-ratio:4/3}
.hero-b .art{margin-top:clamp(36px,5vw,64px);aspect-ratio:16/9}.hero-b .display{max-width:16ch}
.hero-c{padding:0}.hero-c .wrap{padding-top:clamp(48px,7vw,104px);padding-bottom:clamp(48px,7vw,104px);display:grid;gap:36px}.hero-c{background:var(--deep);color:var(--on-deep)}.hero-c .sub{color:var(--on-deep)}.hero-c .lead{color:var(--on-deep-soft)}.hero-c .btn{background:var(--on-deep);color:var(--deep);border-color:var(--on-deep)}.hero-c .btn.second{background:transparent;color:var(--on-deep)}
.keys{margin:0;border-top:1px solid var(--on-deep-soft)}.keys div{padding:14px 0;border-bottom:1px solid var(--on-deep-soft)}.keys dt{color:var(--on-deep-soft);font-size:.95rem}.keys dd{margin:2px 0 0;font-size:1.1rem}.keys a{color:var(--on-deep)}
.hero-d{padding:0;background:var(--main)}.hero-d .wrap{position:relative;padding-top:clamp(180px,30vw,240px);padding-bottom:clamp(28px,5vw,72px)}.hero-d .art{position:absolute;inset:0;border-radius:0}.hero-d{position:relative}.hero-d .frame{position:relative;background:var(--bg);padding:clamp(24px,4vw,56px);max-width:760px;border-radius:var(--r)}
@media(min-width:900px){.hero-a .wrap{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:clamp(40px,6vw,88px)}.hero-a .art{aspect-ratio:4/5}.hero-b .words{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:20px 64px;align-items:end}.hero-b .art{aspect-ratio:21/8}.hero-c .wrap{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:80px;align-items:end}.hero-d .wrap{padding-top:72px;padding-bottom:72px}}
/* low windows (a laptop at 125% or 150%): headline, one line and the main button stand on the first screen */
@media(min-width:760px) and (max-height:800px){.top .wrap{padding-top:6px;padding-bottom:6px}.hero{padding:clamp(20px,4.4vh,40px) 0 clamp(24px,5vh,48px)}.hero .display{font-size:clamp(2rem,min(1.2rem + 2.4vw,8vh),3.6rem)}.hero .sub{font-size:1.15rem;margin-top:12px}.hero .lead{margin-top:10px}.hero .actions{margin-top:18px}.hero-a .art{aspect-ratio:auto;height:clamp(230px,calc(100vh - 150px),540px)}.hero-b .art{margin-top:24px}.hero-c,.hero-d{padding:0}.hero-c .wrap,.hero-d .wrap{padding-top:clamp(20px,4.4vh,40px);padding-bottom:clamp(24px,5vh,48px)}.hero-d .frame{padding:clamp(20px,4vh,40px)}}
@media(max-width:759px) and (max-height:740px){.hero{padding-top:28px}.hero-c{padding-top:0}.hero-c .wrap{padding-top:32px}.hero-d{padding-top:0}.hero-d .wrap{padding-top:36px;padding-bottom:28px}.hero-d .frame{padding:20px}}
.pagehead{padding:clamp(40px,6vw,80px) 0 clamp(28px,4vw,48px);border-bottom:1px solid var(--line)}.pagehead h1{max-width:20ch}.pagehead .lead{margin-top:18px;font-size:1.15rem;color:var(--soft)}
.crumbs{font-size:.95rem;color:var(--soft);margin-bottom:14px}.crumbs a{color:var(--soft)}
/* sections */
.s{padding:var(--pad) 0}.s.band{background:var(--band)}.s+.s:not(.band):not(.cta){padding-top:0}.band+.s:not(.band):not(.cta){padding-top:var(--pad)}
.s-head{margin-bottom:clamp(24px,3vw,40px)}.s-head p{margin-top:14px;color:var(--soft)}
.grid{display:grid;gap:clamp(28px,3.4vw,44px) var(--gap);grid-template-columns:minmax(0,1fr);list-style:none;margin:0;padding:0}
@media(min-width:680px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.one{grid-template-columns:minmax(0,1fr)}}
@media(min-width:1000px){.grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}}
.it{min-width:0;border-top:2px solid var(--main);padding-top:16px}.it h2,.it h3{margin-bottom:8px}.it .extra{color:var(--second-text);font-size:1rem;margin:10px 0 0}.it .price{font-weight:600;margin:8px 0 0}.it.pic{border-top:0;padding-top:0}.it.pic h2,.it.pic h3{margin-top:16px}.pic img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}.pic .cap{font-size:.95rem;color:var(--soft);margin-top:8px}.h3{font-size:1.25rem;line-height:1.3;letter-spacing:0}
@media(min-width:900px){.l-b .wrap{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.6fr);gap:clamp(32px,5vw,80px)}.l-b .s-head{margin:0}}
.l-c .list{list-style:none;margin:0;padding:0;border-bottom:1px solid var(--line)}.l-c .list>li{border-top:1px solid var(--line);padding:24px 0;display:grid;gap:6px 48px;grid-template-columns:minmax(0,1fr)}.l-c .list .extra{color:var(--second-text);margin:8px 0 0}
@media(min-width:760px){.l-c .list>li.two{grid-template-columns:minmax(0,.9fr) minmax(0,1.6fr)}}
.text-only p{font-size:1.125rem}
.steps{counter-reset:n;list-style:none;margin:0;padding:0;display:grid;gap:0;max-width:820px}.steps li{counter-increment:n;display:grid;grid-template-columns:44px minmax(0,1fr);gap:4px 16px;padding:0 0 28px;position:relative}.steps li::before{content:counter(n);width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid var(--main);color:var(--main);font:600 1.05rem/1 var(--body);background:var(--bg);position:relative;z-index:1}.band .steps li::before{background:var(--band)}.steps li:not(:last-child)::after{content:"";position:absolute;left:19px;top:40px;bottom:0;width:2px;background:var(--line)}.steps li>div{padding-top:7px}.steps h2,.steps h3{margin-bottom:4px}
.prices{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.prices caption{text-align:left;color:var(--soft);padding-bottom:12px}.prices th,.prices td{text-align:left;padding:14px 16px 14px 0;border-top:1px solid var(--line);vertical-align:top}.prices thead th{border-top:0;font-size:.95rem;font-weight:600;color:var(--soft);padding-top:0}.prices tbody th{font-weight:600}.prices td:last-child,.prices th:last-child{text-align:right;padding-right:0;white-space:nowrap}
@media(max-width:620px){.prices thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}.prices tr{display:grid;grid-template-columns:minmax(0,1fr) auto;padding:12px 0;border-top:1px solid var(--line)}.prices th,.prices td{border:0;padding:0}.prices td{color:var(--soft);font-size:1rem}.prices td:last-child{grid-column:2;grid-row:1;color:var(--ink);font-weight:600}.prices tbody th,.prices td:not(:last-child){grid-column:1}}
.face{aspect-ratio:4/5;object-fit:cover;width:100%;border-radius:var(--r);background:var(--band)}.name-panel{aspect-ratio:4/5;border-radius:var(--r);background:var(--main);color:var(--on-main);display:flex;align-items:flex-end;padding:20px;font-family:var(--head);font-weight:var(--weight);font-size:clamp(1.5rem,2.4vw,2rem);line-height:1.1}.person h2,.person h3{margin-top:16px}.person .role{color:var(--second-text);margin:2px 0 8px}
.qa{max-width:820px}.qa>div{border-top:1px solid var(--line);padding:22px 0}.qa>div:last-child{border-bottom:1px solid var(--line)}.qa h2,.qa h3{margin-bottom:8px}.l-c .qa,.l-b .qa{max-width:none}
.contact{display:grid;gap:48px}@media(min-width:900px){.contact{grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);gap:80px}}.ways{margin:0}.ways div{border-top:1px solid var(--line);padding:14px 0}.ways dt{color:var(--soft);font-size:.95rem}.ways dd{margin:2px 0 0;font-size:1.1rem}
form.enquiry{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:clamp(20px,3vw,36px)}.f{margin-bottom:18px}.f label{display:block;font-weight:600;margin-bottom:6px}.f input,.f textarea,.f select{width:100%;min-height:48px;padding:10px 12px;font:inherit;color:inherit;background:#fff;border:1px solid var(--soft);border-radius:calc(var(--r) * .5 + 2px)}.f textarea{min-height:130px;resize:vertical}.f .bad{color:#a01d12;font-size:.98rem;margin:6px 0 0}.f [aria-invalid=true]{border-color:#a01d12;border-width:2px}
.agree{display:grid;grid-template-columns:24px minmax(0,1fr);gap:12px;margin:0 0 20px;font-size:1rem}.agree input{width:22px;height:22px;margin:3px 0 0;accent-color:var(--main)}.agree label{font-weight:400;margin:0}.trap{position:absolute;left:-9999px}.said{margin-top:16px;padding:14px 16px;border-left:3px solid var(--second);background:var(--band)}.said:empty{display:none}
.cta{background:var(--deep);color:var(--on-deep)}.cta .wrap{display:grid;gap:24px;align-items:center}.cta p{color:var(--on-deep-soft);margin-top:12px}.cta .btn{background:var(--on-deep);color:var(--deep);border-color:var(--on-deep);justify-self:start}.cta .btn:hover{background:var(--band)}@media(min-width:760px){.cta .wrap{grid-template-columns:minmax(0,1fr) auto}}
.legal h2{margin:40px 0 12px;font-size:1.5rem}.legal ul{max-width:64ch;padding-left:1.2em}
/* foot */
.foot{background:var(--deep);color:var(--on-deep-soft);padding:clamp(48px,6vw,80px) 0 32px;font-size:1rem}.cta+.foot,main:has(.cta:last-child)+.foot{border-top:1px solid var(--on-deep-soft)}.foot a{color:var(--on-deep)}.foot .cols{display:grid;gap:32px}@media(min-width:760px){.foot .cols{grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr)}}.foot .big{font-family:var(--head);font-weight:var(--weight);font-size:1.5rem;line-height:1.2;color:var(--on-deep);margin-bottom:12px}.foot ul{list-style:none;margin:0;padding:0}.foot li a{display:inline-block;padding:6px 0}.foot .end{max-width:none;margin-top:40px;padding-top:20px;border-top:1px solid var(--on-deep-soft);font-size:.95rem}
.stay{display:none}@media(max-width:560px){.stay{display:flex;position:sticky;bottom:0;z-index:9;padding:10px var(--side);background:var(--bg);border-top:1px solid var(--line)}.stay .btn{flex:1}}
.chat{border:1px solid var(--line);border-radius:var(--r);background:var(--card);padding:20px;max-width:820px}.chat button{display:block;width:100%;text-align:left;min-height:48px;padding:10px 0;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:var(--main);cursor:pointer}
@media(prefers-reduced-motion:no-preference){.btn{transition:background-color .15s var(--ease),border-color .15s var(--ease)}.hero .words,.pagehead .wrap{animation:in .45s var(--ease) both}@keyframes in{from{transform:translateY(10px);opacity:.4}}}
@media print{.top,.stay,.actions,form.enquiry{display:none}body{background:#fff}}
`;
}
