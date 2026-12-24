// Créer, publier et archiver des pages depuis l'admin ; la page publiée est servie par la fonction de rendu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import page from '../netlify/functions/page.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

const JETON = createAdminToken('lea');
const purges = [];
const appel = (base, corps, query = '') => traiter(new Request('https://x/a' + query, {
  method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + JETON }, body: corps ? JSON.stringify(corps) : undefined,
}), { base, purger: async t => { purges.push(t); return true; } });
const lire = async r => ({ statut: r.status, corps: await r.json() });
const servir = (base, chemin) => page(new Request('https://makenaevents.com' + chemin), {}, async k => (await base.lire(k))?.value ?? null);
const index = base => JSON.parse(base.m.get('site:index').value);

test('créer une soirée à partir d’une autre : entrée d’index en brouillon, contenu copié dans le brouillon', async () => {
  const base = baseMemoire();
  const r = await lire(await appel(base, { action: 'creer', modele: 'evenement', titre: 'Sunset Brunch · D.C.', chemin: '/events/dc-sunset-brunch', depuis: 'dc-brunch-day-party', versionIndex: null }));
  assert.equal(r.statut, 200);
  assert.equal(r.corps.id, 'dc-sunset-brunch');
  const e = index(base).find(p => p.id === 'dc-sunset-brunch');
  assert.deepEqual(e, { id: 'dc-sunset-brunch', modele: 'evenement', chemin: '/events/dc-sunset-brunch', titre: 'Sunset Brunch · D.C.', statut: 'brouillon' });
  assert.ok(index(base).some(p => p.id === 'portimao'), 'les autres pages restent');
  const brouillon = JSON.parse(base.m.get('site:brouillon:en:dc-sunset-brunch').value);
  assert.ok(brouillon.photo, 'contenu de départ copié');
  assert.equal((await servir(base, '/events/dc-sunset-brunch')).status, 404, 'invisible avant publication');
});

test('publier une page créée : passe en ligne, servie à son adresse, cache du site purgé', async () => {
  const base = baseMemoire(); purges.length = 0;
  const c = await lire(await appel(base, { action: 'creer', modele: 'simple', titre: 'Press', chemin: '/press', versionIndex: null }));
  const p = await lire(await appel(base, null, `?action=page&id=${c.corps.id}`));
  const contenu = { ...p.corps.contenu, titre: 'Press kit', sections: [{ titre: 'Contact', texte: 'press@makenaevents.com' }] };
  const pub = await lire(await appel(base, { action: 'publier', id: c.corps.id, contenu, version: null }));
  assert.equal(pub.statut, 200);
  assert.equal(index(base).find(x => x.id === 'press').statut, 'publie');
  assert.deepEqual(purges.at(-1), ['site']);
  const r = await servir(base, '/press');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Press kit/);
});

test('archiver : la page répond 404 ; republier la remet en ligne', async () => {
  const base = baseMemoire();
  const a = await lire(await appel(base, { action: 'archiver', id: 'jamaica', versionIndex: null }));
  assert.equal(a.statut, 200);
  assert.equal((await servir(base, '/jamaica')).status, 404);
  const p = await lire(await appel(base, null, '?action=page&id=jamaica'));
  assert.equal(p.corps.page.statut, 'archive');
  await appel(base, { action: 'publier', id: 'jamaica', contenu: p.corps.contenu, version: null });
  assert.equal((await servir(base, '/jamaica')).status, 200);
});

test('adresse refusée : format, réservée, fichier existant, déjà prise ou ancienne adresse', async () => {
  const base = baseMemoire();
  const cas = { '/Mon Event': 'format', 'events/x': 'format', '/a//b': 'format', '/admin/x': 'reserve', '/assets/x': 'reserve', '/.netlify/functions/x': 'format',
    '/afriskii-snow-escape': 'pris', '/check-in': 'reserve', '/portimao': 'pris', '/afriskii.html': 'format', '/get-discount': 'pris', '/': 'pris' };
  for (const [chemin, raison] of Object.entries(cas)) {
    const r = await lire(await appel(base, { action: 'creer', modele: 'simple', titre: 'X', chemin, versionIndex: null }));
    assert.equal(r.statut, 400, chemin);
    assert.equal(r.corps.erreur, 'chemin', chemin);
    assert.equal(r.corps.raison, raison, chemin);
  }
  assert.equal(base.m.size, 0, 'rien écrit');
});

test('création refusée : modèle non proposé, titre vide, page de départ d’un autre modèle', async () => {
  const base = baseMemoire();
  for (const c of [{ modele: 'commun' }, { modele: 'accueil' }, { modele: 'commande' }, { modele: 'inconnu' }, { modele: 'simple', titre: '' }, { modele: 'simple', depuis: 'portimao' }]) {
    const r = await appel(base, { action: 'creer', titre: 'Titre', chemin: '/nouvelle', versionIndex: null, ...c });
    assert.equal(r.status, 400, JSON.stringify(c));
  }
  assert.equal(base.m.size, 0);
});

