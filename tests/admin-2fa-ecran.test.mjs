// AU8a dans le navigateur : champ du code à la connexion, écran « Sécurité » (chaque compte, tout rôle),
// réinitialisation par un propriétaire depuis « Comptes ».
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const QR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test('connexion : le code à 6 chiffres est demandé après le mot de passe, puis on entre', async () => {
  const envois = [];
  const p = await ouvrirAdmin(b, srv, { connecte: false });
  await p.unroute('**/.netlify/functions/admin-login');
  await p.route('**/.netlify/functions/admin-login', r => {
    const d = JSON.parse(r.request().postData()); envois.push(d);
    if (!d.code) return r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Enter the 6-digit code.', deuxFacteurs: true }) });
    if (d.code !== '123456') return r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Invalid code.', deuxFacteurs: true }) });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ token: createAdminToken('lea') }) });
  });
  await p.waitForSelector('#mka-login');
  await p.fill('#mka-user', 'lea'); await p.fill('#mka-pass', 'mot-de-passe-long');
  await p.click('#mka-login [type=submit]');
  await p.waitForSelector('#mka-code:visible');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'mka-code');
  assert.equal(await p.getAttribute('#mka-code', 'inputmode'), 'numeric');
  assert.equal(await p.getAttribute('#mka-code', 'autocomplete'), 'one-time-code');
  await p.fill('#mka-code', '000000'); await p.click('#mka-login [type=submit]');
  await p.waitForFunction(() => document.querySelector('#mka-login-err').textContent.trim().length > 0);
  await p.fill('#mka-code', '123 456'); await p.click('#mka-login [type=submit]');
  await p.waitForSelector('.mka-nav');
  assert.equal(envois.at(-1).code, '123456');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

for (const role of ['proprietaire', 'accueil']) test(`écran Sécurité (${role}) : activer la double vérification puis la couper`, async () => {
  let actif = false; const envois = [];
  const routes = { '**/.netlify/functions/admin-2fa': r => {
    const q = r.request();
    if (q.method() === 'GET') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ actif }) });
    const d = JSON.parse(q.postData()); envois.push(d);
    if (d.action === 'preparer') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', uri: 'otpauth://totp/x', qr: QR, attente: 'jeton-attente' }) });
    if (d.code !== '654321') return r.fulfill({ status: 400, contentType: 'application/json', body: '{"erreur":"code"}' });
    actif = d.action === 'activer';
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ actif }) });
  } };
  for (const largeur of [375, 1280]) {
    const p = await ouvrirAdmin(b, srv, { largeur, jeton: createAdminToken('lea', { role, src: 'env' }), routes });
    if (largeur === 1280) { await p.waitForSelector('[data-ad-securite]'); await p.click('[data-ad-securite]'); }
    else await p.goto(srv.url + '/admin#/securite');
    await p.waitForSelector('[data-2fa-activer]');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'pas de débordement à ' + largeur);
    if (largeur === 375) { await p.context().close(); continue; }
    await p.click('[data-2fa-activer]');
    await p.waitForSelector('[data-2fa-qr]');
    assert.equal(await p.getAttribute('[data-2fa-qr]', 'src'), QR);
    assert.match(await p.textContent('[data-2fa-cle]'), /JBSW Y3DP/);
    await p.fill('#mka-2fa-code', '111111'); await p.click('[data-2fa-confirmer]');
    await p.waitForFunction(() => document.querySelector('#mka-2fa-err').textContent.trim().length > 0);
    await p.fill('#mka-2fa-code', '654321'); await p.click('[data-2fa-confirmer]');
    await p.waitForSelector('[data-2fa-couper]');
    assert.deepEqual(envois.at(-1), { action: 'activer', attente: 'jeton-attente', code: '654321' });
    await p.click('[data-2fa-couper]');
    await p.fill('#mka-2fa-code', '654321'); await p.click('[data-2fa-confirmer]');
    await p.waitForSelector('[data-2fa-activer]');
    assert.equal(envois.at(-1).action, 'desactiver');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('Comptes : un propriétaire réinitialise la double vérification d’un autre compte (téléphone perdu)', async () => {
  const base = baseMemoire();
  base.m.set('site:comptes', { value: JSON.stringify([{ nom: 'ama', role: 'editeur', hash: 'scrypt$x$y', actif: true }]), updated_at: '2026-12-10T10:00:00+00:00' });
  const envois = [];
  const p = await ouvrirAdmin(b, srv, { base, routes: { '**/.netlify/functions/admin-2fa': r => { envois.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); } } });
  p.on('dialog', d => d.accept());
  await p.goto(srv.url + '/admin#/comptes');
  await p.click('[data-compte="ama"]');
  await p.waitForSelector('[data-2fa-reinit="ama"]');
  await p.click('[data-2fa-reinit="ama"]');
  await p.waitForFunction(() => document.querySelector('.mka-etat')?.textContent.includes('ama'));
  assert.deepEqual(envois, [{ action: 'reinitialiser', nom: 'ama' }]);
  await p.context().close();
});

