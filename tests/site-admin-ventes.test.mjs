// Écran « Ventes » : commandes d'une soirée, remboursement confirmé (montant et nom), e-mail aux acheteurs confirmé.
// Fonctions existantes simulées : on vérifie les requêtes envoyées (contrat inchangé).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });

const COMMANDES = { eventName: 'DC - Boat Party', fullRefundOrders: [
  { id: 'o1', stripe_payment_intent_id: 'pi_1', customer_name: '<i>Ama</i>', customer_email: 'ama@x.com', amount_total: 8000, quantity: 2, ticket_tier_summary: 'GA', purchased_at: '2026-08-01T10:00:00Z', refundType: 'full', refundAmount: 8000, amountRefunded: 0 },
  { id: 'o2', stripe_payment_intent_id: 'pi_2', customer_name: 'Kojo', customer_email: 'k@x.com', amount_total: 4000, quantity: 1, purchased_at: '2026-08-02T10:00:00Z', refundType: 'full', refundAmount: 4000, amountRefunded: 4000 }],
  partialRefundOrders: [
    { id: 'o3', stripe_payment_intent_id: 'pi_3', customer_name: 'Efua', customer_email: 'e@x.com', amount_total: 6000, quantity: 1, purchased_at: '2026-08-03T10:00:00Z', refundType: 'partial', refundAmount: 7500, amountRefunded: 0, packageName: 'Full Fest Pass' }] };

const RESUME = (() => {
  const jours = Array.from({ length: 30 }, (_, i) => { const d = new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10); return { jour: d, revenu: i === 29 ? 12000 : i === 20 ? 30000 : 0, billets: 0 }; });
  return { totaux: { revenu: 1234500, commandes: 210, billets: 388, panier: 5879, acheteurs: 190, devise: 'usd' }, tendance: { revenu30: 42000, revenuPrec: 30000 }, parJour: jours,
    parSoiree: [{ nom: 'DC - Boat Party', id: 'dc_all_white_boat_party', revenu: 800000, commandes: 120, billets: 220 }, { nom: 'Ancien billet', id: null, revenu: 434500, commandes: 90, billets: 168 }],
    recentes: [{ id: 'o9', nom: 'Ama', email: 'ama@x.com', soiree: 'DC - Boat Party', id_soiree: 'dc_all_white_boat_party', montant: 8000, billets: 2, date: new Date().toISOString() }] };
})();

test('vue d’ensemble d’abord : chiffres clés, 30 jours (aujourd’hui en orange), classement qui ouvre le détail', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [{ id: 'dc_all_white_boat_party', name: 'DC - Boat Party' }] })),
      '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
      '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, COMMANDES)),
      '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json(200, { buyers: [] })),
    } });
    await p.goto(srv.url + '/admin#/ventes');
    await p.waitForSelector('[data-ve-apercu] [data-tuile="encaisse"]');
    const ordre = await p.evaluate(() => { const a = document.querySelector('[data-ve-apercu]'), d = document.querySelector('#ve-detail'); return !!(a.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING); });
    assert.ok(ordre, 'la vue d’ensemble vient avant le détail');
    assert.match(await p.textContent('[data-tuile="encaisse"]'), /\$12,345\.00/);
    assert.match(await p.textContent('[data-tuile="encaisse"]'), /\+40 %/);
    assert.match(await p.textContent('[data-tuile="panier"]'), /\$58\.79/);
    assert.equal(await p.locator('[data-histo] .mka-histo-b').count(), 30);
    assert.equal(await p.locator('[data-histo] .mka-histo-b--auj .mka-histo-v').count(), 1, 'aujourd’hui marqué');
    assert.match(await p.getAttribute('[data-histo] svg', 'aria-label'), /\$420\.00/);
    assert.equal(await p.locator('[data-classement-voir]').count(), 1, 'un billet inconnu n’ouvre rien');
    const h = await p.$eval('[data-classement-voir]', x => x.getBoundingClientRect().height);
    assert.ok(h >= 44, 'cible 44 px');
    await p.click('[data-classement-voir="dc_all_white_boat_party"]');
    await p.waitForSelector('[data-commande="o1"]');
    assert.equal(await p.inputValue('#ve-soiree'), 'dc_all_white_boat_party');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
    const petits = await p.evaluate(() => [...document.querySelectorAll('main *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent.trim()));
    assert.deepEqual(petits, [], 'aucun texte sous 12 px');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('vue d’ensemble indisponible : le détail reste utilisable et « Recharger » la réaffiche', async () => {
  let panne = true;
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [{ id: 'e1', name: 'E1' }] })),
    '**/.netlify/functions/admin-sales-summary': r => r.fulfill(panne ? json(500, { error: 'x' }) : json(200, RESUME)),
  } });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('[data-ve-apercu] .mka-err');
  assert.ok(await p.$('#ve-soiree option[value="e1"]'));
  panne = false;
  await p.click('[data-ve-apercu] button');
  await p.waitForSelector('[data-tuile="encaisse"]');
  await p.context().close();
});

