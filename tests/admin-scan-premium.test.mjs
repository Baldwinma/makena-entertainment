// Scan : jauge des entrées, rythme par quart d'heure, résultat plein écran avec grande icône, entrées récentes avec initiales,
// viseur caméra ; mouvement coupé si l'utilisateur le demande.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const ilYa = min => new Date(Date.now() - min * 60000).toISOString();
const NOM = 'Welcome Party';
const EVENTS = { events: [{ id: 'e1', name: NOM, date: 'June 5, 2027', totalTickets: 80, checkedInTickets: 20 }],
  attendees: [{ ticketCode: 'MKN-AAA-01', eventName: NOM, holderName: 'Ama Owusu', holderEmail: 'ama@x.com', checkedIn: false, source: 'makena' }],
  recentScans: [
    { ticket_code: 'MKN-1', event_name: NOM, holder_name: 'Kojo Mensah', checked_in_at: ilYa(2) },
    { ticket_code: 'MKN-2', event_name: NOM, holder_name: 'Efua', checked_in_at: ilYa(9) },
    { ticket_code: 'MKN-3', event_name: NOM, holder_name: 'Yaw', checked_in_at: ilYa(40) },
  ] };
let entres = 0;
const routes = {
  '**/.netlify/functions/admin-events': r => r.fulfill(json(200, { ...EVENTS, events: EVENTS.events.map(e => ({ ...e, checkedInTickets: e.checkedInTickets + entres })),
    recentScans: entres ? [{ ticket_code: 'MKN-AAA-01', event_name: NOM, holder_name: 'Ama Owusu', checked_in_at: ilYa(0) }, ...EVENTS.recentScans] : EVENTS.recentScans })),
  '**/.netlify/functions/check-in-ticket': r => {
    const c = JSON.parse(r.request().postData());
    if (c.ticket === 'MKN-AAA-01') { entres += 1; return r.fulfill(json(200, { status: 'checked_in', ticket: { ticket_code: c.ticket, holder_name: 'Ama Owusu' } })); }
    return r.fulfill(json(404, { status: 'not_found' }));
  },
};

