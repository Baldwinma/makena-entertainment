// Ventes : tableau de bord détaillé (filtres période / dates choisies / type / destination / soirée / recherche),
// arbre destination > soirées et commandes dans des blocs qui défilent, tableaux soirées et codes, voyages fusionnés.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const auj = new Date().toISOString().slice(0, 10);
const ilYa = n => new Date(Date.now() - n * 86400000).toISOString();

const TABLEAU = {
  destinations: [{ id: 'portimao', nom: 'Portimão' }, { id: 'dc', nom: 'Washington D.C.' }],
  evenements: [
    { id: 'pt_welcome', nom: 'Welcome Party', date: '2027-06-05', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Early', montant: 1500, capacite: 20 }, { nom: 'Second', montant: 2000, capacite: 30 }] },
    { id: 'pt_vip', nom: 'VIP Infinite', date: '2027-06-05', destination: 'portimao', type: 'pass', devise: 'eur', prix: [{ nom: 'VIP', montant: 30000, capacite: 10 }] },
    { id: 'dc_boat', nom: 'All White Boat', date: '2027-09-04', destination: 'dc', type: 'soiree', devise: 'usd', prix: [{ nom: 'GA', montant: 5000, capacite: null }] },
  ],
  commandes: [
    { id: 'c1', date: ilYa(0), nom: 'Ana', email: 'ana@x.io', montant: 3000, devise: 'eur', quantite: 2, reelle: 2, evenement: 'pt_welcome', soiree: 'Welcome Party', code: 'ANA10', remise: 300 },
    { id: 'c2', date: ilYa(40), nom: 'Bo', email: 'bo@x.io', montant: 30000, devise: 'eur', quantite: 1, reelle: 13, evenement: 'pt_vip', soiree: 'VIP Infinite', code: '', remise: 0 },
    { id: 'c3', date: '2025-03-10T10:00:00Z', nom: 'Cy', email: 'cy@x.io', montant: 5000, devise: 'usd', quantite: 1, reelle: 1, evenement: 'dc_boat', soiree: 'All White Boat', code: 'ANA10', remise: 500 },
  ],
  voyages: [{ id: 'v1', ref: 'AS-1', sejour: 'AS2027', nomSejour: 'Afriskii 2027', nom: 'Dee', email: 'dee@x.io', date: ilYa(1), personnes: 3, total: 90000, paye: 30000, devise: 'usd', statut: 'paye' }],
  codes: [{ code: 'ANA10', ambassadeur: 'Ana Lima' }],
  taux: { usd: 1, eur: 0.8 },
};
const RESUME = { totaux: { revenu: 0, commandes: 0, billets: 0, panier: 0, acheteurs: 0, devise: 'usd' }, tendance: { revenu30: 0, revenuPrec: 0 }, parJour: [], parSoiree: [], recentes: [], tableau: TABLEAU };
const routes = {
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: TABLEAU.evenements.map(e => ({ id: e.id, name: e.nom })) })),
  '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
  '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, { eventName: 'x', fullRefundOrders: [], partialRefundOrders: [] })),
  '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json(200, { buyers: [] })),
  '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json(200, { bookings: [{ id: 'b1', booking_ref: 'AS-1', trip_id: 'AS2027', payment_status: 'paid', guest_count: 3, price_per_person: 30000, deposit_total: 30000, primary_first_name: 'Dee', primary_email: 'dee@x.io', guests: [] }] })),
  '**/.netlify/functions/admin-send-reminder': r => r.fulfill(json(200, { bookings: [] })),
  '**/.netlify/functions/admin-trip-blast': r => r.fulfill(json(200, { contacts: [] })),
};
const ids = (p, sel, attr) => p.$$eval(sel, (l, a) => l.map(x => x.getAttribute(a)), attr);

