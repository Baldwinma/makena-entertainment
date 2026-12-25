// Réglages : taille, versions et cache à un seul endroit (Outils) ; séjours passés en bas ; tout Meta ensemble, sans publier le brouillon de Commun.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const purges = [];
const appel = async (base, { methode = 'GET', query = '', corps, jeton = createAdminToken('lea') } = {}) => { const r = await traiter(
  new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, { method: methode, headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined }),
  { base, purger: async t => { purges.push(t); return true; } }); return { statut: r.status, ...(await r.json()) }; };
const poster = (base, corps, jeton) => appel(base, { methode: 'POST', corps, jeton });
const COMMUN = 'site:page:en:commun';

test('Outils : taille, versions des réglages et cache n’existent que là ; une version remise ouvre son onglet', async () => {
  for (const largeur of [390, 1280]) {
    const base = baseMemoire(), p = await ouvrirAdmin(b, srv, { base, largeur });
    p.on('dialog', d => d.accept());
    for (const o of ['regles', 'emails', 'sejours', 'textes', 'meta']) {
      await p.goto(srv.url + '/admin#/reglages/' + o); await p.waitForSelector(`[data-rg-onglet="${o}"][aria-selected=true]`); await p.waitForSelector('#rg-zone [data-rg]');
      assert.equal(await p.locator('.ta, [data-rg-versions], [data-rg-vider-cache]').count(), 0, o);
    }
    /* un prix changé, puis remis depuis Outils */
    await p.click('[data-rg-onglet="sejours"]');
    await p.click('[data-rg-code="AS2027"] [data-vz-aller="sejour"]');
    const prix = '.vz-pan [data-chemin="chambres[0].prix"]', avant = await p.inputValue(prix);
    await p.fill(prix, '999'); await p.click('.vz-pan [data-ad-action="reglage"]');
    await p.waitForFunction(() => !document.querySelector('.vz-pan').open);
    await p.click('[data-rg-onglet="outils"]');
    await p.waitForSelector('.ta');
    assert.match(p.url(), /#\/reglages\/outils$/);
    assert.deepEqual(await p.$$eval('[data-rg-versions]', l => l.map(x => x.dataset.rgVersions)), ['ambassadeurs', 'invitations', 'fenetre_paiement', 'emails', 'sejours', 'textes', 'meta']);
    assert.equal(await p.locator('[data-rg-vider-cache]').count(), 1);
    await p.click('[data-rg-versions="sejours"]');
    await p.click('[data-ad-historique] [data-version="0"] button');
    await p.waitForSelector('[data-rg-onglet="sejours"][aria-selected=true]');
    await p.click('[data-rg-code="AS2027"] [data-vz-aller="sejour"]');
    assert.equal(await p.inputValue(prix), avant);
    assert.match(await p.textContent('[data-rg-etat]'), /pas encore enregistré/i);
    const h = await p.$$eval('[data-rg-onglet]', l => l.map(x => { const r = x.getBoundingClientRect(); return [r.height, r.right <= innerWidth]; }));
    assert.ok(h.every(([x, dedans]) => x >= 44 && dedans), JSON.stringify(h));
    assert.deepEqual(p.errs, []); await p.context().close();
  }
});

test('Séjours : les passés sont rangés en bas, repliés ; l’ordre enregistré ne change pas', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390 });
  await p.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
  await p.goto(srv.url + '/admin#/reglages/sejours'); await p.waitForSelector('[data-rg-sejour]');
  assert.deepEqual(await p.$$eval('[data-rg-sejour]', l => l.map(x => [x.dataset.rgCode, !!x.closest('[data-rg-passes]')])), [['AS2027', false], ['PC2026', true]]);
  assert.equal(await p.evaluate(() => document.querySelector('[data-rg-passes]').open), false);
  assert.match(await p.textContent('[data-rg-passes] > summary'), /Passés.*1/);
  /* en dernier, après « Ajouter un séjour » */
  assert.ok(await p.evaluate(() => !!(document.querySelector('[data-liste-ajout=sejours]').compareDocumentPosition(document.querySelector('[data-rg-passes]')) & Node.DOCUMENT_POSITION_FOLLOWING)));
  await p.click('[data-rg-passes] > summary');
  await p.click('[data-rg-code="PC2026"] [data-vz-aller="sejour"]');
  assert.match(await p.inputValue('.vz-pan [data-chemin="nom"]'), /Punta Cana/);
  /* seul de son groupe : ni monter ni descendre */
  assert.ok(await p.isDisabled('.rg-ranger [data-element-haut]')); assert.ok(await p.isDisabled('.rg-ranger [data-element-bas]'));
  assert.equal(await p.isVisible('[data-rg-barre="sale"]'), false);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('serveur, Meta : seul le pixel change ; le reste de Commun et son brouillon ne sont ni publiés ni perdus', async () => {
  const base = baseMemoire();
  const commun = structuredClone(DEFAUTS.commun), brouillon = structuredClone(commun);
  brouillon.mentions.copyright = 'Brouillon';
  await base.ecrire(COMMUN, JSON.stringify(commun), { version: null, qui: 'x' });
  await base.ecrire('site:brouillon:en:commun', JSON.stringify(brouillon), { version: null, qui: 'x' });
  const lu = await appel(base, { query: '?action=reglage&nom=meta' });
  assert.equal(lu.statut, 200); assert.equal(lu.contenu.pixel, commun.meta.pixel); assert.ok(lu.schema.some(c => c.cle === 'pixel'));
  purges.length = 0;
  const r = await poster(base, { action: 'reglage', nom: 'meta', contenu: { ...lu.contenu, pixel: '99887766554433' }, version: lu.version });
  assert.equal(r.statut, 200); assert.deepEqual(purges, [['site']]);
  const ecrit = JSON.parse(base.m.get(COMMUN).value);
  assert.equal(ecrit.meta.pixel, '99887766554433'); assert.equal(ecrit.mentions.copyright, commun.mentions.copyright);
  assert.equal(JSON.parse(base.m.get('site:brouillon:en:commun').value).mentions.copyright, 'Brouillon');
  /* le brouillon publié ensuite garde le nouveau pixel */
  const page = await appel(base, { query: '?action=page&id=commun' });
  const pub = await poster(base, { action: 'publier', id: 'commun', contenu: page.contenu, version: page.versions.publie, versionBrouillon: page.versions.brouillon });
  assert.equal(pub.statut, 200);
  const fin = JSON.parse(base.m.get(COMMUN).value);
  assert.equal(fin.mentions.copyright, 'Brouillon'); assert.equal(fin.meta.pixel, '99887766554433');
  /* version dépassée, valeur douteuse, éditeur : refusés */
  assert.equal((await poster(base, { action: 'reglage', nom: 'meta', contenu: lu.contenu, version: lu.version })).statut, 409);
  assert.equal((await poster(base, { action: 'reglage', nom: 'meta', contenu: { ...lu.contenu, pixel: '<x>' }, version: r.version })).statut, 400);
  assert.equal((await poster(base, { action: 'reglage', nom: 'meta', contenu: lu.contenu, version: r.version }, createAdminToken('ed', { role: 'editeur' }))).statut, 403);
  assert.equal(JSON.parse(base.m.get(COMMUN).value).meta.pixel, '99887766554433');
  assert.equal((await appel(base, { query: '?action=historique&reglage=meta' })).versions.length, 1);
});

