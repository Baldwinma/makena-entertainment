// Écran « Voyages » : réservations, filtres, lien de paiement du solde, relance, suppression confirmée,
// liste d'intérêt avec nouvel essai des échecs. Fonctions existantes simulées : on vérifie les requêtes envoyées (contrat inchangé).
import { createRequire } from 'node:module';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, createAdminToken } from './aide-admin.mjs';
import { comptes } from '../assets/admin/voyages.js';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const VIEUX = '2026-01-01T10:00:00Z';

const RESAS = [
  { id: 'b1', booking_ref: 'MK-PC-0001', trip_id: 'PC2026', room_type: 'double', guest_count: 2, price_per_person: 150000, payment_status: 'paid', deposit_total: 50000, balance_payment_status: null,
    primary_first_name: '<b>Ama</b>', primary_last_name: 'Owusu', primary_email: 'ama@x.com', primary_phone: '+1 555', primary_country: 'US', needs_roommate: true, created_at: VIEUX, paid_at: VIEUX,
    guests: [{ guest_number: 1, first_name: 'Ama', last_name: 'Owusu', email: 'ama@x.com' }, { guest_number: 2, first_name: 'Kofi', last_name: 'Mensah', email: 'kofi@x.com' }] },
  { id: 'b2', booking_ref: 'MK-PC-0002', trip_id: 'PC2026', room_type: 'single', guest_count: 1, price_per_person: 200000, payment_status: 'pending', primary_first_name: 'Kojo', primary_last_name: 'B', primary_email: 'kojo@x.com', created_at: VIEUX, guests: [] },
  { id: 'b3', booking_ref: 'MK-PC-0003', trip_id: 'PC2026', room_type: 'triple', guest_count: 3, price_per_person: 100000, payment_status: 'paid', deposit_total: 100000, balance_payment_status: 'paid', balance_paid_total: 200000,
    primary_first_name: 'Efua', primary_last_name: 'K', primary_email: 'efua@x.com', created_at: VIEUX, guests: [] },
];

