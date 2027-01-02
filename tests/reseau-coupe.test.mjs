// Réseau coupé sur un téléphone : Safari dit « Load failed », Chrome « Failed to fetch ». Ces mots techniques ne s'affichent jamais ;
// le client lit quoi faire. Un refus du serveur (400) garde son message précis.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne, ancienFormulaire } from './aide.mjs';

let srv, srvListe, nav;
before(async () => { srv = await serveur(); srvListe = await serveur(ancienFormulaire('jamaica')); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); srvListe.close(); });

const TECHNIQUE = /load failed|failed to fetch|networkerror/i;
/** page dont les fonctions nommées échouent comme dans Safari hors connexion ; reponses : fonctions simulées */
async function ouvrir(chemin, { coupees = [], reponses = {}, hote = srv } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 375, height: 860 } }); await horsLigne(ctx);
  await ctx.addInitScript(noms => {
    const vrai = window.fetch;
    window.fetch = (u, o) => (noms.some(n => String(u).includes(n)) ? Promise.reject(new TypeError('Load failed')) : vrai(u, o));
  }, coupees);
  const p = await ctx.newPage();
  for (const [nom, [status, corps]] of Object.entries(reponses)) await p.route(`**/.netlify/functions/${nom}*`, r => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corps) }));
  await p.goto(hote.url + chemin);
  return p;
}
const attendre = (p, sel) => p.waitForFunction(s => document.querySelector(s)?.textContent.trim().length > 3, sel).then(() => p.textContent(sel));

test('réservation d’un séjour : paiement impossible à joindre → phrase claire, saisie gardée', async () => {
  const p = await ouvrir('/afriskii-snow-escape?room=private', { coupees: ['trip-booking-checkout'] });
  await p.click('[data-sj-reserver]'); await p.click('[data-sj-aller="2"]');
  await p.fill('#sj-0-firstName', 'Ama'); await p.fill('#sj-0-email', 'ama@x.com'); await p.fill('#sj-0-phone', '555123456'); await p.selectOption('#sj-0-country', 'France');
  await p.click('[data-sj-aller="3"]'); await p.check('#sj-conditions'); await p.click('[data-sj-payer]');
  const dit = await attendre(p, '#sj-err-3');
  assert.doesNotMatch(dit, TECHNIQUE); assert.match(dit, /connection/i);
  assert.equal(await p.inputValue('#sj-0-firstName'), 'Ama');
  await p.context().close();
});

test('formulaire de contact : phrase claire', async () => {
  const p = await ouvrir('/contact', { coupees: ['contact-message'] });
  await p.fill('[name="name"]', 'Ama'); await p.press('[name="name"]', 'Enter');
  await p.evaluate(() => { const f = document.querySelector('[data-formulaire]'); f.elements.email.value = 'ama@x.com'; f.elements.message.value = 'Hello, a question about tickets.'; f.requestSubmit(); });
  const dit = await attendre(p, '[data-formulaire-err]');
  assert.doesNotMatch(dit, TECHNIQUE); assert.match(dit, /connection/i);
  await p.context().close();
});

test('confirmation d’achat : le client sait que ses billets arrivent et quoi faire', async () => {
  const p = await ouvrir('/checkout-success?session_id=cs_test_1', { coupees: ['get-checkout-session'] });
  const dit = await p.waitForFunction(() => { const m = document.body.innerText.match(/[^\n]*by email shortly[^\n]*/); return m && m[0]; }).then(h => h.jsonValue());
  assert.doesNotMatch(dit, TECHNIQUE); assert.match(dit, /reload/i);
  await p.context().close();
});

test('mes billets par e-mail : phrase claire', async () => {
  const p = await ouvrir('/ticket', { coupees: ['retrouver-billets'] });
  await p.fill('[data-cmd-retrouver] input', 'ama@x.com'); await p.click('[data-rt-bouton]');
  const texte = await p.waitForFunction(() => { const t = document.querySelector('[data-cmd-retrouver]').parentElement.innerText; return /connection|load failed/i.test(t) && t; }).then(h => h.jsonValue());
  assert.doesNotMatch(texte, TECHNIQUE);
  await p.context().close();
});

test('paiement en groupe : phrase claire', async () => {
  const p = await ouvrir('/groupe?nouveau=pt27_welcome_party&n=2', { coupees: ['groupe-creer'] });
  await p.fill('#gp-n0', 'Ama'); await p.fill('#gp-e0', 'ama@x.com'); await p.fill('#gp-n1', 'Yaw'); await p.fill('#gp-e1', 'yaw@x.com');
  await p.click('.grp-f button[type="submit"]');
  const texte = await p.waitForFunction(() => /connection|load failed/i.test(document.body.innerText) && document.body.innerText).then(h => h.jsonValue());
  assert.doesNotMatch(texte, TECHNIQUE);
  await p.context().close();
});

test('liste d’intérêt d’un voyage : un refus précis du serveur est montré, pas « vérifiez votre connexion »', async () => {
  const p = await ouvrir('/jamaica', { hote: srvListe, reponses: { 'trip-interest': [429, { error: 'Too many requests. Please try again in a few minutes.' }] } });
  await p.fill('[data-voyage-interet] [name="firstName"]', 'Ama'); await p.fill('[data-voyage-interet] [name="email"]', 'ama@x.com');
  await p.fill('[data-voyage-interet] [name="phone"]', '555123456'); await p.selectOption('[data-voyage-interet] [name="country"]', 'France');
  await p.click('[data-voyage-interet] button[type="submit"]');
  assert.match(await attendre(p, '[data-voyage-err]'), /Too many requests/);
  await p.context().close();
});
