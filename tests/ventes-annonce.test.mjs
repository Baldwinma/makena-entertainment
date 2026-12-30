// Ventes › Clients › Inscrits : écrire une annonce avec le vrai serveur (fausse base). Essai obligatoire, puis envoi ; suivi d'une personne ; ce que rapporte chaque liste.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { fausseBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.SITE_URL = 'https://makenaevents.com';
const { traiter } = require('../netlify/functions/admin-campagne.js');
const { traiter: traiterAuto } = require('../netlify/functions/admin-envois-auto.js');
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const T = '2026-12-02T10:00:00Z', PHOTO = 'images/accueil/paris.webp';
const PAGE = { slug: 'paris', genre: 'festival', chemin: '/paris', nom: 'Paris', debut: '2027-06-18', dates: 'Jun 18–22, 2027', lieu: 'Paris, France', vend: true, billets: ['p1'], photos: [PHOTO, 'images/accueil/boat.webp'], soirees: [{ id: 'boat', nom: 'Boat Party', date: 'Fri, Jun 18', photo: 'images/accueil/boat.webp', lien: '/paris#soiree-boat' }], passes: [{ id: 'p1', nom: '3X Pass' }], tarifs: [] };
const inscrits = [['ana@x.io', { prenom: 'Ana', tel: '+33612345678' }], ['bo@x.io', {}], ['cy@x.io', {}]];
const LISTES = [{ liste: 'notif:paris', type: 'notif', id: 'paris', nom: 'paris', inscrits: inscrits.map(([email, x]) => ({ email, t: T, ...x })) }];

async function ouvrir(largeur) {
  const base = fausseBase({ app_settings: inscrits.map(([email, x]) => ({ key: 'site:liste:notif:paris:' + email, value: JSON.stringify({ email, liste: 'notif:paris', t: T, ...x }) })), event_orders: [{ id: 1, customer_email: 'cy@x.io', event_name: 'Boat Party', purchased_at: '2026-12-05T10:00:00Z', payment_status: 'paid' }], event_tickets: [], trip_bookings: [] }, { reel: true });
  const envois = [], suivis = [], regles = [], deps = { env: { RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 't@x.co', UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123' }, requireRole: async () => ({ username: 'lea' }), getSupabase: () => base, lireDesinscrits: async () => new Set(), lirePages: async () => [PAGE], charger: async () => {},
    dispo: async () => ({ soldOut: false, activeTier: { id: 'a', name: 'Release 1', amount: 3900, currency: 'eur' }, tiers: [] }), envoyer: async m => { envois.push(...m); return m.map(x => ({ email: x.to, ok: true })); } };
  const p = await ouvrirAdmin(b, srv, { largeur, routes: {
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
    '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, { totaux: {}, tendance: {}, parJour: [], parSoiree: [], recentes: [], tableau: { destinations: [{ id: 'paris', nom: 'Paris' }], evenements: [], commandes: [], voyages: [], codes: [], invitations: [], taux: { usd: 1, eur: 0.8 } } })),
    '**/.netlify/functions/admin-groupes': r => r.fulfill(json(200, { groupes: [] })),
    '**/.netlify/functions/admin-listes': r => r.fulfill(json(200, { listes: LISTES, achats: { 'cy@x.io': [{ nom: 'Boat Party', t: '2026-12-05T10:00:00Z' }] }, suivi: {} })),
    '**/.netlify/functions/admin-suivi': r => { const c = r.request().postDataJSON(); suivis.push(c); return r.fulfill(json(200, { suivi: { note: c.note || '', contacte: c.contacte ? new Date().toISOString() : '', par: c.contacte ? 'lea' : '' } })); },
    '**/.netlify/functions/admin-campagne': async r => { const q = r.request(), x = await traiter({ httpMethod: q.method(), headers: {}, body: q.postData() }, deps); return r.fulfill({ status: x.statusCode, contentType: 'application/json', body: x.body }); },
    '**/.netlify/functions/admin-envois-auto': async r => { const q = r.request(), x = await traiterAuto({ httpMethod: q.method(), headers: {}, body: q.postData() }, { ...deps, fiches: async () => [PAGE], ouvertes: async () => new Map(), achats: async () => new Map() }); return r.fulfill({ status: x.statusCode, contentType: 'application/json', body: x.body }); },
    '**/.netlify/functions/admin-site?action=reglage*': r => r.fulfill(json(200, { schema: [], contenu: { panier: { sujet: 'Cart', actif: true }, attente: { sujet: 'Spot', actif: true } }, version: 'v1' })),
    '**/.netlify/functions/admin-site': r => { const c = r.request().method() === 'POST' ? r.request().postDataJSON() : null; if (c?.action !== 'reglage') return r.fallback(); regles.push(c); return r.fulfill(json(200, { ok: true, version: 'v2' })); },
    '**/.netlify/functions/admin-images': r => r.fulfill(json(200, { images: [] })),
    'https://makenaevents.com/**': r => { const u = new URL(r.request().url()), f = decodeURIComponent(u.pathname === '/.netlify/images' ? u.searchParams.get('url') : u.pathname).slice(1); return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: f.endsWith('png') ? 'image/png' : 'image/webp' }) : r.abort(); },
  } });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url + '/admin#/ventes'); await p.click('[data-vt-onglet="clients"]'); await p.locator('[data-ve-listes]').scrollIntoViewIfNeeded(); await p.waitForSelector('[data-ls-inscrit]');
  return { p, envois, suivis, regles };
}
/* chaque bloc prend toute la largeur : rien côte à côte au téléphone */
const largeurs = p => p.$$eval('.an > *', l => l.map(x => Math.round(x.getBoundingClientRect().width)));
const mesures = async (p, l) => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.vz-pan').scrollWidth <= document.querySelector('.vz-pan').clientWidth), 'pas de débordement à ' + l);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.vz-pan *')].filter(x => !x.childElementCount && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent)), []);
  assert.deepEqual(await p.$$eval('.vz-pan :is(button,select,input,textarea)', x => x.filter(e => e.getClientRects().length && (e.closest('label') || e).getBoundingClientRect().height < 43.5).map(e => e.outerHTML.slice(0, 90))), []);
  assert.deepEqual(p.errs, []);
};