test('tableau de bord : chiffres, arbre, commandes, tableaux, filtres et dates choisies', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes });
    await p.goto(srv.url + '/admin#/ventes');
    await p.waitForSelector('[data-vt] [data-tuile="reelle"]');
    assert.match(await p.textContent('[data-tuile="reelle"]'), /16/);
    // une seule devise : 300 € + 30 € + (50 $ + 300 $) × 0,8 = 610 €
    assert.match(await p.textContent('[data-tuile="encaisse"]'), /^Encaissé610,00\s€$|€610\.00$/);
    await p.selectOption('#vt-devise', 'usd');
    assert.match(await p.textContent('[data-tuile="encaisse"]'), /762,50\s\$|\$762\.50/, 'converti en dollars');
    assert.doesNotMatch(await p.textContent('[data-tuile="encaisse"]'), /€/);
    assert.equal(await p.evaluate(() => localStorage.getItem('mk-ventes-devise')), 'usd', 'devise gardée');
    await p.selectOption('#vt-devise', 'eur');
    assert.deepEqual(await ids(p, '[data-vt-noeud]', 'data-vt-noeud'), ['portimao', 'dc', 'voyages'], 'destinations puis Group trips');
    assert.deepEqual(await ids(p, '[data-vt-commande]', 'data-vt-commande'), ['c1', 'v1', 'c2', 'c3']);
    assert.deepEqual(await ids(p, '[data-vt-ligne]', 'data-vt-ligne'), ['pt_vip', 'pt_welcome', 'dc_boat'], 'année > groupe > Pass puis Events');
    assert.match(await p.textContent('[data-vt-t-soirees] [data-vt-total]'), /Total/);
    assert.match(await p.textContent('[data-vt-ligne="pt_welcome"]'), /50/, 'capacité totale');
    assert.match(await p.textContent('[data-vt-ligne="dc_boat"]'), /Illimitée/);
    assert.match(await p.textContent('[data-vt-code="ANA10"]'), /Ana Lima/);
    for (const sel of ['[data-vt-arbre] .ad-vt-defile', '[data-vt-commandes] .ad-vt-defile']) assert.equal(await p.$eval(sel, x => getComputedStyle(x).overflowY), 'auto', 'bloc qui défile');

    // Période : ce mois → c1 et la réservation v1 seulement (si on est en début de mois, v1 peut tomber le mois d'avant)
    await p.selectOption('#vt-periode', 'annee');
    const annee = await ids(p, '[data-vt-commande]', 'data-vt-commande');
    assert.ok(!annee.includes('c3'), 'commande de 2025 hors de l’année');
    // Dates choisies : début et fin
    await p.selectOption('#vt-periode', 'perso');
    assert.ok(await p.isVisible('#vt-du') && await p.isVisible('#vt-au'));
    await p.fill('#vt-du', '2025-03-01'); await p.fill('#vt-au', '2025-03-31');
    await p.dispatchEvent('#vt-au', 'change');
    assert.deepEqual(await ids(p, '[data-vt-commande]', 'data-vt-commande'), ['c3']);
    await p.click('[data-vt-effacer]');
    assert.equal(await p.locator('[data-vt-commande]').count(), 4);
    // Type, destination, soirée, recherche
    await p.selectOption('#vt-type', 'pass');
    assert.deepEqual(await ids(p, '[data-vt-commande]', 'data-vt-commande'), ['c2']);
    await p.selectOption('#vt-type', '');
    await p.selectOption('#vt-destination', 'portimao');
    assert.deepEqual(await p.$$eval('#vt-soiree option', l => l.map(o => o.value)), ['', 'pt_welcome', 'pt_vip'], 'soirées de la destination');
    await p.selectOption('#vt-soiree', 'pt_welcome');
    assert.deepEqual(await ids(p, '[data-vt-commande]', 'data-vt-commande'), ['c1']);
    await p.click('[data-vt-effacer]');
    await p.fill('#vt-q', 'ana10');
    assert.deepEqual(await ids(p, '[data-vt-commande]', 'data-vt-commande'), ['c1', 'c3']);
    await p.click('[data-vt-effacer]');

    // Une soirée de l'arbre ouvre son détail ; les réservations de voyages sont dans le même écran
    assert.equal(await p.isVisible('[data-vt-soiree="dc_boat"]'), false, 'les autres destinations sont repliées');
    await p.click('[data-vt-noeud="dc"] > summary');
    assert.ok(await p.isVisible('[data-vt-soiree="dc_boat"]'), 'déplier une destination');
    await p.click('[data-vt-soiree="pt_vip"]');
    assert.equal(await p.inputValue('#ve-soiree'), 'pt_vip');
    await p.waitForSelector('[data-ve-voyages] [data-resa]');

    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
    const petits = await p.evaluate(() => [...document.querySelectorAll('[data-vt] *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent.trim()));
    assert.deepEqual(petits, [], 'aucun texte sous 12 px');
    const cibles = await p.$$eval('[data-vt] button, [data-vt] select, [data-vt] input, [data-vt] summary', l => l.filter(x => x.getClientRects().length).map(x => x.getBoundingClientRect().height).filter(h => h < 44));
    assert.deepEqual(cibles, [], 'cibles 44 px');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('#/voyages ouvre Ventes, descendu aux réservations ; plus d’onglet Voyages', async () => {
  const p = await ouvrirAdmin(b, srv, { routes });
  await p.goto(srv.url + '/admin#/voyages');
  await p.waitForSelector('[data-ve-voyages] [data-resa]');
  assert.equal(await p.locator('.ad-nav a[href="#/voyages"]').count(), 0);
  assert.ok(await p.$('[data-vt]'));
  await p.context().close();
});

test('personnaliser : renommer une colonne, un bloc et une tuile, masquer une tuile et une colonne ; gardé au rechargement', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes });
    await p.goto(srv.url + '/admin#/ventes');
    await p.waitForSelector('[data-vt] [data-tuile="panier"]');
    await p.click('[data-vt-perso-bt]');
    assert.equal(await p.getAttribute('[data-vt-perso-bt]', 'aria-expanded'), 'true');
    await p.fill('[data-vt-nom="col.soirees.billets"]', 'Tickets');
    await p.fill('[data-vt-nom="bloc.arbre"]', 'Où ça vend');
    await p.fill('[data-vt-nom="tuile.reelle"]', 'Entrées');
    await p.uncheck('[data-vt-voir="tuile.panier"]');
    await p.uncheck('[data-vt-voir="col.codes.remise"]');
    assert.match(await p.textContent('[data-vt-t-soirees] thead'), /Tickets/);
    assert.match(await p.textContent('[data-vt-arbre] h3'), /Où ça vend/);
    assert.match(await p.textContent('[data-tuile="reelle"]'), /Entrées/);
    assert.equal(await p.locator('[data-tuile="panier"]').count(), 0);
    assert.doesNotMatch(await p.textContent('[data-vt-t-codes] thead'), /Remise/);
    assert.equal(await p.locator('[data-vt-t-codes] tbody tr:first-child > *').count(), 6, 'une cellule de moins');
    await p.reload();
    await p.waitForSelector('[data-vt] [data-tuile="reelle"]');
    assert.match(await p.textContent('[data-vt-t-soirees] thead'), /Tickets/, 'gardé au rechargement');
    assert.equal(await p.locator('[data-tuile="panier"]').count(), 0);
    // Rétablir : un nom vidé reprend le nom d'origine ; « Tout rétablir » remet tout
    await p.click('[data-vt-perso-bt]');
    await p.fill('[data-vt-nom="col.soirees.billets"]', '');
    assert.match(await p.textContent('[data-vt-t-soirees] thead'), /Billets/);
    await p.click('[data-vt-perso-reset]');
    assert.equal(await p.locator('[data-tuile="panier"]').count(), 1);
    assert.match(await p.textContent('[data-vt-arbre] h3'), /Par destination/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const cibles = await p.$$eval('[data-vt-perso] input, [data-vt-perso] button', l => l.filter(x => x.getClientRects().length).map(x => x.closest('label')?.getBoundingClientRect().height || x.getBoundingClientRect().height).filter(h => h < 44));
    assert.deepEqual(cibles, [], 'cibles 44 px');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
