// Pages : « Reprendre les textes du site » remplace dans les pages publiées (et brouillons) un texte resté à une
// ancienne version du dépôt par le texte actuel ; les textes écrits dans l'admin et les réglages ne bougent pas.
import './horloge.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANCIENS } from '../netlify/functions/lib/site/anciens.gen.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

const ID = 'portimao-2027-welcome-party';
const [VIEUX, NEUF] = ANCIENS[ID].find(([a]) => a.startsWith('Every Afronation week'));
const LIEN = ANCIENS[ID].find(([a]) => a === '/afronation');

/** Une page publiée « ancienne » : texte du dépôt d'avant, lien d'avant, un réglage et un texte de l'admin. */
function pagePubliee() {
  const c = structuredClone(DEFAUTS[ID]);
  const chercher = (o, v, f) => { for (const [k, x] of Object.entries(o)) { if (x === v) { f(o, k); return true; } if (x && typeof x === 'object' && chercher(x, v, f)) return true; } return false; };
  assert.ok(chercher(c, NEUF, (o, k) => { o[k] = VIEUX; }), 'texte actuel présent dans le dépôt');
  if (LIEN) assert.ok(chercher(c, LIEN[1], (o, k) => { o[k] = LIEN[0]; }));
  c.landing = true;
  c.titre_admin_test = 'Mon texte écrit dans Admin, gardé tel quel';
  return c;
}

async function appel(base, methode, corps, query = '?action=reprise') {
  const { createAdminToken } = await import('./aide-admin.mjs');
  const { traiter } = await import('../netlify/functions/lib/site/admin.mjs');
  const purges = [];
  const r = await traiter(new Request('http://x/.netlify/functions/admin-site' + query, {
    method: methode, headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: corps ? JSON.stringify(corps) : undefined,
  }), { base, purger: async t => { purges.push(...t); return true; } });
  return { statut: r.status, corps: await r.json(), purges };
}

test('anciens textes : chaque texte actuel repris existe encore dans le dépôt (sinon relancer outils/site/anciens.mjs)', () => {
  const tous = id => { const s = new Set(); (function f(v) { if (typeof v === 'string') s.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(f); })(DEFAUTS[id]); return s; };
  for (const [id, l] of Object.entries(ANCIENS)) {
    const s = tous(id);
    for (const [, neuf] of l) assert.ok(s.has(neuf), `${id} : texte actuel introuvable, relancer outils/site/anciens.mjs`);
  }
});

