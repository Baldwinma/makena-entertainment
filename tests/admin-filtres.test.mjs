// Filtres et recherches : même petite taille sur tous les écrans de l'admin (texte 13 px sur téléphone, 14 px sur ordinateur, cadre de 36 px),
// zone à toucher de 44 px. iPhone : texte gardé à 16 px, sinon Safari agrandit la page.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });
const json = corps => r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corps) });
const F = '**/.netlify/functions/';
const TABLEAU = { destinations: [{ id: 'dc', nom: 'DC' }], evenements: [{ id: 'dc_boat', nom: 'Boat', destination: 'dc', type: 'soiree' }], commandes: [], codes: [], voyages: [], reservations: [], taux: { usd: 1, eur: 0.8 }, invitations: [] };
const reservation = (id, sejour) => ({ id, booking_ref: id, trip_id: sejour, payment_status: 'paid', guest_count: 1, price_per_person: 30000, guests: [], primary_email: 'a@x.io', created_at: '2026-12-01T10:00:00Z' });
const routes = {
  [F + 'admin-event-content']: json({ events: [{ id: 'dc_boat', name: 'Boat', date: 'June 5, 2027' }] }),
  [F + 'admin-sales-summary']: json({ totaux: { revenu: 0, commandes: 0, billets: 0, panier: 0, acheteurs: 0, devise: 'usd' }, tendance: { revenu30: 0, revenuPrec: 0 }, parJour: [], parSoiree: [], recentes: [], tableau: TABLEAU }),
  [F + 'admin-event-orders*']: json({ eventName: 'Boat', fullRefundOrders: [{ id: 'o1', customer_name: 'Ama', customer_email: 'a@x.io', amount_total: 100, quantity: 1, refundType: 'full', refundAmount: 100, amountRefunded: 0 }], partialRefundOrders: [] }),
  [F + 'admin-event-blast*']: json({ buyers: [] }),
  [F + 'admin-trip-bookings*']: json({ bookings: [reservation('B1', 'AS2027'), reservation('B2', 'CV2027')] }),
  [F + 'admin-send-reminder*']: json({ bookings: [] }),
  [F + 'admin-trip-blast*']: json({ contacts: [] }),
  [F + 'admin-afriskii-orders*']: json({ orders: [] }),
  [F + 'admin-ticket-config']: json({ tickets: ['Boat', 'Brunch'].map((name, i) => ({ id: 'pt27_' + i, name, date: 'June 5, 2099', currency: 'eur', enVente: true, tiers: [{ id: 'tier_1', name: 'Early Bird', price: 2000, capacity: 40, remaining: 10, active: true }] })) }),
  [F + 'admin-settings']: json({ settings: [] }),
  [F + 'admin-images*']: json({ espace: true, images: [] }),
  [F + 'admin-ambassadors*']: json({ ambassadors: [] }),
  [F + 'admin-avis*']: json({ avis: [] }),
  [F + 'admin-events']: json({ events: [{ id: 'dc_boat', name: 'Boat', date: 'June 5, 2027', totalTickets: 2, checkedInTickets: 0 }], attendees: [], recentScans: [] }),
};
/* écran, filtre attendu, geste pour le faire apparaître */
const ECRANS = [
  ['ventes', '#vt-destination', p => p.click('[data-vz-filtrer]')],
  ['ventes', '#vc-statut', async p => { await p.click('[data-vz-fermer]'); await p.click('[data-vt-onglet="commandes"]'); await p.click('[data-vc-filtres] summary'); }],
  ['ventes', '#ve-soiree', p => p.click('[data-vt-onglet="soirees"]')],
  ['ventes', '#vo-cherche', p => p.click('[data-ve-voyages] > summary')],
  ['', '#mka-cherche', async p => { await p.waitForSelector('[data-pg-liste],[data-pg-fiche]'); if (await p.$('[data-pg-liste]')) await p.click('[data-pg-liste]'); }], ['billets', '#bi-cherche', p => p.click('[data-bi-filtrer]')], ['images', '#mka-imgs-cherche', p => p.click('[data-images-filtrer]')], ['reglages/textes', '#rg-chercher'],
  ['scan', '#sc-soiree'],
];
/* tout ce qui filtre : les listes trouvées par leur rôle, sans reprendre la règle de la feuille */
const FILTRES = 'input[type=search], [role=group][aria-label*="iltre"] :is(select, button), .mka-filtres select, #ve-soiree, #sc-soiree';

for (const [largeur, taille] of [[390, 13], [1280, 14]]) test(`filtres petits sur tous les écrans, ${largeur} px`, async () => {
  const p = await ouvrirAdmin(b, srv, { largeur, routes });
  for (const [ecran, attendu, geste] of ECRANS) {
    const nom = `${ecran || 'pages'} ${attendu}`;
    await p.evaluate(h => { location.hash = '#/' + h; }, ecran);
    await geste?.(p);
    await p.locator(attendu).first().waitFor({ timeout: 8000 }).catch(() => assert.fail('filtre absent : ' + nom));
    const mesurer = () => p.$$eval(FILTRES, l => l.filter(x => x.getClientRects().length).map(x => ({ q: x.id || x.textContent.trim(), t: parseFloat(getComputedStyle(x).fontSize), h: Math.round(x.getBoundingClientRect().height), cadre: x.clientHeight, champ: x.matches('input,select') })));
    const vus = await mesurer();
    assert.ok(vus.length, nom);
    assert.deepEqual(vus.filter(x => x.t !== taille || x.h < 44 || x.cadre > 36), [], nom);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement : ' + nom);
    if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/f-${largeur}-${nom.replace(/[^a-z]+/gi, '_')}.png` });
    /* règle de l'iPhone lue dans la feuille, puis jouée sans sa condition */
    const fin = await p.evaluateHandle(() => {
      const trouver = l => [...l].flatMap(r => (r instanceof CSSSupportsRule && r.conditionText.includes('-webkit-touch-callout') ? [r] : r.cssRules ? trouver(r.cssRules) : []));
      const st = document.createElement('style');
      st.textContent = trouver([...document.styleSheets].flatMap(f => [...f.cssRules])).flatMap(r => [...r.cssRules].map(x => x.cssText)).join('\n');
      document.head.append(st); return st;
    });
    assert.deepEqual((await mesurer()).filter(x => x.champ && x.t !== 16), [], 'iPhone, 16 px : ' + nom);
    await fin.evaluate(st => st.remove());
  }
  assert.deepEqual(p.errs, []);
});
