// « Get on the list » de l'accueil : le billet Get notified avec les villes au choix ; chaque ville choisie est aussi sa liste.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';
import { chargerPage } from '../netlify/functions/lib/site/contenu.mjs';

const require = createRequire(import.meta.url);
process.env.SUPABASE_URL = 'https://x.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle-de-test';
const { handler } = require('../netlify/functions/liste-courte.js');
const { regrouper } = require('../netlify/functions/admin-listes.js');
const lire = n => JSON.parse(readFileSync(new URL(`../donnees/pages/${n}.json`, import.meta.url), 'utf8'));
const pages = (o = {}) => async k => (Object.hasOwn(o, k) ? JSON.stringify(o[k]) : null);
const VENTE = { 'site:page:en:portimao': { ...lire('portimao'), statut: 'en_vente', ouverture: '' } };
const billetDe = h => h.split('<template id="ls-billet">')[1] || '';

let srv, b, ip = 0;
before(async () => { srv = await serveur(pages(VENTE)); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const envoi = corps => handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': `10.7.0.${++ip}` }, body: JSON.stringify(corps) });

test('billet de l’accueil : villes pas encore en vente et autres choix ; une ville en vente n’y est pas', async () => {
  const t = billetDe(await rendu('/', pages(VENTE)));
  const villes = [...t.matchAll(/data-lb-ville="([^"]+)"/g)].map(m => m[1]);
  assert.ok(villes.includes('paris') && villes.includes('dc') && villes.includes('berlin'), villes.join());
  assert.ok(!villes.includes('portimao'));
  assert.match(t, /data-lb-choix="Group trips" aria-pressed/);
  assert.match(t, /You’re on the Makena list\./);
});

test('interrupteur de l’admin : l’ancien champ e-mail revient, sans billet', async () => {
  const a = lire('accueil');
  const h = await rendu('/', pages({ 'site:page:en:accueil': { ...a, liste: { ...a.liste, ancien: true } } }));
  assert.match(h, /id="ac-jf"/); assert.equal(billetDe(h), ''); assert.doesNotMatch(h, /data-liste=/);
});

test('ville touchée dans la page : déjà choisie dans le billet, envoyée avec l’e-mail, puis gardée', async () => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 } }); await horsLigne(c);
  const p = await c.newPage(), envois = [], errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/.netlify/functions/liste-courte', r => { envois.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await p.goto(srv.url + '/');
  await p.locator('#ac-chips button', { hasText: 'Paris' }).click();
  await p.click('#ac-notif');
  await p.waitForSelector('.lb-sh[open]');
  assert.equal(await p.getAttribute('.lb-sh [data-lb-ville="paris"]', 'aria-pressed'), 'true');
  await p.click('.lb-sh [data-lb-ville="dc"]');
  await p.fill('#lb-e', 'kim@example.com'); await p.click('.lb-f button[type="submit"]');
  await p.waitForSelector('.lb-fin:not([hidden])');
  assert.equal(envois[0].liste, 'notif:site'); assert.deepEqual(envois[0].villes.sort(), ['dc', 'paris']);
  assert.equal(await p.getAttribute('.lb-sh [data-lb-ville="paris"]', 'aria-disabled'), 'true');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errs, []);
});

test('carte d’une ville sans page (Berlin) : elle ouvre le billet, ville choisie', async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); await horsLigne(c);
  const p = await c.newPage(); await p.goto(srv.url + '/');
  await p.locator('#ev-berlin a.bk2').click();
  await p.waitForSelector('.lb-sh[open]');
  assert.equal(await p.getAttribute('.lb-sh [data-lb-ville="berlin"]', 'aria-pressed'), 'true');
  assert.equal(new URL(p.url()).pathname, '/');
});

test('serveur : une ligne générale et une par ville, sans doublon ; ce qui était gardé reste ; villes mal formées refusées', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(base);
  assert.equal((await envoi({ email: 'a@b.co', liste: 'notif:paris', prenom: 'Ana', choix: ['Amapiano'] })).statusCode, 200);
  const corps = { email: 'A@b.co', liste: 'notif:site', choix: ['Paris', 'D.C.'], villes: ['paris', 'dc', 'dc'] };
  assert.equal((await envoi(corps)).statusCode, 200); assert.equal((await envoi(corps)).statusCode, 200);
  const l = Object.fromEntries(base.tables.app_settings.filter(x => x.key.startsWith('site:liste:')).map(x => { const v = JSON.parse(x.value); return [v.liste, v]; }));
  assert.deepEqual(Object.keys(l).sort(), ['notif:dc', 'notif:paris', 'notif:site']); assert.equal(base.tables.app_settings.filter(x => x.key.startsWith('site:liste:')).length, 3);
  assert.deepEqual([l['notif:paris'].prenom, l['notif:paris'].choix], ['Ana', ['Amapiano']]);
  assert.equal(l['notif:dc'].choix, undefined);
  assert.equal(regrouper(base.tables.app_settings).find(x => x.id === 'site').nom, 'Home page');
  for (const villes of ['paris', ['../x'], Array(7).fill('a'), [3]]) assert.equal((await envoi({ email: 'a@b.co', liste: 'notif:site', villes })).statusCode, 400);
});

test('soirée avec billet au catalogue, pas en vente : Get notified aussi en haut, prix gardé', async () => {
  const h = await rendu('/events/portimao-2027-welcome-party', pages({ 'site:page:en:portimao': { ...lire('portimao'), statut: 'annonce', ouverture: '2999-01-01' }, 'site:page:en:portimao-2027-welcome-party': { ...lire('portimao-2027-welcome-party'), statut: 'annonce', ouverture: '2999-01-01', landing: true } }));
  const haut = h.split('id="top"')[1].split('</section>')[0];
  assert.match(haut, /ld-cta"[^>]*data-liste="notif:[^"]+"[^>]*event_notify/); assert.match(haut, /Get notified/); assert.match(haut, /ev-tp/);
  const enVente = await rendu('/events/portimao-2027-welcome-party', pages({ ...VENTE, 'site:page:en:portimao-2027-welcome-party': { ...lire('portimao-2027-welcome-party'), statut: 'en_vente', ouverture: '', landing: true } }));
  assert.match(enVente.split('id="top"')[1], /href="#tickets"/);
});

test('VIP : liste d’origine d’une page enregistrée remplacée par la nouvelle ; liste retouchée : seule la phrase fausse est corrigée', async () => {
  const p = lire('portimao'), vip = p.packages.liste[2].avantages;
  const charger = async avantages => {
    const liste = p.packages.liste.map((x, i) => (i === 2 ? { ...x, avantages } : x));
    const { contenu } = await chargerPage({ id: 'portimao', lireReglage: pages({ 'site:page:en:portimao': { ...p, packages: { ...p.packages, liste } } }) });
    return contenu.packages.liste[2].avantages;
  };
  assert.equal(await charger('All 13 parties, zero exceptions\nOne QR code per party, sent by email\nNo picking: just show up'), vip);
  assert.equal(await charger('My own line\nOne QR code per party, sent by email'), 'My own line\nOne QR code for the whole week');
  assert.equal(await charger('My own line'), 'My own line');
  assert.match(vip, /^Welcome drinks$/m, 'sans quantité'); assert.match(vip, /Priority entry at every party/);
});
