// Confirmation (maquette 3) : merci, billets compacts, propositions de la même destination avec message FOMO selon l'état,
// partage et groupe ; blocs activables dans l'admin ; données serveur (destination des soirées, billet acheté).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';
import { rendre, schema } from '../netlify/functions/lib/site/modeles/commande.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';

const QR = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const COMMANDE = {
  order: { id: 'cs_1', customerName: 'Keisha Brown', customerEmail: 'k@mail.com', amountPaid: '€31.65', quantity: 2, emailDelivery: { sent: true },
    itemsPurchased: [{ ticketId: 'pw-welcome', name: 'Welcome Party', date: '2027-06-05', quantity: 2 }], itemsPurchasedSummary: 'Welcome Party × 2' },
  tickets: [
    { eventName: 'Welcome Party', eventDate: 'Sat 5 Jun', holderName: 'Keisha B', qrCode: QR, code: 'MK-1', status: 'Valid' },
    { eventName: 'Welcome Party', eventDate: 'Sat 5 Jun', holderName: 'Ama K', qrCode: QR, code: 'MK-2', status: 'Valid' },
  ],
};
const so = (id, nom, date, groupe, ville) => ({ id, nom, date, quand: date, href: groupe + '#programme', image: '', groupe, ville, prix: 1500, devise: 'eur' });
const OFFRES = { soirees: [so('pw-welcome', 'Welcome Party', '2027-06-05', '/portimao', 'Portimão'), so('pw-sunday', 'Sunday Funday', '2027-06-06', '/portimao', 'Portimão'),
  so('pw-white', 'All White Night', '2027-06-09', '/portimao', 'Portimão'), so('pa-1', 'Paris Opening', '2027-07-01', '/paris', 'Paris')], passes: [] };

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

