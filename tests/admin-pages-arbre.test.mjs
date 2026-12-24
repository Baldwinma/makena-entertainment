// Écran Pages refait : arbre (Site, Destinations > soirées et guides, Voyages > réservations, Pages et formulaires,
// Archivées), filtres de statut, recherche qui ouvre les branches, clavier, ajout d'une soirée depuis sa destination.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

const appel = (base, query) => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, { headers: { authorization: 'Bearer ' + createAdminToken('lea') } }), { base, purger: async () => true });

test('liste : chaque page connaît son parent (destination, voyage, page Trips) et la date des soirées', async () => {
  const base = baseMemoire();
  const { pages } = await (await appel(base, '?action=liste')).json();
  const p = Object.fromEntries(pages.map(x => [x.id, x]));
  assert.equal(p['dc-welcome-party'].parent, 'dc');
  assert.equal(p['dc-welcome-party'].date, '2026-09-03');
  assert.equal(p['pool-parties-portimao'].parent, 'portimao');
  assert.equal(p['afriskii-snow-escape'].parent, 'afriskii');
  assert.equal(p.jamaica.parent, 'trips');
  assert.equal(p.privacy.parent ?? null, null);
  /* le contenu publié l'emporte sur celui du code */
  const contenu = { ...(await (await appel(base, '?action=page&id=dc-welcome-party')).json()).contenu, festival: { nom: 'Paris', lien: '/paris' } };
  base.m.set('site:page:en:dc-welcome-party', { value: JSON.stringify(contenu), updated_at: '2026-12-10T10:00:00+00:00', updated_by: 'lea' });
  const r2 = Object.fromEntries((await (await appel(base, '?action=liste')).json()).pages.map(x => [x.id, x]));
  assert.equal(r2['dc-welcome-party'].parent, 'paris');
});

let srv, b;
before(async () => { const a = await import('./aide.mjs'); srv = await a.serveur(); b = await a.chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });

test('écran Pages : arbre, filtres, recherche, clavier, + soirée', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  for (const largeur of [1280, 390]) {
    const p = await ouvrirAdmin(b, srv, { largeur });
    await p.goto(srv.url + '/admin#/');
    if (largeur < 1024) await p.click('[data-pg-liste]'); /* téléphone : la liste complète est derrière la loupe */
    await p.waitForSelector('[data-ad-groupe="destinations"]');
    /* groupes dans l'ordre */
    assert.deepEqual(await p.$$eval('[data-ad-groupe]', l => l.map(x => x.dataset.adGroupe)), ['site', 'destinations', 'voyages', 'autres']);
    /* une destination montre son nombre de soirées et les range sous elle, fermée par défaut */
    const dc = '[data-ad-noeud="dc"]';
    assert.match(await p.textContent(`${dc} [data-ad-compte]`), /\d/);
    assert.equal(await p.isVisible('[data-ad-ligne="dc-welcome-party"]'), false);
    await p.click(`${dc} [data-ad-basculer="dc"]`);
    /* soirées 2026 déjà passées : rangées dans « Événements passés », replié */
    assert.equal(await p.isVisible('[data-ad-ligne="dc-welcome-party"]'), false);
    await p.click('[data-ad-basculer="passes-dc"]');
    assert.equal(await p.isVisible('[data-ad-ligne="dc-welcome-party"]'), true);
    /* recherche : ouvre la branche, surligne, cache le reste */
    await p.fill('#mka-cherche', 'boat');
    await p.waitForFunction(() => document.querySelector('[data-ad-ligne="portimao-makena-boat-party"]')?.offsetParent);
    assert.equal(await p.isVisible('[data-ad-ligne="privacy"]'), false);
    assert.ok(await p.locator('[data-ad-ligne="portimao-makena-boat-party"] mark').count() >= 1);
    assert.match(await p.textContent('[data-ad-resultats]'), /\d/);
    /* rien trouvé : message dans le cadre */
    await p.fill('#mka-cherche', 'zzzqqq');
    await p.waitForSelector('[data-ad-rien]:visible');
    await p.fill('#mka-cherche', '');
    /* filtres de statut avec compteurs */
    await p.click('[data-pg-filtrer]');
    assert.equal(await p.locator('[data-ad-filtre]').count(), 4);
    await p.click('[data-ad-filtre="archive"]');
    await p.waitForSelector('.vz-pan[open]', { state: 'detached' });
    assert.match(await p.textContent('[data-pg-filtre-actif]'), /Archivées/, 'le filtre actif reste affiché');
    await p.click('[data-pg-filtrer]');
    assert.equal(await p.getAttribute('[data-ad-filtre="archive"]', 'aria-checked'), 'true');
    await p.click('[data-ad-filtre="tout"]');
    await p.waitForSelector('[data-pg-filtre-actif]', { state: 'hidden' });
    /* clavier : flèche bas depuis la recherche, puis Entrée ouvre l'éditeur */
    await p.focus('#mka-cherche');
    await p.keyboard.press('ArrowDown');
    assert.equal(await p.evaluate(() => document.activeElement.closest('[data-ad-ligne]')?.dataset.adLigne), 'accueil');
    /* lignes : cibles ≥ 44 px, pas de débordement */
    await p.waitForSelector('[data-ad-ligne="accueil"] a:visible');
    const h = await p.$eval('[data-ad-ligne="accueil"] a', a => a.getBoundingClientRect().height);
    assert.ok(h >= 44, String(h));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/pages-${largeur}.png`, fullPage: false });
    if (largeur === 1280) {
      /* + soirée : création ouverte avec le type Soirée et une soirée de la destination comme départ */
      await p.click(`${dc} [data-ad-ajout-soiree]`);
      await p.waitForSelector('#cr-modele');
      assert.equal(await p.inputValue('#cr-modele'), 'evenement');
      assert.match(await p.inputValue('#cr-depuis'), /^dc-/);
      await p.keyboard.press('Escape');
    }
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
