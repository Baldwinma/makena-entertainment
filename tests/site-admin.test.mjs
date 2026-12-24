// Admin du site dans le navigateur : connexion, liste, édition, aperçu, publication, FR/EN, clavier, 375 et 1280.
// Les appels à admin-site passent par la vraie logique (traiter) avec une base en mémoire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, RACINE } from './aide.mjs';
import { ouvrirAdmin, baseMemoire } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const ouvrir = o => ouvrirAdmin(b, srv, o);

test('/admin : un seul admin ; les anciens outils redirigent vers /admin', () => {
  assert.ok(existsSync(join(RACINE, 'admin/index.html')));
  for (const f of ['admin.html', 'admin/outils.html', 'check-in.html', 'checkout-test.html', 'trip-bookings-admin.html']) assert.ok(!existsSync(join(RACINE, f)), f);
  const redirs = readFileSync(join(RACINE, '_redirects'), 'utf8');
  for (const a of ['/admin.html', '/admin/outils', '/check-in', '/check-in.html', '/checkout-test', '/checkout-test.html', '/trip-bookings-admin', '/trip-bookings-admin.html'])
    assert.match(redirs, new RegExp(`^${a.replace(/\./g, '\\.')} /admin 301$`, 'm'), a);
  assert.doesNotMatch(redirs, /^\/admin \/admin\.html 200$/m);
  assert.match(readFileSync(join(RACINE, 'admin/index.html'), 'utf8'), /<meta name="robots" content="noindex/);
});

test('connexion : mauvais mot de passe expliqué, bon mot de passe → liste des pages', async () => {
  const p = await ouvrir({ connecte: false });
  await p.fill('#mka-user', 'lea');
  await p.fill('#mka-pass', 'faux');
  await p.click('#mka-login button[type=submit]');
  await p.waitForSelector('#mka-login-err:not(:empty)');
  assert.match(await p.textContent('#mka-login-err'), /identifiant ou mot de passe/i);
  await p.fill('#mka-pass', 'bon');
  await p.click('#mka-login button[type=submit]');
  await p.waitForSelector('[data-ad-ligne="accueil"]');
  assert.equal(await p.evaluate(() => !!localStorage.getItem('makena_admin_token')), true);
  assert.deepEqual(p.errs, []);
});

test('liste : arbre, recherche, filtre de statut, lien vers chaque page', async () => {
  const p = await ouvrir();
  await p.waitForSelector('[data-ad-ligne="accueil"]');
  assert.equal(await p.$eval('[data-ad-ligne]', l => l.dataset.adLigne), 'accueil', 'l’accueil reste en tête de liste');
  const titres = await p.$$eval('[data-ad-ligne] [data-ad-titre]', l => l.map(a => a.textContent.trim()));
  assert.ok(titres.length > 40, 'toutes les pages sont rangées dans l’arbre, sans pagination');
  assert.equal(new Set(titres).size, titres.length, 'deux pages n’ont jamais le même titre');
  await p.keyboard.press('/');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'mka-cherche');
  await p.keyboard.type('afriskii');
  const trouves = '.pg-noeud:not(.pg-noeud--contexte) > [data-ad-ligne]';
  assert.deepEqual((await p.$$eval(trouves, l => l.map(x => x.dataset.adLigne))).sort(), ['afriskii', 'afriskii-snow-escape']);
  assert.equal(await p.isVisible('[data-ad-ligne="trips"]'), true, 'la page parente reste visible pour situer le résultat');
  await p.fill('#mka-cherche', '');
  await p.click('[data-ad-basculer="trips"]');
  assert.match(await p.getAttribute('[data-ad-ligne="jamaica"] a', 'href'), /#\/page\/jamaica$/);
  await p.click('[data-pg-filtrer]');
  await p.click('[data-ad-filtre="attente"]');
  await p.waitForSelector('[data-ad-rien]:visible');
});

test('éditer puis publier : le titre modifié est envoyé, la page est annoncée en ligne', async () => {
  const base = baseMemoire();
  const p = await ouvrir({ base });
  await p.waitForSelector('[data-ad-ligne]');
  await p.fill('#mka-cherche', 'privacy');
  await p.click('[data-ad-ligne="privacy"] a');
  await p.click('[data-pg-fiche="privacy"] [data-pg-editer]');
  await p.waitForSelector('[data-chemin="titre"]');
  assert.equal(await p.inputValue('[data-chemin="titre"]'), 'Privacy Policy');
  await p.fill('[data-chemin="titre"]', 'Privacy Policy 2027');
  await p.click('[data-ad-action="publier"]');
  await p.waitForSelector('[data-ad-etat]:not(:empty)');
  assert.match(await p.textContent('[data-ad-etat]'), /publiée|published/i);
  const envoi = p.requetes.find(r => r.corps?.action === 'publier');
  assert.equal(envoi.corps.contenu.titre, 'Privacy Policy 2027');
  assert.equal(JSON.parse(base.m.get('site:page:en:privacy').value).titre, 'Privacy Policy 2027');
  assert.deepEqual(p.errs, []);
});

test('validation : champ obligatoire vidé → message au départ du champ, effacé à la saisie, rien envoyé', async () => {
  const p = await ouvrir();
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-chemin="titre"]');
  await p.fill('[data-chemin="titre"]', '');
  await p.press('[data-chemin="titre"]', 'Tab');
  assert.match(await p.textContent('#err-titre'), /obligatoire/);
  assert.equal(await p.getAttribute('[data-chemin="titre"]', 'aria-invalid'), 'true');
  await p.click('[data-ad-action="publier"]');
  assert.equal(p.requetes.filter(r => r.corps?.action === 'publier').length, 0);
  await p.fill('[data-chemin="titre"]', 'X');
  assert.equal(await p.textContent('#err-titre'), '');
});

