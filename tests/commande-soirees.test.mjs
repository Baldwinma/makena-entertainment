// Ventes : une commande de pass liste ses soirées (nom, date, nombre de billets, scannés) — données et panneau de détail.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
const { normaliser } = createRequire(import.meta.url)('../netlify/functions/lib/ventes-tableau.js');

const definitions = [
  { id: 'w', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', tiers: [{ name: 'GA', amount: 5000 }] },
  { id: 'c', name: 'Closing Night', date: 'June 9, 2027', currency: 'eur', tiers: [{ name: 'GA', amount: 6000 }] },
  { id: 'p3', name: '3X Access', date: 'June 5, 2027', currency: 'eur', tiers: [{ name: 'Phase 1', amount: 12000 }], choix: { nombre: 3, soirees: ['w', 'c'] } },
];

test('données : soirées de la commande triées par date, billets et scannés par soirée', () => {
  const d = normaliser({ definitions,
    commandes: [{ id: 'o1', amount_total: 24000, currency: 'eur', quantity: 2, event_name: '3X Access' }],
    billets: [
      { order_id: 'o1', ticket_id: 'c', checked_in: true }, { order_id: 'o1', ticket_id: 'w' }, { order_id: 'o1', ticket_id: 'c' },
      { order_id: 'o1', ticket_id: 'w', checked_in: true }, { order_id: 'o1', ticket_id: 'w' }, { order_id: 'o1', ticket_id: 'c' },
    ] });
  assert.deepEqual(d.commandes[0].soirees, [
    { id: 'w', nom: 'Welcome Party', date: '2027-06-05', n: 3, scannes: 1 },
    { id: 'c', nom: 'Closing Night', date: '2027-06-09', n: 3, scannes: 1 },
  ]);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const TABLEAU = {
  destinations: [{ id: 'portimao', nom: 'Portimão' }],
  evenements: [
    { id: 'w', nom: 'Welcome Party', date: '2027-06-05', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'GA', montant: 5000, capacite: 20 }] },
    { id: 'p3', nom: '3X Access', date: '2027-06-05', destination: 'portimao', type: 'pass', devise: 'eur', prix: [{ nom: 'Phase 1', montant: 12000, capacite: 10 }] },
  ],
  commandes: [{ id: 'k1', date: new Date().toISOString(), nom: 'Kim', email: 'kim@x.io', montant: 12000, devise: 'eur', quantite: 1, reelle: 3, evenement: 'p3', soiree: '3X Access',
    code: '', remise: 0, releases: [{ nom: 'Phase 1', n: 3 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_k',
    soirees: [{ id: 'w', nom: 'Welcome Party', date: '2027-06-05', n: 2, scannes: 1 }, { id: 'c', nom: 'Closing Night', date: '2027-06-09', n: 1, scannes: 0 }] }],
  voyages: [], codes: [], taux: { usd: 1, eur: 0.8 },
};
const RESUME = { totaux: { revenu: 0, commandes: 0, billets: 0, panier: 0, acheteurs: 0, devise: 'usd' }, tendance: { revenu30: 0, revenuPrec: 0 }, parJour: [], parSoiree: [], recentes: [], tableau: TABLEAU };
const routes = {
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: TABLEAU.evenements.map(e => ({ id: e.id, name: e.nom })) })),
  '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
  '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, { eventName: 'x', fullRefundOrders: [], partialRefundOrders: [] })),
  '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json(200, { buyers: [] })),
  '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json(200, { bookings: [] })),
  '**/.netlify/functions/admin-send-reminder': r => r.fulfill(json(200, { bookings: [] })),
  '**/.netlify/functions/admin-trip-blast': r => r.fulfill(json(200, { contacts: [] })),
};

test('panneau de détail : soirées choisies du pass, une ligne chacune, sans débordement (375 et 1280)', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes });
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.goto(srv.url + '/admin#/ventes');
    await p.click('[data-vt-onglet="commandes"]');
    await p.click('[data-vc-ouvrir="k1"]');
    const lignes = await p.$$eval('[data-vc-soirees] li', l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    assert.equal(lignes.length, 2, lignes.join(' | '));
    assert.match(lignes[0], /Welcome Party/); assert.match(lignes[0], /1 sur 2 scannés|1 of 2 scanned/);
    assert.match(lignes[1], /Closing Night/); assert.match(lignes[1], /Pas scanné|Not scanned/);
    assert.ok(lignes.every(l => !/[×,]|\d\/\d|\(s\)/.test(l)), 'des mots, pas « × 1, 0/1 » : ' + lignes.join(' | '));
    if (process.env.CAPTURES) await (await p.$('[data-vc-soirees]')).screenshot({ path: `${process.env.CAPTURES}/soirees-${largeur}.png` });
    const hauteurs = await p.$$eval('[data-vc-soirees] li', l => l.map(x => x.getBoundingClientRect().height));
    assert.ok(hauteurs.every(h => h < 70), 'chaque soirée tient sur peu de place : ' + hauteurs);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
    const petits = await p.$$eval('[data-vc-soirees] *', l => l.filter(x => x.childElementCount === 0 && x.textContent.trim() && parseFloat(getComputedStyle(x).fontSize) < 12).length);
    assert.equal(petits, 0);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
