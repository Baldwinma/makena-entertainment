// Scan immédiat : le téléphone répond tout seul avec sa liste fraîche, le serveur confirme derrière (une seule demande),
// un refus du serveur reprend l'écran, une panne de réseau garde l'entrée et la renvoie.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { chercher, decider, fusionner, fileEntrees } from '../assets/admin/scan-direct.js';
const { auCentre } = await import('../assets/admin/scan-lecteur.js');

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET ||= 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const W = 'pt27_welcome_party', R = 'pt27_red_flag_party';
const billet = (code, id = W, x = {}) => ({ ticket_code: code, ticket_id: id, event_name: 'n', holder_name: 'Ama', status: 'valid', checked_in: false, updated_at: '2027-01-01T00:00:00Z', ...x });
async function appeler(evt) {
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  const vrai = globalThis.fetch, err = console.error, lus = [];
  globalThis.fetch = async u => { lus.push(String(u)); return new Response('[]'); }; console.error = () => {};
  try { const r = await require('../netlify/functions/check-in-ticket.js').handler({ headers: { authorization: 'Bearer ' + createAdminToken('lea') }, ...evt }); return { s: r.statusCode, d: JSON.parse(r.body), lus }; }
  finally { globalThis.fetch = vrai; console.error = err; }
}
const entrer = (ticket, eventId, x = {}) => appeler({ httpMethod: 'POST', body: JSON.stringify({ ticket, eventId, eventName: 'Welcome Party', ...x }) });

test('serveur : un billet valable entre en une seule demande à la base, aussi pour un QR VIP', async () => {
  for (const [qr, code] of [['MKN-AAA-01', 'MKN-AAA-01'], ['MKN-ABCDEFGHJK-V', 'MKN-ABCDEFGHJK-V01']]) {
    const b = fausseBase({ event_tickets: [billet(code), billet('MKN-ABCDEFGHJK-V02', R)] }); utiliserBase(b);
    const r = await entrer(qr, W);
    assert.equal(r.s, 200); assert.equal(r.d.ticket.ticket_code, code); assert.equal(r.d.ticket.event_name, 'Welcome Party');
    assert.deepEqual(b.journal.map(q => q.op), ['update']); assert.deepEqual(r.lus, [], 'aucun réglage relu');
    assert.equal(b.tables.event_tickets[1].checked_in, false);
  }
});

test('serveur : remboursé, autre soirée, déjà entré : toujours refusés ; jamais deux entrées', async () => {
  const b = fausseBase({ event_tickets: [billet('MKN-R', W, { status: 'refunded' }), billet('MKN-A', R), billet('MKN-OK')] }); utiliserBase(b);
  assert.equal((await entrer('MKN-R', W)).d.status, 'refunded');
  assert.equal((await entrer('MKN-A', W)).d.status, 'wrong_event');
  assert.equal((await entrer('MKN-NON', W)).s, 404);
  assert.equal((await entrer('MKN-OK', W)).s, 200);
  assert.equal((await entrer('MKN-OK', W)).d.status, 'already_checked_in');
  assert.deepEqual(b.tables.event_tickets.map(t => t.checked_in), [false, false, true]);
});

test('serveur : entrée renvoyée après une coupure = la même entrée ; celle d’un autre ou plus ancienne reste un refus', async () => {
  const fait = (par, ilYa, marque = '042') => billet('MKN-OK', W, { checked_in: true, checked_in_by: par, checked_in_at: new Date(Date.now() - ilYa).toISOString().replace('Z', marque + '+00:00') });
  const essai = async (t, reprise) => { utiliserBase(fausseBase({ event_tickets: [t] })); return (await entrer('MKN-OK', W, { marque: 42, ...(reprise == null ? {} : { reprise }) })).s; };
  const b = fausseBase({ event_tickets: [billet('MKN-OK')] }); utiliserBase(b);
  await entrer('MKN-OK', W, { marque: 42 }); assert.match(b.tables.event_tickets[0].checked_in_at, /\.\d{3}042Z$/, 'la marque du téléphone est gardée');
  assert.equal(await essai(fait('lea', 5000, '777'), 6000), 409, 'même compte, autre téléphone : une vraie double entrée');
  assert.equal(await essai(fait('lea', 5000), 6000), 200);
  assert.equal(await essai(fait('lea', 5000)), 409, 'sans reprise : déjà entré');
  assert.equal(await essai(fait('kofi', 5000), 6000), 409);
  assert.equal(await essai(fait('lea', 60000), 6000), 409);
});

