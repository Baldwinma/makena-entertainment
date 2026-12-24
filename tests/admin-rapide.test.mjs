// L'admin répond comme une appli : écran préparé avant d'être ouvert, rouvert sans attendre le serveur, redessiné sur place s'il y a du nouveau.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });
const avis = (nom, n = 1) => ({ avis: Array.from({ length: n }, (_, i) => ({ cle: "a" + i, prenom: nom, note: 5, texte: 'Great night', statut: "attente", billet: "b1", soiree: 'Boat Party', date: '2026-12-01T10:00:00Z' })) });

test('écran rouvert : montré sans attendre ; du nouveau au serveur : redessiné sur place, jamais sous les doigts', async () => {
  let nom = 'Naomi', attendre = 0, lus = 0;
  const p = await ouvrirAdmin(b, srv, { largeur: 390, avant: () => { const d = Date.now.bind(Date); window.__plus = 0; Date.now = () => d() + window.__plus; },
    routes: { '**/.netlify/functions/admin-avis*': async r => { lus++; await new Promise(x => setTimeout(x, attendre)); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(avis(nom)) }); } } });
  const aller = h => p.evaluate(x => { location.hash = x; }, h);
  await aller('#/avis'); await p.waitForSelector('text=Naomi');
  await aller('#/codes'); await p.waitForFunction(() => !document.querySelector('#mka-main').innerText.includes('Naomi'));
  attendre = 1500; nom = 'Kofi'; await p.evaluate(() => { window.__plus = 60000; });
  const t = await p.evaluate(async () => { const t0 = performance.now(); location.hash = '#/avis'; while (!document.querySelector('#mka-main').innerText.includes('Naomi')) await new Promise(requestAnimationFrame); return performance.now() - t0; });
  assert.ok(t < 1000, `montré en ${Math.round(t)} ms alors que le serveur en met 1500`);
  await p.waitForSelector('text=Kofi', { timeout: 6000 });
  assert.equal(lus, 2);
  /* quelqu'un se sert de l'écran : rien ne bouge, un bouton le propose */
  await aller('#/codes'); await p.waitForFunction(() => !document.querySelector('#mka-main').innerText.includes('Kofi'));
  nom = 'Ama'; await p.evaluate(() => { window.__plus = 120000; });
  await aller('#/avis'); await p.waitForSelector('text=Kofi'); await p.click('#mka-main h1');
  await p.click('[data-ad-etat] button', { timeout: 6000 });
  await p.waitForSelector('text=Ama');
  assert.deepEqual(p.errs, []);
});

test('doigt posé sur un onglet : son code et ses données partent avant l’ouverture, une seule fois', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390, avant: () => { window.requestIdleCallback = () => 0; } }); /* préparation de fond coupée : on ne voit que le geste */
  await p.waitForSelector('.mka-nav a');
  const lectures = () => p.requetes.filter(r => /action=billets/.test(r.url)).length;
  assert.equal(lectures(), 0);
  await p.locator('.mka-nav a[data-ad-ecran="billets"]').dispatchEvent('pointerdown');
  await p.waitForFunction(() => performance.getEntriesByType('resource').some(r => r.name.endsWith('/billets.js')));
  assert.equal(await p.evaluate(() => location.hash), '');
  await p.waitForTimeout(200);
  assert.equal(lectures(), 1);
});

test('session expirée : une lecture de fond refusée après coup n’efface pas la connexion en cours de saisie', async () => {
  let refuser = false; const portes = [];
  const p = await ouvrirAdmin(b, srv, { largeur: 390, avant: () => { window.requestIdleCallback = () => 0; },
    api: async q => { if (!refuser) return null; if (/action=billets/.test(q.url())) await new Promise(x => portes.push(x)); return { status: 401, contentType: 'application/json', body: '{"erreur":"session"}' }; } });
  await p.waitForSelector('[data-ad-creer]');
  refuser = true;
  await p.locator('.mka-nav a[data-ad-ecran="billets"]').dispatchEvent('pointerdown');
  await p.evaluate(() => { location.hash = '#/reglages'; });
  await p.waitForSelector('#mka-login'); await p.fill('#mka-user', 'lea');
  assert.equal(portes.length, 1); portes[0]();
  await p.waitForTimeout(400);
  assert.equal(await p.inputValue('#mka-user'), 'lea');
});

test('session expirée pendant que le code d’un écran arrive : il ne se dessine pas par-dessus la connexion', async () => {
  let refuser = false, laisser; const attente = new Promise(x => { laisser = x; });
  const p = await ouvrirAdmin(b, srv, { largeur: 390, avant: () => { window.requestIdleCallback = () => 0; },
    api: async () => (refuser ? { status: 401, contentType: 'application/json', body: '{"erreur":"session"}' } : null),
    routes: { '**/reglages.js': async r => { await attente; return r.fallback(); } } });
  await p.waitForSelector('[data-ad-creer]');
  refuser = true;
  await p.evaluate(() => { location.hash = '#/reglages'; });
  await p.waitForSelector('.mka-sq');
  await p.evaluate(() => window.dispatchEvent(new Event('ad:session-expiree')));
  await p.waitForSelector('#mka-login'); await p.fill('#mka-user', 'lea');
  laisser(); await p.waitForTimeout(600);
  assert.equal(await p.inputValue('#mka-user'), 'lea');
});
