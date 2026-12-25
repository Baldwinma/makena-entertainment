// Réglages de l'admin (séjours, e-mails, ambassadeurs, textes) : lus avec leur schéma et les valeurs du code,
// enregistrés validés dans une clé « site: », réservés au propriétaire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

/* Punta Cana 2026 : passé depuis le 15 novembre 2026, rangé dans « Passés » (replié) */
const PC = '[data-rg-code="PC2026"] [data-vz-aller="sejour"]';
const deplier = p => p.waitForSelector('[data-rg-sejour]').then(() => p.evaluate(() => { document.querySelector('[data-rg-passes]').open = true; }));
const purges = [];
const appel = (base, { methode = 'GET', query = '', corps, jeton = createAdminToken('lea') } = {}) => traiter(
  new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, {
    method: methode, headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined,
  }), { base, purger: async t => { purges.push(t); return true; } });

test('séjours : schéma et valeurs du code tant que rien n’est enregistré', async () => {
  const r = await appel(baseMemoire(), { query: '?action=reglage&nom=sejours' });
  assert.equal(r.status, 200);
  const c = await r.json();
  assert.ok(Array.isArray(c.schema));
  assert.deepEqual(c.contenu.sejours.map(s => s.code), ['PC2026', 'AS2027']);
  assert.equal(c.contenu.sejours[0].chambres.find(x => x.id === 'double').prix, 799);
  assert.equal(c.version, null);
});

test('séjours : enregistrement validé dans site:sejours, pages purgées', async () => {
  const b = baseMemoire();
  const { contenu } = await (await appel(b, { query: '?action=reglage&nom=sejours' })).json();
  contenu.sejours[0].chambres[1].prix = 850;
  const r = await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'sejours', contenu, version: null } });
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(JSON.parse(b.m.get('site:sejours').value).sejours[0].chambres[1].prix, 850);
  assert.deepEqual(purges.at(-1), ['site']);
});

test('séjours : prix sous l’acompte refusé avec le champ en cause', async () => {
  const b = baseMemoire();
  const { contenu } = await (await appel(b, { query: '?action=reglage&nom=sejours' })).json();
  contenu.sejours[1].chambres[0].prix = 100;
  const r = await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'sejours', contenu, version: null } });
  assert.equal(r.status, 400);
  assert.ok((await r.json()).erreurs.some(e => e.champ.startsWith('sejours[1]')));
  assert.equal(b.m.has('site:sejours'), false);
});

test('réglage inconnu : 400 ; éditeur : 403', async () => {
  assert.equal((await appel(baseMemoire(), { query: '?action=reglage&nom=inconnu' })).status, 400);
  assert.equal((await appel(baseMemoire(), { query: '?action=reglage&nom=sejours', jeton: createAdminToken('ed', { role: 'editeur' }) })).status, 403);
});

test('écran Réglages › Séjours : prix modifié puis enregistré dans site:sejours', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const base = baseMemoire();
    const p = await ouvrirAdmin(nav, srv, { base });
    await p.goto(srv.url + '/admin#/reglages/sejours');
    await deplier(p);
    await p.waitForSelector('[data-rg="sejours"] [data-rg-sejour]');
    assert.equal(await p.getAttribute('[data-rg-onglet="sejours"]', 'aria-selected'), 'true');
    await p.click(PC);
    await p.fill('.vz-pan [data-chemin="chambres[1].prix"]', '899');
    await p.click('.vz-pan [data-ad-action="reglage"]');
    await p.waitForFunction(() => /enregistr/i.test(document.querySelector('.mka-etat')?.textContent || ''));
    assert.equal(JSON.parse(base.m.get('site:sejours').value).sejours[0].chambres[1].prix, 899);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  } finally { await nav.close(); srv.close(); }
});