test('serveur : mise à jour légère de la soirée (tout, puis seulement ce qui a changé) ; sans connexion 401', async () => {
  utiliserBase(fausseBase({ event_tickets: [billet('MKN-1'), billet('MKN-2', W, { checked_in: true, updated_at: new Date().toISOString() }), billet('MKN-3', R)] }));
  const lire = q => appeler({ httpMethod: 'GET', queryStringParameters: q });
  const tout = await lire({ eventId: W });
  assert.deepEqual(tout.d.billets.map(t => t.ticket_code), ['MKN-1', 'MKN-2']);
  assert.deepEqual((await lire({ eventId: W, depuis: tout.d.a })).d.billets.map(t => t.ticket_code), ['MKN-2']);
  assert.equal((await lire({})).s, 400);
  assert.equal((await appeler({ httpMethod: 'GET', headers: {}, queryStringParameters: { eventId: W } })).s, 401);
});

test('téléphone : la décision d’après la liste ; un doute = le serveur', () => {
  const a = (ticketCode, x = {}) => ({ ticketCode, eventId: 'e1', status: 'valid', checkedIn: false, ...x });
  const l = [a('A'), a('B', { checkedIn: true }), a('C', { status: 'refunded' }), a('D', { eventId: 'e2' }), a('E', { eventId: null }), a('F', { sansId: true }), a('MKN-ABCDEFGHJK-V01', { eventId: 'e2' }), a('MKN-ABCDEFGHJK-V02')];
  const dit = c => decider(chercher(l, c, 'e1'), 'e1');
  assert.deepEqual(['A', 'B', 'C', 'D', 'E', 'F', 'INCONNU', 'MKN-ABCDEFGHJK-V'].map(dit), ['ok', 'already_checked_in', 'refunded', 'wrong_event', null, null, null, 'ok']);
  assert.equal(chercher(l, 'MKN-ABCDEFGHJK-V', 'e1').ticketCode, 'MKN-ABCDEFGHJK-V02');
});

test('téléphone : mise à jour mélangée : entrées comptées une fois, billet neuf ajouté, jamais de retour en arrière', () => {
  const d = { events: [{ id: 'e1', totalTickets: 2, checkedInTickets: 1 }], recentScans: [], attendees: [{ ticketCode: 'A', eventId: 'e1', status: 'valid', checkedIn: false }, { ticketCode: 'B', eventId: 'e1', status: 'valid', checkedIn: true }] };
  const lignes = [{ ticket_code: 'A', status: 'valid', checked_in: true, checked_in_at: '2027-01-01T00:00:00Z' }, { ticket_code: 'B', status: 'valid', checked_in: false }, { ticket_code: 'N', status: 'valid', checked_in: false, holder_name: 'Neuf' }];
  const n = fusionner(d, lignes, 'e1');
  assert.deepEqual([n.events[0].checkedInTickets, n.events[0].totalTickets], [2, 3]);
  assert.deepEqual(n.attendees.map(x => [x.ticketCode, x.checkedIn]), [['N', false], ['A', true], ['B', true]], 'le billet neuf en premier, comme la liste du serveur');
  assert.equal(fusionner(n, lignes, 'e1'), n, 'rien de neuf : rien à redessiner');
});

test('file : un envoi qui ne répond jamais compte comme une panne, reste gardé et repart', async () => {
  const garde = {}; globalThis.localStorage = { getItem: k => garde[k] ?? null, setItem: (k, v) => { garde[k] = v; } }; globalThis.addEventListener = globalThis.removeEventListener = () => {};
  const recus = []; let bloques = 0;
  const f = fileEntrees({ delai: 30, envoyer: c => { recus.push(c); return recus.length === 1 ? new Promise(() => {}) : Promise.resolve({}); }, surRefus: () => {}, surAttente: n => { bloques = n; } });
  f.ajouter({ code: 'A', eventId: W, eventName: 'n', nom: '' });
  await new Promise(ok => setTimeout(ok, 60)); assert.equal(bloques, 1); assert.equal(JSON.parse(garde['mk-scan-attente']).length, 1);
  f.reprendre(); await new Promise(ok => setTimeout(ok, 20)); f.arreter();
  assert.equal(bloques, 0); assert.equal(garde['mk-scan-attente'], '[]'); assert.ok(recus[1].reprise > 0);
});

