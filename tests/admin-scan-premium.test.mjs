// Scan premium : jauge en anneau, rythme des entrées, résultat avec grande icône, entrées récentes avec initiales,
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
  '**/.netlify/functions/admin-events': r => r.fulfill(json(200, { ...EVENTS, events: EVENTS.events.map(e => ({ ...e, checkedInTickets: e.checkedInTickets + entres })) })),
  '**/.netlify/functions/check-in-ticket': r => {
    const c = JSON.parse(r.request().postData());
    if (c.ticket === 'MKN-AAA-01') { entres += 1; return r.fulfill(json(200, { status: 'checked_in', ticket: { ticket_code: c.ticket, holder_name: 'Ama Owusu' } })); }
    return r.fulfill(json(404, { status: 'not_found' }));
  },
};

test('anneau, rythme, icônes de résultat, initiales ; 375 et 1280', async () => {
  for (const largeur of [375, 1280]) {
    entres = 0;
    const p = await ouvrirAdmin(b, srv, { largeur, routes });
    await p.goto(srv.url + '/admin#/scan');
    await p.waitForSelector('#sc-soiree option[value="Welcome Party"]', { state: 'attached' });
    await p.selectOption('#sc-soiree', NOM);
    await p.waitForSelector('[data-sc-anneau]');
    assert.equal(await p.getAttribute('[data-sc-anneau]', 'data-pct'), '25');
    assert.equal(await p.textContent('[data-sc-anneau]'), '25 %');
    assert.equal((await p.textContent('[data-sc-compte]')).match(/25 %/g).length, 1, 'pourcentage affiché une seule fois');
    assert.match(await p.textContent('[data-sc-rythme]'), /2 /, '2 entrées sur les 15 dernières minutes');
    assert.equal(await p.textContent('[data-sc-recents] li:first-child [data-sc-init]'), 'KM');
    await p.fill('#sc-code', 'MKN-AAA-01'); await p.click('[data-sc-entrer]');
    await p.waitForSelector('.ad-sc-res--ok [data-sc-icone="ok"]');
    assert.equal(await p.getAttribute('[data-sc-anneau]', 'data-pct'), '26');
    await p.fill('#sc-code', 'MKN-NON-01'); await p.click('[data-sc-entrer]');
    await p.waitForSelector('.ad-sc-res--erreur [data-sc-icone="erreur"]');
    const t = await p.$eval('[data-sc-icone]', x => x.getBoundingClientRect().width);
    assert.ok(t >= 40, 'grande icône : ' + t);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const petits = await p.evaluate(() => [...document.querySelectorAll('main *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent.trim()));
    assert.deepEqual(petits, []);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('mouvement réduit : pas d’animation sur le résultat ni le viseur', async () => {
  const p = await ouvrirAdmin(b, srv, { routes });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url + '/admin#/scan');
  await p.waitForSelector('#sc-soiree option[value="Welcome Party"]', { state: 'attached' });
  await p.selectOption('#sc-soiree', NOM);
  await p.fill('#sc-code', 'MKN-AAA-01'); await p.click('[data-sc-entrer]');
  await p.waitForSelector('.ad-sc-res--ok');
  const anim = await p.evaluate(() => [...document.querySelectorAll('.ad-sc-res, .ad-sc-res *, .ad-sc-camera')].map(x => getComputedStyle(x).animationName).filter(n => n && n !== 'none'));
  assert.deepEqual(anim, []);
  await p.context().close();
});