test('connexion : « Code de secours » passe le champ en texte et envoie le code tel quel', async () => {
  const envois = [];
  const p = await ouvrirAdmin(b, srv, { connecte: false });
  await p.unroute('**/.netlify/functions/admin-login');
  await p.route('**/.netlify/functions/admin-login', r => {
    const d = JSON.parse(r.request().postData()); envois.push(d);
    if (d.code !== 'abcd-2345') return r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Enter the 6-digit code.', deuxFacteurs: true }) });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ token: createAdminToken('lea') }) });
  });
  await p.waitForSelector('#mka-login');
  await p.fill('#mka-user', 'lea'); await p.fill('#mka-pass', 'mot-de-passe-long');
  await p.click('#mka-login [type=submit]');
  await p.waitForSelector('[data-ad-code-secours]:visible');
  await p.click('[data-ad-code-secours]');
  assert.equal(await p.getAttribute('#mka-code', 'inputmode'), 'text');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'mka-code');
  await p.fill('#mka-code', 'abcd-2345'); await p.click('#mka-login [type=submit]');
  await p.waitForSelector('.mka-nav');
  assert.equal(envois.at(-1).code, 'abcd-2345');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Sécurité : les 8 codes de secours s’affichent une fois après l’activation, puis « Nouveaux codes » en redonne', async () => {
  let actif = false, restants = 0; const envois = [];
  const CODES = Array.from({ length: 8 }, (_, i) => `abc${i}-de${i}f`);
  const routes = { '**/.netlify/functions/admin-2fa': r => {
    const q = r.request();
    if (q.method() === 'GET') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ actif, secours: restants }) });
    const d = JSON.parse(q.postData()); envois.push(d);
    if (d.action === 'preparer') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', uri: 'otpauth://totp/x', qr: QR, attente: 'j' }) });
    if (d.code !== '654321') return r.fulfill({ status: 400, contentType: 'application/json', body: '{"erreur":"code"}' });
    actif = true; restants = 8;
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ actif, secours: CODES }) });
  } };
  for (const largeur of [375, 1280]) {
    actif = false; restants = 0;
    const p = await ouvrirAdmin(b, srv, { largeur, jeton: createAdminToken('lea', { role: 'proprietaire', src: 'env' }), routes });
    await p.goto(srv.url + '/admin#/securite');
    await p.click('[data-2fa-activer]');
    await p.fill('#mka-2fa-code', '654321'); await p.click('[data-2fa-confirmer]');
    await p.waitForSelector('[data-2fa-secours]');
    assert.deepEqual(await p.$$eval('[data-2fa-secours] li', l => l.map(x => x.textContent.trim())), CODES);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'pas de débordement à ' + largeur);
    await p.click('[data-2fa-secours-ok]');
    await p.waitForSelector('[data-2fa-restants]');
    assert.match(await p.textContent('[data-2fa-restants]'), /8/);
    await p.click('[data-2fa-nouveaux]');
    await p.fill('#mka-2fa-code', '654321'); await p.click('[data-2fa-confirmer]');
    await p.waitForSelector('[data-2fa-secours]');
    assert.equal(envois.at(-1).action, 'secours');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