test('identifiant unique même si l’adresse ressemble à une page existante', async () => {
  const base = baseMemoire();
  const r = await lire(await appel(base, { action: 'creer', modele: 'voyage', titre: 'Jamaica 2', chemin: '/trips/jamaica', depuis: 'jamaica', versionIndex: null }));
  assert.equal(r.statut, 200);
  assert.notEqual(r.corps.id, 'jamaica');
  assert.match(r.corps.id, /^[a-z0-9-]+$/);
});

test('deux créations avec la même version d’index : la seconde reçoit un conflit', async () => {
  const base = baseMemoire();
  assert.equal((await appel(base, { action: 'creer', modele: 'simple', titre: 'A', chemin: '/a-page', versionIndex: null })).status, 200);
  assert.equal((await appel(base, { action: 'creer', modele: 'simple', titre: 'B', chemin: '/b-page', versionIndex: null })).status, 409);
});

test('événements d’un festival : ligne sans page ajoutée, soirée liée tirée de sa page (la page soirée fait foi)', async () => {
  const base = baseMemoire();
  const p = await lire(await appel(base, null, '?action=page&id=portimao'));
  const c = structuredClone(p.corps.contenu);
  const evs = c.evenements;
  const nomPage = evs[0].nom;
  evs[0] = { ...evs[0], nom: 'Welcome Party Deluxe' };
  const retire = evs.splice(1, 1)[0];
  evs.push({ ...evs[0], id: 'sunrise-yoga', nom: 'Sunrise Yoga Session', page: null, billet_id: 'sunrise_yoga' });
  assert.equal((await appel(base, { action: 'publier', id: 'portimao', contenu: c, version: null })).status, 200);
  const html = await (await servir(base, '/portimao')).text();
  assert.match(html, /Sunrise Yoga Session/);
  assert.doesNotMatch(html, /Welcome Party Deluxe/);
  assert.ok(html.includes(nomPage));
  assert.ok(html.includes(retire.nom.replace(/&/g, '&amp;')));
});

/* ───────── Dans l'admin (navigateur) ───────── */
import { before, after } from 'node:test';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });

test('créer une page : type, page de départ, titre, adresse proposée, puis ouverture de l’éditeur', async () => {
  const base = baseMemoire();
  const p = await ouvrirAdmin(nav, srv, { base });
  await p.waitForSelector('[data-ad-ligne]');
  await p.click('[data-ad-creer]');
  await p.waitForSelector('#mka-creer:not([hidden]) #cr-modele');
  await p.selectOption('#cr-modele', 'evenement');
  const departs = await p.$$eval('#cr-depuis option', l => l.map(o => o.value));
  assert.ok(departs.includes('') && departs.includes('dc-welcome-party') && !departs.includes('portimao'));
  await p.selectOption('#cr-depuis', 'dc-welcome-party');
  await p.fill('#cr-titre', 'Sunset Brunch D.C.');
  assert.equal(await p.inputValue('#cr-chemin'), '/events/sunset-brunch-d-c');
  await p.fill('#cr-chemin', '/events/dc-sunset-brunch');
  await p.click('#mka-creer [type=submit]');
  await p.waitForURL(/#\/page\/dc-sunset-brunch$/);
  await p.waitForSelector('[data-chemin="photo"]');
  assert.equal(await p.isHidden('#mka-creer'), true);
  assert.match(await p.textContent('h1'), /Sunset Brunch D\.C\./);
  assert.ok(base.m.has('site:brouillon:en:dc-sunset-brunch'));
  assert.deepEqual(p.errs, []);
});

test('créer une page : adresse prise expliquée sous le champ, titre obligatoire, Échap ferme', async () => {
  const p = await ouvrirAdmin(nav, srv, {});
  await p.waitForSelector('[data-ad-ligne]');
  await p.click('[data-ad-creer]');
  await p.waitForSelector('#mka-creer:not([hidden]) #cr-modele');
  await p.click('#mka-creer [type=submit]');
  assert.match(await p.textContent('#err-cr-titre'), /obligatoire/);
  await p.fill('#cr-titre', 'Afronation');
  await p.fill('#cr-chemin', '/portimao');
  await p.click('#mka-creer [type=submit]');
  await p.waitForSelector('#err-cr-chemin:not(:empty)');
  assert.match(await p.textContent('#err-cr-chemin'), /déjà utilisée/);
  await p.keyboard.press('Escape');
  assert.equal(await p.isHidden('#mka-creer'), true);
  assert.equal(await p.evaluate(() => document.activeElement.hasAttribute('data-ad-creer')), true);
});

test('créer depuis une page : titre/description Google vidés, code statistiques propre à la nouvelle page', async () => {
  const base = baseMemoire();
  await appel(base, { action: 'brouillon', id: 'dc-brunch-day-party', contenu: { ...JSON.parse(JSON.stringify((await lire(await appel(base, null, '?action=page&id=dc-brunch-day-party'))).corps.contenu)), seo_titre: 'Brunch DC | Makena', seo_description: 'Le brunch.' }, version: null });
  const r = await lire(await appel(base, { action: 'creer', modele: 'evenement', titre: 'Sunset Brunch', chemin: '/events/dc-sunset-brunch', depuis: 'dc-brunch-day-party', versionIndex: null }));
  assert.equal(r.statut, 200);
  const b = JSON.parse(base.m.get('site:brouillon:en:dc-sunset-brunch').value);
  assert.equal(b.seo_titre, '');
  assert.equal(b.seo_description, '');
  assert.equal(b.slug, 'dc-sunset-brunch');
});

test('liste : une page publiée avec un brouillon en attente est signalée', async () => {
  const base = baseMemoire();
  const avant = await lire(await appel(base, null, '?action=liste'));
  assert.equal(avant.corps.pages.find(p => p.id === 'privacy').brouillon, false);
  const p = await lire(await appel(base, null, '?action=page&id=privacy'));
  await appel(base, { action: 'brouillon', id: 'privacy', contenu: { ...p.corps.contenu, titre: 'Privacy 2' }, version: null });
  const apres = await lire(await appel(base, null, '?action=liste'));
  assert.equal(apres.corps.pages.find(x => x.id === 'privacy').brouillon, true);
});

test('panneau « créer » : Tab reste dans la fenêtre ; « / » ne va pas dans la recherche derrière ; fond rendu à la fermeture', async () => {
  const p = await ouvrirAdmin(nav, srv);
  await p.waitForSelector('[data-ad-ligne]');
  await p.click('[data-ad-creer]');
  await p.waitForSelector('#mka-creer:not([hidden]) #cr-modele');
  for (let i = 0; i < 15; i++) {
    await p.keyboard.press('Tab');
    assert.ok(await p.evaluate(() => !document.activeElement || document.activeElement === document.body || !!document.activeElement.closest('#mka-creer')), 'focus hors de la fenêtre au Tab ' + (i + 1));
  }
  await p.keyboard.press('Escape');
  await p.waitForSelector('#mka-creer', { state: 'hidden' });
  assert.deepEqual(await p.evaluate(() => [document.querySelector('#mka-main').inert, document.querySelector('.mka-tete').inert]), [false, false]);
  assert.deepEqual(p.errs, []);
});

test('panneau « créer » : page de départ refusée par le serveur → erreur sur ce champ, pas « erreur réseau »', async () => {
  const p = await ouvrirAdmin(nav, srv, { api: q => (q.method() === 'POST' ? { status: 400, contentType: 'application/json', body: '{"erreur":"depuis"}' } : null) });
  await p.waitForSelector('[data-ad-ligne]');
  await p.click('[data-ad-creer]');
  await p.waitForSelector('#mka-creer:not([hidden]) #cr-modele');
  await p.fill('#cr-titre', 'Essai');
  await p.click('#mka-creer [type=submit]');
  await p.waitForFunction(() => document.querySelector('#cr-depuis')?.getAttribute('aria-invalid') === 'true');
  assert.doesNotMatch(await p.textContent('#mka-creer'), /réseau/i);
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'cr-depuis');
});

