// Réglages refondus : navigation latérale (icône, nom, résumé), recherche dans les réglages, barre d'état d'enregistrement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseMemoire } from './aide-admin.mjs';

test('Réglages : navigation à cartes, recherche qui filtre et ouvre les groupes, état « non enregistré »', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    for (const largeur of [1280, 375]) {
      const base = baseMemoire();
      const p = await ouvrirAdmin(nav, srv, { base, largeur });
      await p.goto(srv.url + '/admin#/reglages/textes');
      await p.waitForSelector('[data-rg="textes"] [data-rg-chercher]');
      /* 6 entrées de navigation (séjours, e-mails, ambassadeurs, invitations, textes, meta), chacune avec icône + nom + résumé */
      assert.equal(await p.locator('[data-rg-onglet]').count(), 6);
      assert.equal(await p.locator('[data-rg-onglet] svg').count(), 6);
      assert.equal(await p.locator('[data-rg-onglet] .ad-rg-resume').count(), 6);
      assert.equal(await p.getAttribute('[data-rg-onglet="textes"]', 'aria-current'), 'page');
      /* état d'enregistrement */
      assert.match(await p.textContent('[data-rg-etat]'), /tout est enregistré/i);
      /* recherche : un seul texte trouvé, son groupe s'ouvre */
      await p.fill('[data-rg-chercher]', 'get notified');
      await p.waitForFunction(() => document.querySelector('[data-chemin="partage.inscrire"]')?.offsetParent);
      const visibles = await p.locator('[data-rg="textes"] .ad-champ:visible').count();
      assert.ok(visibles >= 1 && visibles < 10, 'filtré : ' + visibles);
      assert.match(await p.textContent('[data-rg-compte]'), /\d/);
      /* aucun résultat */
      await p.fill('[data-rg-chercher]', 'zzzqqq');
      await p.waitForSelector('[data-rg-rien]:visible');
      /* vider : tout revient, groupes refermés */
      await p.fill('[data-rg-chercher]', '');
      await p.waitForFunction(() => !document.querySelector('[data-rg="textes"] details.ad-groupe[open]'));
      assert.equal(await p.isVisible('[data-rg-rien]'), false);
      /* modification : la barre le dit */
      await p.click('[data-rg="textes"] details.ad-groupe:has([data-chemin="partage.inscrire"]) > summary');
      await p.fill('[data-chemin="partage.inscrire"]', 'Join');
      assert.match(await p.textContent('[data-rg-etat]'), /non enregistr/i);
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
