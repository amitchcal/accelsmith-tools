// Both tools together, each as its own program, on the invented Kumudini Lane Salon: by the direct link and by file, rounds of corrections, going back, the stop rule.
// Needs the folder "website-builder" beside this one, with its parts installed. Otherwise it is left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startServer, Browser } from './browser.mjs';
import { READING } from '../src/checks-data.mjs';

const HOME = path.resolve(import.meta.dirname, '../../website-builder'), there = fs.existsSync(path.join(HOME, 'node_modules', 'jsdom')), PASS = 'a long practice pass', wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** A reader who finds nothing, except what is named in "but". */
const reply = (but = {}) => JSON.stringify({ contract: 'site-reading/1.0', results: READING.map((c) => ({ id: c.id, ...(['GEO-CITE-STATS', 'GEO-CITE-AUTHOR'].includes(c.id) ? { status: 'not_assessed', reason: 'There is nothing of this kind on the site.' } : { status: 'pass', reason: 'Nothing to correct.' }), severity: 'none', confidence: 'high', evidence: [], fix: '', ...(but[c.id] || {}) })), ignored_instructions: [] });
const FAULT = { 'SEO-CONTENT-KEYWORDS': { status: 'warn', severity: 'medium', evidence: [{ page: '/bridal/', quote: 'Bridal make-up in Lake Gardens, with a trial first' }], reason: 'The title and the heading say “make-up”, people search for “makeup”.', fix: 'Use the spelling of the search phrase once in the title.' } };

