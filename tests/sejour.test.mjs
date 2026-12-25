// Page de réservation de séjour (/afriskii-snow-escape) : contenu modifiable dans l'admin, prix lus dans la config
// de paiement (lib/trips.js), parcours identique : même requête à trip-booking-checkout, même retour ?booking=success.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serveur, chromium, horsLigne, rendu, RACINE } from './aide.mjs';

const require = createRequire(import.meta.url);
const { TRIP_CONFIGS } = require('../netlify/functions/lib/trips.js');

test('prix du séjour : une seule source, lue par le paiement', () => {
  assert.equal(TRIP_CONFIGS.AS2027.depositPerPerson, 20000);
  assert.equal(TRIP_CONFIGS.AS2027.rooms.shared.pricePerPerson, 85000);
  assert.equal(TRIP_CONFIGS.AS2027.rooms.private.pricePerPerson, 120000);
  assert.equal(TRIP_CONFIGS.PC2026.rooms.single.pricePerPerson, 139900);
  const src = readFileSync(RACINE + 'netlify/functions/trip-booking-checkout.js', 'utf8');
  assert.match(src, /require\('\.\/lib\/trips'\)/);
  assert.doesNotMatch(src, /pricePerPerson: \d/);
});

test('page rendue depuis son contenu : prix et acompte (frais inclus) identiques au paiement', async () => {
  const h = await rendu('/afriskii-snow-escape');
  assert.equal((h.match(/<h1/g) || []).length, 1);
  assert.match(h, /\$850/);
  assert.match(h, /\$1,200/);
  assert.match(h, /\$200\.00 to reserve \+ \$6\.29 card fee/, 'acompte 200 $ et frais de carte 6,29 $ nommés');
  assert.doesNotMatch(h, /\$206\.29 to reserve/, 'les frais ne sont plus fondus dans l’acompte affiché');
  assert.match(h, /Arrive Thursday, leave Monday/, 'jours justes : 4 févr. 2027 = jeudi, 8 févr. = lundi');
  assert.match(h, /<link rel="canonical" href="https:\/\/makenaevents.com\/afriskii-snow-escape">/);
  assert.match(h, /data-sejour='\{/);
});

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });

async function ouvrir(chemin, largeur = 375) {
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 860 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  p.envoi = null;
  await p.route('**/.netlify/functions/trip-booking-checkout', r => { p.envoi = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: '{"error":"Sold out for this room."}' }); });
  await p.goto(srv.url + chemin);
  return p;
}

test('chambre partagée pour 2 : même requête de paiement qu’avant ; erreur serveur affichée ; nom en texte', async () => {
  const p = await ouvrir('/afriskii-snow-escape?room=shared');
  assert.equal(await p.isChecked('input[name="sj-chambre"][value="shared"]'), true);
  assert.equal(await p.isDisabled('[data-sj-reserver]'), true, 'nombre de personnes à choisir');
  await p.check('input[name="sj-nombre"][value="2"]');
  assert.match(await p.textContent('[data-sj-reserver]'), /\$412\.58/);
  await p.click('[data-sj-reserver]');
  await p.waitForSelector('dialog[data-sj-dialogue][open]');
  await p.click('[data-sj-aller="2"]');
  await p.fill('#sj-0-firstName', '<b>Ama</b>'); await p.fill('#sj-0-email', 'ama@x.y'); await p.fill('#sj-0-phone', '+1 555 0100');
  await p.selectOption('#sj-0-country', 'Ghana');
  await p.click('[data-sj-aller="3"]');
  assert.match(await p.textContent('#sj-err-2'), /\S/, 'invité 2 incomplet');
  await p.fill('#sj-1-firstName', 'Kofi');
  assert.equal((await p.textContent('#sj-err-2')).trim(), '', 'l’erreur s’efface dès qu’on corrige');
  await p.fill('#sj-1-email', 'kofi@x.y');
  await p.click('[data-sj-aller="3"]');
  assert.match(await p.textContent('[data-sj-recap]'), /<b>Ama<\/b>/);
  assert.equal(await p.textContent('[data-sj-prix-acompte]'), '$412.58');
  await p.click('[data-sj-payer]');
  assert.match(await p.textContent('#sj-err-3'), /terms/i, 'conditions à accepter');
  await p.check('#sj-conditions');
  await p.click('[data-sj-payer]');
  await p.waitForSelector('#sj-err-3:has-text("Sold out")');
  assert.deepEqual(p.envoi, { tripId: 'AS2027', roomType: 'shared', guestCount: 2, paymentType: 'deposit', needsRoommate: false, currency: 'USD', theme: 'light',
    guests: [{ firstName: '<b>Ama</b>', lastName: '', email: 'ama@x.y', phone: '+1 555 0100', country: 'Ghana' }, { firstName: 'Kofi', lastName: '', email: 'kofi@x.y', phone: '', country: '' }] });
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  assert.deepEqual(p.errs, []);
});

test('chambre privée : 1 personne, bouton prêt tout de suite ; retour de paiement réussi → référence affichée', async () => {
  const p = await ouvrir('/afriskii-snow-escape?room=private', 1280);
  assert.equal(await p.isDisabled('[data-sj-reserver]'), false);
  assert.match(await p.textContent('[data-sj-reserver]'), /\$206\.29/);
  assert.equal(await p.isVisible('[data-sj-nombre]'), false);
  const q = await ouvrir('/afriskii-snow-escape?booking=success&ref=AS2027-AB12');
  await q.waitForSelector('dialog[data-sj-dialogue][open]');
  assert.equal(await q.textContent('[data-sj-ref]'), 'AS2027-AB12');
  assert.deepEqual([...p.errs, ...q.errs], []);
});