test('reprise : aperçu puis application (publiée + brouillon), réglages et textes admin gardés, historique, cache', async () => {
  const { baseMemoire } = await import('./aide-admin.mjs');
  const base = baseMemoire();
  await base.ecrire(`site:page:en:${ID}`, JSON.stringify(pagePubliee()), { version: null, qui: 'ancien' });
  await base.ecrire(`site:brouillon:en:${ID}`, JSON.stringify(pagePubliee()), { version: null, qui: 'ancien' });
  await base.ecrire('site:page:en:privacy', JSON.stringify(DEFAUTS.privacy), { version: null, qui: 'ancien' });

  const ap = await appel(base, 'GET');
  assert.equal(ap.statut, 200);
  const ligne = ap.corps.pages.find(p => p.id === ID);
  assert.ok(ligne && ligne.textes >= (LIEN ? 2 : 1), JSON.stringify(ap.corps));
  assert.ok(!ap.corps.pages.some(p => p.id === 'privacy'), 'page déjà à jour non listée');
  assert.equal(JSON.parse(base.m.get(`site:page:en:${ID}`).value).landing, true, "l'aperçu n'écrit rien");
  assert.ok(base.m.get(`site:page:en:${ID}`).value.includes(JSON.stringify(VIEUX)));

  const r = await appel(base, 'POST', { action: 'reprise' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.ok(r.corps.textes >= ligne.textes);
  assert.ok(r.purges.includes('site'));
  for (const k of [`site:page:en:${ID}`, `site:brouillon:en:${ID}`]) {
    const c = JSON.parse(base.m.get(k).value);
    const texte = JSON.stringify(c);
    assert.ok(texte.includes(JSON.stringify(NEUF)) && !texte.includes(JSON.stringify(VIEUX)), k);
    if (LIEN) assert.ok(!texte.includes('"/afronation"'), k);
    assert.equal(c.landing, true);
    assert.equal(c.titre_admin_test, 'Mon texte écrit dans Admin, gardé tel quel');
  }
  assert.equal(base.m.get(`site:page:en:${ID}`).updated_by, 'lea');
  /* l'ancienne version publiée reste dans l'historique (retour arrière possible) */
  const h = JSON.parse(base.m.get(`site:historique:en:${ID}`).value);
  assert.ok(JSON.stringify(h[0].contenu).includes(JSON.stringify(VIEUX)));

  /* deuxième passage : plus rien à reprendre */
  assert.equal((await appel(base, 'GET')).corps.pages.length, 0);
  const r2 = await appel(base, 'POST', { action: 'reprise' });
  assert.equal(r2.corps.textes, 0);
});

test('reprise : texte ancien enregistré avec des accents décomposés (NFD) aussi repris', async () => {
  const { reprendreTextes } = await import('../netlify/functions/lib/site/admin.mjs');
  const [vieux, neuf] = ANCIENS[ID].find(([a]) => a.includes('ã'));
  const r = reprendreTextes({ a: vieux.normalize('NFD') }, new Map([[vieux.normalize('NFC'), neuf]]));
  assert.deepEqual(r, { contenu: { a: neuf }, n: 1 });
});

test('reprise : refusée au rôle accueil', async () => {
  const { baseMemoire, createAdminToken } = await import('./aide-admin.mjs');
  const { traiter } = await import('../netlify/functions/lib/site/admin.mjs');
  const base = baseMemoire();
  const comptes = [{ nom: 'zoe', role: 'accueil', hash: 'x' }];
  await base.ecrire('site:comptes', JSON.stringify(comptes), { version: null, qui: 't' });
  const r = await traiter(new Request('http://x/.netlify/functions/admin-site?action=reprise', { headers: { authorization: 'Bearer ' + createAdminToken('zoe', { role: 'accueil' }) } }), { base, purger: async () => true });
  assert.equal(r.status, 403);
});

let srv, b;
before(async () => { const a = await import('./aide.mjs'); srv = await a.serveur(); b = await a.chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });

for (const largeur of [375, 1280]) test(`bouton Pages « Reprendre les textes du site » (${largeur})`, async () => {
  const { ouvrirAdmin, baseMemoire } = await import('./aide-admin.mjs');
  const base = baseMemoire();
  await base.ecrire(`site:page:en:${ID}`, JSON.stringify(pagePubliee()), { version: null, qui: 'ancien' });
  const p = await ouvrirAdmin(b, srv, { largeur, base, langue: 'fr', routes: { '**/*?apercu=1': r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' }) } });
  await p.goto(srv.url + '/admin#/');
  if (largeur < 1024) await p.click('[data-pg-liste]'); /* téléphone : la liste complète est derrière la loupe */
  const bt = p.locator('[data-ad-reprise]');
  await bt.waitFor();
  const boite = await bt.boundingBox();
  assert.ok(boite.height >= 44, 'cible 44 px');
  /* annuler : rien n'est écrit */
  await bt.click();
  assert.match(await p.getAttribute('[data-pg-oui]', 'class'), /vz-bt--mal/, 'bouton à fort impact en rouge');
  await p.click('[data-pg-non]');
  await p.waitForFunction(() => !document.querySelector('[data-ad-reprise]')?.disabled);
  assert.ok(base.m.get(`site:page:en:${ID}`).value.includes(JSON.stringify(VIEUX)));
  await bt.click();
  const message = await p.textContent('[data-pg-confirmer]');
  await p.click('[data-pg-oui]');
  await p.waitForSelector('.mka-etat--ok');
  assert.match(message, /1 page/);
  assert.ok(!base.m.get(`site:page:en:${ID}`).value.includes(JSON.stringify(VIEUX)));
  assert.match(await p.textContent('.mka-etat'), /mis à jour/i);
  /* plus rien à reprendre : message sans boîte de confirmation */
  await bt.click();
  await p.waitForFunction(() => /déjà à jour/i.test(document.querySelector('.mka-etat')?.textContent || ''));
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