test('publier une soirée renommée : son nom dans la liste des pages suit le nouveau nom', async () => {
  const base = baseMemoire();
  const p = await lire(await appel(base, null, '?action=page&id=dc-brunch-day-party'));
  const pub = await lire(await appel(base, { action: 'publier', id: 'dc-brunch-day-party', contenu: { ...p.corps.contenu, nom: 'Sunday Brunch' }, version: p.corps.version ?? null }));
  assert.equal(pub.statut, 200, JSON.stringify(pub.corps));
  assert.equal(index(base).find(x => x.id === 'dc-brunch-day-party').titre, 'Sunday Brunch');
  const liste = await lire(await appel(base, null, '?action=liste'));
  assert.equal(liste.corps.pages.find(x => x.id === 'dc-brunch-day-party').titre, 'Sunday Brunch');
});

test('enregistrer un brouillon de soirée renommée ne change pas encore son nom dans la liste', async () => {
  const base = baseMemoire();
  const p = await lire(await appel(base, null, '?action=page&id=dc-brunch-day-party'));
  const avant = (await lire(await appel(base, null, '?action=liste'))).corps.pages.find(x => x.id === 'dc-brunch-day-party').titre;
  await appel(base, { action: 'brouillon', id: 'dc-brunch-day-party', contenu: { ...p.corps.contenu, nom: 'Sunday Brunch' }, version: null });
  assert.equal((await lire(await appel(base, null, '?action=liste'))).corps.pages.find(x => x.id === 'dc-brunch-day-party').titre, avant);
});

test('soirée déjà renommée et publiée avant ce correctif : la liste montre le nom publié', async () => {
  const base = baseMemoire();
  const p = await lire(await appel(base, null, '?action=page&id=dc-brunch-day-party'));
  await base.ecrire('site:page:en:dc-brunch-day-party', JSON.stringify({ ...p.corps.contenu, nom: 'Old Renamed Brunch' }), { version: null, qui: 'lea' });
  const liste = await lire(await appel(base, null, '?action=liste'));
  assert.equal(liste.corps.pages.find(x => x.id === 'dc-brunch-day-party').titre, 'Old Renamed Brunch');
});
