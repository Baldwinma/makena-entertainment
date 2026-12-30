// Images de l'admin : envoi vers l'espace Supabase Storage « site », liste des envois, refus des fichiers douteux.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { traiterImages, nomFichier } from '../netlify/functions/lib/site/images.mjs';
import { imageSure } from '../netlify/functions/lib/site/echappe.mjs';
import { RACINE } from './aide.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const JETON = createAdminToken('lea');
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };

const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(32)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

function stockage(reponses = []) {
  const appels = [];
  const f = async (url, o = {}) => { appels.push({ url, methode: o.method || 'GET', entetes: o.headers || {}, corps: o.body }); const [s, c] = reponses.shift() || [200, {}]; return new Response(typeof c === 'string' ? c : JSON.stringify(c), { status: s }); };
  return { f, appels };
}
const envoi = (corps, { type = 'image/webp', nom = 'Soirée plage', jeton = JETON } = {}) => new Request('https://x/.netlify/functions/admin-images', {
  method: 'POST', body: corps, headers: { authorization: 'Bearer ' + jeton, 'content-type': type, 'x-nom': encodeURIComponent(nom) },
});

test('sans jeton : 401, aucun appel au stockage', async () => {
  const s = stockage();
  const r = await traiterImages(envoi(WEBP, { jeton: 'faux' }), { env: ENV, f: s.f });
  assert.equal(r.status, 401);
  assert.equal(s.appels.length, 0);
});

test('envoi WebP : déposé dans site/envois, adresse publique acceptée par le rendu', async () => {
  const s = stockage([[200, []], [200, { Key: 'site/envois/x.webp' }]]);
  const r = await traiterImages(envoi(WEBP), { env: ENV, f: s.f });
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.match(s.appels[0].url, /\/object\/list\/site$/, 'recherche d’un envoi identique d’abord');
  assert.equal(s.appels[1].methode, 'POST');
  assert.match(s.appels[1].url, /^https:\/\/sb\.test\/storage\/v1\/object\/site\/envois\/\d{4}-\d{2}-soiree-plage-[0-9a-f]{10}\.webp$/);
  assert.equal(s.appels[1].entetes['content-type'], 'image/webp');
  assert.equal(s.appels[1].entetes['x-upsert'], 'false');
  assert.match(d.url, /^https:\/\/sb\.test\/storage\/v1\/object\/public\/site\/envois\//);
  assert.equal(imageSure(d.url, ENV.SUPABASE_URL), d.url);
});

test('PNG accepté ; GIF, faux PNG et fichier trop lourd refusés sans appel au stockage', async () => {
  const ok = stockage([[200, []], [200, {}]]);
  assert.equal((await traiterImages(envoi(PNG, { type: 'image/png' }), { env: ENV, f: ok.f })).status, 200);
  assert.match(ok.appels[1].url, /\.png$/);
  const s = stockage();
  assert.equal((await traiterImages(envoi(PNG, { type: 'image/gif' }), { env: ENV, f: s.f })).status, 415);
  assert.equal((await traiterImages(envoi(Buffer.from('<svg onload=alert(1)>'), { type: 'image/png' }), { env: ENV, f: s.f })).status, 415);
  const lourd = Buffer.concat([WEBP, Buffer.alloc(8 * 1024 * 1024)]);
  assert.equal((await traiterImages(envoi(lourd), { env: ENV, f: s.f })).status, 413);
  assert.equal(s.appels.length, 0);
});

test('espace « site » absent : 503 « espace », message exploitable par l’admin', async () => {
  const s = stockage([[400, { statusCode: '404', error: 'Bucket not found' }], [400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }]]);
  const r = await traiterImages(envoi(WEBP), { env: ENV, f: s.f });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).erreur, 'espace');
  const l = stockage([[400, { statusCode: '404', error: 'Bucket not found' }]]);
  const rl = await traiterImages(new Request('https://x/a?action=liste', { headers: { authorization: 'Bearer ' + JETON } }), { env: ENV, f: l.f });
  assert.deepEqual(await rl.json(), { espace: false, images: [] });
});

test('liste : images envoyées, plus récentes d’abord, avec leur adresse publique', async () => {
  const s = stockage([[200, [{ name: '2026-12-b.webp', created_at: '2026-12-10', metadata: { size: 1200 } }, { name: '.emptyFolderPlaceholder' }]]]);
  const r = await traiterImages(new Request('https://x/a?action=liste', { headers: { authorization: 'Bearer ' + JETON } }), { env: ENV, f: s.f });
  const d = await r.json();
  assert.equal(d.espace, true);
  assert.deepEqual(d.images, [{ url: 'https://sb.test/storage/v1/object/public/site/envois/2026-12-b.webp', nom: '2026-12-b.webp', date: '2026-12-10', video: false }]);
  assert.match(s.appels[0].url, /\/storage\/v1\/object\/list\/site$/);
  assert.equal(JSON.parse(s.appels[0].corps).prefix, 'envois');
});

