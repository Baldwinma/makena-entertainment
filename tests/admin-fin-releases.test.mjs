// Billetterie : date limite des releases. Une date commune par destination (interrupteur + dernier jour), un réglage propre
// à chaque billet (commune, sa date, aucune), et « Appliquer la date commune à tous ».
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, ouvrirSoiree, baseMemoire } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (s, c) => ({ status: s, contentType: 'application/json', body: JSON.stringify(c) });
const T = (id, name, prix, o = {}) => ({ id, name, defaultPrice: prix, defaultCapacity: 50, effectivePrice: prix, effectiveCapacity: 50, hasOverride: false, vendues: 4, active: id === 'tier_1', epuisee: false, ...o });
const billet = (id, name, tiers) => ({ id, name, date: 'June 5, 2027', currency: 'eur', catalogue: true, enVente: true, tiers });
const TICKETS = [
  billet('pt27_welcome_party', 'Welcome Party', [T('tier_1', 'Community Release', 1500), T('tier_2', 'Early Bird', 2000)]),
  billet('pt27_red_flag_party', 'Red Flag Party', [T('tier_1', 'Community Release', 1500), T('tier_2', 'Early Bird', 2000)]),
  billet('pt27_pass_3', '3X Access', [T('tier_1', 'Community Release', 5000), T('tier_2', 'Release 2', 6000)]),
];
const routes = (tickets = TICKETS) => ({
  '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json(200, { tickets })),
  '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
});
const an = new Date().getUTCFullYear() + 1, D = `${an}-01-31`, D2 = `${an}-02-15`;
const lu = base => JSON.parse(base.m.get('site:fin-releases').value);
const ouvrirListe = async p => { await p.goto(srv.url + '/admin#/billets'); await p.waitForSelector('[data-bf-ouvrir]'); };
const propre = async p => {
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'pas de débordement');
  assert.deepEqual(await p.$$eval('dialog[open] button, dialog[open] input', l => l.filter(x => x.offsetParent && x.getBoundingClientRect().height < 43.9).map(x => x.outerHTML.slice(0, 90))), [], 'cibles de 44 px');
  assert.deepEqual(p.errs, []);
};

