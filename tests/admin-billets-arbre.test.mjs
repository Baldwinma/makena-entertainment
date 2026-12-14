// Écran Billets : soirées rangées sous leur destination, réglage soirée par soirée gardé, sélection et changements en masse.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const palier = (id, name, prix, cap = 100) => ({ id, name, defaultPrice: prix, defaultCapacity: cap, effectivePrice: prix, effectiveCapacity: cap, hasOverride: false });
const TICKETS = [
  { id: 'dc_welcome_party', name: 'DC Welcome Party', date: 'Sep 3', currency: 'usd', tiers: [palier('early', 'Early', 2000), palier('ga', 'GA', 3000)] },
  { id: 'dc_rnb_day_party', name: 'DC RnB Day Party', date: 'Sep 4', currency: 'usd', tiers: [palier('early', 'Early', 2500)] },
  { id: 'pt27_pass_3', name: '3X Access', date: 'Jun 5', currency: 'eur', tiers: [palier('p1', 'Release 1', 9000)] },
  { id: 'zz_divers', name: 'Divers', date: '', currency: 'usd', tiers: [palier('t', 'GA', 1000)] },
];

test('billets : arbre par destination, une soirée se règle seule, plusieurs se changent en une fois', async () => {
  for (const largeur of [375, 1280]) {
    const posts = [];
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-ticket-config': r => {
        if (r.request().method() === 'GET') return r.fulfill(json(200, { tickets: TICKETS }));
        posts.push(JSON.parse(r.request().postData())); return r.fulfill(json(200, { ok: true }));
      },
      '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
      '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
    } });
    await p.goto(srv.url + '/admin#/billets');
    await p.waitForSelector('[data-ba-groupe]');
    assert.deepEqual(await p.$$eval('[data-ba-groupe]', l => l.map(x => x.dataset.baGroupe)), ['portimao', 'dc', 'autres']);
    assert.deepEqual(await p.$$eval('[data-ba-groupe="dc"] [data-ba-choisir]', l => l.map(x => x.dataset.baChoisir)), ['dc_welcome_party', 'dc_rnb_day_party']);

    // une seule soirée : son palier se règle et s'enregistre à part
    await p.evaluate(() => { document.querySelector('[data-ba-groupe="dc"]').open = true; document.querySelector('[data-palier="dc_rnb_day_party:early"]').closest('details').open = true; });
    await p.fill('[data-palier="dc_rnb_day_party:early"] [data-prix]', '30');
    await p.click('[data-palier="dc_rnb_day_party:early"] [data-enregistrer]');
    await p.waitForFunction(() => document.querySelector('.ad-etat')?.textContent);
    assert.deepEqual(posts, [{ ticketId: 'dc_rnb_day_party', tierId: 'early', priceCents: 3000, capacity: 100 }]);

    // toute la destination D.C. : +10 % sur chaque palier, après vérification
    posts.length = 0;
    await p.check('[data-ba-tout="dc"]');
    assert.match(await p.textContent('[data-ba-barre]'), /2 billets choisis|2 tickets selected/);
    await p.click('[data-ba-ouvrir]');
    await p.selectOption('#ba-mode', 'pct');
    await p.fill('#ba-valeur', '10');
    await p.click('[data-ba-verifier]');
    assert.match(await p.textContent('[data-ba-resume]'), /3/);
    assert.equal(posts.length, 0, 'rien envoyé avant d’appliquer');
    await p.click('[data-ba-appliquer]');
    await p.waitForFunction(() => /3/.test(document.querySelector('.ad-etat')?.textContent || ''));
    assert.deepEqual(posts.map(x => [x.ticketId, x.tierId, x.priceCents]), [['dc_welcome_party', 'early', 2200], ['dc_welcome_party', 'ga', 3300], ['dc_rnb_day_party', 'early', 2750]]);

    // ajout depuis la destination : nouveau billet du site, identifiant prérempli
    await p.waitForSelector('[data-ba-ajout="dc"]');
    await p.evaluate(() => { document.querySelector('[data-ba-groupe="dc"]').open = true; });
    await p.click('[data-ba-ajout="dc"]');
    assert.equal(await p.evaluate(() => document.activeElement.value), 'site_dc_');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'pas de débordement');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