test('caméra : le QR le plus au centre ; jamais un QR hors de l’image visible', () => {
  const qr = (rawValue, x, y) => ({ rawValue, boundingBox: { x: x - 10, y: y - 10, width: 20, height: 20 } }), vue = { l: 720, h: 1280, rapport: 1 };
  assert.equal(auCentre([qr('voisin', 100, 500), qr('moi', 350, 650)], vue), 'moi');
  assert.equal(auCentre([qr('bas', 360, 1200)], vue), null);
});

/* ───────── écran ───────── */
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const att = (ticketCode, holderName, x = {}) => ({ ticketCode, holderName, holderEmail: '', eventId: 'e1', eventName: 'Welcome Party', tierName: 'Early', status: 'valid', checkedIn: false, source: 'makena', ...x });
const EVENTS = { events: [{ id: 'e1', name: 'Welcome Party', date: 'June 5, 2027', totalTickets: 4, checkedInTickets: 0 }], recentScans: [],
  attendees: [att('MKN-A', 'Ama'), att('MKN-B', 'Bo'), att('MKN-C', 'Cy')] };
async function ecran(surEntree, contexte, reponse = EVENTS) {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, contexte, routes: {
    '**/.netlify/functions/admin-events': r => r.fulfill(json(200, reponse)),
    '**/.netlify/functions/check-in-ticket?*': r => r.fulfill(json(200, { a: new Date().toISOString(), billets: [] })),
    '**/.netlify/functions/check-in-ticket': r => surEntree(r, JSON.parse(r.request().postData())),
  } });
  const pret = p.waitForResponse('**/check-in-ticket?*');
  await p.goto(srv.url + '/admin#/scan'); await p.waitForSelector('#sc-soiree'); await pret; await p.waitForTimeout(50);
  return p;
}
const taper = async (p, code) => { await p.fill('#sc-code', code); await p.press('#sc-code', 'Enter'); };
const ton = (p, t) => p.waitForSelector(`[data-sc-resultat][open][data-sc-ton="${t}"]`, { timeout: 3000 });

