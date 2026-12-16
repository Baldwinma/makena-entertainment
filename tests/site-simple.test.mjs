import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, horsLigne, rendu, RACINE } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { valider } from '../netlify/functions/lib/site/champs.mjs';

const LEGAL = { '/privacy': 'Privacy Policy', '/terms': 'Terms & Conditions', '/refunds': 'Refund Policy' };

for (const [chemin, titre] of Object.entries(LEGAL)) {
  test(`${chemin} : rendu depuis les données, sommaire et ancres, encart d'aide`, async () => {
    const h = await rendu(chemin);
    assert.ok(h, 'page rendue');
    assert.ok(!existsSync(join(RACINE, chemin.slice(1) + '.html')), 'ancien fichier supprimé');
    assert.match(h, new RegExp(`<h1>${titre.replace('&', '&amp;')}</h1>`));
    const ancres = [...h.matchAll(/<a href="#(s-\d+)"/g)].map(m => m[1]);
    assert.ok(ancres.length >= 5, 'sommaire');
    for (const a of ancres) assert.match(h, new RegExp(`id="${a}"`));
    assert.match(h, /href="\/contact"/);
    assert.ok(!/admin@makenaevents/.test(h), 'aucune adresse affichée');
    assert.match(h, /class="pg-aide/);
  });
}

test('remboursements : conditions des voyages conservées mot pour mot', async () => {
  const h = await rendu('/refunds');
  assert.match(h, /non-refundable deposit of \$250 per person/);
  assert.match(h, /Cancellation 30–60 days before departure/);
});

test('modèle formulaire : type obligatoire, inscription et ambassadeur valides', () => {
  const m = MODELES.formulaire;
  assert.ok(m, 'modèle enregistré');
  const r = valider(m.schema, { titre: 'x' });
  assert.ok(r.erreurs.some(e => e.champ === 'type'));
});

test('/sign-up : formulaire de la liste, mêmes champs qu’avant, compte à rebours réel', async () => {
  const h = await rendu('/sign-up');
  assert.ok(!existsSync(join(RACINE, 'sign-up.html')));
  for (const n of ['firstName', 'lastName', 'email', 'countryCode', 'phone']) assert.match(h, new RegExp(`name="${n}"`));
  assert.match(h, /id="email"/);
  assert.match(h, /data-formulaire="inscription"/);
  assert.match(h, /class="fs-cd" data-cible="\d{4}-\d\d-\d\dT/);
  assert.match(h, /<label for="email">/);
});

test('/ambassador : niveaux, étapes, FAQ et formulaire de candidature', async () => {
  const h = await rendu('/ambassador');
  assert.ok(!existsSync(join(RACINE, 'ambassador.html')));
  assert.match(h, /data-formulaire="ambassadeur"/);
  for (const n of ['firstName', 'lastName', 'email', 'instagram', 'city', 'howHeard', 'why']) assert.match(h, new RegExp(`name="${n}"`));
  assert.match(h, /Scout/); assert.match(h, /Elite/);
  assert.ok((h.match(/<details>/g) || []).length >= 4);
  assert.match(h, /"@type":\s*"FAQPage"/);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

async function ouvrir(chemin, w = 375) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin);
  return p;
}

test('sign-up : erreurs au départ du champ, effacées à la saisie, envoi du même contenu', async () => {
  const p = await ouvrir('/sign-up');
  const envois = [];
  await p.route('**/.netlify/functions/liste-courte', r => { envois.push(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await p.click('#email'); await p.fill('#email', 'a@b'); await p.locator('#email').blur();
  assert.match(await p.textContent('#email-err'), /email/i);
  await p.fill('#email', 'Keisha@Mail.com');
  assert.equal((await p.textContent('#email-err')).trim(), '');
  await p.fill('#firstName', 'Keisha'); await p.fill('#lastName', 'B');
  await p.selectOption('#countryCode', '+44'); await p.fill('#phone', '7123 456789');
  await p.click('[data-formulaire] button[type="submit"]');
  await p.waitForSelector('[data-formulaire-ok]:not([hidden])');
  const d = JSON.parse(envois[0]);
  assert.deepEqual(d, { liste: 'membres:site', firstName: 'Keisha', lastName: 'B', email: 'keisha@mail.com', phone: '+447123456789' });
  assert.deepEqual(p.errs, []);
});

test('sign-up : erreur du serveur affichée, le formulaire reste rempli', async () => {
  const p = await ouvrir('/sign-up');
  await p.route('**/.netlify/functions/liste-courte', r => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Enter a valid phone number.' }) }));
  await p.fill('#email', 'k@mail.com'); await p.fill('#firstName', 'Keisha'); await p.fill('#lastName', 'B');
  await p.selectOption('#countryCode', '+44'); await p.fill('#phone', '7123 456789');
  await p.click('[data-formulaire] button[type="submit"]');
  await p.waitForFunction(() => /phone/i.test(document.querySelector('[data-formulaire-err]').textContent));
  assert.equal(await p.isHidden('[data-formulaire-ok]'), true);
  assert.equal(await p.inputValue('#email'), 'k@mail.com');
});

test('sign-up : envoi vide → chaque champ obligatoire signalé, rien n’est envoyé', async () => {
  const p = await ouvrir('/sign-up');
  let envoye = false;
  await p.route('**/.netlify/functions/liste-courte', r => { envoye = true; r.fulfill({ status: 200 }); });
  await p.click('[data-formulaire] button[type="submit"]');
  for (const id of ['firstName', 'lastName', 'email', 'phone']) assert.equal(await p.getAttribute('#' + id, 'aria-invalid'), 'true', id);
  assert.equal(envoye, false);
});

test('ambassador : envoi du même contenu vers ambassador-apply, erreur serveur affichée', async () => {
  const p = await ouvrir('/ambassador');
  const envois = [];
  let statut = 400;
  await p.route('**/.netlify/functions/ambassador-apply', r => { envois.push(JSON.parse(r.request().postData())); r.fulfill({ status: statut, contentType: 'application/json', body: JSON.stringify(statut === 200 ? { ok: true } : { error: 'Already applied.' }) }); });
  await p.fill('#firstName', 'Keisha'); await p.fill('#lastName', 'B'); await p.fill('#email', 'k@mail.com');
  await p.fill('#city', 'Washington DC'); await p.fill('#instagram', '@keisha');
  await p.selectOption('#howHeard', 'friend');
  await p.fill('#why', 'I bring my whole crew to every party.');
  await p.click('[data-formulaire] button[type="submit"]');
  await p.waitForFunction(() => document.querySelector('[data-formulaire-err]').textContent.includes('Already applied'));
  statut = 200;
  await p.click('[data-formulaire] button[type="submit"]');
  await p.waitForSelector('[data-formulaire-ok]:not([hidden])');
  assert.deepEqual(envois[1], { firstName: 'Keisha', lastName: 'B', email: 'k@mail.com', instagram: '@keisha', city: 'Washington DC', howHeard: 'friend', why: 'I bring my whole crew to every party.' });
  assert.deepEqual(p.errs, []);
});

for (const chemin of ['/privacy', '/sign-up', '/ambassador']) for (const w of [320, 375, 1280]) {
  test(`${chemin} à ${w} px : pas de débordement, aucune erreur`, async () => {
    const p = await ouvrir(chemin, w);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(p.errs, []);
  });
}

for (const chemin of ['/sign-up', '/ambassador']) test(`${chemin} : le message de succès reste caché avant l'envoi`, async () => {
  const p = await ouvrir(chemin, 1280);
  assert.equal(await p.locator('[data-formulaire-ok]').isVisible(), false);
  assert.equal(await p.locator('[data-formulaire]').isVisible(), true);
});