test('liste d’éléments : ajouter, puis supprimer après confirmation qui nomme l’élément', async () => {
  const p = await ouvrir();
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-liste="sections"]');
  const avant = await p.$$eval('[data-liste="sections"] > [data-element]', l => l.length);
  await p.click('[data-liste-ajout="sections"]');
  assert.equal(await p.$$eval('[data-liste="sections"] > [data-element]', l => l.length), avant + 1);
  await p.click(`[data-liste="sections"] > [data-element]:nth-child(${avant + 1}) [data-element-suppr]`);
  assert.match(await p.textContent('[data-pg-confirmer] h2'), /Supprimer « .+ »/);
  await p.click('[data-pg-confirmer] [data-pg-oui]');
  await p.waitForFunction(n => document.querySelectorAll('[data-liste="sections"] > [data-element]').length === n, avant);
  assert.equal(await p.$$eval('[data-liste="sections"] > [data-element]', l => l.length), avant);
});

test('aperçu : la saisie rendue avec le jeton, sans l’enregistrer ; agrandi en plein écran, Échap le réduit', async () => {
  const p = await ouvrir();
  let jeton = null;
  await p.route('**/privacy?apercu=1', r => { jeton = r.request().headers().authorization; r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><h1>Aperçu Privacy</h1>' }); });
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-chemin="titre"]');
  await p.fill('[data-chemin="titre"]', 'Brouillon');
  await p.click('[data-direct-agrandir]');
  await p.waitForSelector('[data-ad-direct="grand"] iframe');
  await p.waitForFunction(() => /Aperçu Privacy/.test(document.querySelector('[data-ad-direct] iframe').srcdoc));
  assert.match(jeton, /^Bearer /);
  assert.ok(!p.requetes.some(r => r.corps?.action === 'brouillon'), 'rien enregistré sans le demander');
  const f = p.frames().find(x => x !== p.mainFrame());
  await f.waitForSelector('h1');
  assert.equal(await f.textContent('h1'), 'Aperçu Privacy');
  await p.keyboard.press('Escape');
  assert.equal(await p.getAttribute('[data-ad-direct]', 'data-ad-direct'), 'pose');
});

test('conflit : message qui nomme l’auteur ; base en panne : « Base indisponible »', async () => {
  const p = await ouvrir({ api: q => (q.method() === 'POST' ? { status: 409, contentType: 'application/json', body: '{"erreur":"conflit","par":"sam","maj":"2026-12-10T09:30:00+00:00"}' } : null) });
  await p.goto(srv.url + '/admin#/page/terms');
  await p.waitForSelector('[data-chemin="titre"]');
  await p.click('[data-ad-action="publier"]');
  await p.waitForSelector('[data-ad-etat]:not(:empty)');
  assert.match(await p.textContent('[data-ad-etat]'), /sam/);
  assert.match(await p.textContent('[data-ad-etat]'), /recharg/i);
  const q = await ouvrir({ api: () => ({ status: 503, contentType: 'application/json', body: '{"erreur":"base"}' }) });
  await q.waitForSelector('[data-ad-etat]:not(:empty)');
  assert.match(await q.textContent('[data-ad-etat]'), /Base indisponible, réessayez/);
});

test('FR/EN : l’interface change de langue et s’en souvient', async () => {
  const p = await ouvrir();
  await p.waitForSelector('[data-ad-ligne="accueil"]');
  assert.match(await p.textContent('h1'), /^Pages$/);
  assert.equal(await p.getAttribute('html', 'lang'), 'fr');
  await p.click('[data-ad-langue="en"]');
  assert.equal(await p.getAttribute('html', 'lang'), 'en');
  assert.match(await p.getAttribute('#mka-cherche', 'aria-label'), /Search/);
  await p.reload();
  await p.waitForSelector('[data-ad-ligne="accueil"]');
  assert.match(await p.getAttribute('#mka-cherche', 'aria-label'), /Search/);
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-chemin="titre"]');
  assert.match(await p.textContent('label[for="c-titre"]'), /Title/);
});