test('nom de fichier : jamais de dossier ni de caractère spécial', () => {
  for (const n of ['../../etc/passwd', 'Été <b>chaud</b>', '', '   ']) assert.match(nomFichier(n, 'webp', new Date('2026-12-10')), /^2026-12-[a-z0-9-]{1,48}-[0-9a-f]{10}\.webp$/);
});

test('images du site proposées dans l’admin : fichier généré et à jour', () => {
  const p = join(RACINE, 'assets/admin/images-site.json');
  assert.ok(existsSync(p));
  const l = JSON.parse(readFileSync(p, 'utf8'));
  assert.ok(l.length > 20);
  assert.ok(l.every(x => imageSure(x) === '/' + x && existsSync(join(RACINE, x))), 'chaque image est acceptée par le rendu');
  assert.ok(l.includes('images/voyages/afriskii.webp'));
});

test('SQL à appliquer : espace public « site », idempotent, sans toucher aux tables', () => {
  const sql = readFileSync(join(RACINE, 'docs/supabase/a-appliquer.sql'), 'utf8');
  assert.match(sql, /insert into storage\.buckets/i);
  assert.match(sql, /on conflict \(id\) do nothing/i);
  assert.doesNotMatch(sql, /\b(drop|alter|truncate|delete)\b/i);
  assert.doesNotMatch(sql, /create table/i);
});

/* ───────── Dans l'éditeur (navigateur) ───────── */
import { before, after } from 'node:test';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });
const liste = corps => r => (r.request().method() === 'GET' ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(corps) }) : r.fallback());
async function editeur(routes, largeur, api) {
  const p = await ouvrirAdmin(nav, srv, { routes, largeur, api });
  await p.goto(srv.url + '/admin#/page/dc-welcome-party');
  await p.waitForSelector('[data-chemin="photo"]');
  return p;
}

test('choisir une image du site : recherche, clic, champ et vignette à jour, focus rendu', async () => {
  const p = await editeur({ '**/.netlify/functions/admin-images*': liste({ espace: true, images: [] }) });
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-image]');
  await p.fill('#mka-img-cherche', 'voyages/afriskii');
  assert.equal(await p.$$eval('#mka-images [data-image]', l => l.filter(x => x.offsetParent).length), 1);
  await p.click('[data-image="images/voyages/afriskii.webp"]');
  assert.equal(await p.isHidden('#mka-images'), true);
  assert.equal(await p.inputValue('[data-chemin="photo"]'), 'images/voyages/afriskii.webp');
  assert.match(await p.getAttribute('.mka-champ:has([data-chemin="photo"]) .mka-vignette', 'src'), /\/images\/voyages\/afriskii\.webp$/);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.imageChoisir), 'photo');
  assert.deepEqual(p.errs, []);
});

test('envoyer une image : description facultative, convertie en WebP, adresse et description reportées', async () => {
  let recu = null;
  const p = await editeur({ '**/.netlify/functions/admin-images*': async r => {
    const q = r.request();
    if (q.method() === 'GET') return r.fulfill({ contentType: 'application/json', body: '{"espace":true,"images":[]}' });
    recu = { type: q.headers()['content-type'], nom: decodeURIComponent(q.headers()['x-nom']), octets: q.postDataBuffer() };
    r.fulfill({ contentType: 'application/json', body: '{"ok":true,"url":"https://sb.test/storage/v1/object/public/site/envois/2026-12-brunch-abc123.webp"}' });
  } });
  await p.fill('[data-chemin="photo_alt"]', '');
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#mka-images:not([hidden])');
  await p.setInputFiles('#mka-img-fichier', join(RACINE, 'images/logo-transparent.png'));
  assert.equal(await p.$$eval('#mka-img-desc[required]', l => l.length), 0, 'description facultative');
  await p.fill('#mka-img-desc', 'Brunch au bord de l’eau');
  await p.click('[data-image-envoyer]');
  await p.waitForSelector('#mka-images', { state: 'hidden' });
  assert.equal(recu.type, 'image/webp');
  assert.equal(recu.nom, 'Brunch au bord de l’eau');
  assert.equal(recu.octets.subarray(8, 12).toString(), 'WEBP');
  assert.equal(await p.inputValue('[data-chemin="photo"]'), 'https://sb.test/storage/v1/object/public/site/envois/2026-12-brunch-abc123.webp');
  assert.equal(await p.inputValue('[data-chemin="photo_alt"]'), 'Brunch au bord de l’eau');
  assert.match(await p.getAttribute('.mka-champ:has([data-chemin="photo"]) .mka-vignette', 'src'), /^https:\/\/sb\.test\//);
});

test('espace absent : explication claire, envoi désactivé, images du site toujours proposées', async () => {
  const p = await editeur({ '**/.netlify/functions/admin-images*': liste({ espace: false, images: [] }) });
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-image]');
  assert.match(await p.textContent('#mka-images'), /a-appliquer\.sql/);
  assert.equal(await p.isDisabled('[data-image-envoyer]'), true);
  assert.ok((await p.$$('#mka-images [data-image]')).length > 20);
  await p.keyboard.press('Escape');
  assert.equal(await p.isHidden('#mka-images'), true);
});