test('jauge, rythme, icônes de résultat, initiales ; 375 et 1280', async () => {
  for (const largeur of [375, 1280]) {
    entres = 0;
    const p = await ouvrirAdmin(b, srv, { largeur, routes });
    await p.goto(srv.url + '/admin#/scan');
    await p.waitForSelector('#sc-soiree option[value="e1"]', { state: 'attached' });
    await p.selectOption('#sc-soiree', 'e1');
    await p.waitForSelector('[data-sc-jauge]');
    assert.equal(await p.getAttribute('[data-sc-jauge]', 'data-pct'), '25');
    assert.equal(await p.$eval('[data-sc-jauge] i', x => x.style.width), '25%');
    assert.deepEqual(await p.$$eval('.sc-ryt i', l => l.map(x => x.dataset.n)), ['0', '0', '0', '0', '0', '1', '0', '2'], 'une barre par quart d’heure');
    assert.equal((await p.textContent('[data-sc-compte]')).match(/25 %/g).length, 1, 'pourcentage affiché une seule fois');
    assert.match(await p.textContent('[data-sc-rythme]'), /2 /, '2 entrées sur les 15 dernières minutes');
    assert.equal(await p.textContent('[data-sc-recents] li:first-child [data-sc-init]'), 'KM');
    await p.fill('#sc-code', 'MKN-AAA-01'); await p.click('[data-sc-entrer]');
    await p.waitForSelector('[data-sc-resultat][open].sc-res--ok [data-sc-icone="ok"]');
    assert.equal(await p.getAttribute('[data-sc-jauge]', 'data-pct'), '26');
    assert.equal(await p.textContent('[data-sc-recents] li:first-child [data-sc-init]'), 'AO', 'la personne qui vient d’entrer est en premier');
    await p.click('[data-sc-suivant]');
    await p.fill('#sc-code', 'MKN-NON-01'); await p.click('[data-sc-entrer]');
    await p.waitForSelector('[data-sc-resultat][open].sc-res--erreur [data-sc-icone="erreur"]');
    const t = await p.$eval('[data-sc-icone]', x => x.getBoundingClientRect().width);
    assert.ok(t >= 40, 'grande icône : ' + t);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const petits = await p.evaluate(() => [...document.querySelectorAll('main *')].filter(x => !x.closest('.mka-cache') && x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 13).map(x => x.textContent.trim()));
    assert.deepEqual(petits, []);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('mouvement réduit : pas d’animation sur le résultat ni le viseur', async () => {
  const p = await ouvrirAdmin(b, srv, { routes });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url + '/admin#/scan');
  await p.waitForSelector('#sc-soiree option[value="e1"]', { state: 'attached' });
  await p.selectOption('#sc-soiree', 'e1');
  await p.fill('#sc-code', 'MKN-AAA-01'); await p.click('[data-sc-entrer]');
  await p.waitForSelector('[data-sc-resultat][open].sc-res--ok');
  const anim = await p.evaluate(() => [...document.querySelectorAll('.sc-res, .sc-res *, .sc-vis, .sc-vis *')].map(x => getComputedStyle(x).animationName).filter(n => n && n !== 'none'));
  assert.deepEqual(anim, []);
  await p.context().close();
});

test('résultat plein écran : couvre tout, une couleur par réponse, posée sans attendre d’animation ; un toucher suffit pour le billet suivant', async () => {
  const reponses = { OK: [200, { status: 'checked_in', ticket: { ticket_code: 'OK', holder_name: 'Ama' } }], DEJA: [409, { status: 'already_checked_in', ticket: { ticket_code: 'DEJA', checked_in_at: ilYa(5) } }], AUTRE: [409, { status: 'wrong_event', ticket: { ticket_code: 'AUTRE', event_name: 'Boat Party' } }] };
  const p = await ouvrirAdmin(b, srv, { largeur: 390, contexte: { reducedMotion: 'no-preference' }, routes: { ...routes, '**/.netlify/functions/check-in-ticket': r => r.fulfill(json(...(reponses[JSON.parse(r.request().postData()).ticket] || [404, { status: 'not_found' }]))) } });
  await p.goto(srv.url + '/admin#/scan');
  await p.waitForSelector('#sc-soiree option[value="e1"]', { state: 'attached' });
  await p.selectOption('#sc-soiree', 'e1');
  for (const [code, ton, fond, mot] of [['OK', 'ok', 'rgb(23, 120, 74)', /Entrée/], ['DEJA', 'attention', 'rgb(217, 124, 6)', /Déjà scanné/], ['AUTRE', 'erreur', 'rgb(196, 40, 28)', /Refusé[\s\S]*Boat Party/], ['RIEN', 'erreur', 'rgb(196, 40, 28)', /Inconnu/]]) {
    await p.fill('#sc-code', code); await p.press('#sc-code', 'Enter');
    await p.waitForSelector(`[data-sc-resultat][open][data-sc-ton="${ton}"]`);
    const r = await p.$eval('[data-sc-resultat]', x => { const q = x.getBoundingClientRect(), s = getComputedStyle(x); return { l: q.width, h: q.height, fond: s.backgroundColor, opacite: s.opacity, anim: s.animationName }; });
    assert.deepEqual(r, { l: 390, h: 900, fond, opacite: '1', anim: 'none' }, code);
    assert.match(await p.textContent('[data-sc-resultat]'), mot);
    await p.mouse.click(200, 300);
    assert.equal(await p.isVisible('[data-sc-resultat]'), false, 'refermé d’un toucher n’importe où');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'sc-code', 'prêt pour le code suivant');
  }
  await p.context().close();
});

test('vérifier seulement : ne fait entrer personne, puis « Faire entrer » le fait ; le compteur monte sans attendre la relecture', async () => {
  let envoyes = 0, lectures = 0;
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-events': r => { if (lectures++) return; r.fulfill(json(200, EVENTS)); },
    '**/.netlify/functions/validate-ticket*': r => r.fulfill(json(200, { valid: true, status: 'valid', ticket: { ticket_code: 'MKN-AAA-01', holder_name: 'Ama Owusu' } })),
    '**/.netlify/functions/check-in-ticket': r => { envoyes++; r.fulfill(json(200, { status: 'checked_in', ticket: { ticket_code: 'MKN-AAA-01', holder_name: 'Ama Owusu' } })); } } });
  await p.goto(srv.url + '/admin#/scan');
  await p.waitForSelector('#sc-soiree option[value="e1"]', { state: 'attached' });
  await p.selectOption('#sc-soiree', 'e1');
  await p.fill('#sc-code', 'MKN-AAA-01'); await p.click('[data-sc-verifier]');
  await p.waitForSelector('[data-sc-resultat][open][data-sc-ton="info"]');
  assert.equal(envoyes, 0);
  assert.match(await p.textContent('[data-sc-n]'), /^20/);
  await p.click('[data-sc-faire]');
  await p.waitForSelector('[data-sc-resultat][open][data-sc-ton="ok"]');
  assert.equal(envoyes, 1);
  assert.match(await p.textContent('[data-sc-n]'), /^21/, 'compté tout de suite, la relecture du serveur n’est pas revenue');
  await p.context().close();
});
