// Get notified : le billet (maquette C). L'e-mail d'abord ; choix, ami à inviter, prénom et WhatsApp restent facultatifs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, rendu, enVente } from './aide.mjs';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.SUPABASE_URL = 'https://x.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle-de-test';
const { handler } = require('../netlify/functions/liste-courte.js');
const { regrouper } = require('../netlify/functions/admin-listes.js');
const PARIS = JSON.parse(readFileSync(new URL('../donnees/pages/paris.json', import.meta.url), 'utf8'));
const paris = plus => async k => (k === 'site:page:en:paris' ? JSON.stringify({ ...PARIS, ...plus }) : enVente(k));

let srv, b, ip = 0;
before(async () => { srv = await serveur(paris()); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

async function ouvrir({ largeur = 390, hauteur = 844, theme = null, options = {}, init = null } = {}) {
  const ctx = await b.newContext({ viewport: { width: largeur, height: hauteur }, reducedMotion: 'reduce', ...options }); await horsLigne(ctx);
  const recus = [];
  await ctx.route('**/.netlify/functions/liste-courte', r => { recus.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  if (theme) await ctx.addInitScript(t => localStorage.setItem('makena-theme', t), theme);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  await p.goto(srv.url + '/paris', { waitUntil: 'load' });
  await p.locator('a[data-liste="notif:paris"]').first().click();
  const d = p.locator('dialog.lb-sh[open]');
  await d.waitFor();
  return { ctx, p, d, recus };
}
const inscrire = async d => { await d.locator('#lb-e').fill('ana@exemple.com'); await d.locator('button[type=submit]:visible').click(); await d.locator('[data-lb-inviter]').waitFor(); };

test('360, 390 et 1280, clair et sombre : rien ne déborde, bouton et croix dans l’écran', async () => {
  for (const [largeur, hauteur] of [[360, 740], [390, 844], [1280, 800]]) for (const theme of ['light', 'dark']) {
    const { ctx, p, d } = await ouvrir({ largeur, hauteur, theme });
    const m = await d.evaluate(x => { const r = s => x.querySelector(s).getBoundingClientRect(); return { l: x.scrollWidth - x.clientWidth, croix: r('.lb-x').top, bouton: r('.lb-f button').bottom, h: innerHeight }; });
    assert.ok(m.l <= 0, `${largeur} ${theme} déborde`);
    assert.ok(m.croix >= 0 && m.bouton <= m.h, `${largeur} ${theme} ${JSON.stringify(m)}`);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    await ctx.close();
  }
});

test('e-mail faux : message sous le champ, rien n’est envoyé', async () => {
  const { ctx, d, recus } = await ouvrir();
  await d.locator('#lb-e').fill('ana'); await d.locator('button[type=submit]:visible').click();
  await d.locator('#lb-err:not([hidden])').waitFor();
  assert.equal(recus.length, 0);
  await ctx.close();
});

test('choix avant l’envoi : joints à l’e-mail et écrits sur le talon', async () => {
  const { ctx, d, recus } = await ouvrir();
  await d.locator('[data-lb-choix="Boat party"]').click();
  await inscrire(d);
  assert.deepEqual(recus, [{ email: 'ana@exemple.com', liste: 'notif:paris', choix: ['Boat party'] }]);
  assert.equal(await d.locator('[data-lb-pris]').innerText(), 'Boat party');
  await ctx.close();
});

test('choix après l’envoi : gardés tout seuls ; prénom et WhatsApp : indicatif demandé puis gardés', async () => {
  const { ctx, p, d, recus } = await ouvrir();
  await inscrire(d);
  await d.locator('[data-lb-choix="Amapiano"]').click();
  await assert.doesNotReject(async () => { for (let i = 0; recus.length < 2 && i < 40; i++) await p.waitForTimeout(50); assert.equal(recus.length, 2); });
  assert.deepEqual(recus[1].choix, ['Amapiano']);
  await d.locator('summary').click();
  await d.locator('#lb-n').fill('Ana'); await d.locator('#lb-w').fill('06 12 34 56 78'); await d.locator('[data-lb-plus] button').click();
  await d.locator('#lb-err2:not([hidden])').waitFor();
  assert.equal(recus.length, 2);
  await d.locator('#lb-w').fill('+33 6 12 34 56 78'); await d.locator('[data-lb-plus] button').click();
  await d.locator('.lb-garde').waitFor();
  assert.deepEqual(recus[2], { email: 'ana@exemple.com', liste: 'notif:paris', choix: ['Amapiano'], prenom: 'Ana', tel: '+33612345678' });
  await ctx.close();
});

test('inviter un ami : partage du téléphone avec le lien de la page ; sans partage : lien copié', async () => {
  const a = await ouvrir({ init: () => { navigator.share = async x => { window.partage = x; }; } });
  await inscrire(a.d); await a.d.locator('[data-lb-inviter]').click();
  assert.equal(await a.p.evaluate(() => window.partage.url), srv.url + '/paris');
  await a.ctx.close();
  const c = await ouvrir({ init: () => { Object.defineProperty(navigator, 'share', { value: undefined }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async x => { window.copie = x; } } }); } });
  await inscrire(c.d); await c.d.locator('[data-lb-inviter]').click();
  assert.equal(await c.p.evaluate(() => window.copie), srv.url + '/paris');
  assert.equal(await c.d.locator('[data-lb-inviter]').innerText(), 'Link copied');
  await c.ctx.close();
});

test('croix et toucher à côté : le billet se ferme et la page défile de nouveau', async () => {
  const { ctx, p, d } = await ouvrir();
  await d.locator('.lb-x').click(); await p.locator('dialog.lb-sh:not([open])').waitFor({ state: 'attached' });
  await p.locator('a[data-liste="notif:paris"]').first().click(); await d.waitFor();
  await p.mouse.click(10, 10); await p.locator('dialog.lb-sh:not([open])').waitFor({ state: 'attached' });
  await p.waitForFunction(() => !document.documentElement.classList.contains('nt-bloque'), null, { timeout: 3000 });
  await ctx.close();
});

test('Admin : photo et choix de la page ; tiret = aucun choix ; option décochée = pas de billet', async () => {
  const avec = await rendu('/paris', paris({ notif_photo: 'images/accueil/boat.webp', notif_choix: 'Brunch, <b>x</b>' }));
  const billet = avec.match(/<template id="ls-billet">[\s\S]*?<\/template>/)[0];
  assert.match(billet, /accueil\/boat/); assert.match(billet, /data-lb-choix="Brunch"/); assert.ok(!billet.includes('<b>x</b>'));
  assert.ok(!(await rendu('/paris', paris({ notif_choix: '-' }))).includes('data-lb-choix'));
  assert.ok(!(await rendu('/paris', paris({ inscription_formulaire: true }))).includes('ls-billet'));
});

test('serveur : on complète la ligne sans rien effacer ; données fausses refusées', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(base);
  const envoi = c => handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': `10.8.0.${++ip}` }, body: JSON.stringify({ email: 'ana@exemple.com', liste: 'notif:paris', ...c }) });
  assert.equal((await envoi({ choix: ['Afrobeats'] })).statusCode, 200);
  assert.equal((await envoi({ prenom: ' Ana ', tel: '+33 6 12 34 56 78' })).statusCode, 200);
  assert.equal((await envoi({})).statusCode, 200);
  const inscrits = base.tables.app_settings.filter(x => x.key.startsWith('site:liste:')); assert.equal(inscrits.length, 1);
  const v = JSON.parse(inscrits[0].value);
  assert.deepEqual([v.prenom, v.tel, v.choix], ['Ana', '+33612345678', ['Afrobeats']]);
  for (const faux of [{ tel: '0612' }, { choix: 'x' }, { choix: [1] }, { choix: ['a'.repeat(41)] }, { prenom: 'a'.repeat(81) }]) assert.equal((await envoi(faux)).statusCode, 400, JSON.stringify(faux));
  const avant = base.tables.app_settings[0].value;
  utiliserBase(fausseBase({ app_settings: base.tables.app_settings }, { reel: true, erreurs: { 'app_settings:select': { message: 'down' } } }));
  assert.equal((await envoi({ prenom: 'Zoe' })).statusCode, 500, 'lecture en panne : on n’écrase rien');
  assert.equal(base.tables.app_settings[0].value, avant);
  const [l] = regrouper(base.tables.app_settings);
  assert.deepEqual(l.inscrits[0].choix, ['Afrobeats']); assert.equal(l.inscrits[0].prenom, 'Ana');
});
