// Vérification Google Search Console : code réglé dans l'Admin (Commun › Google), balise posée dans le <head> de chaque page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu, enVente } from './aide.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

const CODE = 'yBpuUzDXCjU8nNPFwSTHvBLBMgnTwze81XJvWHx8y0E';
const avecGoogle = google => async k => (k === 'site:page:en:commun' ? JSON.stringify({ ...DEFAUTS.commun, google }) : enVente(k));
const BALISE = new RegExp(`<meta name="google-site-verification" content="${CODE}">`);

test('par défaut : balise Google Search Console de Makena sur l’accueil et les autres pages', async () => {
  for (const c of ['/', '/portimao']) assert.match(await rendu(c), BALISE, c);
});

test('Commun enregistré sans groupe Google (ancien contenu) : le code par défaut est posé', async () => {
  const { google, ...ancien } = DEFAUTS.commun;
  assert.match(await rendu('/', async k => (k === 'site:page:en:commun' ? JSON.stringify(ancien) : enVente(k))), BALISE);
});

test('code douteux ou vidé dans l’Admin : aucune balise', async () => {
  assert.doesNotMatch(await rendu('/', avecGoogle({ verification: 'x"><script>' })), /google-site-verification/);
  assert.doesNotMatch(await rendu('/', avecGoogle({ verification: '' })), /google-site-verification/);
});

test('fichier de vérification Google à la racine du site, contenu attendu par Search Console', async () => {
  const { readFile } = await import('node:fs/promises');
  const t = await readFile(new URL('../google319618469c6aff17.html', import.meta.url), 'utf8');
  assert.equal(t.trim(), 'google-site-verification: google319618469c6aff17.html');
});