test('e-mails : textes du code par défaut ; adresse de contact invalide refusée ; enregistrement dans site:emails', async () => {
  const b = baseMemoire();
  const { contenu } = await (await appel(b, { query: '?action=reglage&nom=emails' })).json();
  assert.equal(contenu.billet.sujet, "You're in! Your ticket for {event}");
  assert.equal(contenu.annonce.programme.length, 5);
  const r1 = await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'emails', contenu: { ...contenu, contact: 'pas-une-adresse' }, version: null } });
  assert.equal(r1.status, 400);
  contenu.billet.sujet = '🎟 {event}';
  const r2 = await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'emails', contenu, version: null } });
  assert.equal(r2.status, 200, await r2.clone().text());
  assert.equal(JSON.parse(b.m.get('site:emails').value).billet.sujet, '🎟 {event}');
});

test('ambassadeurs : remise 10 % par défaut ; remise hors 1–100 refusée', async () => {
  const b = baseMemoire();
  const { contenu } = await (await appel(b, { query: '?action=reglage&nom=ambassadeurs' })).json();
  assert.equal(contenu.pourcentage, 10);
  const r = await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'ambassadeurs', contenu: { ...contenu, pourcentage: 150 }, version: null } });
  assert.equal(r.status, 400);
  assert.ok((await r.json()).erreurs.some(e => e.champ === 'pourcentage'));
});

test('écran Réglages › Textes : groupes repliés ; un texte ouvert, modifié puis enregistré dans site:textes', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const base = baseMemoire();
    const p = await ouvrirAdmin(nav, srv, { base });
    await p.goto(srv.url + '/admin#/reglages/textes');
    await p.waitForSelector('[data-rg="textes"] details.mka-groupe');
    assert.equal(await p.locator('[data-rg="textes"] details.mka-groupe[open]').count(), 0, 'tous repliés');
    assert.equal(await p.isVisible('[data-chemin="partage.inscrire"]'), false);
    await p.click('[data-rg="textes"] details.mka-groupe:has([data-chemin="partage.inscrire"]) > summary');
    await p.fill('[data-chemin="partage.inscrire"]', 'Join the list');
    await p.click('[data-ad-action="reglage"]');
    await p.waitForFunction(() => /enregistr/i.test(document.querySelector('.mka-etat')?.textContent || ''));
    assert.equal(JSON.parse(base.m.get('site:textes').value).partage.inscrire, 'Join the list');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  } finally { await nav.close(); srv.close(); }
});

test('historique des réglages : chaque enregistrement garde la version remplacée, relisible par son numéro', async () => {
  const b = baseMemoire();
  const lire = async q => (await appel(b, { query: q })).json();
  let { contenu, version } = await lire('?action=reglage&nom=sejours');
  contenu.sejours[0].chambres[1].prix = 850;
  ({ version } = await (await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'sejours', contenu, version } })).json());
  contenu.sejours[0].chambres[1].prix = 900;
  await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'sejours', contenu, version } });
  const h = await lire('?action=historique&reglage=sejours');
  assert.equal(h.versions.length, 2);
  assert.equal(h.versions[0].par, 'lea');
  assert.equal(h.versions[1].le, null, 'la plus ancienne est la valeur du code');
  const v0 = await lire('?action=reglage&nom=sejours&n=0');
  assert.equal(v0.contenu.sejours[0].chambres[1].prix, 850);
  assert.equal(JSON.parse(b.m.get('site:sejours').value).sejours[0].chambres[1].prix, 900, 'relire une version ne change rien');
  assert.equal((await appel(b, { query: '?action=reglage&nom=sejours&n=7' })).status, 404);
  assert.equal((await appel(b, { query: '?action=historique&reglage=inconnu' })).status, 400);
  assert.equal((await appel(b, { query: '?action=historique&reglage=sejours', jeton: createAdminToken('ed', { role: 'editeur' }) })).status, 403);
});

