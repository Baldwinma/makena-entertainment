// Petites vidéos muettes dans les galeries (accueil « Content from past events », The vibe, mur photos des formulaires) :
// envoyées depuis l'admin (MP4 ou WebM, 4 Mo au plus, signature vérifiée), lues sans son, en boucle, seulement à l'écran,
// jamais en mouvement réduit ; la photo reste l'affiche et la solution de repli.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { chromium, serveur, horsLigne, RACINE } from './aide.mjs';
import { traiterImages } from '../netlify/functions/lib/site/images.mjs';
import { videoSure, imageSure } from '../netlify/functions/lib/site/echappe.mjs';
import { valider, completer } from '../netlify/functions/lib/site/champs.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
process.env.SUPABASE_URL = 'https://sb.test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const JETON = createAdminToken('lea');
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };
const WEBM = readFileSync(join(RACINE, 'tests/fixtures/court.webm'));
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(64)]);
const VIDEO = 'https://sb.test/storage/v1/object/public/site/envois/2026-12-soiree-abc123.webm';

const stockage = () => { const appels = []; return { appels, f: async (url, o = {}) => { appels.push({ url, entetes: o.headers || {} }); return new Response('{}', { status: 200 }); } }; };
const envoi = (corps, type) => new Request('https://x/.netlify/functions/admin-images', { method: 'POST', body: corps, headers: { authorization: 'Bearer ' + JETON, 'content-type': type, 'x-nom': 'Soirée plage' } });

test('envoi : MP4 et WebM acceptés tels quels, faux MP4 et vidéo de plus de 4 Mo refusés', async () => {
  const s = stockage();
  const envois = () => s.appels.filter(x => !x.url.includes('/object/list/')); // la recherche d'un envoi identique précède chaque envoi
  const a = await traiterImages(envoi(MP4, 'video/mp4'), { env: ENV, f: s.f });
  assert.equal(a.status, 200); assert.match(envois()[0].url, /\/site\/envois\/[\w-]+\.mp4$/); assert.equal(envois()[0].entetes['content-type'], 'video/mp4');
  const b = await traiterImages(envoi(WEBM, 'video/webm'), { env: ENV, f: s.f });
  assert.equal(b.status, 200); assert.match(envois()[1].url, /\.webm$/);
  assert.equal(videoSure((await b.json()).url, ENV.SUPABASE_URL) !== null, true);
  const n = s.appels.length;
  assert.equal((await traiterImages(envoi(Buffer.from('pas une vidéo, vraiment'), 'video/mp4'), { env: ENV, f: s.f })).status, 415);
  assert.equal((await traiterImages(envoi(Buffer.concat([MP4, Buffer.alloc(4 * 1024 * 1024)]), 'video/mp4'), { env: ENV, f: s.f })).status, 413);
  assert.equal(s.appels.length, n);
});

test('liste de l’admin : les vidéos envoyées sont proposées, marquées comme vidéos', async () => {
  const f = async () => new Response(JSON.stringify([{ name: 'a.webp', created_at: '2026-12-01' }, { name: 'b.mp4', created_at: '2026-12-02' }]), { status: 200 });
  const r = await traiterImages(new Request('https://x/.netlify/functions/admin-images?action=liste', { headers: { authorization: 'Bearer ' + JETON } }), { env: ENV, f });
  const d = await r.json();
  assert.deepEqual(d.images.map(i => [i.nom, !!i.video]), [['a.webp', false], ['b.mp4', true]]);
});

test('adresse de vidéo : seulement MP4/WebM du dépôt ou de l’espace « site » ; jamais comme image', () => {
  assert.equal(videoSure(VIDEO, ENV.SUPABASE_URL), VIDEO);
  assert.equal(videoSure('images/videos/soiree.mp4', ENV.SUPABASE_URL), '/images/videos/soiree.mp4');
  for (const v of ['https://evil.test/a.mp4', 'javascript:alert(1)', 'images/x.webp', VIDEO.replace('.webm', '.webp'), 'images/../x.mp4', '']) assert.equal(videoSure(v, ENV.SUPABASE_URL), null, v);
  assert.equal(imageSure(VIDEO, ENV.SUPABASE_URL), null, 'une vidéo n’est pas une image');
});

