// Points relevés par un validateur de site (WebsiteValidator, 16/12) : balisage, étiquettes, données structurées, en-tête anti-cadre, CSS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serveur, chromium, horsLigne } from './aide.mjs';

test('validateur : accueil sans image sans adresse, champs nommés, WebSite en JSON-LD, en-tête anti-cadre', async () => {
  const srv = await serveur(async () => null);
  const b = await chromium.launch();
  try {
    const r = await fetch(srv.url + '/');
    assert.equal(r.headers.get('x-frame-options'), 'DENY', 'pages construites par le serveur : X-Frame-Options présent');
    const h = await r.text();
    assert.doesNotMatch(h, /<img(?![^>]*\ssrc=)[^>]*>/, 'aucune <img> sans src dans le HTML de l’accueil');
    const blocs = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    const tous = blocs.flatMap(x => (x['@graph'] ? x['@graph'] : [x]));
    assert.ok(tous.some(x => x['@type'] === 'WebSite' && x.url && x.name), 'accueil : un objet WebSite (nom + adresse)');
    const ctx = await b.newContext(); await horsLigne(ctx);
    const p = await ctx.newPage();
    for (const u of ['/', '/sign-up', '/contact', '/ambassador']) {
      await p.goto(srv.url + u);
      const sans = await p.$$eval('input:not([type=hidden]):not([type=submit]):not([type=button])', l => l.filter(x => !x.id && !x.getAttribute('aria-label') && !x.getAttribute('aria-labelledby')).map(x => x.outerHTML.slice(0, 120)));
      assert.deepEqual(sans, [], `${u} : chaque champ a un id relié à une étiquette ou un aria-label`);
      const auto = await p.$$eval('input[type=email][autocapitalize]', l => l.length);
      assert.equal(auto, 0, `${u} : pas d’autocapitalize sur un champ e-mail`);
    }
    await ctx.close();
  } finally { await b.close(); srv.close(); }
});

test('validateur : clip-path du menu de l’accueil avec un rayon en longueur (accepté par les validateurs CSS)', () => {
  const css = fs.readFileSync(new URL('../assets/accueil/accueil.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /clip-path:circle\(\d+%/, 'rayon de circle() en longueur, pas en pourcentage');
});
