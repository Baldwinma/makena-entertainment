// Admin : une modification non enregistrée n'est jamais perdue sans prévenir (langue, déconnexion, session expirée).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, sessionCoupee } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const editer = async (o = {}) => {
  const p = await ouvrirAdmin(b, srv, o);
  await p.goto(srv.url + '/admin#/page/terms');
  await p.waitForSelector('[data-chemin="titre"]');
  await p.fill('[data-chemin="titre"]', 'Changé');
  return p;
};

test('changer de langue avec une modification en cours demande confirmation ; refuser garde la saisie', async () => {
  const p = await editer();
  let vu = '';
  p.once('dialog', d => { vu = d.message(); d.dismiss(); });
  await p.click('[data-ad-langue="en"]');
  assert.match(vu, /pas enregistr/);
  assert.equal(await p.inputValue('[data-chemin="titre"]'), 'Changé');
  assert.equal(await p.getAttribute('[data-ad-langue="fr"]', 'aria-pressed'), 'true');
});

test('se déconnecter avec une modification en cours demande confirmation ; refuser reste dans l\'éditeur', async () => {
  const p = await editer();
  let vu = '';
  p.once('dialog', d => { vu = d.message(); d.dismiss(); });
  await p.click('.mka-tete [data-ad-sortir]');
  assert.match(vu, /pas enregistr/);
  assert.equal(await p.inputValue('[data-chemin="titre"]'), 'Changé');
  assert.equal(await p.$('#mka-login'), null);
});

test('session expirée pendant l\'édition : après reconnexion, la saisie peut être restaurée', async () => {
  const p = await editer({ api: sessionCoupee() });
  await p.click('[data-ad-action="publier"]');
  await p.waitForSelector('#mka-login');
  await p.fill('#mka-user', 'lea'); await p.fill('#mka-pass', 'bon');
  await p.click('#mka-login button[type=submit]');
  await p.waitForSelector('[data-chemin="titre"]');
  assert.notEqual(await p.inputValue('[data-chemin="titre"]'), 'Changé', 'version enregistrée affichée d\'abord');
  await p.click('[data-ad-etat] button');
  await p.waitForFunction(() => document.querySelector('[data-chemin="titre"]')?.value === 'Changé');
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('mk-admin-reprise')).length), 0, 'copie locale effacée après restauration');
  assert.deepEqual(p.errs, []);
});

test('375px : l\'onglet courant du menu admin est visible (onglet du bas, ou « Plus » marqué pour les autres écrans)', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375 });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('.mka-nav a[aria-current="page"]', { state: 'visible' });
  const r = await p.evaluate(() => { const n = document.querySelector('.mka-nav').getBoundingClientRect(), a = document.querySelector('.mka-nav [aria-current="page"]').getBoundingClientRect(); return a.left >= n.left - 1 && a.right <= n.right + 1 && a.bottom <= innerHeight; });
  assert.equal(r, true);
  await p.goto(srv.url + '/admin#/reglages');
  await p.waitForSelector('[data-ad-plus].mka-on', { state: 'visible' });
});

test('listes de choix : libellés lisibles en FR et en EN (plus de codes internes)', async () => {
  for (const [langue, attendu] of [['fr', ['Annoncé · billets affichés', 'Annoncé · billets cachés', 'En vente', 'Passé']], ['en', ['Announced · tickets shown', 'Announced · tickets hidden', 'On sale', 'Past']]]) {
    const p = await ouvrirAdmin(b, srv, { langue });
    await p.goto(srv.url + '/admin#/page/dc-welcome-party');
    await p.waitForSelector('select[data-chemin="statut"]');
    const r = await p.$$eval('select[data-chemin="statut"] option', l => l.map(o => [o.value, o.textContent]));
    assert.deepEqual(r.map(x => x[1]), attendu, langue);
    assert.deepEqual(r.map(x => x[0]), ['annonce', 'annonce_cache', 'en_vente', 'passe'], 'valeurs');
    const types = await p.$$eval('select[data-chemin="type"] option', l => l.map(o => o.textContent));
    assert.deepEqual(types, langue === 'fr' ? ['Jour', 'Nuit', 'Bateau'] : ['Day', 'Night', 'Boat']);
  }
});

