// Audit BeaverCheck du 16/12/2026 : chaque point corrigé dans le code a son contrôle ici.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { RACINE, rendu, serveur, chromium, horsLigne } from './aide.mjs';

const lire = f => readFileSync(join(RACINE, f), 'utf8');
async function reponse(chemin) {
  const { default: page } = await import('../netlify/functions/page.mjs');
  return page(new Request('https://makenaevents.com' + chemin), {}, async () => null);
}

test('en-têtes des pages : Permissions-Policy, COOP, HSTS sous-domaines, form-action, langue', async () => {
  const r = await reponse('/');
  const pp = r.headers.get('permissions-policy') || '';
  for (const f of ['camera=()', 'microphone=()', 'geolocation=(self)', 'usb=()']) assert.ok(pp.includes(f), `Permissions-Policy : ${f}`);
  assert.match(pp, /payment=\(self "https:\/\/js\.stripe\.com"/, 'Apple/Google Pay (Stripe) toujours permis');
  assert.equal(r.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  assert.match(r.headers.get('strict-transport-security') || '', /max-age=31536000; includeSubDomains/);
  assert.match(r.headers.get('content-security-policy'), /form-action 'self' https:\/\/checkout\.stripe\.com/);
  assert.equal(r.headers.get('content-language'), 'en');
});

test('fichiers statiques (_headers) : mêmes protections', () => {
  const h = lire('_headers').split(/\n(?=\S)/).find(b => b.startsWith('/*\n'));
  assert.match(h, /Permissions-Policy:.*camera=\(\).*geolocation=\(self\)/);
  assert.match(h, /Cross-Origin-Opener-Policy: same-origin-allow-popups/);
  assert.match(h, /Strict-Transport-Security: max-age=31536000; includeSubDomains/);
  assert.match(h, /form-action 'self'/);
});

test('caméra : permise dans l’Admin (scan), interdite partout ailleurs', () => {
  const blocs = lire('_headers').split(/\n(?=\S)/);
  for (const c of ['/admin\n', '/admin/*\n']) assert.match(blocs.find(b => b.startsWith(c)), /Permissions-Policy: camera=\(self\), microphone=\(\)/, c);
  assert.equal(blocs.filter(b => /camera=\(self\)/.test(b)).length, 2);
});

test('security.txt : contact et date de fin valides (RFC 9116)', () => {
  const t = lire('.well-known/security.txt');
  assert.match(t, /^Contact: https:\/\/makenaevents\.com\/contact$/m);
  const fin = /^Expires: (\S+)$/m.exec(t)?.[1];
  assert.ok(fin && Date.parse(fin) > Date.now(), 'Expires dans le futur');
  assert.match(t, /^Canonical: https:\/\/makenaevents\.com\/\.well-known\/security\.txt$/m);
});

test('favicon.ico présent (vrai fichier ICO)', () => {
  const ico = readFileSync(join(RACINE, 'favicon.ico'));
  assert.deepEqual([...ico.subarray(0, 4)], [0, 0, 1, 0]);
});

test('page : og:site_name, description coupée à 160 caractères au plus', async () => {
  const html = await rendu('/');
  assert.match(html, /<meta property="og:site_name" content="Makena Entertainment">/);
  const { rendrePage } = await import('../netlify/functions/lib/site/rendu.mjs');
  const { completer } = await import('../netlify/functions/lib/site/champs.mjs');
  const { MODELES } = await import('../netlify/functions/lib/site/modeles/index.mjs');
  const longue = 'Afrobeats & Caribbean events, group trips and festival weekends. Book the Afriskii ski trip, Feb 4–8, 2027, or join the list for Jamaica and the Portimão festival week in June.';
  const h = rendrePage({ chemin: '/x', modele: 'simple' }, { ...completer(MODELES.simple.schema, {}), seo_description: longue });
  const d = /<meta name="description" content="([^"]*)">/.exec(h)[1].replace(/&amp;/g, '&');
  assert.ok(d.length <= 160, `${d.length} caractères`);
  assert.ok(d.endsWith('…') && longue.startsWith(d.slice(0, -1)), 'coupée sur un mot, avec …');
});