test('écran Meta : pixel, bandeau et jeton ensemble ; plus de pixel dans Pages › Commun', async () => {
  for (const largeur of [390, 1280]) {
    const base = baseMemoire(), p = await ouvrirAdmin(b, srv, { base, largeur });
    await p.goto(srv.url + '/admin#/reglages/meta'); await p.waitForSelector('[data-rg="pixel"] [data-chemin="pixel"]');
    assert.equal(await p.locator('[data-meta-jeton]').count(), 1);
    await p.fill('[data-chemin="pixel"]', 'abc'); await p.click('[data-rg-barre] [data-ad-action="reglage"]');
    assert.equal(base.m.size, 0);
    await p.fill('[data-chemin="pixel"]', '99887766554433'); await p.click('[data-rg-barre] [data-ad-action="reglage"]');
    await p.waitForFunction(() => /tout est enregistré/i.test(document.querySelector('[data-rg-etat]').textContent));
    assert.equal(JSON.parse(base.m.get(COMMUN).value).meta.pixel, '99887766554433');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await p.goto(srv.url + '/admin#/page/commun'); await p.waitForSelector('[data-pe-champs] .mka-section');
    assert.equal(await p.locator('[data-chemin^="meta."]').count(), 0);
    assert.deepEqual(p.errs, []); await p.context().close();
  }
});
