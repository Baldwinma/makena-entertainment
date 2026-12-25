// Get notified : le même billet sur toutes les destinations (D.C., Paris, les prochaines), sans rien cocher ; les pages de soirées y mènent.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';
import { chargerPage } from '../netlify/functions/lib/site/contenu.mjs';

const lire = n => JSON.parse(readFileSync(new URL(`../donnees/pages/${n}.json`, import.meta.url), 'utf8'));
const DC = lire('dc'), PARIS = lire('paris');
const { notif_choix: _c, ...DC_ANCIENNE } = DC; /* page enregistrée avant l'arrivée du billet */
const pages = (o = {}) => async k => (Object.hasOwn(o, k) ? JSON.stringify(o[k]) : null);
const choix = h => [...h.matchAll(/data-lb-choix="([^"]+)"/g)].map(m => m[1].replace('&amp;', '&'));

let srv, b;
before(async () => { srv = await serveur(pages()); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('D.C. : billet sans rien cocher, ville, dates et choix de D.C. ; même pour une page enregistrée avant', async () => {
  for (const o of [{}, { 'site:page:en:dc': DC_ANCIENNE }, { 'site:page:en:dc': { ...DC_ANCIENNE, inscription_courte: false } }]) {
    const h = await rendu('/afro-plus-dc', pages(o));
    assert.match(h, /data-liste="notif:dc"/); assert.doesNotMatch(h, /data-nt[ >]/);
    const billet = h.split('<template id="ls-billet">')[1];
    assert.match(billet, /Washington D\.C\./); assert.match(billet, /Sep 2–6, 2027/);
    assert.deepEqual(choix(billet), ['Afrobeats', 'Amapiano', 'R&B', 'Boat party']);
  }
});

test('choix vidés dans l’admin : ceux des Textes ; photo de Paris du dépôt si la page enregistrée n’en parle pas', async () => {
  const h = await rendu('/afro-plus-dc', pages({ 'site:page:en:dc': { ...DC, notif_choix: '' } }));
  assert.deepEqual(choix(h), ['Afrobeats', 'Amapiano', 'Boat party']);
  const { notif_photo: _p, ...ancienne } = PARIS;
  assert.equal((await chargerPage({ id: 'paris', lireReglage: pages({ 'site:page:en:paris': ancienne }) })).contenu.notif_photo, PARIS.notif_photo);
});

test('ancien formulaire coché ou autre lien : pas de billet ; destination en vente avec pass : pas de billet', async () => {
  for (const plus of [{ inscription_formulaire: true }, { inscription: 'https://example.com/list' }]) assert.doesNotMatch(await rendu('/afro-plus-dc', pages({ 'site:page:en:dc': { ...DC, ...plus } })), /ls-billet|data-liste/);
  assert.doesNotMatch(await rendu('/portimao', pages({ 'site:page:en:portimao': { ...lire('portimao'), statut: 'en_vente', ouverture: '' } })), /id="ls-billet"/);
});

const W = lire('dc-welcome-party'), J = lire('jamaica');
const billetDe = h => h.split('<template id="ls-billet">')[1] || '';

test('soirée pas en vente : son propre billet sur sa page (nom, date, affiche), avec ou sans destination', async () => {
  for (const plus of [{ landing: true }, { landing: true, festival: { nom: '', lien: '' } }]) {
    const h = await rendu('/events/dc-welcome-party', pages({ 'site:page:en:dc-welcome-party': { ...W, statut: 'annonce', date: '2027-09-02', suite: null, ...plus } }));
    assert.match(h, /data-liste="notif:dc-welcome-party"[^>]*event_notify/);
    assert.match(h, /festival\/billet\.css/); assert.match(h, /festival\/liste\.js/);
    assert.match(billetDe(h), /Welcome Party/); assert.match(billetDe(h), /September 2, 2027|Sep 2/);
    assert.deepEqual(choix(billetDe(h)), []);
  }
});

test('soirée : en vente, ancien formulaire ou autre lien = pas de billet ; passée = billet de sa destination', async () => {
  const soiree = (plus, dc) => rendu('/events/dc-welcome-party', pages({ 'site:page:en:dc-welcome-party': { ...W, date: '2027-09-02', suite: null, landing: true, statut: 'annonce', ...plus }, ...(dc ? { 'site:page:en:dc': { ...DC, ...dc } } : {}) }));
  assert.equal(billetDe(await soiree({ statut: 'en_vente' })), '');
  assert.equal(billetDe(await soiree({ inscription_formulaire: true })), '');
  assert.match(await soiree({ inscription: '/contact' }), /href="\/contact"[^>]*event_notify/);
  assert.match(await soiree({ statut: 'passe' }), /href="\/afro-plus-dc#get-notified"/);
  assert.doesNotMatch(await soiree({ statut: 'passe' }, { statut: 'en_vente' }), /#get-notified/);
});

test('séjour : billet avec ses chambres, le texte et le groupe WhatsApp de la liste ; ancien formulaire sur demande', async () => {
  const h = await rendu('/jamaica'), t = billetDe(h);
  assert.doesNotMatch(h, /data-voyage-interet/);
  assert.equal((h.match(/data-liste="notif:jamaica"/g) || []).length, 6, 'haut, 3 chambres, section, bande');
  assert.deepEqual(choix(t), ['Triple share', 'Double share', 'Single room']);
  assert.match(t, /Room preference/); assert.match(t, /as soon as bookings open for Jamaica 2027/); assert.match(t, /chat\.whatsapp\.com/); assert.match(t, /--lb-y:20%/, 'visages gardés');
  const ancien = await rendu('/jamaica', pages({ 'site:page:en:jamaica': { ...J, inscription_formulaire: true } }));
  assert.match(ancien, /data-voyage-interet/); assert.equal(billetDe(ancien), '');
  assert.equal(billetDe(await rendu('/jamaica', pages({ 'site:page:en:jamaica': { ...J, statut: 'en_vente', reserver: { texte: 'Book', href: '/book' }, interet: null } }))), '');
});

test('séjour : « Hold this room » ouvre le billet, chambre déjà choisie, une seule à la fois', async () => {
  const c = await b.newContext({ viewport: { width: 390, height: 800 } }); await horsLigne(c);
  const p = await c.newPage(); const envois = []; p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route('**/.netlify/functions/liste-courte', r => { envois.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await p.goto(srv.url + '/jamaica');
  await p.locator('.vo-garder[data-room="triple"]').evaluate(a => a.click());
  await p.waitForSelector('.lb-sh[open]');
  const pris = () => p.$$eval('.lb-sh [aria-pressed="true"]', l => l.map(x => x.dataset.lbChoix));
  assert.deepEqual(await pris(), ['Triple share']);
  await p.click('.lb-sh [data-lb-choix="Single room"]');
  assert.deepEqual(await pris(), ['Single room']);
  await p.fill('#lb-e', 'kim@example.com'); await p.click('.lb-f button[type="submit"]');
  await p.waitForSelector('.lb-fin:not([hidden])');
  assert.deepEqual([envois[0].liste, envois[0].choix], ['notif:jamaica', ['Single room']]);
  assert.deepEqual(p.errs, []);
  await c.close();
});

test('/afro-plus-dc#get-notified : le billet s’ouvre tout seul, l’inscription part dans notif:dc ; sans l’ancre, rien', async () => {
  const c = await b.newContext({ viewport: { width: 390, height: 800 } }); await horsLigne(c);
  const p = await c.newPage(); let corps = null;
  await p.route('**/.netlify/functions/liste-courte', r => { corps = r.request().postDataJSON(); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await p.goto(srv.url + '/afro-plus-dc'); await p.waitForLoadState('load');
  assert.equal(await p.locator('.lb-sh[open]').count(), 0);
  await p.goto(srv.url + '/contact'); await p.goto(srv.url + '/afro-plus-dc#get-notified');
  await p.waitForSelector('.lb-sh[open]');
  await p.fill('#lb-e', 'ana@example.com'); await p.click('.lb-f button[type="submit"]');
  await p.waitForSelector('.lb-fin:not([hidden])');
  assert.equal(corps.liste, 'notif:dc');
  await c.close();
});