test('liste des pages : « À publier » sur une page en ligne dont un brouillon attend', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-chemin="titre"]');
  await p.fill('[data-chemin="titre"]', 'Privacy 2');
  await p.click('[data-ad-action="brouillon"]');
  await p.waitForSelector('[data-ad-etat]:not(:empty)');
  await p.click('[data-ad-retour]');
  await p.waitForSelector('.mka-main #mka-cherche');
  await p.fill('#mka-cherche', 'privacy');
  assert.match(await p.textContent('[data-ad-ligne="privacy"]'), /À publier/);
  await p.fill('#mka-cherche', 'terms');
  assert.doesNotMatch(await p.textContent('[data-ad-ligne="terms"]'), /À publier/);
});

test('éditeur : les éléments des longues listes sont repliés (titre visible), la page devient bien plus courte', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375 });
  await p.goto(srv.url + '/admin#/page/portimao');
  await p.waitForSelector('[data-liste="galerie"]');
  const r = await p.evaluate(() => ({
    fermes: document.querySelectorAll('[data-liste="faq"] > details[data-element]:not([open])').length,
    titre: document.querySelector('[data-liste="faq"] > details[data-element] > summary')?.textContent || '',
    hauteur: document.documentElement.scrollHeight,
  }));
  assert.equal(r.fermes, 4);
  assert.ok(r.titre.trim().length > 3, r.titre);
  assert.ok(r.hauteur < 15000, 'hauteur ' + r.hauteur);
});

test('éditeur : dupliquer un élément l’ajoute juste après, ouvert, avec les mêmes valeurs', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/portimao');
  await p.waitForSelector('[data-liste="faq"]');
  const avant = await p.$$eval('[data-liste="faq"] > [data-element]', l => l.length);
  const q0 = await p.$eval('[data-chemin="faq[0].q"]', i => i.value);
  await p.click('[data-liste="faq"] > [data-element]:nth-child(1) > summary');
  await p.click('[data-liste="faq"] > [data-element]:nth-child(1) [data-element-dupliquer]');
  assert.equal(await p.$$eval('[data-liste="faq"] > [data-element]', l => l.length), avant + 1);
  assert.equal(await p.$eval('[data-liste="faq"] > [data-element]:nth-child(2)', d => d.open), true);
  assert.equal(await p.inputValue('[data-chemin="faq[1].q"]'), q0);
});

test('éditeur : après une suppression, le focus reste dans la liste (pas perdu en haut de page)', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/portimao');
  await p.waitForSelector('[data-liste="faq"]');
  await p.click('[data-liste="faq"] > [data-element]:nth-child(1) > summary');
  const n = await p.locator('[data-liste="faq"] > [data-element]').count();
  await p.click('[data-liste="faq"] > [data-element]:nth-child(1) [data-element-suppr]');
  await p.click('[data-pg-confirmer] [data-pg-oui]');
  await p.waitForFunction(x => document.querySelectorAll('[data-liste="faq"] > [data-element]').length === x, n - 1);
  assert.equal(await p.evaluate(() => !!document.activeElement.closest('[data-liste="faq"]') || document.activeElement.matches('[data-liste-ajout="faq"]')), true);
});

test('375px : éditeur plein écran (onglets masqués), l’en-tête reste collant sur grand écran', async () => {
  for (const [largeur, colle] of [[375, false], [1280, true]]) {
    const p = await ouvrirAdmin(b, srv, { largeur });
    await p.goto(srv.url + '/admin#/page/portimao');
    await p.waitForSelector('[data-liste="faq"]');
    await p.evaluate(() => scrollTo(0, 1500)); await p.waitForTimeout(50);
    /* téléphone : éditeur plein écran, les onglets du bas sont masqués */
    if (!colle) { assert.equal(await p.isVisible('.mka-tete'), false); continue; }
    const haut = await p.$eval('.mka-tete', t => t.getBoundingClientRect().top);
    assert.equal(haut === 0, colle, `${largeur} : top ${haut}`);
  }
});

test('éditeur : les champs lien proposent les adresses des pages (datalist)', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const p = await ouvrirAdmin(nav, srv, {});
    await p.goto(srv.url + '/admin#/page/accueil');
    await p.waitForSelector('[data-chemin]');
    const r = await p.evaluate(() => {
      const champ = [...document.querySelectorAll('input[list]')][0];
      const dl = champ && document.getElementById(champ.getAttribute('list'));
      return { champ: !!champ, options: dl ? [...dl.options].map(o => o.value) : [] };
    });
    assert.ok(r.champ, 'un champ lien relié à une datalist');
    assert.ok(r.options.includes('/portimao'));
    await p.context().close();
  } finally { await nav.close(); srv.close(); }
});