for (const largeur of [375, 1280]) test(`${largeur} px : date commune, puis billet à part, puis appliquer à tous`, async () => {
  const base = baseMemoire(), p = await ouvrirAdmin(b, srv, { largeur, routes: routes(), base });
  await ouvrirListe(p);
  assert.match(await p.textContent('[data-bf-ouvrir]'), /Aucune|None/, 'coupée au départ');
  await p.click('[data-bf-ouvrir]');
  assert.deepEqual(await p.$$eval('[data-bf-actif]', l => l.map(x => [x.dataset.bfActif, x.getAttribute('aria-checked')])), [['Community Release', 'false']], 'la dernière release n’a pas de date');
  await p.click('[data-bf-actif="Community Release"]');
  await p.click('[data-bf-enregistrer]');
  assert.match(await p.textContent('dialog[open] .mka-err'), /Choisissez une date|Pick a date/);
  await p.fill('[data-bf-date="Community Release"]', D);
  await propre(p);
  await p.click('[data-bf-enregistrer]');
  await p.waitForFunction(() => /31/.test(document.querySelector('[data-bf-ouvrir]')?.textContent || ''));
  const c = lu(base).communs[0];
  assert.deepEqual([c.destination, c.release, c.actif, c.date, c.billets.length], ['portimao', 'Community Release', true, D, 3]);
  assert.deepEqual(c.paliers, ['pt27_welcome_party--tier_1', 'pt27_red_flag_party--tier_1', 'pt27_pass_3--tier_1']);
  assert.match(await p.textContent('[data-bp-carte="pt27_pass_3"]'), /31/, 'la liste dit la date');

  /* billet à part : sa date */
  await ouvrirSoiree(p, 'pt27_welcome_party');
  assert.match(await p.textContent('[data-bf-phase]'), /31/, 'suit la date commune');
  await p.click('[data-bf-mode="date"]');
  assert.equal(await p.isVisible('[data-bf-propre]'), true);
  await p.fill('[data-bf-propre]', D2);
  await propre(p);
  await p.click('[data-enregistrer]');
  await p.waitForFunction(() => /15/.test(document.querySelector('[data-bp-carte="pt27_welcome_party"]')?.textContent || ''));
  assert.deepEqual(lu(base).propres, [{ billet: 'pt27_welcome_party', palier: 'tier_1', mode: 'date', date: D2 }]);
  assert.equal(lu(base).communs.length, 1, 'la date commune reste');

  /* aucune date pour ce billet */
  await p.click('[data-bf-mode="aucune"]'); await p.click('[data-enregistrer]');
  await p.waitForSelector('[data-enregistrer]', { state: 'hidden' });
  assert.equal(lu(base).propres[0].mode, 'aucune');
  await p.keyboard.press('Escape'); await p.waitForSelector('dialog[open]', { state: 'detached' }).catch(() => {});

  /* la même date pour tous : bouton rouge, confirmation qui nomme le billet */
  await p.click('[data-bf-ouvrir]');
  assert.match(await p.textContent('[data-bf-apart]'), /Welcome Party/);
  await p.click('[data-bf-tous]');
  assert.match(await p.textContent('.bl-conf'), /Welcome Party/);
  await p.click('[data-bl-oui]');
  await p.waitForFunction(() => !/à part|on its own/.test(document.querySelector('[data-bf-ouvrir]')?.textContent || 'à part'));
  assert.deepEqual(lu(base).propres, []); assert.equal(lu(base).communs[0].date, D);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('date déjà passée : on demande avant de monter le prix ; éteindre garde la date', async () => {
  const base = baseMemoire(), p = await ouvrirAdmin(b, srv, { largeur: 375, routes: routes(), base });
  await ouvrirListe(p);
  await p.click('[data-bf-ouvrir]'); await p.click('[data-bf-actif="Community Release"]');
  await p.fill('[data-bf-date="Community Release"]', '2025-01-31'); await p.click('[data-bf-enregistrer]');
  assert.match(await p.textContent('.bl-conf'), /Community Release/);
  assert.equal(base.m.has('site:fin-releases'), false, 'rien avant la réponse');
  await p.click('[data-bl-oui]');
  await p.waitForFunction(() => /terminée|ended/.test(document.querySelector('[data-bf-ouvrir]')?.textContent || ''));
  await p.click('[data-bf-ouvrir]'); await p.click('[data-bf-actif="Community Release"]'); await p.click('[data-bf-enregistrer]');
  await p.waitForFunction(() => /Aucune|None/.test(document.querySelector('[data-bf-ouvrir]')?.textContent || ''));
  assert.deepEqual([lu(base).communs[0].actif, lu(base).communs[0].date], [false, '2025-01-31']);
  await p.context().close();
});

test('release terminée : « Terminée » avec les ventes vraies ; dernière phase sans réglage', async () => {
  const tks = [billet('pt27_welcome_party', 'Welcome Party', [T('tier_1', 'Community Release', 1500, { active: false, epuisee: true, terminee: true }), T('tier_2', 'Early Bird', 2000, { active: true, vendues: 0 })])];
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: routes(tks) });
  await ouvrirListe(p); await ouvrirSoiree(p, 'pt27_welcome_party');
  assert.equal(await p.$('[data-bf-phase]'), null, 'Early Bird est la dernière : pas de date');
  await p.click('[data-bi-marche="tier_1"]');
  const b1 = p.locator('[data-palier="pt27_welcome_party:tier_1"]');
  await b1.waitFor();
  assert.match(await b1.locator('.bl-et').textContent(), /Terminée|Ended/);
  assert.match(await b1.locator('[data-vendues]').textContent(), /^4 /);
  await p.context().close();
});

test('rôle sans ce droit : ni ligne ni réglage, l’écran marche', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: routes(), api: q => (q.url().includes('nom=fin_releases') ? json(403, { erreur: 'droits' }) : null) });
  await p.goto(srv.url + '/admin#/billets'); await ouvrirSoiree(p, 'pt27_welcome_party');
  assert.equal(await p.$('[data-bf-ouvrir]'), null); assert.equal(await p.$('[data-bf-phase]'), null);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