test('écrire une annonce : vrai e-mail en aperçu, envoi bloqué sans essai, un mot changé redemande un essai, puis envoi ; 375 et 1280', async () => {
  for (const largeur of [375, 1280]) {
    const { p, envois } = await ouvrir(largeur);
    await p.click('[data-ls-annonce]'); await p.waitForSelector('[data-ca-apercu][srcdoc]');
    assert.equal(await p.inputValue('#ca-page'), 'paris'); assert.equal(await p.textContent('[data-ca-sujet]'), 'Paris is open: get your tickets');
    const mail = p.frameLocator('[data-ca-apercu]');
    assert.match(await mail.locator('h1').textContent(), /Paris is on sale/); assert.match(await mail.locator('body').textContent(), /€39/);
    assert.match(await p.textContent('[data-ca-compte]'), /^3 /); assert.ok(await p.isDisabled('[data-ca-envoyer]'));
    if (process.env.CAPTURES) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.CAPTURES}/annonce-${largeur}.png` }); await p.locator('[data-ca-apercu]').scrollIntoViewIfNeeded(); await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.CAPTURES}/annonce-vue-${largeur}.png` }); }
    /* le même e-mail vu par un téléphone en mode noir */
    const papier = () => mail.locator('table.m-papier').evaluate(e => getComputedStyle(e).backgroundColor), clair = await papier();
    await p.click('[data-vm="sombre"]'); assert.equal(await p.getAttribute('[data-vm="sombre"]', 'aria-pressed'), 'true'); assert.match(await p.getAttribute('[data-ca-apercu]', 'srcdoc'), /@media all\{|m-papier/);
    await p.click('[data-vm="clair"]'); assert.equal(await papier(), clair); assert.ok(await p.isVisible('[data-ca-cadrer]'));
    if (largeur === 375) assert.ok((await largeurs(p)).every(w => w > 320), 'un bloc sous l’autre');
    await p.check('#ca-pas'); await p.waitForFunction(() => /^2 /.test(document.querySelector('[data-ca-compte]').textContent));
    await p.fill('#ca-essai', 'moi@x.io');
    for (let i = 1; i <= 2; i++) { await p.click('[data-ca-essai]'); await p.waitForFunction(() => !document.querySelector('[data-ca-essai]').disabled); assert.equal(envois.length, i, 'autant d’essais que voulu'); }
    assert.ok(envois.every(m => m.to === 'moi@x.io' && m.subject.startsWith('[TEST]'))); assert.ok(await p.isEnabled('[data-ca-envoyer]'));
    if (process.env.CAPTURES) { await p.locator('.an-fin').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.CAPTURES}/annonce-fin-${largeur}.png` }); }
    await p.fill('#ca-titre', 'Paris, let’s go'); assert.ok(await p.isDisabled('[data-ca-envoyer]'), 'texte changé : nouvel essai');
    await p.waitForFunction(() => !document.querySelector('.an-vieux')); assert.ok(await p.isDisabled('[data-ca-envoyer]'));
    await p.click('[data-ca-theme="or"]'); await p.waitForFunction(() => !document.querySelector('.an-vieux'));
    assert.match(await p.getAttribute('[data-ca-apercu]', 'srcdoc'), /#F0CF7A/);
    await p.click('[data-ca-essai]'); await p.waitForFunction(() => !document.querySelector('[data-ca-envoyer]').disabled);
    await mesures(p, largeur);
    p.once('dialog', d => d.accept()); await p.click('[data-ca-envoyer]'); await p.waitForSelector('[data-ca-fini="oui"]');
    assert.deepEqual(envois.slice(3).map(m => m.to).sort(), ['ana@x.io', 'bo@x.io'], 'pas celui qui a acheté');
    await p.waitForFunction(() => /déjà reçu|already got/.test(document.querySelector('[data-ca-compte]').textContent)); assert.ok(await p.isDisabled('[data-ca-envoyer]'));
    assert.deepEqual(p.errs, []); await p.context().close();
  }
});

test('mot inconnu dans le texte : dit sur place, essai et envoi bloqués', async () => {
  const { p, envois } = await ouvrir(375);
  await p.click('[data-ls-annonce]'); await p.waitForSelector('[data-ca-apercu][srcdoc]');
  await p.fill('#ca-intro', 'Hi {prenom}'); await p.waitForFunction(() => /\{prenom\}/.test(document.querySelector('[data-ca-err]').textContent));
  await p.fill('#ca-essai', 'moi@x.io'); await p.click('[data-ca-essai]'); assert.equal(envois.length, 0); assert.ok(await p.isDisabled('[data-ca-envoyer]'));
  await p.context().close();
});

test('personne : note, contacté tout seul quand on lui écrit ; ce que rapporte chaque liste ; 375 et 1280', async () => {
  for (const largeur of [375, 1280]) {
    const { p, suivis } = await ouvrir(largeur);
    assert.match(await p.textContent('[data-ls-rend="notif:paris"]'), /1 (sur|of) 3/);
    await p.click('[data-ls-inscrit="ana@x.io"]'); await p.waitForSelector('[data-ls-suivi]');
    await p.fill('#ls-note', 'Rappeler lundi'); await p.click('[data-ls-noter]'); await p.waitForFunction(() => !document.querySelector('[data-ls-noter]').disabled);
    await p.$eval('[data-ls-whatsapp]', a => a.addEventListener('click', e => e.preventDefault())); await p.click('[data-ls-whatsapp]');
    await p.waitForFunction(() => /lea/.test(document.querySelector('[data-ls-contacte]').textContent));
    assert.deepEqual(suivis, [{ email: 'ana@x.io', note: 'Rappeler lundi' }, { email: 'ana@x.io', contacte: true }]);
    await mesures(p, largeur);
    if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/suivi-${largeur}.png` });
    await p.context().close();
  }
});

