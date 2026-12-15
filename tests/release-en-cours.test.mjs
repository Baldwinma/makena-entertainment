// La release en cours se voit toujours (clair, sombre, golden), même quand la disponibilité n'a pas répondu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

for (const cs of ['light', 'dark']) test(`${cs} : chaque pass montre sa release en cours, fond distinct des autres cases`, async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, colorScheme: cs }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/afronation', { waitUntil: 'load' }); await p.waitForTimeout(600);
  const r = await p.$$eval('.pk-c', l => l.filter(c => c.querySelector('.pk-ph')).map(c => { const lis = [...c.querySelectorAll('.pk-ph li[data-t]')], n = lis.find(li => li.classList.contains('now')), s = x => { const g = getComputedStyle(x); return g.backgroundImage !== 'none' ? g.backgroundImage : g.backgroundColor; };
    return { pass: c.className, now: !!n, fond: n && s(n), autres: lis.filter(li => li !== n && !li.hidden).map(s) }; }));
  assert.ok(r.length >= 3);
  for (const x of r) { assert.ok(x.now, `${x.pass} : release en cours marquée`); for (const a of x.autres) assert.notEqual(a, x.fond, `${x.pass} : la release en cours se distingue`); }
});