function routes(envois, extra = {}) {
  const req = r => ({ m: r.request().method(), corps: r.request().postData() ? JSON.parse(r.request().postData()) : null });
  return {
    '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json(200, { bookings: RESAS, sejours: { PC2026: 'Punta Cana du réglage' } })),
    '**/.netlify/functions/admin-send-reminder': r => {
      const x = req(r); if (x.m === 'GET') return r.fulfill(json(200, { bookings: [RESAS[1]] }));
      envois.relance.push(x.corps); return r.fulfill(json(200, { sent: 1, failed: [], total: 1 }));
    },
    '**/.netlify/functions/admin-trip-blast': r => {
      const x = req(r); if (x.m === 'GET') return r.fulfill(json(200, { contacts: [{ first_name: 'Yaw', email: 'yaw@x.com' }, { first_name: 'Abena', email: 'abena@x.com' }] }));
      if (x.corps.test && envois.essais) { envois.essais.push(x.corps); return r.fulfill(json(200, { sent: 1, failed: [], total: 1, test: true })); }
      envois.blast.push(x.corps);
      return r.fulfill(json(200, envois.blast.length === 1 ? { sent: 1, failed: [{ email: 'abena@x.com', error: 'x' }], total: 2 } : { sent: 1, failed: [], total: 1 }));
    },
    '**/.netlify/functions/admin-trip-balance-request': r => { envois.lien.push(req(r).corps); r.fulfill(json(200, { checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_1', balanceTotalFormatted: '$2,000.00', email: 'ama@x.com' })); },
    '**/.netlify/functions/admin-delete-trip-booking': r => { envois.suppr.push(req(r)); r.fulfill(json(200, { ok: true })); },
    ...extra,
  };
}

test('montants : total, payé et reste à payer', () => {
  assert.deepEqual(comptes(RESAS[0]), { total: 300000, acompte: 50000, solde: 0, paye: 50000, reste: 250000 });
  assert.equal(comptes(RESAS[1]).paye, 0);
  assert.equal(comptes(RESAS[2]).reste, 0);
});

test('réservations : filtres, lien de solde, relance, suppression confirmée, liste d’intérêt', async () => {
  for (const largeur of [375, 1280]) {
    const envois = { relance: [], blast: [], lien: [], suppr: [] };
    const p = await ouvrirAdmin(b, srv, { largeur, routes: routes(envois) });
    await p.goto(srv.url + '/admin#/voyages');
    await p.waitForSelector('[data-resa="MK-PC-0001"]');
    assert.match(await p.textContent('[data-resa="MK-PC-0001"]'), /<b>Ama<\/b>/);
    assert.equal(await p.locator('[data-resa]').count(), 3);
    /* nom du séjour : celui de Réglages › Séjours, jamais un nom écrit dans le code */
    assert.match(await p.textContent('[data-resa="MK-PC-0001"]'), /Punta Cana du réglage/);
    /* les trois chiffres : réservations, encaissé, à encaisser (les non payées ne comptent pas) */
    const chiffres = () => p.$$eval('.vo-resas .vz-trio dd', l => l.map(x => x.textContent.replace(/\D/g, '')));
    assert.deepEqual(await chiffres(), ['3', '3500', '2500']);
    await p.click('[data-vo-filtres] summary');
    await p.selectOption('#vo-statut', 'attente');
    assert.deepEqual(await chiffres(), ['1', '0', '0']);
    assert.equal(await p.locator('[data-resa]').count(), 1);
    await p.selectOption('#vo-statut', '');
    await p.fill('#vo-cherche', 'kofi');
    assert.equal(await p.locator('[data-resa]').count(), 1);
    await p.fill('#vo-cherche', '');

    // Lien de paiement du solde (montant prérempli au reste à payer).
    await p.click('[data-resa="MK-PC-0001"]');
    assert.match(await p.textContent('.vz-pan'), /Kofi Mensah/);
    assert.equal(await p.inputValue('.vz-pan input[type=number]'), '2500.00');
    await p.fill('.vz-pan input[type=number]', '2000');
    await p.click('.vz-pan >> text=/Create payment link|Créer le lien/');
    await p.waitForSelector('.vz-pan input[readonly]');
    assert.equal(await p.inputValue('.vz-pan input[readonly]'), 'https://checkout.stripe.com/c/pay/cs_1');
    assert.deepEqual(envois.lien, [{ bookingRef: 'MK-PC-0001', customAmount: 2000 }]);

    // Relance d'une réservation non payée, puis suppression refusée puis acceptée.
    await p.click('[data-vz-fermer]');
    await p.click('[data-resa="MK-PC-0002"]');
    p.once('dialog', d => { assert.match(d.message(), /kojo@x\.com/); d.accept(); });
    await p.click('.vz-pan >> text=/Send a reminder|Envoyer une relance/');
    await p.waitForFunction(() => /kojo@x\.com/.test(document.querySelector('.mka-etat')?.textContent || ''));
    assert.deepEqual(envois.relance, [{ bookingIds: ['b2'] }]);
    p.once('dialog', d => d.dismiss());
    await p.click('.vz-pan >> text=/Delete booking|Supprimer la réservation/');
    await p.waitForTimeout(150);
    assert.equal(envois.suppr.length, 0);
    p.once('dialog', d => { assert.match(d.message(), /MK-PC-0002/); d.accept(); });
    await p.click('.vz-pan >> text=/Delete booking|Supprimer la réservation/');
    await p.waitForTimeout(200);
    assert.deepEqual(envois.suppr, [{ m: 'DELETE', corps: { bookingId: 'b2' } }]);

    /* supprimée : le panneau se ferme et la liste est relue */
    await p.waitForSelector('.vz-pan[open]', { state: 'detached' }).catch(() => {});
    await p.waitForSelector('[data-vo-colocs]');

    // Colocation : la réservation payée qui cherche un·e colocataire apparaît.
    assert.match(await p.textContent('[data-vo-colocs]'), /Owusu/);

    // Liste d'intérêt : envoi confirmé puis nouvel essai des seuls échecs.
    envois.essais = [];
    await p.getByRole('button', { name: /Send the email \(2\)|Envoyer l’e-mail \(2\)/ }).click();
    assert.match(await p.textContent('#vo-essai-err'), /essai|test/i); assert.equal(envois.blast.length, 0, 'rien ne part sans essai');
    await p.fill('#vo-essai', 'moi@makenaevents.com'); await p.click('[data-vo-essai]'); await p.waitForFunction(() => /moi@/.test(document.querySelector('[data-vo-essai-resultat]').textContent));
    p.once('dialog', d => { assert.match(d.message(), /2/); d.accept(); });
    await p.getByRole('button', { name: /Send the email \(2\)|Envoyer l’e-mail \(2\)/ }).click();
    await p.getByRole('button', { name: /Retry the failures \(1\)|Réessayer les échecs \(1\)/ }).waitFor();
    p.once('dialog', d => d.accept());
    await p.getByRole('button', { name: /Retry the failures \(1\)|Réessayer les échecs \(1\)/ }).click();
    await p.waitForFunction(() => !/Retry the failures \(1\)|Réessayer les échecs \(1\)/.test(document.body.textContent));
    assert.deepEqual(envois.blast.map(({ envoi, ...x }) => x), [{}, { emails: ['abena@x.com'] }]);
    assert.ok(envois.blast.every(x => /^[\w-]{8,64}$/.test(x.envoi)) && envois.blast[0].envoi !== envois.blast[1].envoi, 'un identifiant par clic');

    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('voyages réservé au propriétaire : un éditeur ne voit ni le lien ni l’écran', async () => {
  const p = await ouvrirAdmin(b, srv, { jeton: createAdminToken('ed', { role: 'editeur' }), routes: routes({ relance: [], blast: [], lien: [], suppr: [] }) });
  await p.goto(srv.url + '/admin#/voyages');
  await p.waitForSelector('.mka-nav');
  assert.equal(await p.locator('.mka-nav a[href="#/voyages"]').count(), 0);
  assert.equal(await p.locator('[data-resa]').count(), 0);
  await p.context().close();
});

test('liste d’intérêt : « Envoyer un essai » écrit seulement à l’adresse donnée, sans confirmation', async () => {
  const envois = { relance: [], blast: [], lien: [], suppr: [] };
  const p = await ouvrirAdmin(b, srv, { routes: routes(envois) });
  let dialogues = 0; p.on('dialog', d => { dialogues++; d.accept(); });
  await p.goto(srv.url + '/admin#/voyages');
  await p.waitForSelector('#vo-essai');
  await p.fill('#vo-essai', 'moi@makenaevents.com');
  await p.click('[data-vo-essai]');
  await p.waitForFunction(() => /moi@makenaevents\.com/.test(document.querySelector('[data-vo-essai-resultat]')?.textContent || ''));
  assert.deepEqual(envois.blast, [{ test: 'moi@makenaevents.com' }]);
  assert.equal(dialogues, 0);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('fiche d’une réservation : dates écrites comme dans les commandes', async () => {
  for (const [langue, attendu] of [['fr', /1 janv\. 2026/], ['en', /Jan 1, 2026/]]) {
    const p = await ouvrirAdmin(b, srv, { langue, routes: routes({ relance: [], blast: [], lien: [], suppr: [] }) });
    await p.goto(srv.url + '/admin#/voyages');
    await p.click('[data-resa="MK-PC-0001"]');
    await p.waitForSelector('[data-resa-fiche]');
    assert.match(await p.textContent('[data-resa-fiche]'), attendu);
    assert.doesNotMatch(await p.textContent('.vz-pan'), /2026-01-01/);
    await p.context().close();
  }
});

test('noms des séjours : ceux de l’admin, un séjour ajouté compris', () => {
  const trips = createRequire(import.meta.url)('../netlify/functions/lib/trips.js');
  assert.equal(trips.nomsSejours().PC2026, 'Punta Cana 2026');
  const neuf = { ...structuredClone(trips.DEFAUTS_SEJOURS[0]), code: 'XX2030', nom: 'Séjour neuf 2030' };
  try { trips.appliquerSejours({ sejours: [neuf] }); assert.equal(trips.nomsSejours().XX2030, 'Séjour neuf 2030'); } finally { trips.oublierSejours(); }
});
