import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, horsLigne, rendu, RACINE } from './aide.mjs';
import { INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';

/* Les éditions 2026 reprises des anciennes pages, et la prochaine édition annoncée. */
const FESTIVALS = [
  { chemin: '/afro-plus-dc', prochaine: /Sep 2.{1,3}6, 2027|September 2.{1,8}6, 2027/, noms: ['Welcome Party', 'R&amp;B Day Party', 'Amapiano vs Afrobeat Party', 'Brunch Day Party', 'Dancehall Soca Reggaeton Kompa', 'Group Chat Link Up', 'Last Last After Party', 'All White Boat Party', 'All White Closing Party'] },
  { chemin: '/fete-de-la-musique', prochaine: /Jun 18.{1,3}22, 2027|June 18.{1,8}22, 2027/, noms: ['Afrobeats vs Amapiano Paris', 'Night In Paris', 'Makena Boat Party'] },
];
const chemins = new Set(INDEX.map(p => p.chemin));
const lienVivant = h => { const c = h.split(/[?#]/)[0]; if (!c || c === '/') return true; return chemins.has(c) || existsSync(join(RACINE, c.replace(/^\//, ''))) || existsSync(join(RACINE, c.replace(/^\//, '') + '.html')); };

for (const f of FESTIVALS) {
  test(`festival ${f.chemin} : prochaine édition, anciens événements retirés (2026-12-13), aucun lien mort`, async () => {
    const h = await rendu(f.chemin);
    assert.ok(h, 'page rendue');
    assert.match(h, f.prochaine);
    for (const n of f.noms) assert.ok(!h.includes(`<h4>${n}</h4>`) && !h.includes('id="recap"'), 'ancien événement ' + n);
    assert.match(h, /<link rel="canonical" href="https:\/\/makenaevents\.com\/[a-z-]+">/);
    assert.match(h, /"@type":\s*"(Festival|Event)"/);
    const morts = [...h.matchAll(/href="(\/[^"]*)"/g)].map(m => m[1]).filter(l => !/^\/(assets|images)\//.test(l) && !lienVivant(l));
    assert.deepEqual(morts, []);
    const imgs = [...h.matchAll(/(?:src|url\()"?\/?(images\/[^")\s]+)/g)].map(m => m[1]).filter(p => !existsSync(join(RACINE, p)));
    assert.deepEqual(imgs, [], 'images présentes');
  });
}

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

for (const f of FESTIVALS) for (const w of [320, 375, 1280]) {
  test(`festival ${f.chemin} à ${w} px : pas de débordement, aucune erreur`, async () => {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(srv.url + f.chemin, { waitUntil: 'load' });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    assert.deepEqual(errs, []);
    await ctx.close();
  });
}