test('the salon goes round between the two tools: link, round, approval, file, going back', { skip: !there && 'the website builder is not installed beside this folder' }, async () => {
  const W = await import(path.join(HOME, 'test', 'browser.mjs')), data = fs.mkdtempSync(path.join(os.tmpdir(), 'both-tools-')); execFileSync(process.execPath, ['scripts/practice.mjs'], { cwd: HOME, env: { ...process.env, SITE_BUILDER_DATA: data }, stdio: 'ignore' });
  const wb = await W.startServer({ SITE_BUILDER_DATA: data }), sc = await startServer(), local = (u) => u.replace('127.0.0.1', 'localhost'); try {
    const b = new W.Browser(wb.url), a = new Browser(sc.url); await a.go('/start'); await a.submit('/start', { setup: 'test-setup', code: PASS, again: PASS }); await b.go('/start'); await b.submit('/start', { setup: 'test-setup', code: PASS, again: PASS, owner_reply_email: 'o@example.com' });
    // link the tools as the settings of both say
    await b.go('/settings'); await b.submit('/settings/link', { address: local(sc.url), key: 'wrong' }); await b.submit('/settings/link-test'); assert.ok(b.note('bad').length, 'a wrong key is noticed'); await a.go('/settings'); await a.submit('/settings/key'); const key = /link_[0-9a-f]{48}/.exec(a.html)[0]; await a.submit('/settings/link', { builder_address: local(wb.url) }); await b.submit('/settings/link', { key }); await b.submit('/settings/link-test'); assert.match(b.note('good').join(), /The link works/);
    await b.go('/'); const id = [...b.dom.querySelectorAll('a')].map((x) => x.getAttribute('href')).find((x) => x.startsWith('/p/')).split('/')[2], seven = () => b.go(`/p/${id}/s/7`); await seven(); await b.submit('/crawlers');
    const look = async () => { await seven(); const at = b.dom.querySelector('[data-watch]').getAttribute('data-watch'); for (let i = 0; i < 200; i++) { if ((await (await b.raw(at)).json()).over) return seven(); await wait(250); } throw new Error('the audit did not end'); };
    const audit = async (text) => { await seven(); await b.submit('/audit/request', { mode: 'paste' }); assert.match(b.note('good').join(), /has started/); await look(); assert.match(b.note('warn').join(), /waits for you/); const run = /run-[\w-]+/.exec(b.html)[0]; await a.go(`/a/${run}/s/4`); await a.submit('/reply', { reply: text }); assert.equal(a.at, `/a/${run}/s/5`, a.note().join()); await seven(); await b.submit(`/audit/again/${/audit\/again\/(\d+)/.exec(b.html)[1]}`); await look(); return run; };
    const result = async (run) => JSON.parse(await (await a.raw(`/a/${run}/get/audit-result.json`)).text()), verdict = () => b.dom.querySelector('#result .verdict b').textContent, scores = () => [...b.dom.querySelectorAll('#result .scores b')].map((x) => x.textContent);

    // round 0: a finding that needs the owner's yes
    const one = await audit(reply(FAULT)), r1 = await result(one); assert.deepEqual(scores(), ['seo', 'aeo', 'geo'].map((k) => String(r1.scores[k])), 'both tools show the same scores'); assert.equal(r1.pages_read, 8); assert.equal(r1.findings.filter((f) => f.status === 'fail' && ['critical', 'high'].includes(f.severity)).length, 0, 'the builder makes a sound site'); assert.match(b.text(), /Round 0 of 3/); assert.match(verdict(), /\S/); assert.match(b.dom.querySelector('#result').textContent, /can be corrected here/); await a.go(`/a/${one}/s/7`); assert.match(a.text(), /The builder decides the next step/); await a.go(`/a/${one}/s/6`); assert.match(a.text(), /fetched this result/);
    // the owner prepares a change, approves it, and starts the round
    await b.go(`/p/${id}/change?finding=SEO-CONTENT-KEYWORDS&page=%2Fbridal%2F`); await b.submit('/audit/propose', { title: 'Bridal makeup in Lake Gardens | Kumudini Lane Salon' }); await b.submit('/audit/decide', {}, { button: 'yes' }); assert.match(b.note('good').join(), /Approved/); await b.submit('/audit/fix'); assert.match(b.note('good').join(), /build-002 is ready/);
    // round 1: only the next audit proves it
    const two = await audit(reply()), r2 = await result(two); assert.equal(r2.comparison.previous_run_id, one); assert.ok(r2.comparison.fixed.includes('SEO-CONTENT-KEYWORDS')); assert.deepEqual(r2.comparison.worse, []); assert.match(b.text(), /Round 1 of 3/); assert.match(b.text(), /Corrected: Target keywords/); await a.go(`/a/${two}/s/2`); assert.match(a.text(), /Bridal makeup in Lake Gardens \| Kumudini Lane Salon/, 'the new title was read'); await a.go(`/a/${two}/s/7`); assert.match(a.text(), /the builder says: changed/, 'the fix result came over the link');
    // what needs the client or the owner stays open until it is accepted with a reason; then it passes, and the next audit of the tool knows it
    if (!/Passed/.test(verdict())) { const open = r2.findings.filter((f) => ['fail', 'warn'].includes(f.status) && ['medium', 'high', 'critical'].includes(f.severity) && f.route !== 'live' && f.route !== 'none'); for (const f of open) { const nth = [...b.dom.querySelectorAll('form')].filter((x) => x.getAttribute('action').endsWith('/audit/accept')).findIndex((x) => x.querySelector('[name=finding]').value === f.id); await b.submit('/audit/accept', { reason: 'The salon has no such profile' }, { nth }); } } assert.match(verdict(), /Passed/, b.dom.querySelector('#result .verdict').textContent);

    // by file: without the link the same three files do the work
    await b.go('/settings'); await b.submit('/settings/link', { address: '' }); const byFile = async (text) => {
      await seven(); await b.submit('/audit/request', { mode: 'paste' }); assert.match(b.note('good').join(), /request is ready/); const get = async (n) => Buffer.from(await (await b.raw(`/p/${id}/get/${n}`)).arrayBuffer()), q = await get('audit-request.json'); assert.equal(JSON.parse(q).address, null);
      await a.go('/import'); await a.submit('/import', {}, { files: { files: [['audit-request.json', q], ['site.zip', await get('site.zip')], ['fix-result.json', await get('fix-result.json')]] } }); const run = /run-[\w-]+/.exec(a.at)?.[0]; assert.ok(run, a.note('bad').join()); for (let i = 0; i < 100; i++) { if ((await (await a.raw(`/a/${run}/progress`, { headers: { accept: 'application/json' } })).json()).over) break; await wait(100); }
      await a.go(`/a/${run}/s/4`); await a.submit('/reply', { reply: text }); const file = Buffer.from(await (await a.raw(`/a/${run}/get/audit-result.json`)).arrayBuffer()); await seven(); await b.submit('/audit/result', {}, { files: { result: [['audit-result.json', file]] } }); await seven(); return { run, q: JSON.parse(q), r: JSON.parse(file) };
    };
    const three = await byFile(reply(FAULT)); assert.equal(three.q.previous_run_id, two); assert.equal(three.r.build_id, 'build-002'); assert.equal(three.r.pages_read, 8, 'the zip gives the same pages as the preview'); assert.deepEqual(three.r.comparison.worse, ['SEO-CONTENT-KEYWORDS']); assert.match(b.dom.querySelector('#result .verdict').textContent, /earlier build/, 'what was right became wrong: go back'); await b.submit('/audit/undo'); assert.match(b.note('good').join(), /is in use again/);
    const strip = (r) => r.findings.filter((f) => f.id !== 'SEO-CONTENT-KEYWORDS').map((f) => [f.id, f.status, f.severity, f.page_count]); assert.deepEqual(strip(three.r), strip(r2), 'the same build gives the same findings, by link or by file');
  } finally { await wb.stop(); await sc.stop(); }
});
