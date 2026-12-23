// Billetterie : ce qui bouge. Un prix enregistré fait compter la ligne et monter sa marche ; vente d'un billet du site.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { baseMemoire, ouvrirAdmin, ouvrirSoiree } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = c => ({ contentType: 'application/json', body: JSON.stringify(c) });
const T = (id, prix, cap, v, active) => ({ id, name: 'Phase ' + id, defaultPrice: prix, defaultCapacity: cap, effectivePrice: prix, effectiveCapacity: cap, hasOverride: false, vendues: v, active, epuisee: false });
const billet = (id, x) => ({ id, name: id, date: 'June 5, 2099', currency: 'eur', catalogue: true, retirees: [], enVente: true, fermee: false, tiers: [T('1', 2000, 100, 10, true), T('2', 4000, 100, 0, false)], ...x });
const routes = tickets => ({
  '**/.netlify/functions/admin-ticket-config': r => {
    if (r.request().method() === 'POST') { const c = r.request().postDataJSON(); Object.assign(tickets.find(x => x.id === c.ticketId).tiers.find(x => x.id === c.tierId), { effectivePrice: c.priceCents, effectiveCapacity: c.capacity }); return r.fulfill(json({ ok: true })); }
    return r.fulfill(json({ tickets }));
  },
  '**/.netlify/functions/admin-settings': r => r.fulfill(json({ settings: [] })),
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json({ events: [] })),
});

test('prix monté : la marche de la ligne grandit par une transition, le prix compte avec sa flèche', async () => {
  const p = await ouvrirAdmin(b, srv, { routes: routes([billet('pt27_welcome_party')]), contexte: { reducedMotion: 'no-preference' } });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt27_welcome_party');
  await p.waitForTimeout(1200);
  await p.fill('[data-prix]', '30');
  /* suit la hauteur de la marche et la flèche du prix pendant l'enregistrement */
  await p.evaluate(() => { window.vus = []; window.fleche = false; const f = () => { const m = document.querySelector('[data-bp-carte="pt27_welcome_party"] .bl-esc i'); if (m) vus.push(Math.round(m.getBoundingClientRect().height)); if (document.querySelector('[data-bp-carte="pt27_welcome_party"] .mv-monte')) fleche = true; requestAnimationFrame(f); }; f(); });
  await p.click('[data-enregistrer]');
  await p.waitForFunction(() => /30/.test(document.querySelector('[data-bp-carte="pt27_welcome_party"] .bl-dr').textContent));
  await p.waitForTimeout(900);
  const { vus, fleche } = await p.evaluate(() => ({ vus: [...new Set(window.vus)], fleche: window.fleche }));
  assert.ok(vus.length >= 4 && vus.at(-1) > vus[0], 'hauteurs traversées : ' + vus);
  assert.equal(fleche, true);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('billet du site : fermer la vente demande confirmation et écrit « actif » ; filtres et recherche dans une autre destination', async () => {
  const base = baseMemoire(), site = { id: 'site_pt27_brunch', nom: 'Brunch du site', description: '', devise: 'eur', date: '2099-06-05', heure: '', lieu: '', actif: true, inclut: [], paliers: [{ id: 'tier_1', nom: 'Phase 1', prix: 20, capacite: 100, seuil: 10 }] };
  base.m.set('site:billets', { value: JSON.stringify([site]), updated_at: '2026-01-01T00:00:00Z' });
  const p = await ouvrirAdmin(b, srv, { largeur: 390, base, routes: routes([billet('pt27_welcome_party'), billet('site_pt27_brunch', { name: 'Brunch du site', catalogue: false }), billet('dc_welcome_party')]) });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'site_pt27_brunch');
  assert.equal(await p.locator('[data-rel-retirer]').count(), 0, 'phases d’un billet du site : dans son formulaire');
  await p.click('[data-bi-vente]');
  assert.match(await p.textContent('.bl-conf'), /Brunch du site/);
  await p.click('[data-bl-non]');
  await p.waitForFunction(() => document.querySelector('[data-bi-vente]').getAttribute('aria-checked') === 'true', null, { timeout: 3000 });
  await p.click('[data-bi-vente]');
  await p.click('[data-bl-oui]');
  await p.waitForFunction(() => document.querySelector('[data-bi-vente][aria-checked=false]:not(:disabled)'));
  assert.equal(JSON.parse(base.m.get('site:billets').value)[0].actif, false);
  await p.click('[data-vz-fermer]');

  await p.click('[data-bi-filtrer]');
  await p.fill('#bi-cherche', 'dc_welcome_party');
  await p.click('[data-bi-voir]');
  assert.equal(await p.locator('[data-bp-carte]').count(), 0);
  await p.click('[data-bi-ailleurs="dc"]');
  assert.deepEqual(await p.$$eval('[data-bp-carte]', l => l.map(x => x.dataset.bpCarte)), ['dc_welcome_party']);
  await p.click('[data-bi-oter="q"]');
  await p.click('[data-bi-etat="complet"]');
  assert.equal(await p.locator('[data-bp-carte]').count(), 0, 'aucun complet');
  await p.click('[data-bi-effacer]');
  assert.equal(await p.locator('[data-bp-carte]').count(), 1);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
