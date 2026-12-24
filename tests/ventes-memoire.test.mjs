// Écran Ventes : revenir dessus l'affiche tout de suite (mémoire de l'onglet), Voyages et Listes ne sont lus qu'à leur ouverture.
// Remboursement : le montant déjà rendu affiché part avec la demande ; refus 409 = montant à jour, rien de plus.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });
const json = (r, c, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(c) });
const resume = revenu => ({ totaux: { revenu, commandes: 1, billets: 1, panier: revenu, acheteurs: 1, devise: 'usd' }, tendance: { revenu30: revenu, revenuPrec: 0 }, parJour: [], parSoiree: [], recentes: [],
  tableau: { destinations: [], evenements: [], commandes: [], codes: [], reservations: [], taux: { usd: 1, eur: 0.92 }, invitations: [] } });
const commande = { id: 'o1', stripe_payment_intent_id: 'pi_1', customer_name: 'Ama', customer_email: 'a@x.com', amount_total: 8000, quantity: 1, refundType: 'full', refundAmount: 8000, amountRefunded: 1000, purchased_at: '2026-12-01T10:00:00Z', remboursements: [{ par: 'lea', montant: 1000, le: '2026-12-20T10:00:00Z' }] };

async function ouvrir(etat, autres = {}) {
  const lus = [];
  const p = await ouvrirAdmin(b, srv, { largeur: 390, routes: {
    '**/.netlify/functions/admin-send-reminder*': r => json(r, { bookings: [] }),
    '**/.netlify/functions/admin-trip-blast*': r => json(r, { contacts: [] }),
    '**/.netlify/functions/admin-afriskii-orders*': r => json(r, { orders: [] }),
    '**/.netlify/functions/admin-listes*': r => json(r, { listes: [], inscrits: [] }),
    '**/.netlify/functions/admin-groupes*': r => json(r, { groupes: [] }),
    '**/.netlify/functions/admin-event-content': r => json(r, { events: [{ id: 'x', name: 'Boat', date: 'June 5, 2027' }] }),
    '**/.netlify/functions/admin-sales-summary': async r => { lus.push('resume'); await etat.attendre?.(); return etat.panne ? json(r, {}, 500) : json(r, etat.resume); },
    '**/.netlify/functions/admin-event-orders*': r => json(r, { eventName: 'Boat', fullRefundOrders: [commande], partialRefundOrders: [] }),
    '**/.netlify/functions/admin-event-blast*': r => json(r, { buyers: [] }),
    '**/.netlify/functions/admin-trip-bookings*': r => { lus.push('voyages'); return json(r, { bookings: [] }); },
    ...autres,
  } });
  await p.evaluate(() => { location.hash = '#/ventes'; });
  await p.waitForSelector('[data-vt]');
  return { p, lus };
}
const quitterEtRevenir = async p => {
  await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('[data-ad-creer]');
  await p.evaluate(() => { location.hash = '#/ventes'; });
};

test('onglet Voyages : lu à son ouverture, une seule fois', async () => {
  const { p, lus } = await ouvrir({ resume: resume(8000) });
  await p.waitForTimeout(300);
  assert.equal(lus.filter(x => x === 'voyages').length, 0, 'pas lu avant l’ouverture');
  await p.click('[data-vt-onglet="soirees"]'); await p.click('#ve-voyages > summary');
  await p.waitForFunction(() => document.querySelector('#ve-voyages .vz-pli-corps')?.childElementCount > 0);
  await p.waitForTimeout(200);
  const n = lus.filter(x => x === 'voyages').length;
  assert.ok(n >= 1);
  await p.click('[data-vt-onglet="resume"]'); await p.click('[data-vt-onglet="soirees"]');
  await p.waitForTimeout(200);
  assert.equal(lus.filter(x => x === 'voyages').length, n);
  assert.deepEqual(p.errs, []);
});

test('retour sur Ventes : affiché sans attendre le serveur, puis mis à jour ; rien gardé sur l’appareil', async () => {
  const etat = { resume: resume(8000) };
  const { p, lus } = await ouvrir(etat);
  let lacher; const porte = new Promise(r => { lacher = r; });
  etat.attendre = () => porte; etat.resume = resume(99900);
  await quitterEtRevenir(p);
  await p.waitForSelector('[data-vt]', { timeout: 3000 });
  const ancien = await p.evaluateHandle(() => document.querySelector('[data-vt]'));
  lacher();
  await p.waitForFunction(x => !x.isConnected && document.querySelector('[data-vt]'), ancien);
  assert.equal(lus.filter(x => x === 'resume').length, 2, 'une seule lecture par visite');
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })), /99900|Ama/);
  assert.deepEqual(p.errs, []);
});

test('mise à jour en échec : les anciens chiffres sont annoncés comme anciens', async () => {
  const etat = { resume: resume(8000) };
  const { p } = await ouvrir(etat);
  etat.panne = true;
  await quitterEtRevenir(p);
  await p.waitForSelector('.mka-etat--erreur button');
  assert.match(await p.textContent('.mka-etat'), /dernière visite/);
});

test('remboursement : déjà rendu envoyé, trace visible ; refus 409 = montant corrigé et expliqué', async () => {
  const envois = [];
  const { p } = await ouvrir({ resume: resume(8000) }, { '**/.netlify/functions/admin-issue-refund': r => { envois.push(JSON.parse(r.request().postData())); return json(r, { error: 'x', dejaRembourse: 8000 }, 409); } });
  p.on('dialog', d => d.accept());
  await p.click('[data-vt-onglet="soirees"]');
  await p.selectOption('#ve-soiree', 'x');
  await p.click('[data-vz-pli="commandes"] > summary');
  await p.waitForSelector('[data-ve-trace]');
  assert.match(await p.textContent('[data-ve-trace]'), /\$10\.00 par lea/);
  await p.click('[data-ve-ouvrir="o1"]'); await p.click('[data-ve-rembourser="o1"]');
  await p.waitForSelector('.mka-etat--erreur');
  assert.equal(envois.length, 1);
  assert.equal(envois[0].deja, 1000);
  assert.match(envois[0].operation, /^[0-9a-f-]{36}$/);
  assert.match(await p.textContent('.mka-etat'), /déjà été remboursée de \$80\.00/);
  assert.equal(await p.locator('[data-ve-ouvrir="o1"]').count(), 0, 'plus de bouton : tout est remboursé');
});

test('remboursement réussi : la trace s’affiche tout de suite, sans rouvrir la soirée', async () => {
  const { p } = await ouvrir({ resume: resume(8000) }, { '**/.netlify/functions/admin-issue-refund': r => json(r, { ok: true, amount: 7000, trace: { par: 'noe', montant: 7000, le: '2026-12-23T10:00:00Z' } }) });
  p.on('dialog', d => d.accept());
  await p.click('[data-vt-onglet="soirees"]');
  await p.selectOption('#ve-soiree', 'x');
  await p.click('[data-vz-pli="commandes"] > summary');
  await p.click('[data-ve-ouvrir="o1"]'); await p.click('[data-ve-rembourser="o1"]');
  await p.waitForFunction(() => document.querySelectorAll('[data-ve-trace]').length === 2);
  assert.match(await p.locator('[data-ve-trace]').last().textContent(), /\$70\.00 par noe/);
  assert.deepEqual(p.errs, []);
});