test('remboursement : montant prévu, confirmation qui nomme l’acheteur, requête inchangée ; e-mail confirmé', async () => {
  for (const largeur of [375, 1280]) {
    const envois = { remb: [], blast: [] };
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [{ id: 'dc_all_white_boat_party', name: 'DC - Boat Party', date: 'September 5, 2026' }] })),
      '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
      '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, COMMANDES)),
      '**/.netlify/functions/admin-event-blast*': r => {
        if (r.request().method() === 'GET') return r.fulfill(json(200, { buyers: [{ name: 'Ama', email: 'ama@x.com' }, { name: 'Kojo', email: 'k@x.com' }] }));
        envois.blast.push({ url: r.request().url(), corps: JSON.parse(r.request().postData()) });
        if (envois.blast.at(-1).corps.test) return r.fulfill(json(200, { sent: 1, failed: [], total: 1, test: true }));
        return r.fulfill(json(200, { sent: 2, failed: [], total: 2 }));
      },
      '**/.netlify/functions/admin-issue-refund': r => { envois.remb.push(JSON.parse(r.request().postData())); r.fulfill(json(200, { ok: true, refundId: 're_1', status: 'succeeded', amount: JSON.parse(r.request().postData()).amount })); },
    } });
    await p.goto(srv.url + '/admin#/ventes');
    await p.waitForSelector('#ve-soiree option[value="dc_all_white_boat_party"]', { state: 'attached' });
    await p.selectOption('#ve-soiree', 'dc_all_white_boat_party');
    await p.waitForSelector('[data-commande="o1"]');
    assert.match(await p.textContent('[data-commande="o1"]'), /<i>Ama<\/i>/);
    assert.doesNotMatch(await p.textContent('main'), /\bnull\b|undefined/, 'aucun « null » affiché');
    assert.match(await p.textContent('main'), /\{name\}/, 'l’aide garde {name}');
    assert.match(await p.textContent('[data-commande="o2"]'), /Remboursé|Refunded/);
    assert.equal(await p.inputValue('[data-commande="o1"] input'), '80.00');
    assert.equal(await p.inputValue('[data-commande="o3"] input'), '60.00', 'part fixée (75) plafonnée au montant payé (60)');
    assert.ok(await p.$eval('[data-commande="o1"] .mka-cmd-remb', x => x.hidden), 'remboursement replié par défaut');
    await p.click('[data-ve-ouvrir="o1"]');
    assert.equal(await p.getAttribute('[data-ve-ouvrir="o1"]', 'aria-expanded'), 'true');
    await p.fill('[data-commande="o1"] input', '200');
    await p.click('[data-ve-rembourser="o1"]');
    assert.match(await p.textContent('[data-commande="o1"] .mka-err'), /80/);
    await p.fill('[data-commande="o1"] input', '30');
    let message = '';
    p.once('dialog', d => { message = d.message(); d.accept(); });
    await p.click('[data-ve-rembourser="o1"]');
    await p.waitForFunction(() => /\$30\.00/.test(document.querySelector('[data-commande="o1"]').textContent));
    assert.match(message, /\$30\.00/); assert.match(message, /Ama/);
    /* deja : remboursé affiché ; operation : identifiant du clic (un double envoi ne rembourse qu'une fois) */
    const { operation, ...corps } = envois.remb[0];
    assert.equal(envois.remb.length, 1);
    assert.match(operation, /^[0-9a-f-]{36}$/);
    assert.deepEqual(corps, { paymentIntentId: 'pi_1', amount: 3000, deja: 0 });
    // Montant prévu remboursé en entier : la soirée est indiquée (ses billets seront annulés) et la confirmation le dit.
    await p.click('[data-ve-ouvrir="o3"]');
    p.once('dialog', d => { message = d.message(); d.accept(); });
    await p.click('[data-ve-rembourser="o3"]');
    await p.waitForFunction(() => /Remboursé|Refunded/.test(document.querySelector('[data-commande="o3"]').textContent));
    assert.match(message, /billets|tickets/i);
    const { operation: autre, ...corps2 } = envois.remb[1];
    assert.notEqual(autre, operation, 'un autre remboursement est une autre opération');
    assert.deepEqual(corps2, { paymentIntentId: 'pi_3', amount: 6000, deja: 0, ticketId: 'dc_all_white_boat_party' });
    assert.match(await p.textContent('[data-ve-dest]'), /2/);
    await p.click('[data-ve-envoyer]');
    assert.match(await p.textContent('#ve-email-err'), /objet|subject/i);
    await p.fill('#ve-objet', 'Change of venue');
    await p.fill('#ve-message', 'Hi {name},\nNew venue.');
    await p.click('[data-ve-envoyer]');
    assert.match(await p.textContent('#ve-email-err'), /essai|test/i, 'rien ne part sans essai'); assert.equal(envois.blast.length, 0);
    await p.fill('#ve-essai', 'moi@makenaevents.com'); await p.click('[data-ve-essai]'); await p.waitForSelector('[data-ve-resultat] .mka-note');
    await p.fill('#ve-message', 'Hi {name},\nNew venue!'); await p.click('[data-ve-envoyer]');
    assert.match(await p.textContent('#ve-email-err'), /essai|test/i, 'message changé : nouvel essai'); assert.equal(envois.blast.length, 1);
    await p.fill('#ve-message', 'Hi {name},\nNew venue.');
    p.once('dialog', d => { assert.match(d.message(), /2/); d.accept(); });
    await Promise.all([p.waitForResponse(r => /admin-event-blast/.test(r.url())), p.click('[data-ve-envoyer]')]);
    assert.equal(envois.blast.shift().corps.test, 'moi@makenaevents.com');
    const { envoi, ...reste } = envois.blast[0].corps;
    assert.deepEqual(reste, { eventId: 'dc_all_white_boat_party', subject: 'Change of venue', body: 'Hi {name},\nNew venue.' });
    assert.match(envoi, /^[\w-]{8,64}$/, 'un identifiant par clic : renvoyer le même jour repart');
    assert.match(envois.blast[0].url, /eventId=dc_all_white_boat_party/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('e-mail aux acheteurs : recliquer après une coupure garde le même identifiant (personne ne le reçoit deux fois) ; une fois tout parti, un nouvel envoi en a un autre', async () => {
  const envois = [];
  const suite = ['coupe', { sent: 1, failed: [{ email: 'x@x.com', error: 'x' }], total: 2 }, { sent: 2, failed: [], total: 2 }, { sent: 2, failed: [], total: 2 }];
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [{ id: 'dc_all_white_boat_party', name: 'DC - Boat Party', date: 'September 5, 2026' }] })),
    '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
    '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, { fullRefundOrders: [], partialRefundOrders: [] })),
    '**/.netlify/functions/admin-event-blast*': r => {
    if (r.request().method() === 'GET') return r.fulfill(json(200, { buyers: [{ name: 'Ama', email: 'ama@x.com' }, { name: 'Kofi', email: 'kofi@x.com' }] }));
    const c = JSON.parse(r.request().postData());
    if (c.test) return r.fulfill(json(200, { sent: 1, failed: [], total: 1, test: true }));
    envois.push(c.envoi); const rep = suite[envois.length - 1];
    return rep === 'coupe' ? r.abort() : r.fulfill(json(200, rep));
  } } });
  p.on('dialog', d => d.accept());
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('#ve-soiree option[value="dc_all_white_boat_party"]', { state: 'attached' });
  await p.selectOption('#ve-soiree', 'dc_all_white_boat_party'); await p.waitForSelector('[data-ve-envoyer]');
  await p.fill('#ve-objet', 'Change'); await p.fill('#ve-message', 'Hi {name}'); await p.fill('#ve-essai', 'moi@makenaevents.com');
  await p.click('[data-ve-essai]'); await p.waitForSelector('[data-ve-resultat] .mka-note');
  for (let n = 1; n <= 4; n++) {
    await p.click('[data-ve-envoyer]');
    await p.waitForFunction(() => !document.querySelector('[data-ve-envoyer]').disabled);
    assert.equal(envois.length, n);
  }
  assert.equal(envois[0], envois[1], 'coupure'); assert.equal(envois[1], envois[2], 'une partie en échec'); assert.notEqual(envois[2], envois[3], 'tout parti : envoi neuf');
  await p.context().close();
});