test('modification non enregistrée : quitter vers la liste demande confirmation', async () => {
  const p = await ouvrir();
  await p.goto(srv.url + '/admin#/page/terms');
  await p.waitForSelector('[data-chemin="titre"]');
  await p.fill('[data-chemin="titre"]', 'Changé');
  const confirme = p.waitForEvent('dialog').then(async d => { const m = d.message(); await d.dismiss(); return m; });
  await p.click('[data-ad-retour]');
  const vu = await confirme;
  assert.match(vu, /pas enregistr/);
  assert.equal(await p.evaluate(() => location.hash), '#/page/terms');
});

for (const largeur of [375, 1280]) test(`aucun débordement à ${largeur}px (liste et éditeur)`, async () => {
  const p = await ouvrir({ largeur });
  if (largeur < 1024) await p.click('[data-pg-liste]'); /* téléphone : la liste complète est derrière la loupe */
  await p.waitForSelector('[data-ad-ligne="accueil"]');
  const deborde = () => p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.equal(await deborde(), false, 'liste');
  await p.goto(srv.url + '/admin#/page/portimao');
  await p.waitForSelector('[data-chemin]');
  assert.equal(await deborde(), false, 'éditeur');
  const petits = await p.$$eval('button, a, input, select', l => l.filter(e => e.offsetParent && e.type !== 'checkbox' && (e.getBoundingClientRect().height < 44)).map(e => e.outerHTML.slice(0, 60)));
  assert.deepEqual(petits.filter(x => !/type="checkbox"/.test(x)), []);
  assert.deepEqual(p.errs, []);
});

test('publier pendant qu’un autre éditeur a enregistré un brouillon : rien supprimé, ma saisie reproposée après rechargement', async () => {
  const base = baseMemoire();
  const p = await ouvrir({ base });
  await p.goto(srv.url + '/admin#/page/terms');
  await p.waitForSelector('[data-chemin="titre"]');
  await p.fill('[data-chemin="titre"]', 'Mon titre à moi');
  /* pendant ce temps, B enregistre un brouillon */
  base.m.set('site:brouillon:en:terms', { value: JSON.stringify({ titre: 'Titre de B' }), updated_at: '2026-12-10T11:00:00+00:00', updated_by: 'sam' });
  await p.click('[data-ad-action="publier"]');
  await p.waitForFunction(() => /sam/.test(document.querySelector('[data-ad-etat]').textContent));
  assert.ok(base.m.has('site:brouillon:en:terms'), 'brouillon de B gardé');
  assert.ok(!base.m.has('site:page:en:terms'), 'rien publié');
  await p.click('[data-ad-etat] button');
  await p.waitForFunction(() => /gardées sur cet appareil/.test(document.querySelector('[data-ad-etat]').textContent));
  await p.click('[data-ad-etat] button');
  await p.waitForFunction(() => document.querySelector('[data-chemin="titre"]')?.value === 'Mon titre à moi');
  assert.deepEqual(p.errs, []);
});

test('erreur du serveur sur une liste entière (ex. pass, code de palier) : affichée à côté de la liste', async () => {
  const p = await ouvrir({ api: q => (q.method() === 'POST' ? { status: 400, contentType: 'application/json', body: JSON.stringify({ erreur: 'validation', erreurs: [{ champ: 'evenements', message: { fr: 'Deux événements ont le même code.', en: 'x' } }] }) } : null) });
  await p.goto(srv.url + '/admin#/page/accueil');
  await p.waitForSelector('[data-liste="evenements"]');
  await p.click('[data-ad-action="publier"]');
  await p.waitForSelector('[data-err-serveur]');
  const t = await p.$eval('[data-err-serveur]', x => ({ texte: x.textContent, avant: x.nextElementSibling?.dataset.liste, visible: x.getBoundingClientRect().height > 0 }));
  assert.deepEqual(t, { texte: 'Deux événements ont le même code.', avant: 'evenements', visible: true });
  assert.deepEqual(p.errs, []);
});