test('écran : vert sans attendre le serveur, billets à la suite, deuxième passage refusé sur place', async () => {
  const envoyes = [], attente = [];
  const p = await ecran((r, c) => { envoyes.push(c); attente.push(r); });
  await taper(p, 'MKN-A'); await ton(p, 'ok');
  assert.match(await p.textContent('[data-sc-resultat]'), /Ama/); assert.match(await p.textContent('[data-sc-n]'), /^1/);
  await p.click('[data-sc-suivant]'); await taper(p, 'MKN-B'); await ton(p, 'ok'); assert.match(await p.textContent('[data-sc-resultat]'), /Bo/);
  await p.click('[data-sc-suivant]'); await taper(p, 'MKN-A'); await ton(p, 'attention');
  assert.ok(envoyes.every(c => c.marque >= 1 && c.marque <= 999 && !c.reprise));
  assert.deepEqual(envoyes.map(({ marque, ...c }) => c), ['MKN-A', 'MKN-B'].map(ticket => ({ ticket, eventId: 'e1', eventName: 'Welcome Party' })), 'un seul envoi par billet, aucune réponse encore reçue');
  for (const r of attente) await r.fulfill(json(200, { status: 'checked_in', ticket: {} }));
  await p.waitForFunction(() => localStorage.getItem('mk-scan-attente') === '[]'); assert.match(await p.textContent('[data-sc-n]'), /^2/);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('écran : le serveur refuse après le vert → rouge avec le nom, même si un autre billet est affiché', async () => {
  const attente = [];
  const p = await ecran(r => attente.push(r));
  await taper(p, 'MKN-A'); await ton(p, 'ok'); await p.click('[data-sc-suivant]'); await taper(p, 'MKN-B'); await ton(p, 'ok');
  await attente[0].fulfill(json(409, { status: 'already_checked_in', ticket: { ticket_code: 'MKN-A', holder_name: 'Ama', checked_in_at: new Date().toISOString() } }));
  await ton(p, 'erreur');
  assert.match(await p.textContent('[data-sc-resultat]'), /Ama[\s\S]*autre porte|Ama[\s\S]*another door/);
  await p.mouse.click(180, 200); await p.keyboard.type('MKN'); await p.keyboard.press('Enter');
  assert.equal(await p.getAttribute('[data-sc-resultat]', 'data-sc-ton'), 'erreur'); assert.equal(await p.isVisible('[data-sc-resultat]'), true, 'un geste déjà parti ne l’efface pas');
  await attente[1].fulfill(json(200, { status: 'checked_in', ticket: {} }));
  await p.waitForTimeout(150); assert.equal(await p.getAttribute('[data-sc-resultat]', 'data-sc-ton'), 'erreur', 'le refus reste jusqu’au geste');
  await p.reload(); await ton(p, 'erreur'); assert.match(await p.textContent('[data-sc-resultat]'), /Ama/, 'pas lu : remontré à la réouverture');
  await p.waitForTimeout(1050); await p.mouse.click(180, 200); assert.equal(await p.isVisible('[data-sc-resultat]'), false, 'lu : un toucher n’importe où suffit'); assert.equal(await p.evaluate(() => localStorage.getItem('mk-scan-refus')), '[]');
  await p.context().close();
});

test('écran : réseau coupé pendant l’envoi : dit à l’écran, gardé, renvoyé avec son âge', async () => {
  const envoyes = [];
  const p = await ecran((r, c) => { envoyes.push(c); return envoyes.length === 1 ? r.abort() : r.fulfill(json(200, { status: 'checked_in', ticket: {} })); });
  await taper(p, 'MKN-A'); await ton(p, 'ok'); await p.click('[data-sc-suivant]');
  await p.waitForSelector('[data-sc-attente]:not([hidden])'); assert.match(await p.textContent('[data-sc-attente]'), /1 /);
  await p.waitForSelector('[data-sc-attente]', { state: 'hidden', timeout: 8000 });
  assert.equal(envoyes.length, 2); assert.ok(envoyes[1].reprise > 0); assert.equal(envoyes[1].marque, envoyes[0].marque);
  await p.context().close();
});

test('écran : coupure longue puis copie du billet : refusée par le téléphone, même si le serveur décide', async () => {
  const envoyes = [];
  const p = await ecran((r, c) => { envoyes.push(c); return r.abort(); });
  await taper(p, 'MKN-A'); await ton(p, 'ok'); await p.click('[data-sc-suivant]');
  await p.evaluate(() => { const v = Date.now; Date.now = () => v() + 60000; });
  await taper(p, 'MKN-A'); await ton(p, 'attention');
  assert.ok(envoyes.every((c, i) => !i || c.reprise), 'jamais une deuxième entrée envoyée');
  await p.context().close();
});

test('écran : déjà scanné : l’heure en grand, depuis combien de temps, par qui, et le billet', async () => {
  const le = new Date(Date.now() - 12 * 60000), h = le.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const p = await ecran(r => r.fulfill(json(409, { status: 'already_checked_in', ticket: { ticket_code: 'MKN-HORS', holder_name: 'Hors', checked_in_at: le.toISOString(), checked_in_by: 'porte2' } })), { timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone }, { ...EVENTS, attendees: [att('MKN-A', 'Ama', { checkedIn: true, checkedInAt: le.toISOString(), checkedInBy: 'kofi', holderEmail: 'ama@x.io', purchasedAt: '2027-01-05T12:00:00Z' })] });
  await taper(p, 'MKN-A'); await ton(p, 'attention');
  assert.match(await p.textContent('.sc-res-h'), new RegExp(h)); assert.ok(await p.$eval('.sc-res-h', x => parseFloat(getComputedStyle(x).fontSize)) >= 36);
  const texte = await p.textContent('[data-sc-resultat]');
  for (const m of [/Déjà scanné/, /il y a 12 min/, /Ama/, /Scanné par\s*kofi/, /Welcome Party/, /Early/, /5 janvier 2027/, /ama@x\.io/, /MKN-A/]) assert.match(texte, m);
  await p.click('[data-sc-suivant]'); await taper(p, 'MKN-HORS'); await ton(p, 'attention');
  assert.match(await p.textContent('[data-sc-resultat]'), new RegExp(h + '[\\s\\S]*porte2'), 'aussi quand c’est le serveur qui répond');
  assert.ok(await p.$eval('[data-sc-resultat]', x => x.scrollHeight <= x.clientHeight), 'tout tient sans défiler');
  await p.context().close();
});

test('écran : « Allumer la caméra » a l’allure d’un bouton plein', async () => {
  const p = await ecran(() => {});
  const r = await p.$eval('.sc-allumer-bt', x => { const s = getComputedStyle(x); return { fond: s.backgroundColor, h: x.offsetHeight, rond: parseFloat(s.borderRadius), icone: !!x.querySelector('svg') }; });
  assert.ok(r.h >= 48 && r.rond >= 20 && r.icone && !/rgba\(0, 0, 0, 0\)/.test(r.fond), JSON.stringify(r));
  await p.context().close();
});

test('écran : un toucher n’importe où ferme le résultat, même long ou qui glisse ; rien n’est touché dessous', async () => {
  const p = await ecran(r => r.fulfill(json(200, { status: 'checked_in', ticket: {} })), { hasTouch: true });
  const doigt = await p.context().newCDPSession(p), touche = (type, x, y) => doigt.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await p.evaluate(() => { window.__dessous = 0; document.querySelector('.sc').addEventListener('click', e => { if (e.detail) window.__dessous++; }); /* detail 0 : touche Entrée */ });
  for (const [x, y, glisse, duree] of [[40, 40, 0, 20], [180, 450, 0, 900], [300, 250, 30, 60], [180, 860, 0, 20]]) {
    await p.evaluate(() => document.activeElement.blur()); await p.fill('#sc-code', 'MKN-A'); await p.press('#sc-code', 'Enter');
    await p.waitForSelector('[data-sc-resultat][open]');
    await touche('touchStart', x, y); await p.waitForTimeout(duree); if (glisse) await touche('touchMove', x + glisse, y + glisse); await touche('touchEnd');
    await p.waitForSelector('[data-sc-resultat]', { state: 'hidden', timeout: 1500 });
  }
  assert.equal(await p.evaluate(() => window.__dessous), 0);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('écran : billet absent de la liste : le serveur décide, comme avant', async () => {
  const p = await ecran((r, c) => r.fulfill(c.ticket === 'MKN-NEUF' ? json(200, { status: 'checked_in', ticket: { ticket_code: 'MKN-NEUF', holder_name: 'Neuf' } }) : json(404, { status: 'not_found' })));
  await taper(p, 'MKN-NEUF'); await ton(p, 'ok'); await p.click('[data-sc-suivant]');
  await taper(p, 'MKN-FAUX'); await ton(p, 'erreur');
  await p.context().close();
});

test('caméra : lecteur du téléphone utilisé quand il existe, QR seulement, billet vert en moins d’une demi-seconde', async () => {
  const p = await ecran(() => {});
  await p.evaluate(() => {
    window.__vus = 0;
    window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code', 'ean_13']; } constructor(o) { window.__formats = o.formats; } async detect() { window.__vus++; return window.__qr ? [{ rawValue: window.__qr, boundingBox: { x: 27, y: 27, width: 9, height: 9 } }] : []; } };
    navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 64, 64); window.__flux = c.captureStream(30); setInterval(() => c.getContext('2d').fillRect(0, 0, 64, 64), 30); return window.__flux; };
  });
  await p.click('[data-sc-camera]'); await p.waitForFunction(() => window.__vus > 2);
  assert.deepEqual(await p.evaluate(() => window.__formats), ['qr_code']);
  const ms = await p.evaluate(() => new Promise(ok => { const t = performance.now(); window.__qr = 'https://makenaevents.com/ticket?ticket=MKN-C'; const v = () => (document.querySelector('[data-sc-resultat][open][data-sc-ton="ok"]') ? ok(performance.now() - t) : requestAnimationFrame(v)); v(); }));
  assert.ok(ms < 500, ms + ' ms');
  await p.evaluate(() => { window.__qr = null; }); await p.click('[data-sc-suivant]'); await p.click('[data-sc-camera-stop]');
  assert.equal(await p.evaluate(() => window.__flux.getTracks().every(x => x.readyState === 'ended')), true, 'caméra rendue');
  assert.deepEqual(p.errs, []); await p.context().close();
});
