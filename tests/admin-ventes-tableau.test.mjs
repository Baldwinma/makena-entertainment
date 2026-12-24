// Ventes : cinq onglets (Résumé, Visiteurs, Soirées, Commandes, Clients), filtres partagés dans un panneau, devise unique,
// détails d'une soirée et d'une commande dans le panneau, personnalisation.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const ilYa = n => new Date(Date.now() - n * 86400000).toISOString();

const TABLEAU = {
  destinations: [{ id: 'portimao', nom: 'Portimão' }, { id: 'dc', nom: 'Washington D.C.' }],
  evenements: [
    { id: 'pt_welcome', nom: 'Welcome Party', date: '2027-06-05', annee: '2027', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Early', montant: 1500, capacite: 20 }, { nom: 'Second', montant: 2000, capacite: 30 }] },
    { id: 'pt_vip', nom: 'VIP Infinite', date: '2027-06-05', annee: '2027', destination: 'portimao', type: 'pass', devise: 'eur', prix: [{ nom: 'VIP', montant: 30000, capacite: 10 }] },
    { id: 'dc_boat', nom: 'All White Boat', date: '2027-09-04', annee: '2027', destination: 'dc', type: 'soiree', devise: 'usd', prix: [{ nom: 'GA', montant: 5000, capacite: null }] },
  ],
  commandes: [
    { id: 'c1', date: ilYa(0), nom: 'Ana', email: 'ana@x.io', montant: 3000, devise: 'eur', quantite: 2, reelle: 2, evenement: 'pt_welcome', soiree: 'Welcome Party', code: 'ANA10', remise: 300, releases: [{ nom: 'Early', n: 2 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_1', source: 'instagram', campagne: 'welcome' },
    { id: 'c2', date: ilYa(40), nom: 'Bo', email: 'bo@x.io', montant: 30000, devise: 'eur', quantite: 1, reelle: 13, evenement: 'pt_vip', soiree: 'VIP Infinite', code: '', remise: 0, releases: [{ nom: 'VIP', n: 1 }], scannes: 0, annules: 0, rembourse: 0, paiement: 'pi_2' },
    { id: 'c3', date: '2025-03-10T10:00:00Z', nom: 'Cy', email: 'cy@x.io', montant: 5000, devise: 'usd', quantite: 1, reelle: 1, evenement: 'dc_boat', soiree: 'All White Boat', code: 'ANA10', remise: 500, releases: [{ nom: 'GA', n: 1 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_3' },
  ],
  voyages: [{ id: 'v1', ref: 'AS-1', sejour: 'AS2027', nomSejour: 'Afriskii 2027', nom: 'Dee', email: 'dee@x.io', date: ilYa(1), personnes: 3, total: 90000, paye: 30000, devise: 'usd', statut: 'paye' }],
  codes: [{ code: 'ANA10', ambassadeur: 'Ana Lima', source: 'ambassadeur' }],
  invitations: [{ code: 'abcd2345', email: 'lea@x.io', nom: 'Léa', ventes: 2, soirees: 5, cadeaux: 1 }, { code: 'zzzz9999', email: 'sam@x.io', nom: '', ventes: 1, soirees: 1, cadeaux: 0 }],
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
  '**/.netlify/functions/admin-listes': r => r.fulfill(json(200, { listes: [
    { liste: 'notif:paris', type: 'notif', id: 'paris', nom: 'paris', inscrits: [{ email: 'ana@x.io', t: '2026-12-02T10:00:00Z' }, { email: 'bo@x.io', t: '2026-12-01T10:00:00Z' }] },
    { liste: 'attente:dc_boat', type: 'attente', id: 'dc_boat', nom: 'All White Boat', inscrits: [{ email: 'cy@x.io', t: '2026-12-03T10:00:00Z' }] },
  ] })),
};
routes['**/.netlify/functions/admin-groupes'] = r => r.fulfill(json(200, { groupes: [
  { id: 'aaaaaaaaaaaa', ticketId: 'pt_welcome', nomSoiree: 'Welcome Party', tierName: 'Early', montant: 1500, devise: 'eur', cree: '2026-12-01T10:00:00Z', expire: '2026-12-03T10:00:00Z', clos: false, payees: 1,
    parts: [{ nom: 'Lio', email: 'lio@x.io', statut: 'attente' }, { nom: 'Ana', email: 'ana@x.io', statut: 'paye' }, { nom: 'Bob', email: 'bob@x.io', statut: 'libere' }] },
] }));
const ids = (p, sel, attr) => p.$$eval(sel, (l, a) => l.filter(x => x.getClientRects().length).map(x => x.getAttribute(a)), attr);
const ouvrir = async (b, largeur) => {
  const p = await ouvrirAdmin(b, srv, { largeur, routes });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('[data-vt] [data-tuile="encaisse"]');
  return p;
};
const controles = async (p, largeur) => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
  const petits = await p.evaluate(() => [...document.querySelectorAll('[data-vt] *, .vz-pan *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent.trim()));
  assert.deepEqual(petits, [], 'aucun texte sous 12 px');
  const cibles = await p.$$eval(':is([data-vt],.vz-pan) :is(button,select,input,summary)', l => l.filter(x => x.getClientRects().length).map(x => [x.id || x.textContent.trim() || x.outerHTML.slice(0, 80), (x.closest('label') || x).getBoundingClientRect().height]).filter(([, h]) => h < 44));
  assert.deepEqual(cibles, [], 'cibles 44 px');
  assert.deepEqual(p.errs, []);
};

const onglet = (p, o) => p.click(`[data-vt-onglet="${o}"]`);
const fermer = p => p.click('[data-vz-fermer]');
const filtrer = async (p, champs) => { await p.click('[data-vz-filtrer]'); for (const [id, v] of Object.entries(champs)) await p.selectOption('#vt-' + id, v); await p.click('[data-vz-voir]'); };

test('résumé : devise unique, chiffres échangeables, destination qui filtre, filtre retirable, soirée au doigt', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    assert.deepEqual(await ids(p, '[data-vt-onglet]', 'data-vt-onglet'), ['resume', 'visiteurs', 'soirees', 'commandes', 'clients']);
    assert.equal(await p.getAttribute('[data-vt-onglet="resume"]', 'aria-selected'), 'true');
    // une seule devise : 30 € + 300 € + (50 $ + 300 $) × 0,8 = 610 €
    assert.match(await p.textContent('.vz-gros'), /^610\s€$/);
    assert.equal(await p.textContent('[data-tuile="commandes"] b'), '4');
    await p.click('[data-vz-mesure="commandes"]');
    assert.equal(await p.textContent('.vz-gros'), '4', 'le chiffre touché passe en grand');
    assert.match(await p.textContent('[data-vz-mesure="encaisse"]'), /610/, 'l’autre prend sa place');
    await p.click('[data-vz-mesure="encaisse"]');
    await filtrer(p, { devise: 'usd' });
    assert.match(await p.textContent('.vz-gros'), /763\s\$/, 'converti en dollars');
    assert.equal(await p.evaluate(() => localStorage.getItem('mk-ventes-devise')), 'usd', 'devise gardée');
    await filtrer(p, { devise: 'eur' });
    // Destination : filtre toute la page, un second toucher ou la pastille l'enlève
    await p.click('[data-vz-destination="dc"]');
    assert.equal(await p.getAttribute('[data-vz-destination="dc"]', 'aria-pressed'), 'true');
    assert.match(await p.textContent('.vz-gros'), /^40\s€$/);
    assert.equal(await p.textContent('[data-vz-filtrer] b'), '1');
    await p.click('[data-vz-destination="dc"]');
    assert.match(await p.textContent('.vz-gros'), /^610\s€$/);
    await p.click('[data-vz-type="pass"]');
    assert.match(await p.textContent('.vz-gros'), /^300\s€$/);
    await controles(p, largeur);
    await p.click('[data-vz-oter="type"]');
    assert.match(await p.textContent('.vz-gros'), /^610\s€$/);
    // Une soirée ouvre son panneau : phases, puis « seulement ses ventes »
    await p.click('[data-vz-soiree="pt_welcome"]');
    assert.match(await p.textContent('.vz-pan'), /Welcome Party[\s\S]*Early/);
    await controles(p, largeur);
    await p.click('[data-vz-filtrer-soiree]');
    assert.equal(await p.locator('.vz-pan[open]').count(), 0);
    assert.match(await p.textContent('.vz-gros'), /^30\s€$/);
    // Dates choisies dans la barre : la période n'est pas un filtre à retirer
    await p.click('[data-vz-oter="evenement"]');
    await p.selectOption('#vt-periode', 'perso');
    await p.fill('#vt-du', '2025-03-01'); await p.fill('#vt-au', '2025-03-31');
    await p.dispatchEvent('#vt-au', 'change');
    assert.equal(await p.textContent('[data-tuile="commandes"] b'), '1');
    assert.equal(await p.locator('[data-vz-oter]').count(), 0);
    await p.selectOption('#vt-periode', 'tout');
    await controles(p, largeur);
    await p.context().close();
  }
});

test('achats de test : retirés des chiffres, dit en bas de page', async () => {
  const p = await ouvrirAdmin(b, srv, { routes: { ...routes, '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, { ...RESUME, tableau: { ...TABLEAU, tests: 3 } })) } });
  await p.goto(srv.url + '/admin#/ventes');
  assert.match(await p.locator('[data-vz-tests]').textContent(), /3 achats de test/);
  await p.context().close();
});

test('soirées : par destination, rythme, récap année > groupe > Pass / Events pliable', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    await onglet(p, 'soirees');
    assert.deepEqual(await ids(p, '[data-vz-groupe]', 'data-vz-groupe'), ['portimao', 'dc']);
    assert.ok((await p.textContent('[data-vz-lire]')).length > 10, 'le rythme est dit en mots');
    assert.deepEqual(await ids(p, '[data-vt-ligne]', 'data-vt-ligne'), ['pt_vip', 'pt_welcome', 'dc_boat']);
    assert.match(await p.textContent('[data-vt-t-soirees] [data-vt-total]'), /Total/);
    assert.match(await p.textContent('[data-vt-ligne="dc_boat"]'), /Illimitée/);
    await p.click('[data-vt-plier="a:2027"]');
    assert.equal(await p.getAttribute('[data-vt-plier="a:2027"]', 'aria-expanded'), 'false');
    assert.equal(await p.locator('[data-vt-ligne]:visible').count(), 0, 'année repliée');
    await p.click('[data-vt-plier="a:2027"]');
    assert.equal(await p.locator('[data-vt-ligne]:visible').count(), 3);
    await controles(p, largeur);
    // tout le catalogue s'ouvre, même sans vente directe
    await p.selectOption('#ve-soiree', 'pt_vip');
    assert.match(await p.textContent('.vz-pan h2'), /VIP Infinite/);
    await fermer(p);
    await p.context().close();
  }
});

test('clients : heures d’achat, codes, provenance et invitations', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    await onglet(p, 'clients');
    await p.click('[data-vz-case] >> nth=0');
    assert.ok(await p.locator('[data-vz-creneau] [data-vc-ouvrir]').count() >= 1, 'un créneau liste ses commandes');
    // Sources des pubs : encaissé par source, « Direct » sans source, en dernier
    assert.deepEqual(await ids(p, '[data-vz-source]', 'data-vz-source'), ['instagram', 'direct']);
    // Liens d'invitation : du plus actif au moins actif
    assert.deepEqual(await ids(p, '[data-vz-invit]', 'data-vz-invit'), ['abcd2345', 'zzzz9999']);
    assert.match(await p.textContent('[data-vz-invit="abcd2345"]'), /Léa[\s\S]*5[\s\S]*1/);
    await controles(p, largeur);
    // Un code ouvre ses commandes
    assert.match(await p.textContent('[data-vt-code="ANA10"]'), /Ana Lima/);
    await p.click('[data-vt-code="ANA10"]');
    assert.equal(await p.getAttribute('[data-vt-onglet="commandes"]', 'aria-selected'), 'true');
    assert.deepEqual(await ids(p, '[data-vc-ouvrir]', 'data-vc-ouvrir'), ['c1', 'c3']);
    await p.context().close();
  }
});

test('commandes : recherche, tri, filtres, détail dans le panneau, rembourser ouvre la soirée', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    const l = () => ids(p, '[data-vc-ouvrir]', 'data-vc-ouvrir');
    await onglet(p, 'commandes');
    assert.deepEqual(await l(), ['c1', 'v1', 'c2', 'c3'], 'plus récentes d’abord');
    await p.fill('#vt-q', 'bo@x');
    assert.deepEqual(await l(), ['c2']);
    await p.fill('#vt-q', 'personne');
    await p.click('[data-vc-effacer]');
    assert.equal((await l()).length, 4);
    await p.click('[data-vc-filtres] summary');
    await p.selectOption('#vc-tri', 'montant_desc');
    assert.equal((await l())[0], 'c2', 'plus gros montant');
    await p.selectOption('#vc-code', 'ANA10');
    assert.deepEqual((await l()).sort(), ['c1', 'c3']);
    assert.match(await p.textContent('[data-vc-compte]'), /2/);
    await p.selectOption('#vc-code', '');
    await p.selectOption('#vc-scan', 'aucun');
    assert.deepEqual(await l(), ['c2']);
    await p.selectOption('#vc-scan', '');
    await p.click('[data-vc-ouvrir="c1"]');
    const detail = await p.textContent('.vz-pan');
    assert.match(detail, /ana@x\.io/); assert.match(detail, /Early/); assert.match(detail, /ANA10/); assert.match(detail, /Payée/);
    assert.doesNotMatch(detail, /object HTML/);
    await controles(p, largeur);
    await p.click('[data-vc-rembourser="c1"]');
    assert.match(await p.textContent('.vz-pan h2'), /Welcome Party/);
    assert.ok(await p.$('[data-vz-pli="commandes"][open]'), 'ses commandes sont ouvertes');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('panneau : Échap le ferme et rend le focus ; changer d’écran aussi', async () => {
  const p = await ouvrir(b, 375);
  await p.focus('[data-vz-filtrer]'); await p.keyboard.press('Enter');
  assert.ok(await p.$('.vz-pan[open]'));
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('.vz-pan[open]'));
  assert.ok(await p.evaluate(() => document.activeElement.matches('[data-vz-filtrer]')));
  await p.click('[data-vz-filtrer]');
  await p.evaluate(() => { location.hash = '#/scan'; });
  await p.waitForFunction(() => !document.querySelector('.vz-pan[open]'));
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('#/voyages ouvre Ventes sur les réservations de voyages ; plus de lien Voyages dans le menu', async () => {
  const p = await ouvrirAdmin(b, srv, { routes });
  await p.goto(srv.url + '/admin#/voyages');
  await p.waitForSelector('[data-ve-voyages] [data-resa]');
  assert.equal(await p.locator('.mka-nav a[href="#/voyages"]').count(), 0);
  assert.ok(await p.$('[data-vt]'));
  assert.equal(await p.getAttribute('[data-vt-onglet="soirees"]', 'aria-selected'), 'true');
  assert.ok(await p.$('[data-ve-voyages][open]'), 'réservations dépliées');
  await p.context().close();
});

test('personnaliser : renommer une colonne, un bloc et un chiffre, masquer ; gardé au rechargement ; tout rétablir', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    const perso = async () => { await p.click('[data-vz-filtrer]'); await p.click('[data-vt-perso-bt]'); };
    await perso();
    await p.fill('[data-vt-nom="col.soirees.billets"]', 'Tickets');
    await p.fill('[data-vt-nom="bloc.remplissage"]', 'Jauges');
    await p.fill('[data-vt-nom="tuile.billets"]', 'Entrées');
    await p.uncheck('[data-vt-voir="tuile.panier"]');
    await p.uncheck('[data-vt-voir="bloc.chaleur"]');
    await controles(p, largeur);
    await fermer(p);
    const verifier = async () => {
      assert.match(await p.textContent('[data-vz-bloc="remplissage"] h2'), /Jauges/);
      assert.match(await p.textContent('[data-tuile="billets"]'), /Entrées/);
      assert.equal(await p.locator('[data-tuile="panier"]').count(), 0);
      await onglet(p, 'soirees');
      assert.match(await p.textContent('[data-vt-t-soirees] thead'), /Tickets/);
      await onglet(p, 'clients');
      assert.equal(await p.locator('[data-vz-bloc="chaleur"]').count(), 0);
    };
    await verifier();
    await p.reload();
    await p.waitForSelector('[data-vt] [data-tuile="billets"]');
    await verifier();
    await perso();
    await p.click('[data-vt-perso-reset]');
    await fermer(p);
    assert.equal(await p.locator('[data-vz-bloc="chaleur"]').count(), 1);
    await onglet(p, 'soirees');
    assert.match(await p.textContent('[data-vt-t-soirees] thead'), /Billets/);
    await onglet(p, 'resume');
    assert.equal(await p.locator('[data-tuile="panier"]').count(), 1);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('Clients › Listes : Get notified et listes d’attente, nombre d’inscrits, e-mails, export CSV ; 375 et 1280', async () => {
  for (const largeur of [1280, 375]) {
    const p = await ouvrir(b, largeur);
    await onglet(p, 'clients'); await p.click('[data-ve-listes] > summary');
    await p.waitForSelector('[data-ls-liste="notif:paris"]');
    const t = await p.$eval('[data-ls-liste="notif:paris"]', x => x.textContent);
    assert.match(t, /paris/); assert.match(t, /2/);
    assert.match(await p.$eval('[data-ls-liste="attente:dc_boat"]', x => x.textContent), /All White Boat/);
    await p.click('[data-ls-liste="notif:paris"] summary');
    assert.match(await p.$eval('[data-ls-liste="notif:paris"]', x => x.textContent), /ana@x\.io[\s\S]*bo@x\.io/);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-ls-liste="notif:paris"] [data-ls-csv]')]);
    assert.match(dl.suggestedFilename(), /\.csv$/);
    await controles(p, largeur);
    await p.context().close();
  }
});

test('Clients › Groupes : chaque paiement groupé, parts payées, personnes avec e-mail et statut ; 375 et 1280', async () => {
  for (const largeur of [1280, 375]) {
    const p = await ouvrir(b, largeur);
    await onglet(p, 'clients'); await p.click('[data-ve-groupes] > summary');
    await p.waitForSelector('[data-gr-groupe="aaaaaaaaaaaa"]');
    const tete = await p.$eval('[data-gr-groupe="aaaaaaaaaaaa"] summary', x => x.textContent);
    assert.match(tete, /Welcome Party/); assert.match(tete, /1\s*\/\s*3/);
    await p.click('[data-gr-groupe="aaaaaaaaaaaa"] summary');
    const lignes = await p.$$eval('[data-gr-groupe="aaaaaaaaaaaa"] li', l => l.map(x => x.textContent));
    assert.equal(lignes.length, 3);
    assert.match(lignes[0], /Lio[\s\S]*lio@x\.io[\s\S]*(En attente|Waiting)/);
    assert.match(lignes[1], /Ana[\s\S]*(Payé|Paid)/);
    assert.match(lignes[2], /Bob[\s\S]*(Remise en vente|Back on sale)/);
    await controles(p, largeur);
    await p.context().close();
  }
});

test('période choisie gardée : rouverte telle quelle jusqu’au prochain changement ; Effacer la garde', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    assert.equal(await p.inputValue('#vt-periode'), 'tout', 'depuis le début la première fois');
    await p.selectOption('#vt-periode', '7j');
    await p.reload();
    await p.waitForSelector('[data-vt] [data-tuile="billets"]');
    assert.equal(await p.inputValue('#vt-periode'), '7j', 'gardée au rechargement');
    assert.equal(await p.textContent('[data-tuile="commandes"] b'), '2', 'commande du jour + voyage d’hier, pas les anciennes');
    await p.click('[data-vz-filtrer]');
    await p.selectOption('#vt-type', 'pass');
    await p.click('[data-vt-effacer]');
    assert.equal(await p.inputValue('#vt-type'), '');
    await fermer(p);
    assert.equal(await p.inputValue('#vt-periode'), '7j', 'Effacer remet les autres filtres, pas la période');
    await p.selectOption('#vt-periode', 'perso');
    await p.fill('#vt-du', '2025-01-01'); await p.fill('#vt-au', '2025-12-31');
    await p.reload();
    await p.waitForSelector('[data-vt] [data-tuile="billets"]');
    assert.equal(await p.inputValue('#vt-periode'), 'perso');
    assert.equal(await p.inputValue('#vt-du'), '2025-01-01');
    assert.equal(await p.inputValue('#vt-au'), '2025-12-31');
    await p.selectOption('#vt-periode', 'tout');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
