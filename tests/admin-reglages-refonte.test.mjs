// Réglages refondus : onglets, recherche dans les réglages, barre d'état d'enregistrement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseMemoire } from './aide-admin.mjs';

test('Réglages : onglets, recherche qui filtre et ouvre les groupes, état « non enregistré »', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    for (const largeur of [1280, 375]) {
      const base = baseMemoire();
      const p = await ouvrirAdmin(nav, srv, { base, largeur });
      await p.goto(srv.url + '/admin#/reglages/textes');
      await p.waitForSelector('[data-rg="textes"] [data-rg-chercher]');
      /* 6 onglets : ambassadeurs, invitations et avis sont réunis dans Règles ; taille, versions et cache dans Outils */
      assert.deepEqual(await p.locator('[data-rg-onglet]').allTextContents(), ['Règles', 'E-mails', 'Séjours', 'Textes', 'Meta', 'Outils']);
      assert.equal(await p.getAttribute('[data-rg-onglet="textes"]', 'aria-selected'), 'true');
      /* état d'enregistrement : rien à enregistrer, la barre est rangée */
      assert.equal(await p.isVisible('[data-rg-barre]'), false);
      assert.match(await p.textContent('[data-rg-etat]'), /tout est enregistré/i);
      /* recherche : un seul texte trouvé, son groupe s'ouvre */
      await p.fill('[data-rg-chercher]', 'get notified');
      await p.waitForFunction(() => document.querySelector('[data-chemin="partage.inscrire"]')?.offsetParent);
      const visibles = await p.locator('[data-rg="textes"] .mka-champ:visible').count();
      assert.ok(visibles >= 1 && visibles < 10, 'filtré : ' + visibles);
      assert.match(await p.textContent('[data-rg-compte]'), /\d/);
      /* aucun résultat */
      await p.fill('[data-rg-chercher]', 'zzzqqq');
      await p.waitForSelector('[data-rg-rien]:visible');
      /* vider : tout revient, groupes refermés */
      await p.fill('[data-rg-chercher]', '');
      await p.waitForFunction(() => !document.querySelector('[data-rg="textes"] details.mka-groupe[open]'));
      assert.equal(await p.isVisible('[data-rg-rien]'), false);
      /* modification : la barre le dit */
      await p.click('[data-rg="textes"] details.mka-groupe:has([data-chemin="partage.inscrire"]) > summary');
      await p.fill('[data-chemin="partage.inscrire"]', 'Join');
      assert.match(await p.textContent('[data-rg-etat]'), /pas encore enregistré/i);
      assert.ok(await p.isVisible('[data-rg-barre]'));
      await p.click('[data-ad-action="reglage"]');
      await p.waitForFunction(() => /tout est enregistré/i.test(document.querySelector('[data-rg-etat]')?.textContent || ''));
      /* pas de débordement, cibles ≥ 44px */
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      const h = await p.locator('[data-rg-onglet]').evaluateAll(l => l.map(a => a.getBoundingClientRect().height));
      assert.ok(h.every(x => x >= 44), String(h));
      if (largeur === 1280) await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/reglages-1280.png', fullPage: false });
      else await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/reglages-375.png', fullPage: false });
      assert.deepEqual(p.errs, []);
      await p.context().close();
    }
  } finally { await nav.close(); srv.close(); }
});