test('fichier trop lourd ou d’un autre type : refusé avant tout envoi, avec la raison', async () => {
  let envois = 0;
  const p = await editeur({ '**/.netlify/functions/admin-images*': r => { if (r.request().method() === 'POST') envois++; r.fulfill({ contentType: 'application/json', body: '{"espace":true,"images":[]}' }); } });
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#mka-images:not([hidden])');
  await p.setInputFiles('#mka-img-fichier', { name: 'gros.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(9 * 1024 * 1024) });
  assert.match(await p.textContent('#err-ad-img-fichier'), /8 Mo/);
  await p.setInputFiles('#mka-img-fichier', { name: 'anim.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
  assert.match(await p.textContent('#err-ad-img-fichier'), /JPEG, PNG ou WebP/);
  await p.fill('#mka-img-desc', 'x');
  await p.click('[data-image-envoyer]');
  assert.equal(envois, 0);
});

for (const largeur of [375, 1280]) test(`sélecteur d’images sans débordement à ${largeur}px`, async () => {
  const p = await editeur({ '**/.netlify/functions/admin-images*': liste({ espace: true, images: [] }) }, largeur);
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-image]');
  assert.equal(await p.evaluate(() => { const e = document.querySelector('#mka-images'); return e.scrollWidth > e.clientWidth || document.documentElement.scrollWidth > document.documentElement.clientWidth; }), false);
});

test('taille annoncée trop grande : 413 sans lire le corps', async () => {
  const s = stockage();
  const req = new Request('https://x/.netlify/functions/admin-images', { method: 'POST', body: WEBP,
    headers: { authorization: 'Bearer ' + JETON, 'content-type': 'image/webp', 'content-length': String(9 * 1024 * 1024) } });
  let lu = false;
  const espion = new Proxy(req, { get: (o, k) => { if (k === 'arrayBuffer') lu = true; const v = Reflect.get(o, k, o); return typeof v === 'function' ? v.bind(o) : v; } });
  assert.equal((await traiterImages(espion, { env: ENV, f: s.f })).status, 413);
  assert.equal(lu, false);
});

test('plafond serveur sous la limite Netlify (~4,5 Mo de binaire) : 5 Mo refusés', async () => {
  const s = stockage();
  assert.equal((await traiterImages(envoi(Buffer.concat([WEBP, Buffer.alloc(5 * 1024 * 1024)])), { env: ENV, f: s.f })).status, 413);
});

test('envoi d’image avec une session expirée : fenêtre fermée, écran de connexion, saisie de la page gardée', async () => {
  const p = await editeur({ '**/.netlify/functions/admin-images*': r => {
    if (r.request().method() === 'GET') return r.fulfill({ contentType: 'application/json', body: '{"espace":true,"images":[]}' });
    r.fulfill({ status: 401, contentType: 'application/json', body: '{"erreur":"connexion"}' });
  } }, undefined, async q => (/action=moi/.test(q.url()) ? { status: 401, contentType: 'application/json', body: '{"erreur":"connexion"}' } : null));
  await p.fill('[data-chemin="photo_alt"]', 'Texte en cours');
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#mka-images:not([hidden])');
  await p.setInputFiles('#mka-img-fichier', join(RACINE, 'images/logo-transparent.png'));
  await p.fill('#mka-img-desc', 'Une photo');
  await p.click('[data-image-envoyer]');
  await p.waitForSelector('#mka-login');
  assert.equal(await p.isHidden('#mka-images'), true);
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('mk-admin-reprise')).length), 1, 'saisie gardée');
});