async function ouvrir({ offres = OFFRES, dispo = { events: [] }, commande = COMMANDE, largeur = 375 } = {}) {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 812 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route('**/.netlify/functions/get-checkout-session*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(commande) }));
  await p.route('**/.netlify/functions/offres*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(offres) }));
  await p.route('**/.netlify/functions/ticket-availability*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(dispo) }));
  await p.goto(srv.url + '/checkout-success?session_id=cs_1');
  await p.waitForSelector('[data-cmd-ticket]');
  return p;
}

test('merci personnalisé, un seul message (billets prêts + e-mail), billet compact puis QR à la demande', async () => {
  const p = await ouvrir();
  assert.equal((await p.textContent('h1')).trim(), 'Thank you, Keisha!');
  const sous = await p.textContent('[data-cmd-sous]');
  assert.match(sous, /Your 2 tickets are ready/);
  assert.match(sous, /k@mail\.com/);
  const t = await p.textContent('[data-cmd-ticket]');
  assert.match(t, /Welcome Party/); assert.match(t, /Keisha B/); assert.match(t, /Ama K/);
  assert.equal(await p.isVisible('[data-cmd-billets]'), false, 'QR complets repliés');
  const bt = p.locator('[data-cmd-qr]');
  assert.equal(await bt.getAttribute('aria-expanded'), 'false');
  await bt.click();
  assert.equal(await bt.getAttribute('aria-expanded'), 'true');
  await p.waitForSelector('[data-cmd-billets]', { timeout: 3000 }); /* s'ouvre en glissant : hauteur nulle à la première image */
  assert.match(await p.textContent('[data-cmd-billets]'), /MK-2/);
  assert.deepEqual(p.errs, []);
});

test('propositions : même destination, jamais la soirée achetée, titre Complete your {ville} week, Add met au panier', async () => {
  const p = await ouvrir();
  await p.waitForSelector('[data-cmd-rail] li');
  const noms = await p.$$eval('[data-cmd-rail] li', l => l.map(x => x.textContent));
  assert.equal(noms.length, 2);
  assert.ok(noms.every(n => !/Welcome Party|Paris/.test(n)), noms.join('|'));
  assert.match(await p.textContent('[data-cmd-offre-titre]'), /Complete your Portimão week/);
  assert.match(noms[0], /€15/);
  await p.click('[data-cmd-rail] li:first-child [data-cmd-add]');
  await p.waitForFunction(() => /pw-sunday/.test(localStorage.getItem('makena_cart') || ''));
  assert.deepEqual(p.errs, []);
});

test('FOMO selon l’état : release presque partie > soirée la plus vendue', async () => {
  const tier = (id, amount, extra = {}) => ({ id, name: id, amount, currency: 'eur', ...extra });
  let p = await ouvrir({ dispo: { events: [{ ticketId: 'pw-sunday', rang: 1, tiers: [tier('r1', 1500), tier('r2', 2000)], activeTier: tier('r1', 1500, { reste: 10 }) }] } });
  await p.waitForSelector('[data-cmd-rail] li');
  await p.waitForFunction(() => /almost gone/i.test(document.querySelector('[data-cmd-offre-titre]').textContent));
  assert.match(await p.textContent('[data-cmd-offre-fomo]'), /€20/);
  p = await ouvrir({ dispo: { events: [{ ticketId: 'pw-white', rang: 1, tiers: [], activeTier: tier('r1', 1500, { reste: 80 }) }] } });
  await p.waitForFunction(() => /All White Night is selling fast/.test(document.querySelector('[data-cmd-offre-titre]').textContent));
});

test('plus rien dans la destination : la destination suivante est proposée (automatique)', async () => {
  const p = await ouvrir({ offres: { soirees: [OFFRES.soirees[0], OFFRES.soirees[3]], passes: [] } });
  await p.waitForSelector('[data-cmd-rail] li');
  assert.match(await p.textContent('[data-cmd-offre-titre]'), /Your next stop: Paris/);
  assert.match(await p.textContent('[data-cmd-rail]'), /Paris Opening/);
});

test('rien à proposer : pas de bloc vide ; ligne groupe présente (le partage est dans le talon du billet)', async () => {
  const p = await ouvrir({ offres: { soirees: [OFFRES.soirees[0]], passes: [] } });
  await p.waitForSelector('[data-cmd-amis] li');
  await p.waitForTimeout(400);
  assert.equal(await p.isVisible('[data-cmd-offres]'), false);
  assert.doesNotMatch(await p.textContent('[data-cmd-amis]'), /Share the event/);
  assert.ok(await p.$('[data-cmd-amis] a[href="/portimao#programme"]'), 'lien groupe vers la destination');
});

test('admin : propositions et partage désactivables ; champs dans le schéma', () => {
  const cles = schema.map(c => c.cle);
  for (const k of ['propositions', 'partage']) assert.ok(cles.includes(k), k);
  const base = { type: 'merci', titre: 'Your tickets' };
  const ctx = { marque: { nom: 'Makena' } };
  assert.match(rendre(base, ctx).corps, /data-cmd-offres/);
  const h = rendre({ ...base, propositions: false, partage: false }, ctx).corps;
  assert.doesNotMatch(h, /data-cmd-offres/); assert.doesNotMatch(h, /data-cmd-amis/);
});

test('375 px : aucun débordement, cibles ≥ 44 px', async () => {
  const p = await ouvrir();
  await p.waitForSelector('[data-cmd-rail] li');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  const petits = await p.$$eval('[data-cmd-qr],[data-cmd-add],[data-cmd-amis] a,[data-cmd-amis] button', l => l.filter(x => x.getBoundingClientRect().height < 44).map(x => x.outerHTML.slice(0, 60)));
  assert.deepEqual(petits, []);
});

test('serveur : chaque soirée proposée porte le nom de sa destination', async () => {
  const { soirees } = await chargerOffres(async () => null, { maintenant: new Date('2026-12-16') });
  const pt = soirees.filter(s => s.groupe === '/portimao');
  if (pt.length) assert.ok(pt.every(s => s.ville === 'Portimão'), JSON.stringify(pt[0]));
});

test('VIP : une seule carte or, liste des soirées, aucune autre soirée proposée', async () => {
  const vip = { order: { ...COMMANDE.order, vip: true, quantity: 1 },
    tickets: [{ eventName: 'Pass VIP', eventDate: 'Sat 5 Jun – Wed 9 Jun', holderName: 'Keisha B', qrCode: QR, code: 'MKN-ABCDEFGHJK-V', status: 'Valid', genre: 'vip',
      soirees: [{ name: 'Welcome Party', date: '2027-06-05' }, { name: 'Sunday Funday', date: '2027-06-06' }, { name: 'All White Night', date: '2027-06-09' }] }] };
  const p = await ouvrir({ commande: vip });
  await p.locator('[data-cmd-qr]').click();
  assert.equal(await p.locator('.cmd-b--vip').count(), 1);
  const l = await p.textContent('.cmd-b--vip');
  assert.match(l, /3 parties/); assert.match(l, /All White Night/);
  await p.waitForTimeout(300);
  assert.equal(await p.isVisible('[data-cmd-offres]'), false, 'aucune autre soirée proposée');
  assert.equal(await p.locator('[data-cmd-offres] li').count(), 0);
  assert.deepEqual(p.errs, []);
});