test('écran Réglages : « Versions précédentes » remet une ancienne version dans le formulaire, sans l’enregistrer', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const base = baseMemoire();
    const p = await ouvrirAdmin(nav, srv, { base });
    p.on('dialog', d => d.accept());
    await p.goto(srv.url + '/admin#/reglages/sejours');
    await deplier(p);
    const prix = '.vz-pan [data-chemin="chambres[1].prix"]', modifier = PC, affiche = '[data-rg-code="PC2026"] .rg-prix > div:nth-child(2) dd';
    await p.click(modifier);
    await p.fill(prix, '899');
    await p.click('.vz-pan [data-ad-action="reglage"]');
    await p.waitForFunction(() => /enregistr/i.test(document.querySelector('.mka-etat')?.textContent || '') && !document.querySelector('.vz-pan')?.open);
    assert.match(await p.textContent(affiche), /899/);
    await p.click('[data-rg-onglet="outils"]');
    await p.click('[data-rg-versions="sejours"]');
    await p.waitForSelector('[data-ad-historique] [data-version="0"] button');
    await p.click('[data-ad-historique] [data-version="0"] button');
    await deplier(p); /* l’onglet Séjours s’ouvre sur la version remise */
    await p.waitForFunction(s => /799/.test(document.querySelector(s)?.textContent), affiche);
    assert.match(await p.textContent('[data-rg-etat]'), /pas encore enregistré/i);
    await p.click(modifier);
    assert.equal(await p.inputValue(prix), '799');
    assert.equal(JSON.parse(base.m.get('site:sejours').value).sejours[0].chambres[1].prix, 899, 'rien n’est écrit avant « Enregistrer »');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  } finally { await nav.close(); srv.close(); }
});

test('historique des réglages : enregistrer sans rien changer n’ajoute pas de version', async () => {
  const b = baseMemoire();
  let { contenu, version } = await (await appel(b, { query: '?action=reglage&nom=sejours' })).json();
  contenu.sejours[0].chambres[1].prix = 850;
  ({ version } = await (await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'sejours', contenu, version } })).json());
  ({ version } = await (await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'sejours', contenu, version } })).json());
  const h = await (await appel(b, { query: '?action=historique&reglage=sejours' })).json();
  assert.equal(h.versions.length, 1);
});

test('historique des réglages : une version demandée par sa date ; liste décalée entre-temps → 409', async () => {
  const b = baseMemoire();
  let { contenu, version } = await (await appel(b, { query: '?action=reglage&nom=sejours' })).json();
  contenu.sejours[0].chambres[1].prix = 850;
  ({ version } = await (await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'sejours', contenu, version } })).json());
  const h1 = await (await appel(b, { query: '?action=historique&reglage=sejours' })).json();
  contenu.sejours[0].chambres[1].prix = 900;
  await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'sejours', contenu, version } });
  const r = await appel(b, { query: `?action=reglage&nom=sejours&n=0&le=${encodeURIComponent(String(h1.versions[0].le))}` });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).erreur, 'historique_change');
});

test('écran Réglages : après un enregistrement, la liste des versions est relue', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const base = baseMemoire();
    const p = await ouvrirAdmin(nav, srv, { base });
    await p.goto(srv.url + '/admin#/reglages/sejours');
    await deplier(p);
    const versions = async sel => { await p.click('[data-rg-onglet="outils"]'); await p.click('[data-rg-versions="sejours"]'); await p.waitForSelector('[data-ad-historique] ' + sel); await p.click('[data-vz-fermer]'); await p.click('[data-rg-onglet="sejours"]'); await deplier(p); };
    const enregistrer = async v => {
      await p.click(PC);
      await p.fill('.vz-pan [data-chemin="chambres[1].prix"]', v);
      await p.click('.vz-pan [data-ad-action="reglage"]');
      await p.waitForFunction(() => !document.querySelector('.vz-pan').open);
    };
    await p.waitForSelector('[data-rg-sejour]');
    await versions('.mka-meta');
    await enregistrer('899'); await versions('[data-version="0"]');
    await enregistrer('950'); await versions('[data-version="1"]');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  } finally { await nav.close(); srv.close(); }
});