const pret = p => p.waitForFunction(() => !document.querySelector('.an-vieux')), srcdoc = p => p.getAttribute('[data-ca-apercu]', 'srcdoc');
test('mise en page : photo de Médias ou aucune, photos du bas, couleurs à soi, soirées, second bouton, ordre ; 375 et 1280', async () => {
  for (const largeur of [375, 1280]) {
    const { p } = await ouvrir(largeur);
    await p.click('[data-ls-annonce]'); await p.waitForSelector('[data-ca-apercu][srcdoc]');
    await p.click('[data-ca-photo="aucune"]'); await pret(p); await p.waitForFunction(() => !document.querySelector('[data-ca-apercu]').srcdoc.includes('w=1200'));
    await p.click('[data-ca-photo-autre]'); await p.waitForSelector('dialog.an-medias [data-image-url], dialog.an-medias [data-image-choix], dialog.an-medias .mka-img', { timeout: 8000 });
    if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/medias-${largeur}.png` });
    await p.click('dialog.an-medias [data-images-fermer]'); await p.waitForSelector('dialog.an-medias', { state: 'detached' });
    assert.equal(await p.evaluate(() => document.getElementById('mka-images').closest('dialog')), null, 'Médias rendu à la page');
    await p.click('[data-ca-theme="perso"]'); await p.$eval('#ca-teinte-papier', i => { i.value = '#0b6f80'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await pret(p); await p.waitForFunction(() => document.querySelector('[data-ca-apercu]').srcdoc.includes('#0B6F80'));
    await p.uncheck('#ca-soiree-0'); await p.waitForFunction(() => !document.querySelector('[data-ca-apercu]').srcdoc.includes('Boat Party'));
    await p.click('[data-ca-pli="second"] summary'); await p.fill('#ca-bouton2', 'See the parties'); await p.waitForFunction(() => /lien|link/.test(document.querySelector('[data-ca-err]').textContent));
    await p.fill('#ca-lien2', '/paris#week'); await pret(p); await p.waitForFunction(() => document.querySelector('[data-ca-apercu]').srcdoc.includes('See the parties'));
    await p.click('[data-ca-pli="ordre"] summary'); await p.click('[data-ca-bouge="titre"][data-sens="1"]');
    assert.match(await p.getAttribute('[data-ca-ordre]', 'data-ca-ordre'), /^photo infos titre/); assert.equal(await p.evaluate(() => document.activeElement.dataset.caBouge), 'titre');
    await p.click('[data-ca-pli="bas"] summary'); await pret(p); await mesures(p, largeur);
    if (process.env.CAPTURES) { for (const [n, q] of [['couleurs', '#ca-coul'], ['plis', '[data-ca-pli="second"]']]) { await p.$eval(q, x => x.scrollIntoView({ block: 'start' })); await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.CAPTURES}/mep-${n}-${largeur}.png` }); } }
    await p.context().close();
  }
});

