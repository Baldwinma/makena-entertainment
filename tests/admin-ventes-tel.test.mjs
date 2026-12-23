// Ventes sur téléphone (375 px) : onglets sur une ligne et collés en haut, quatre chiffres de front, vrai entonnoir,
// textes entiers, rien qui déborde, dans les cinq vues.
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
    { id: 'pt_old', nom: 'Welcome Party', date: '2026-06-05', annee: '2026', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Early', montant: 1500, capacite: 20 }] },
    { id: 'dc_boat', nom: 'All White Boat', date: '2027-09-04', annee: '2027', destination: 'dc', type: 'soiree', devise: 'usd', prix: [{ nom: 'GA', montant: 5000, capacite: null }] },
  ],
  commandes: [
    { id: 'c1', date: ilYa(0), nom: 'Ana', email: 'ana@x.io', montant: 3000, devise: 'eur', quantite: 2, reelle: 2, evenement: 'pt_welcome', soiree: 'Welcome Party', code: 'ANA10', remise: 300, releases: [{ nom: 'Early', n: 2 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_1' },
    { id: 'c2', date: ilYa(40), nom: 'Bo', email: 'bo@x.io', montant: 30000, devise: 'eur', quantite: 1, reelle: 13, evenement: 'pt_vip', soiree: 'VIP Infinite', code: '', remise: 0, releases: [{ nom: 'VIP', n: 1 }], scannes: 0, annules: 0, rembourse: 0, paiement: 'pi_2' },
    { id: 'c4', date: '2025-12-01T10:00:00Z', nom: 'Di', email: 'di@x.io', montant: 1500, devise: 'eur', quantite: 1, reelle: 1, evenement: 'pt_old', soiree: 'Welcome Party', code: 'ANA10', remise: 150, releases: [{ nom: 'Early', n: 1 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_4' },
    { id: 'c3', date: '2025-03-10T10:00:00Z', nom: 'Cy', email: 'cy@x.io', montant: 5000, devise: 'usd', quantite: 1, reelle: 1, evenement: 'dc_boat', soiree: 'All White Boat', code: 'ANA10', remise: 500, releases: [{ nom: 'GA', n: 1 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_3' },
  ],
  voyages: [],
  codes: [{ code: 'ANA10', ambassadeur: 'Ana Lima', source: 'ambassadeur' }],
  taux: { usd: 1, eur: 0.8 },
};
const RESUME = { totaux: { revenu: 0, commandes: 0, billets: 0, panier: 0, acheteurs: 0, devise: 'eur' }, tendance: { revenu30: 0, revenuPrec: 0 }, parJour: [], parSoiree: [], recentes: [], tableau: TABLEAU };
const routes = {
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: TABLEAU.evenements.map(e => ({ id: e.id, name: e.nom })) })),
  '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
  '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, { eventName: 'x', fullRefundOrders: [], partialRefundOrders: [] })),
  '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json(200, { buyers: [] })),
  '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json(200, { bookings: [] })),
  '**/.netlify/functions/admin-send-reminder': r => r.fulfill(json(200, { bookings: [] })),
  '**/.netlify/functions/admin-trip-blast': r => r.fulfill(json(200, { contacts: [] })),
};
const ouvrir = async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('[data-vt] [data-tuile="encaisse"]');
  return p;
};
const VISITES = { parcours: { visites: 1000, ajout: 200, paiement: 80, achat: 20, inscription: 0 }, parJour: [], sources: [{ source: 'instagram', n: 1000 }], ajouts: [], pages: [{ page: '/portimao', titre: 'Portimão', visites: 1000, ajouts: 200, paiements: 80 }] };
routes['**/.netlify/functions/admin-site?action=passages*'] = r => r.fulfill(json(200, VISITES));

const controles = async (p, quoi) => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement : ' + quoi);
  const petits = await p.evaluate(() => [...document.querySelectorAll('[data-vt] *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent.trim()));
  assert.deepEqual(petits, [], 'aucun texte sous 12 px : ' + quoi);
  const coupes = await p.$$eval('[data-vt] :is(h1,h2,.vz-gros,[data-vt-onglet],.vz-mesures span,.vz-mesures b)', l => l.filter(x => x.getClientRects().length && x.scrollWidth > x.clientWidth + 1).map(x => x.textContent));
  assert.deepEqual(coupes, [], 'titres et chiffres entiers : ' + quoi);
  assert.deepEqual(p.errs, []);
};

test('téléphone : 5 onglets sur la largeur, collés en haut ; 4 chiffres de front ; cinq vues sans débordement', async () => {
  const p = await ouvrir();
  const tops = await p.$$eval('[data-vz-mesure]', l => l.map(x => Math.round(x.getBoundingClientRect().top)));
  assert.equal(tops.length, 4); assert.equal(new Set(tops).size, 1, '4 chiffres sur la même ligne');
  for (const o of ['resume', 'visiteurs', 'soirees', 'commandes', 'clients']) {
    await p.click(`[data-vt-onglet="${o}"]`);
    await p.waitForTimeout(100);
    assert.ok(await p.$$eval('[data-vt-onglet]', l => l.every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 44; })), 'onglets visibles');
    await controles(p, o);
  }
  await p.click('[data-vt-onglet="soirees"]');
  await p.evaluate(() => scrollTo(0, 600));
  assert.equal(await p.$eval('.vz-onglets', x => Math.round(x.getBoundingClientRect().top)), 0, 'onglets toujours à portée');
});

test('entonnoir : chaque étage dit son chiffre, sa part et ses pertes ; toucher une étape la met en avant', async () => {
  const p = await ouvrir();
  await p.waitForSelector('[data-vz-tunnel]');
  assert.equal(await p.getAttribute('[data-vz-parts]', 'data-vz-parts'), '100,20,8,2', 'le dessin suit les vrais nombres');
  assert.ok(await p.$eval('[data-vz-parts] canvas', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 40) if (d[i]) n++; return n / (d.length / 40) > .2; }), 'entonnoir dessiné');
  assert.deepEqual(await p.$$eval('[data-vz-etape] .vz-num', l => l.map(x => x.textContent.replace(/\s/g, ''))), ['1000', '200', '80', '20']);
  assert.match(await p.textContent('[data-vz-fuite]'), /800 partent/);
  assert.match(await p.textContent('.vz-tu-dire'), /2 % des visites.*Plus grosse perte : 800/);
  await p.click('[data-vz-viser="ajout"]');
  assert.equal(await p.getAttribute('[data-vz-viser="ajout"]', 'aria-pressed'), 'true');
  assert.match(await p.textContent('.vz-tu-dire'), /120 sans ouvrir le paiement/);
  await p.click('[data-vz-viser="ajout"]');
  await p.click('[data-vz-aller="visiteurs"]');
  await p.click('[data-vv-page="/portimao"] button');
  assert.equal(await p.locator('.vz-pan [data-vz-etape]').count(), 3, 'une page a son propre entonnoir');
  assert.deepEqual(p.errs, []);
});
