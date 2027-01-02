// Écran Billets : un onglet par destination, réglage soirée par soirée, sélection et changements en masse, billet ajouté.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirSoiree, ouvrirAdmin, baseMemoire } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const palier = (id, name, prix, cap = 100) => ({ id, name, defaultPrice: prix, defaultCapacity: cap, effectivePrice: prix, effectiveCapacity: cap, hasOverride: false });
const TICKETS = [
  { id: 'dc_welcome_party', name: 'DC Welcome Party', date: 'September 3, 2099', currency: 'usd', tiers: [palier('early', 'Early', 2000), palier('ga', 'GA', 3000)] },
  { id: 'dc_rnb_day_party', name: 'DC RnB Day Party', date: 'September 4, 2099', currency: 'usd', tiers: [palier('early', 'Early', 2500)] },
  { id: 'pt27_pass_3', name: '3X Access', date: 'Jun 5', currency: 'eur', tiers: [palier('p1', 'Release 1', 9000)] },
  { id: 'zz_divers', name: 'Divers', date: '', currency: 'usd', tiers: [palier('t', 'GA', 1000)] },
];

test('billets : un onglet par destination, une soirée se règle seule, plusieurs se changent en une fois', async () => {
  for (const largeur of [375, 1280]) {
    const posts = [], base = baseMemoire();
    const p = await ouvrirAdmin(b, srv, { largeur, base, routes: {
      '**/.netlify/functions/admin-ticket-config': r => {
        if (r.request().method() === 'GET') return r.fulfill(json(200, { tickets: TICKETS }));
        posts.push(JSON.parse(r.request().postData())); return r.fulfill(json(200, { ok: true }));
      },
      '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
      '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
    } });
    await p.goto(srv.url + '/admin#/billets');
    await p.waitForSelector('[data-bp-carte]');
    assert.deepEqual(await p.$$eval('[data-bp-onglet]', l => l.map(x => x.dataset.bpOnglet)), ['portimao', 'dc', 'autres']);
    const cartes = () => p.$$eval('[data-bp-carte]', l => l.map(x => x.dataset.bpCarte));
    assert.deepEqual(await cartes(), ['pt27_pass_3']);

    // une seule soirée : la phase choisie se règle, puis s'enregistre ; le panneau reste ouvert
    let vides = 0; p.on('request', r => { if (/vider-cache/.test(r.postData() || '')) vides++; });
    await ouvrirSoiree(p, 'dc_rnb_day_party');
    assert.deepEqual(await cartes(), ['dc_welcome_party', 'dc_rnb_day_party']);
    await p.fill('[data-palier="dc_rnb_day_party:early"] [data-prix]', '30');
    assert.match(await p.textContent('.bl-recap'), /25.*30/, 'avant et après montrés avant d’enregistrer');
    await p.click('[data-enregistrer]');
    await p.waitForFunction(() => document.querySelector('.mka-etat')?.textContent);
    assert.deepEqual(posts, [{ ticketId: 'dc_rnb_day_party', tierId: 'early', priceCents: 3000, capacity: 100 }]);
    assert.ok(vides >= 1, 'pages du site rafraîchies après un prix');
    await p.click('[data-vz-fermer]');

    // toute la destination D.C. : +10 % sur chaque phase, avant et après montrés, puis confirmation qui nomme les billets
    posts.length = 0;
    await p.click('[data-bi-choisir]');
    await p.click('[data-ba-tout]');
    assert.match(await p.textContent('[data-ba-barre]'), /2 choisis|2 selected/);
    await p.click('[data-ba-ouvrir]');
    await p.click('[data-ba-mode="pct"]');
    await p.fill('#ba-valeur', '10');
    assert.equal(await p.locator('[data-ba-resume] .bl-avap > div').count(), 3);
    await p.click('[data-ba-appliquer]');
    assert.match(await p.textContent('.bl-conf'), /DC Welcome Party.*DC RnB Day Party/);
    await p.click('[data-bl-non]');
    assert.equal(posts.length, 0, 'rien envoyé avant de confirmer');
    await p.click('[data-ba-appliquer]');
    await p.click('[data-bl-oui]');
    await p.waitForFunction(() => /3/.test(document.querySelector('.mka-etat')?.textContent || ''));
    assert.deepEqual(posts.map(x => [x.ticketId, x.tierId, x.priceCents]), [['dc_welcome_party', 'early', 2200], ['dc_welcome_party', 'ga', 3300], ['dc_rnb_day_party', 'early', 2750]]);
    assert.equal(await p.isVisible('[data-ba-barre]'), false, 'sélection terminée');

    // ajout depuis la destination ouverte : billet du site fermé, identifiant au préfixe de la destination, phases reprises
    await p.click('[data-bp-ajouter]');
    assert.equal(await p.inputValue('#bn-dest'), 'dc');
    await p.click('[data-bn-creer]');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'bn-nom', 'nom demandé');
    await p.fill('#bn-nom', 'Été Brunch');
    await p.fill('#bn-date', '2099-09-05');
    await p.selectOption('#bn-copie', 'dc_welcome_party');
    await p.click('[data-bn-creer]');
    await p.waitForFunction(() => /Été Brunch/.test(document.querySelector('.mka-etat')?.textContent || ''));
    const cree = JSON.parse(base.m.get('site:billets').value)[0];
    assert.deepEqual([cree.id, cree.nom, cree.actif, cree.date], ['site_dc_ete_brunch', 'Été Brunch', false, '2099-09-05']);
    assert.deepEqual(cree.paliers.map(x => [x.nom, x.prix, x.capacite]), [['Early', 20, 100], ['GA', 30, 100]]);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'pas de débordement');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
