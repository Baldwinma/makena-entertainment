// L3 : page destination réglée « inscription avec l'e-mail seul » → Get notified ouvre une feuille avec un seul champ e-mail,
// envoyé à liste-courte (« notif:<page> »). L4 : soirée complète dans le programme → « Join the waitlist » (« attente:<billet> »).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, rendu, enVente } from './aide.mjs';

const PARIS = JSON.parse(readFileSync(new URL('../donnees/pages/paris.json', import.meta.url), 'utf8'));
const lireCourt = async k => (k === 'site:page:en:paris' ? JSON.stringify({ ...PARIS, inscription_courte: true }) : enVente(k));

let srv, b;
before(async () => { srv = await serveur(lireCourt); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('rendu : sans le réglage, Get notified garde la page Sign up ; avec, chaque lien porte la liste notif:paris', async () => {
  const sans = await rendu('/paris', async k => (k === 'site:page:en:paris' ? JSON.stringify({ ...PARIS, inscription_courte: false }) : null));
  assert.ok(!sans.includes('data-liste='), 'pas de liste courte par défaut');
  assert.match(sans, /data-nt /);
  const avec = await rendu('/paris', lireCourt);
  const liens = avec.match(/<a [^>]*data-liste="notif:paris"[^>]*>/g) || [];
  assert.ok(liens.length >= 1, 'au moins un Get notified');
  for (const a of liens) { assert.ok(!/data-nt[ >]/.test(a), a); assert.match(a, /href="\/sign-up"/, 'sans script : la page Sign up'); }
  assert.match(avec, /src="\/assets\/festival\/liste\.js/);
});

test('billet : l’e-mail suffit, envoi à liste-courte, message de réussite, 375 sans débordement', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  const recus = [];
  await ctx.route('**/.netlify/functions/liste-courte', r => { recus.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  const p = await ctx.newPage();
  await p.goto(srv.url + '/paris', { waitUntil: 'load' });
  await p.locator('a[data-liste="notif:paris"]').first().click();
  const d = p.locator('dialog.lb-sh[open]');
  await d.waitFor();
  assert.equal(await d.locator('input:visible').count(), 1, 'un seul champ visible');
  const champ = d.locator('input[type="email"]');
  assert.equal(await champ.evaluate(i => parseFloat(getComputedStyle(i).fontSize)), 16);
  await champ.fill('ana@exemple.com');
  await d.locator('button[type="submit"]:visible').click();
  await d.locator('[data-lb-inviter]').waitFor();
  assert.match(await d.locator('h2').innerText(), /on the Paris list/i);
  assert.deepEqual(recus, [{ email: 'ana@exemple.com', liste: 'notif:paris' }]);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
  await ctx.close();
});

test('erreur du serveur : message clair, le champ garde l’e-mail', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/liste-courte', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"x"}' }));
  const p = await ctx.newPage();
  await p.goto(srv.url + '/paris', { waitUntil: 'load' });
  await p.locator('a[data-liste="notif:paris"]').first().click();
  const d = p.locator('dialog.lb-sh[open]');
  await d.locator('input[type="email"]').fill('ana@exemple.com');
  await d.locator('button[type="submit"]:visible').click();
  await d.locator('.ls-err:not([hidden])').waitFor();
  assert.equal(await d.locator('input[type="email"]').inputValue(), 'ana@exemple.com');
  await ctx.close();
});

test('soirée complète : bouton Join the waitlist dans son tiroir, liste attente:<billet>', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  const recus = [];
  await ctx.route('**/.netlify/functions/liste-courte', r => { recus.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  const p = await ctx.newPage();
  await p.route('**/.netlify/functions/ticket-availability', async r => {
    const id = await p.evaluate(() => document.querySelector('.fs-dr[data-ticket-id]').dataset.ticketId);
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ events: [{ ticketId: id, soldOut: true, tiers: [], activeTier: null }] }) });
  });
  await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
  const id = await p.evaluate(() => document.querySelector('.fs-dr[data-ticket-id]').dataset.ticketId);
  const bouton = p.locator(`.fs-dr[data-ticket-id="${id}"] [data-liste="attente:${id}"]`);
  await bouton.waitFor({ state: 'attached' });
  assert.equal((await bouton.textContent()).trim(), 'Join the waitlist');
  await bouton.evaluate(x => x.click());
  const d = p.locator('dialog.ls-sh[open]');
  await d.locator('input[type="email"]').fill('b@exemple.com');
  await d.locator('button[type="submit"]').click();
  await d.locator('.ls-ok').waitFor();
  assert.deepEqual(recus, [{ email: 'b@exemple.com', liste: `attente:${id}` }]);
  await ctx.close();
});