test('admin : chaque galerie propose une vidéo facultative à côté de la photo', () => {
  const champ = (m, cle) => MODELES[m].schema.find(c => c.cle === cle).champs.find(c => c.cle === 'video');
  for (const [m, cle] of [['accueil', 'galerie'], ['festival', 'galerie'], ['formulaire', 'photos']]) {
    const c = champ(m, cle);
    assert.ok(c, `${m}.${cle}`); assert.equal(c.type, 'video'); assert.ok(!c.requis);
  }
  const g = MODELES.accueil.schema.find(c => c.cle === 'galerie');
  assert.equal(valider([{ type: 'liste', cle: 'g', champs: g.champs }], { g: [{ photo: 'images/a.webp', alt: 'x', video: 'https://evil.test/a.mp4' }] }).ok, false, 'vidéo étrangère refusée');
});

let srv, b;
const contenu = completer(MODELES.accueil.schema, DEFAUTS.accueil);
contenu.galerie = contenu.galerie.map((g, i) => (i === 0 ? { ...g, video: VIDEO } : g));
before(async () => { srv = await serveur(async k => (k === 'site:page:en:accueil' ? JSON.stringify(contenu) : null)); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async o => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx);
  await ctx.route('https://sb.test/**', r => r.fulfill({ status: 200, contentType: 'video/webm', body: WEBM }));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/'); return p;
};

test('accueil : la vidéo remplace la photo, muette, en boucle, sans contrôles ; lue une fois à l’écran', async () => {
  const p = await ouvrir();
  const v = await p.$eval('#galerie .cf-c video', x => ({ m: x.muted, l: x.loop, i: x.playsInline, c: x.controls, a: x.autoplay, poster: x.getAttribute('poster'), attente: x.dataset.poster, pre: x.preload, src: x.getAttribute('src') }));
  assert.deepEqual({ m: v.m, l: v.l, i: v.i, c: v.c, a: v.a, pre: v.pre }, { m: true, l: true, i: true, c: false, a: false, pre: 'none' });
  /* l'affiche (la photo) ne se télécharge qu'en approchant, comme la photo qu'elle couvre (LCP du téléphone) */
  assert.ok(!v.poster && v.attente, 'affiche différée hors écran'); assert.equal(v.src, VIDEO);
  assert.equal(await p.$eval('#galerie .cf-c video', x => x.paused), true, 'rien ne joue hors écran');
  await p.locator('#galerie').scrollIntoViewIfNeeded();
  await p.waitForFunction(() => document.querySelector('#galerie .cf-c video').getAttribute('poster'), null, { timeout: 5000 });
  await p.waitForFunction(() => !document.querySelector('#galerie .cf-c video').paused, null, { timeout: 5000 });
  assert.deepEqual(p.errs, []);
});

test('accueil : une vidéo est lue en entier avant de passer à la photo suivante', async () => {
  const p = await ouvrir();
  await p.$eval('#galerie .cf-c video', v => { v.playbackRate = .1; v.addEventListener('ratechange', () => { if (v.playbackRate !== .1) v.playbackRate = .1; }); window.__tours = 0; let av = 0; v.addEventListener('timeupdate', () => { if (v.currentTime < av) window.__tours++; av = v.currentTime; }); });
  await p.locator('#galerie').scrollIntoViewIfNeeded();
  await p.waitForFunction(() => { const v = document.querySelector('#galerie .cf-c video'); return !v.paused && v.currentTime > 0; }, null, { timeout: 5000 });
  const actif = () => p.evaluate(() => [...document.querySelectorAll('#galerie .cf-c')].findIndex(c => c.getAttribute('aria-current') === 'true'));
  const duree = await p.$eval('#galerie .cf-c video', v => v.duration / .1 * 1000);
  assert.ok(duree > 4500, 'vidéo ralentie plus longue que le temps d’une photo : ' + duree);
  await p.waitForTimeout(2800);
  assert.equal(await actif(), 0, 'la vidéo n’est pas coupée au bout de 2 secondes');
  await p.waitForFunction(() => document.querySelector('#galerie .cf-c').getAttribute('aria-current') !== 'true', null, { timeout: duree + 4000 });
  assert.ok(await p.evaluate(() => window.__tours) >= 1, 'la vidéo est allée au bout');
  assert.deepEqual(p.errs, []);
});

