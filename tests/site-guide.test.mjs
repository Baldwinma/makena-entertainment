import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, horsLigne, rendu, RACINE } from './aide.mjs';
import { INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';

const GUIDES = ['/afronation-after-parties-portimao', '/afronation-after-party-portimao', '/pool-parties-portimao', '/boat-parties-portimao', '/afronation-portimao-faq'];
const chemins = new Set(INDEX.map(p => p.chemin));
const vivant = h => { const c = h.split(/[?#]/)[0]; return !c || c === '/' || chemins.has(c) || existsSync(join(RACINE, c.slice(1))) || existsSync(join(RACINE, c.slice(1) + '.html')); };

for (const g of GUIDES) {
  test(`guide ${g} : même adresse, sections, édition 2027, liens internes vivants`, async () => {
    const h = await rendu(g);
    assert.ok(h, 'page rendue');
    assert.ok(!existsSync(join(RACINE, g.slice(1) + '.html')), 'ancien fichier supprimé');
    assert.match(h, /<h1/);
    assert.match(h, /Jun 5–13, 2027|June 5–13, 2027/);
    assert.match(h, /data-cible="2027-06-05T00:00:00\+01:00"/);
    assert.match(h, /href="\/afronation"/);
    const morts = [...h.matchAll(/href="(\/[^"]*)"/g)].map(m => m[1]).filter(l => !/^\/(assets|images)\//.test(l) && !vivant(l));
    assert.deepEqual(morts, []);
  });
}

test('FAQ Portimão : questions en <details>, JSON-LD FAQPage', async () => {
  const h = await rendu('/afronation-portimao-faq');
  assert.ok((h.match(/<details>/g) || []).length >= 5);
  assert.match(h, /"@type":\s*"FAQPage"/);
  assert.match(h, /"@type":\s*"Question"/);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

for (const w of [320, 375, 1280]) {
  test(`guide à ${w} px : pas de débordement, aucune erreur`, async () => {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const r = await p.goto(srv.url + '/afronation-after-parties-portimao', { waitUntil: 'load' });
    assert.equal(r.status(), 200);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    assert.deepEqual(errs, []);
    await ctx.close();
  });
}

test('guides Portimão : chaque carte de soirée mène à sa page /events/portimao-*', async () => {
  const { readFileSync } = await import('node:fs');
  const sans = [];
  for (const f of ['afronation-after-parties-portimao', 'afronation-after-party-portimao', 'pool-parties-portimao', 'boat-parties-portimao']) {
    const d = JSON.parse(readFileSync(join(RACINE, 'donnees/pages', f + '.json'), 'utf8'));
    for (const s of d.sections || []) for (const c of s.cartes || []) {
      if (!c.lien || !chemins.has(c.lien) || !c.lien.startsWith('/events/portimao-')) sans.push(f + ' : ' + c.nom);
    }
    const h = await rendu('/' + f);
    for (const s of d.sections || []) for (const c of s.cartes || []) if (c.lien) assert.ok(h.includes(`href="${c.lien}"`), f + ' rend ' + c.lien);
  }
  assert.deepEqual(sans, []);
});