test('thème : script du <head> écrit dans la page et autorisé par son empreinte (aucune requête bloquante)', async () => {
  const r = await reponse('/');
  const html = await r.text();
  assert.doesNotMatch(html, /<script src="\/assets\/socle\/theme-init\.js/);
  const m = /<script>([^<]*makena-theme[^<]*)<\/script>/.exec(html);
  assert.ok(m, 'script du thème en ligne');
  const h = createHash('sha256').update(m[1]).digest('base64');
  assert.ok(r.headers.get('content-security-policy').includes(`'sha256-${h}'`), 'empreinte dans la CSP');
});

test('Plausible servi depuis notre domaine (plus de script tiers)', async () => {
  const html = await rendu('/');
  assert.doesNotMatch(html, /src="https:\/\/plausible\.io/);
  assert.match(html, /<script defer data-domain="makenaevents\.com" data-api="\/stats\/api\/event" src="\/stats\/js\/script\.js"><\/script>/);
  const red = lire('_redirects');
  assert.match(red, /^\/stats\/js\/script\.js\s+https:\/\/plausible\.io\/js\/script\.js\s+200$/m);
  assert.match(red, /^\/stats\/api\/event\s+https:\/\/plausible\.io\/api\/event\s+200$/m);
});

test('photos chargées dans l’admin (Supabase) : servies réduites par le service d’images', async () => {
  const { reduite } = await import('../netlify/functions/lib/site/reduite.mjs');
  const u = 'https://projet-test.supabase.co/storage/v1/object/public/site/envois/2026-12-e-f45a15ffcf.webp';
  assert.equal(reduite(u), `/.netlify/images?url=${encodeURIComponent(u)}&w=800`);
  assert.equal(reduite('/images/accueil/ski.webp'), '/images/accueil/ski-800.webp');
  assert.equal(reduite('/images/autre.webp'), '/images/autre.webp');
});

test('haut de l’accueil : photo de l’admin sans version mobile → version 800 px préchargée sur téléphone', async () => {
  const u = 'https://projet-test.supabase.co/storage/v1/object/public/site/envois/2026-12-d-6e7ab01c3c.webp';
  const avant = process.env.SUPABASE_URL; process.env.SUPABASE_URL = 'https://projet-test.supabase.co';
  try {
  const accueil = JSON.parse(lire('donnees/pages/accueil.json'));
  accueil.hero = { ...accueil.hero, photo: u, photo_mobile: '' };
  const html = await rendu('/', async k => (k === 'site:page:en:accueil' ? JSON.stringify(accueil) : null));
  const q = encodeURIComponent(u);
  assert.ok(html.includes(`<link rel="preload" as="image" href="/.netlify/images?url=${q}&amp;w=800" media="(max-width: 767.98px)" fetchpriority="high">`), 'téléphone : 800 px');
  assert.ok(html.includes(`<link rel="preload" as="image" href="/.netlify/images?url=${q}&amp;w=1600" media="(min-width: 768px)" fetchpriority="high">`), 'ordinateur : 1600 px');
  assert.ok(html.includes(`--p-hero:url(/.netlify/images?url=${q}&w=800)`), 'fond du téléphone : adresse brute dans <style>');
  } finally { if (avant === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = avant; }
});

test('plan du site : chaque adresse a une date de mise à jour', async () => {
  const { construire } = await import('../netlify/functions/sitemap.mjs');
  const xml = construire([{ chemin: '/', modele: 'accueil', statut: 'publie' }, { chemin: '/a', modele: 'simple', statut: 'publie', maj: '2026-11-02T10:00:00Z' }]);
  assert.equal((xml.match(/<url>/g) || []).length, (xml.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length);
  assert.match(xml, /<loc>https:\/\/makenaevents\.com\/a<\/loc><lastmod>2026-11-02<\/lastmod>/);
});

test('impression : en-tête, menu, pied et barres cachés', () => {
  const css = lire('assets/socle/socle.css');
  assert.match(css, /@media print\{[^]*\.mk-top[^]*display:none/);
});

test('accessibilité : le nom lu contient le texte visible (prochain event, chiffres records)', async () => {
  const s = await serveur(); const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(s.url + '/', { waitUntil: 'load' });
    const fautes = await p.evaluate(() => [...document.querySelectorAll('a[aria-label],button[aria-label]')]
      .filter(x => x.getClientRects().length)
      .filter(x => { const vis = (x.innerText || '').replace(/\s+/g, ' ').trim().toLowerCase(); return vis && !x.getAttribute('aria-label').toLowerCase().includes(vis); })
      .map(x => x.className + ' : ' + x.getAttribute('aria-label')));
    assert.deepEqual(fautes, []);
  } finally { await b.close(); s.close(); }
});
