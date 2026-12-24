// Écran Pages : ce qui est déjà passé (destinations, soirées, voyages) est rangé dans un sous-dossier replié,
// pas affiché avec ce qui est en cours ou à venir.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken, ouvrirAdmin } from './aide-admin.mjs';

const appel = (base, query) => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, { headers: { authorization: 'Bearer ' + createAdminToken('lea') } }), { base, purger: async () => true });

test('liste : la date de fin de chaque destination et de chaque voyage', async () => {
  const { pages } = await (await appel(baseMemoire(), '?action=liste')).json();
  const p = Object.fromEntries(pages.map(x => [x.id, x]));
  assert.equal(p.dc.fin, '2027-09-06');
  assert.equal(p.afriskii.fin, '2027-02-08');
  assert.equal(p['dc-welcome-party'].fin ?? null, null, 'une soirée garde sa date');
});

let srv, b;
before(async () => { const a = await import('./aide.mjs'); srv = await a.serveur(); b = await a.chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });

test('arbre : soirées passées dans « Événements passés », replié ; les soirées à venir restent visibles', async () => {
  for (const largeur of [1280, 390]) {
    const p = await ouvrirAdmin(b, srv, { largeur });
    await p.goto(srv.url + '/admin#/');
    if (largeur < 1024) await p.click('[data-pg-liste]'); /* téléphone : la liste complète est derrière la loupe */
    await p.waitForSelector('[data-ad-noeud="portimao"]');
    await p.click('[data-ad-basculer="portimao"]');
    /* la soirée 2027 est directement sous Portimão ; celle de 2026 est dans le sous-dossier */
    assert.equal(await p.isVisible('[data-ad-ligne="portimao-2027-welcome-party"]'), true);
    assert.equal(await p.isVisible('[data-ad-ligne="portimao-welcome-party"]'), false);
    const dossier = '[data-ad-noeud="passes-portimao"]';
    assert.equal(await p.$eval(dossier, n => n.closest('[data-ad-noeud="portimao"]') !== null), true);
    assert.match(await p.textContent(`${dossier} [data-ad-titre]`), /pass/i);
    /* le sous-dossier est le dernier élément de la destination (avant le bouton d'ajout) */
    const ordre = await p.$eval('#mka-enf-portimao', ul => [...ul.children].filter(li => li.matches('.pg-noeud')).map(li => li.dataset.adNoeud || li.querySelector('[data-ad-ligne]')?.dataset.adLigne));
    assert.equal(ordre.at(-1), 'passes-portimao');
    await p.click(`[data-ad-basculer="passes-portimao"]`);
    assert.equal(await p.isVisible('[data-ad-ligne="portimao-welcome-party"]'), true);
    /* la recherche trouve aussi ce qui est passé */
    await p.fill('#mka-cherche', 'french connection');
    await p.waitForFunction(() => document.querySelector('[data-ad-ligne="portimao-french-connection"]')?.offsetParent);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
