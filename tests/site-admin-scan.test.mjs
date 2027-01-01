// Écran « Scan » : l'accueil arrive directement dessus, choisit la soirée, fait entrer un billet ;
// les refus (déjà entré, autre soirée, introuvable) s'affichent clairement. Fonctions existantes simulées, contrat inchangé.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const EVENTS = { admin: { username: 'kofi' }, events: [{ id: 'dc_welcome_party', name: 'AfroPlusFest DC - Welcome Party', date: 'September 3, 2026', totalTickets: 80, validTickets: 80, checkedInTickets: 12 }, { id: 'site_x', name: 'Sunset Brunch', date: 'June 12, 2027', totalTickets: 5, checkedInTickets: 0 }],
  attendees: [{ ticketCode: 'MKN-AAA-01', eventName: 'AfroPlusFest DC - Welcome Party', holderName: '<b>Ama</b>', holderEmail: 'ama@x.com', checkedIn: false, source: 'makena' }],
  recentScans: [{ ticket_code: 'MKN-ZZZ-01', event_name: 'AfroPlusFest DC - Welcome Party', holder_name: 'Kojo', checked_in_at: '2026-09-03T23:10:00Z' }] };
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });

function routes(envoyes) {
  return {
    '**/.netlify/functions/admin-events': r => {
      const entres = envoyes.filter(c => c.ticket === 'MKN-AAA-01').length;
      r.fulfill(json(200, { ...EVENTS, events: EVENTS.events.map((e, i) => (i === 0 ? { ...e, checkedInTickets: e.checkedInTickets + entres } : e)) }));
    },
    '**/.netlify/functions/check-in-ticket': r => {
      const c = JSON.parse(r.request().postData()); envoyes.push(c);
      if (c.ticket === 'MKN-AAA-01') return r.fulfill(json(200, { status: 'checked_in', ticket: { ticket_code: c.ticket, holder_name: '<b>Ama</b>', event_name: c.eventName } }));
      if (c.ticket === 'MKN-USE-01') return r.fulfill(json(409, { status: 'already_checked_in', error: 'Ticket has already been checked in.', ticket: { ticket_code: c.ticket, checked_in_at: '2026-09-03T23:00:00Z' } }));
      if (c.ticket === 'MKN-AUT-01') return r.fulfill(json(409, { status: 'wrong_event', error: 'x', ticket: { ticket_code: c.ticket, event_name: 'DC - Boat Party' } }));
      return r.fulfill(json(404, { status: 'not_found', error: 'Ticket not found.' }));
    },
  };
}

test('accueil : arrive sur le scan, seul menu « Scan » ; fait entrer un billet, voit les refus', async () => {
  const base = baseMemoire();
  base.m.set('site:comptes', { value: JSON.stringify([{ nom: 'kofi', role: 'accueil', hash: 'scrypt$a$b' }]), updated_at: 'v', updated_by: 'x' });
  for (const largeur of [375, 1280]) {
    const envoyes = [];
    const p = await ouvrirAdmin(b, srv, { base, largeur, jeton: createAdminToken('kofi', { role: 'accueil', src: 'compte' }), routes: routes(envoyes) });
    await p.waitForSelector('#sc-soiree');
    assert.match(await p.evaluate(() => location.hash), /#\/scan/);
    assert.deepEqual(await p.$$eval('.mka-nav a', l => l.map(a => a.getAttribute('href'))), ['#/scan']);
    await p.click('[data-sc-entrer]');
    assert.match(await p.textContent('[data-sc-err="soiree"]'), /soirée|event/i, 'dit sur place, sans écran de résultat');
    assert.equal(await p.isVisible('[data-sc-resultat]'), false);
    await p.selectOption('#sc-soiree', 'dc_welcome_party');
    assert.match(await p.textContent('[data-sc-compte]'), /12/);
    await p.fill('#sc-code', 'https://makenaevents.com/ticket?ticket=mkn-aaa-01');
    await p.click('[data-sc-entrer]');
    await p.waitForSelector('[data-sc-resultat][open].sc-res--ok');
    assert.deepEqual(envoyes[0], { ticket: 'MKN-AAA-01', eventId: 'dc_welcome_party', eventName: 'AfroPlusFest DC - Welcome Party' });
    assert.match(await p.textContent('[data-sc-resultat]'), /<b>Ama<\/b>/, 'nom affiché en texte');
    assert.match(await p.textContent('[data-sc-compte]'), /13/);
    await p.click('[data-sc-suivant]');
    await p.fill('#sc-code', 'MKN-USE-01'); await p.press('#sc-code', 'Enter');
    await p.waitForSelector('[data-sc-resultat][open].sc-res--attention');
    assert.match(await p.textContent('[data-sc-resultat]'), /Déjà scanné|Already scanned/);
    await p.click('[data-sc-suivant]');
    await p.fill('#sc-code', 'MKN-AUT-01'); await p.click('[data-sc-entrer]');
    await p.waitForFunction(() => /Boat Party/.test(document.querySelector('[data-sc-resultat]').textContent));
    await p.click('[data-sc-suivant]');
    await p.fill('#sc-code', 'MKN-NON-01'); await p.click('[data-sc-entrer]');
    await p.waitForFunction(() => /introuvable|not found/i.test(document.querySelector('[data-sc-resultat]').textContent));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
    await p.click('[data-sc-suivant]');
    await p.click('[data-sc-onglet="acheteurs"]');
    await p.fill('#sc-cherche', 'ama');
    assert.equal(await p.$$eval('[data-sc-acheteurs] li', l => l.length), 1);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('lien de QR ouvert directement (/admin?ticket=…) : écran de scan avec le code prérempli', async () => {
  const envoyes = [];
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 } });
  const p = await ctx.newPage();
  await p.addInitScript(j => { localStorage.setItem('makena_admin_token', j); sessionStorage.setItem('mk-scan-soiree', 'AfroPlusFest DC - Welcome Party'); }, createAdminToken('lea'));
  for (const [m, f] of Object.entries(routes(envoyes))) await p.route(m, f);
  await p.route('**/.netlify/functions/validate-ticket*', r => r.fulfill(json(200, { valid: true, status: 'valid', ticket: { ticket_code: 'MKN-AAA-01', holder_name: 'Ama' } })));
  await p.route(/plausible|fonts\.g/, r => r.abort());
  await p.goto(srv.url + '/admin/?ticket=MKN-AAA-01');
  await p.waitForSelector('[data-sc-resultat][open].sc-res--info');
  assert.equal(await p.inputValue('#sc-code'), 'MKN-AAA-01');
  assert.equal(envoyes.length, 0, 'ouvrir un lien ne fait entrer personne');
  await ctx.close();
});