test('mouvement réduit : la vidéo reste à l’arrêt sur sa photo', async () => {
  const p = await ouvrir({ reducedMotion: 'reduce' });
  await p.locator('#galerie').scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
  assert.equal(await p.$eval('#galerie .cf-c video', x => x.paused), true);
});

/* ───────── Dans l'éditeur ───────── */
import { ouvrirAdmin } from './aide-admin.mjs';
test('admin : « Choisir une vidéo » ne propose que des vidéos, envoie la vidéo sans son (WebM) et remplit le champ', async () => {
  let recu = null;
  const p = await ouvrirAdmin(b, srv, { routes: { '**/.netlify/functions/admin-images*': async r => {
    const q = r.request();
    if (q.method() === 'GET') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ espace: true, images: [{ url: 'https://sb.test/storage/v1/object/public/site/envois/a.webp', nom: 'a.webp' }, { url: VIDEO, nom: '2026-12-soiree-abc123.webm', video: true }] }) });
    recu = { type: q.headers()['content-type'], octets: q.postDataBuffer() };
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, url: VIDEO.replace('abc123', 'def456') }) });
  }, 'https://sb.test/**': r => r.fulfill({ status: 200, contentType: 'video/webm', body: WEBM }) } });
  await p.goto(srv.url + '/admin#/page/accueil');
  await p.waitForSelector('[data-chemin="galerie[0].photo"]', { state: 'attached' });
  await p.evaluate(() => { document.querySelector('[data-chemin="galerie[0].video"]').closest('details').open = true; });
  await p.click('[data-video-choisir="galerie[0].video"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-image]');
  assert.equal(await p.getAttribute('#mka-img-fichier', 'accept'), 'video/mp4,video/webm,video/quicktime');
  assert.deepEqual(await p.$$eval('#mka-images [data-image]', l => l.map(x => x.dataset.image)), [VIDEO], 'seulement les vidéos');
  await p.setInputFiles('#mka-img-fichier', join(RACINE, 'tests/fixtures/court.webm'));
  await p.fill('#mka-img-desc', 'Danse sur le bateau');
  await p.click('[data-image-envoyer]');
  await p.waitForSelector('#mka-images', { state: 'hidden' });
  assert.equal(recu.type, 'video/webm');
  assert.ok(recu.octets.length > 0 && !recu.octets.includes(Buffer.from('A_OPUS')), 'vidéo réencodée, sans piste son');
  assert.equal(await p.inputValue('[data-chemin="galerie[0].video"]'), VIDEO.replace('abc123', 'def456'));
  assert.equal(await p.getAttribute('.mka-champ:has([data-chemin="galerie[0].video"]) video.mka-vignette', 'src'), VIDEO.replace('abc123', 'def456'));
  await p.click('[data-image-choisir="galerie[0].photo"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-image]');
  assert.ok((await p.$$eval('#mka-images [data-image]', l => l.map(x => x.dataset.image))).every(u => !/\.(mp4|webm)$/.test(u)), 'pas de vidéo parmi les images');
  assert.deepEqual(p.errs, []);
});

test('CSP de l’admin : les vidéos de l’espace « site » se lisent dans l’éditeur et l’aperçu', () => {
  const h = readFileSync(join(RACINE, '_headers'), 'utf8');
  const csp = [...h.matchAll(/^\/admin\S*\n\s+Content-Security-Policy: (.+)$/gm)].map(m => m[1]);
  assert.equal(csp.length, 2);
  for (const c of csp) assert.match(c, /media-src 'self' blob: https:;/);
});
