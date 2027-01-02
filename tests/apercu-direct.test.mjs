// Aperçu en direct de l'éditeur : la page est rendue avec le contenu en cours de saisie (POST ?apercu=1), sans rien enregistrer.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import page from '../netlify/functions/page.mjs';
import { chargerPage } from '../netlify/functions/lib/site/contenu.mjs';

process.env.ADMIN_SESSION_SECRET ||= 's';
const vide = async () => null;
const jeton = async () => 'Bearer ' + (await import('../netlify/functions/lib/admin-auth.js')).default.createAdminToken('lea');
const poster = (chemin, corps, h = {}) => new Request('https://makenaevents.com' + chemin, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) });

test('aperçu direct : rendu avec le contenu envoyé, privé, rien écrit', async () => {
  const { contenu } = await chargerPage({ chemin: '/portimao', lireReglage: vide });
  const ecrits = [];
  const lire = async k => { ecrits.push(k); return null; };
  const r = await page(poster('/portimao?apercu=1', { contenu: { ...contenu, titre: 'Titre en cours de saisie' } }, { authorization: await jeton() }), {}, lire);
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Titre en cours de saisie/);
  assert.match(r.headers.get('cache-control'), /private, no-store/);
  assert.match(r.headers.get('netlify-cdn-cache-control'), /no-store|private/);
});

test('aperçu direct : sans session 401 ; sans ?apercu=1 405 ; JSON illisible 400 ; trop gros 413', async () => {
  assert.equal((await page(poster('/portimao?apercu=1', { contenu: {} }), {}, vide)).status, 401);
  assert.equal((await page(poster('/portimao', { contenu: {} }), {}, vide)).status, 405);
  assert.equal((await page(poster('/portimao?apercu=1', '{pas du json', { authorization: await jeton() }), {}, vide)).status, 400);
  const gros = JSON.stringify({ contenu: { titre: 'x'.repeat(700_000) } });
  assert.equal((await page(poster('/portimao?apercu=1', gros, { authorization: await jeton() }), {}, vide)).status, 413);
});

test('aperçu direct : page inconnue 404', async () => {
  assert.equal((await page(poster('/nexiste-pas?apercu=1', { contenu: {} }, { authorization: await jeton() }), {}, vide)).status, 404);
});