test('en-tête, menu et pied : bouton Aperçu qui ouvre l’accueil avec le brouillon', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const p = await ouvrirAdmin(nav, srv, {});
    const vus = [];
    await p.route('**/?apercu=1', r => { vus.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><title>a</title><p>ok</p>' }); });
    await p.goto(srv.url + '/admin#/page/commun');
    await p.waitForSelector('[data-ad-action="apercu"]');
    vus.length = 0; /* l'écran Pages ouvert d'abord a pu demander l'aperçu téléphone de l'accueil */
    await p.click('[data-ad-action="apercu"]');
    await p.waitForFunction(() => document.querySelector('#mka-apercu')?.open || document.querySelector('#mka-apercu iframe'));
    assert.equal(vus.length, 1);
    assert.match(vus[0], /\/\?apercu=1$/);
    await p.context().close();
  } finally { await nav.close(); srv.close(); }
});

test('session expirée dans les Réglages : panneau ouvert, la saisie reste et s’enregistre ; panneau fermé, elle peut être restaurée', async () => {
  const champ = '.vz-pan [data-rg] textarea', restes = p => p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('mk-admin-reprise')).length);
  const saisir = async () => {
    const p = await ouvrirAdmin(b, srv, { api: sessionCoupee() });
    await p.goto(srv.url + '/admin#/reglages/emails'); await p.click('[data-rg-mail="billet"]'); await p.waitForSelector(champ);
    p.champ = `[data-chemin="${await p.getAttribute(champ, 'data-chemin')}"]`; await p.fill(p.champ, 'Texte à garder');
    return p;
  };
  const connecter = async p => { await p.waitForSelector('#mka-login'); await p.fill('#mka-user', 'lea'); await p.fill('#mka-pass', 'bon'); await p.click('#mka-login button[type=submit]'); await p.waitForSelector('#mka-login', { state: 'detached' }); };
  const p = await saisir();
  await p.click('.vz-pan [data-ad-action="reglage"]'); await connecter(p);
  assert.equal(await p.inputValue(p.champ), 'Texte à garder'); assert.equal(await restes(p), 0);
  const n = p.requetes.length; await p.click('.vz-pan [data-ad-action="reglage"]');
  await p.waitForFunction(() => !document.querySelector('#vz-pan').open);
  assert.ok(p.requetes.slice(n).some(r => r.corps?.action === 'reglage' && JSON.stringify(r.corps).includes('Texte à garder')));

  const q = await saisir();
  await q.click('[data-vz-fermer]'); await q.click('[data-rg-barre] [data-ad-action="reglage"]'); await connecter(q);
  await q.click('[data-rg-mail="billet"]');
  assert.notEqual(await q.inputValue(q.champ), 'Texte à garder');
  await q.click('[data-vz-fermer]'); await q.reload();
  await q.waitForFunction(() => /gardées sur cet appareil/.test(document.querySelector('[data-ad-etat]').textContent));
  await q.click('[data-ad-etat] button');
  await q.waitForFunction(() => /pas encore enregistré/i.test(document.querySelector('[data-rg-etat]')?.textContent || ''));
  await q.click('[data-rg-mail="billet"]');
  assert.equal(await q.inputValue(q.champ), 'Texte à garder');
  assert.equal(await restes(q), 0); assert.deepEqual([...p.errs, ...q.errs], []);
});

test('saisie pendant l’enregistrement : toujours marquée non enregistrée (quitter demande confirmation)', async () => {
  let p;
  p = await editer({ api: async q => {
    if (q.method() !== 'POST') return null;
    await p.fill('[data-chemin="titre"]', 'Tapé pendant l’envoi');
    return null; /* la base en mémoire répond ensuite */
  } });
  await p.click('[data-ad-action="brouillon"]');
  await p.waitForFunction(() => /enregistr/i.test(document.querySelector('[data-ad-etat]').textContent));
  const confirme = p.waitForEvent('dialog').then(async d => { const m = d.message(); await d.dismiss(); return m; });
  await p.click('[data-ad-retour]');
  const vu = await confirme;
  assert.match(vu, /pas enregistr/);
  assert.equal(await p.inputValue('[data-chemin="titre"]'), 'Tapé pendant l’envoi');
});