test('programmer une annonce : bloqué sans essai, rangée dans la liste, annulable ; 375 et 1280', async () => {
  for (const largeur of [375, 1280]) {
    const { p, envois } = await ouvrir(largeur);
    await p.click('[data-ls-annonce]'); await p.waitForSelector('[data-ca-apercu][srcdoc]');
    const demain = new Date(Date.now() + 864e5).toISOString().slice(0, 11) + '18:00';
    await p.fill('#ca-quand', demain); assert.ok(await p.isDisabled('[data-ca-programmer]'));
    await p.fill('#ca-essai', 'moi@x.io'); await p.click('[data-ca-essai]'); await p.waitForFunction(() => !document.querySelector('[data-ca-programmer]').disabled);
    await p.click('[data-ca-programmer]'); await p.waitForSelector('[data-ca-prevue="prevue"]'); assert.match(await p.textContent('[data-ca-prevue]'), /Paris is open.*(18:00|6:00)/); assert.equal(envois.length, 1, 'rien d’autre que l’essai');
    await mesures(p, largeur);
    if (process.env.CAPTURES) { await p.$eval('.an-prog', x => x.scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.CAPTURES}/programmer-${largeur}.png` }); }
    p.once('dialog', d => d.accept()); await p.click('[data-ca-annuler]'); await p.waitForSelector('[data-ca-prevue]', { state: 'detached' });
    assert.deepEqual(p.errs, []); await p.context().close();
  }
});

test('envois automatiques : tout coupé au départ, essai puis allumé, coupé ; ceux déjà en place visibles ; 375 et 1280', async () => {
  for (const largeur of [375, 1280]) {
    const { p, envois, regles } = await ouvrir(largeur);
    await p.click('[data-ls-auto]'); await p.waitForSelector('[data-ea]');
    assert.deepEqual(await p.$$eval('[data-ea]', l => l.map(x => [x.dataset.ea, x.querySelector('[role=switch]').getAttribute('aria-checked')])), [['auto_release', 'false'], ['auto_derniere', 'false'], ['relance', 'false'], ['auto_solde', 'false']]);
    assert.match(await p.textContent('[data-ea-deja]'), /Panier abandonné/); await mesures(p, largeur);
    if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/auto-${largeur}.png` });
    await p.click('[data-ea="auto_release"] .ea-nom'); await p.waitForSelector('[data-ea-apercu][srcdoc]'); assert.ok(await p.isDisabled('[data-ea-bascule]'));
    await p.fill('#ea-essai', 'moi@x.io'); await p.click('[data-ea-essai]'); await p.waitForFunction(() => !document.querySelector('[data-ea-bascule]').disabled); assert.equal(envois.length, 1);
    await p.click('[data-ea-bascule]'); await p.waitForFunction(() => /Allumé/.test(document.querySelector('[data-ea-dit]').textContent)); await p.waitForTimeout(300); await mesures(p, largeur);
    if (process.env.CAPTURES) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.CAPTURES}/auto-detail-${largeur}.png` }); await p.locator('[data-ea-apercu]').scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.CAPTURES}/auto-mail-${largeur}.png` }); }
    await p.click('[data-ea-retour]'); const inter = '[data-ea-inter="auto_release"]', attend = v => p.waitForFunction(([q, x]) => { const b = document.querySelector(q); return b && !b.disabled && b.getAttribute('aria-checked') === x; }, [inter, v]);
    /* interrupteur dans la liste : coupe et rallume sur place, l'essai de ce texte est déjà fait */
    await attend('true'); await p.click(inter); await attend('false'); await p.click(inter); await attend('true');
    /* un envoi déjà en place : même réglage que Réglages › E-mails, le reste du réglage ne bouge pas */
    await p.click('[data-ea-inter="panier"]'); await p.waitForFunction(() => { const b = document.querySelector('[data-ea-inter="panier"]'); return !b.disabled && b.getAttribute('aria-checked') === 'false'; });
    assert.deepEqual([regles.length, regles[0].nom, regles[0].version, regles[0].contenu.panier, regles[0].contenu.attente], [1, 'emails', 'v1', { sujet: 'Cart', actif: false }, { sujet: 'Spot', actif: true }]);
    /* jamais essayé : l'interrupteur ouvre l'essai et reste coupé */
    await p.click('[data-ea-inter="auto_derniere"]'); await p.waitForSelector('#ea-essai'); assert.match(await p.textContent('#ea-err'), /essai/); await p.click('[data-ea-retour]'); assert.equal(await p.getAttribute('[data-ea-inter="auto_derniere"]', 'aria-checked'), 'false');
    await p.click('[data-ea="auto_release"] .ea-nom'); await p.click('[data-ea-bascule]'); await p.waitForFunction(() => /Essai envoyé/.test(document.querySelector('[data-ea-dit]').textContent));
    await p.click('[data-ea-retour]'); await p.click('[data-ea="auto_solde"] .ea-nom'); await p.waitForSelector('[data-ea-sans-date]'); assert.ok(await p.isDisabled('[data-ea-bascule]'));
    assert.deepEqual(p.errs, []); await p.context().close();
  }
});