test('refus de confirmation : aucun remboursement envoyé', async () => {
  const remb = [];
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [{ id: 'e1', name: 'E1' }] })),
    '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
    '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, COMMANDES)),
    '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json(200, { buyers: [] })),
    '**/.netlify/functions/admin-issue-refund': r => { remb.push(1); r.fulfill(json(200, {})); },
  } });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('#ve-soiree option[value="e1"]', { state: 'attached' });
  await p.selectOption('#ve-soiree', 'e1');
  await p.waitForSelector('[data-ve-ouvrir="o1"]');
  await p.click('[data-ve-ouvrir="o1"]');
  p.once('dialog', d => d.dismiss());
  await p.click('[data-ve-rembourser="o1"]');
  await p.waitForTimeout(200);
  assert.equal(remb.length, 0);
  assert.ok(await p.$eval('[data-ve-envoyer]', x => x.disabled), 'pas d’acheteur : envoi impossible');
  await p.context().close();
});

test('e-mail aux acheteurs : « Envoyer un essai » écrit seulement à l’adresse donnée, sans confirmation', async () => {
  const blast = [];
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [{ id: 'dc_all_white_boat_party', name: 'DC - Boat Party', date: 'September 5, 2026' }] })),
    '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
    '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, { fullRefundOrders: [], partialRefundOrders: [] })),
    '**/.netlify/functions/admin-event-blast*': r => {
      if (r.request().method() === 'GET') return r.fulfill(json(200, { buyers: [{ name: 'Ama', email: 'ama@x.com' }] }));
      blast.push(JSON.parse(r.request().postData()));
      return r.fulfill(json(200, { sent: 1, failed: [], total: 1, test: true }));
    },
  } });
  let dialogues = 0; p.on('dialog', d => { dialogues++; d.accept(); });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('#ve-soiree option[value="dc_all_white_boat_party"]', { state: 'attached' });
  await p.selectOption('#ve-soiree', 'dc_all_white_boat_party');
  await p.waitForSelector('#ve-essai');
  await p.fill('#ve-objet', 'Change of venue');
  await p.fill('#ve-message', 'Hi {name}');
  await p.click('[data-ve-essai]');
  assert.match(await p.textContent('#ve-email-err'), /adresse|address/i, 'adresse d’essai demandée');
  await p.fill('#ve-essai', 'moi@makenaevents.com');
  await p.click('[data-ve-essai]');
  await p.waitForSelector('[data-ve-resultat] .mka-note');
  assert.deepEqual(blast, [{ eventId: 'dc_all_white_boat_party', subject: 'Change of venue', body: 'Hi {name}', test: 'moi@makenaevents.com' }]);
  assert.equal(dialogues, 0);
  assert.match(await p.textContent('[data-ve-resultat]'), /moi@makenaevents\.com/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
