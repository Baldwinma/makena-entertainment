// Médias : savoir quels fichiers servent sur le site (étiquette « Utilisée »), côté serveur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { RACINE } from './aide.mjs';
import { traiterImages } from '../netlify/functions/lib/site/images.mjs';
import { usagesDe, lieuxDe } from '../netlify/functions/lib/site/images-usages.mjs';
import { IMAGES_CODE } from '../netlify/functions/lib/site/defauts.gen.mjs';

process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = createRequire(import.meta.url)('../netlify/functions/lib/admin-auth.js');
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };
const SB = 'https://sb.test/storage/v1/object/public/site/envois/';
const index = [{ id: 'accueil', titre: 'Home' }, { id: 'paris', titre: 'Paris' }];
const page = (id, value) => ({ key: `site:page:en:${id}`, value });

test('envois : page en ligne, brouillon et réglage ; jamais deux fois la même page', () => {
  const { usages, titres } = usagesDe([
    page('accueil', { a: SB + 'a.webp', b: [{ photo: SB + 'a.webp' }] }), page('paris', {}),
    { key: 'site:brouillon:en:accueil', value: JSON.stringify({ x: SB + 'a.webp' }) },
    { key: 'site:brouillon:en:paris', value: { x: SB + 'b.mp4' } },
    { key: 'site:emails', value: { logo: SB + 'c.png' } },
  ], { index, defauts: {}, code: [] });
  assert.deepEqual(usages, { 'a.webp': ['accueil'], 'b.mp4': ['brouillon:paris'], 'c.png': ['emails'] });
  assert.deepEqual(titres, { accueil: 'Home', paris: 'Paris' });
});

test('photos du site : le contenu du dépôt compte seulement si la page n’a pas été enregistrée ; code et version 800 px comptés', () => {
  const defauts = { accueil: { p: 'images/vieille.webp' }, paris: { p: '/images/paris-800.webp' }, retiree: { p: 'images/nulle-part.webp' }, commun: { l: 'images/logo.png' } };
  const { usages } = usagesDe([page('accueil', { p: 'images/neuve.webp' })], { index, defauts, code: ['images/fond.jpg'] });
  assert.deepEqual(usages, { 'images/neuve.webp': ['accueil'], 'images/paris.webp': ['paris'], 'images/logo.png': ['commun'], 'images/fond.jpg': ['modele'] });
});

test('soirées de Portimão 2027 : la page Links montre leur photo jumelle, comptée utilisée', () => {
  const { usages } = usagesDe([page('paris', { p: 'images/festival/portimao-2027/red-flag-party.webp' })], { index, defauts: {}, code: [] });
  assert.deepEqual(usages['images/liens/soirees/red-flag-party.webp'], ['liens']);
});

test('l’index enregistré dans l’Admin remplace celui du dépôt', () => {
  const { usages, titres } = usagesDe([{ key: 'site:index', value: JSON.stringify([{ id: 'neuve', titre: 'Neuve', modele: 'simple', chemin: '/n' }]) }], { index, defauts: { neuve: { p: 'images/n.webp' }, paris: { p: 'images/p.webp' } }, code: [] });
  assert.deepEqual(usages, { 'images/n.webp': ['neuve'] }); assert.deepEqual(titres, { neuve: 'Neuve' });
});

test('page enregistrée absente de la liste (Links ajoutée par le code) : son nom, pas « Réglages »', () => {
  const { titres } = usagesDe([{ key: 'site:index', value: JSON.stringify([{ id: 'paris', titre: 'Paris', modele: 'festival', chemin: '/paris' }]) }, page('paris', { p: 'images/festival/portimao-2027/red-flag-party.webp' }), page('vieille', { nom: 'Vieille soirée' })],
    { index: [...index, { id: 'liens', titre: 'Links' }], defauts: {}, code: [] });
  assert.deepEqual(titres, { liens: 'Links', paris: 'Paris', vieille: 'Vieille soirée' });
});

test('endroit exact : page, champ, élément et section ; page retirée et réglage nommés', () => {
  const ix = [{ id: 'portimao', titre: 'Portimão', modele: 'festival', statut: 'publie' }, { id: 'amapiano', titre: 'Amapiano', modele: 'evenement', statut: 'publie' }];
  const l = lieuxDe([
    page('portimao', { evenements: [{ nom: 'Brunch', photo: SB + 'a.webp' }] }), page('amapiano', { photo: SB + 'a.webp', seo_image: SB + 'a.webp' }),
    page('vieille', { nom: 'Vieille', photo: SB + 'a.webp' }), { key: 'site:groupe:code-prive', value: { x: SB + 'a.webp' } }, { key: 'site:brouillon:en:amapiano', value: { photo: SB + 'b.webp' } },
  ], { index: ix, defauts: {} });
  assert.deepEqual(l['a.webp'].map(x => [x.ou, x.page, x.etat, x.element, x.champ.fr]), [
    ['portimao', 'portimao', '', 'Brunch', 'Programme de cette édition › Photo (sans texte)'], ['amapiano', 'amapiano', '', '', 'Affiche ou photo'], ['amapiano', 'amapiano', '', '', 'Image de partage (facultatif)'],
    ['vieille', null, 'absente', '', 'photo'], ['groupe', null, '', '', 'x']]);
  assert.equal(l['a.webp'][1].section, 3); assert.equal(l['b.webp'][0].etat, 'brouillon');
  assert.doesNotMatch(JSON.stringify(l), /code-prive/);
});

const demande = jeton => new Request('https://x/a?action=usages', { headers: { authorization: 'Bearer ' + jeton } });
test('action usages : lit les réglages sans l’historique, ne renvoie que des noms ; panne = 503 ; sans jeton = 401', async () => {
  const urls = [], f = ok => async url => { urls.push(decodeURIComponent(url)); return url.includes('app_settings') ? new Response(JSON.stringify([page('accueil', { p: SB + 'a.webp', secret: 'motdepasse' })]), { status: ok ? 200 : 500 }) : new Response('[]'); };
  const r = await traiterImages(demande(createAdminToken('lea')), { env: ENV, f: f(true) }), texte = await r.text();
  assert.equal(r.status, 200); assert.deepEqual(JSON.parse(texte).usages['a.webp'], ['accueil']); assert.doesNotMatch(texte, /motdepasse/);
  assert.ok(urls.some(u => /key=not\.like\.site:historique:\*/.test(u)));
  assert.equal((await traiterImages(demande(createAdminToken('lea')), { env: ENV, f: f(false) })).status, 503);
  assert.equal((await traiterImages(demande('faux'), { env: ENV, f: f(true) })).status, 401);
});

test('images citées par le code : liste générée, fichiers réels, sans les maquettes', () => {
  assert.ok(IMAGES_CODE.length > 5); assert.ok(IMAGES_CODE.includes('images/liens/paris.webp')); assert.ok(IMAGES_CODE.includes('images/accueil/hero.webp'));
  assert.ok(IMAGES_CODE.every(x => existsSync(join(RACINE, x))));
});
