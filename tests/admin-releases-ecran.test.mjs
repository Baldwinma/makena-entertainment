// Écran Billets : releases d'un billet du catalogue (Welcome Party…) renommées, retirées, rétablies, ajoutées, puis enregistrées.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirSoiree, ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const palier = (id, name, prix, cap = 100) => ({ id, name, defaultPrice: prix, defaultCapacity: cap, effectivePrice: prix, effectiveCapacity: cap, hasOverride: false });
const TICKETS = [{ id: 'pt27_welcome_party', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', catalogue: true,
  retirees: [{ id: 'tier_6', name: 'Final Release' }], tiers: [palier('tier_1', 'Community Release', 1500), palier('tier_2', 'Early Bird', 2000)] }];

const ROUTES = posts => ({
  '**/.netlify/functions/admin-ticket-config': r => {
    if (r.request().method() === 'GET') return r.fulfill(json(200, { tickets: TICKETS }));
    posts.push(JSON.parse(r.request().postData())); return r.fulfill(json(200, { ok: true }));
  },
  '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
});
/* une phase se choisit dans l'escalier, son réglage s'affiche dessous */
const phase = async (p, tier) => { await p.click(`[data-bi-marche="${tier}"]`); return p.locator(`[data-palier="pt27_welcome_party:${tier}"]`); };
const enregistrer = async p => { await p.click('[data-enregistrer]'); await p.waitForTimeout(400); };

for (const largeur of [375, 1280]) test(`${largeur} px : phases renommées, retirées, remises, ajoutées dans l'escalier`, async () => {
  const posts = [];
  const p = await ouvrirAdmin(b, srv, { largeur, routes: ROUTES(posts) });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt27_welcome_party');
  assert.equal(await p.isVisible('[data-enregistrer]'), false, 'rien à enregistrer au départ');

  /* renommer : seule la liste des phases part */
  await (await phase(p, 'tier_1')).locator('[data-rel-nom]').fill('Community');
  await enregistrer(p);
  assert.deepEqual(posts, [{ action: 'releases', ticketId: 'pt27_welcome_party', releases: [{ id: 'tier_1', nom: 'Community' }, { id: 'tier_2', nom: 'Early Bird' }] }]);

  /* prix changé : la marche monte tout de suite, et seul le prix part */
  posts.length = 0;
  const haut = () => p.$eval('[data-bi-marche="tier_1"] i', x => x.style.height);
  const avant = await haut();
  await (await phase(p, 'tier_2')).locator('[data-prix]').fill('22');
  assert.notEqual(await haut(), avant, 'les autres marches se règlent sur le plus cher');
  await enregistrer(p);
  assert.deepEqual(posts, [{ ticketId: 'pt27_welcome_party', tierId: 'tier_2', priceCents: 2200, capacity: 100 }]);

  /* retirer : bouton rouge, confirmation qui nomme la phase, puis enregistrement */
  posts.length = 0;
  await (await phase(p, 'tier_2')).locator('[data-rel-retirer]').click();
  assert.match(await p.textContent('.bl-conf'), /Early Bird/);
  await p.click('[data-bl-oui]');
  await p.waitForSelector('[data-bi-marche="tier_2"]', { state: 'detached' });
  assert.equal(posts.length, 0, 'rien envoyé avant Enregistrer');
  await enregistrer(p);
  assert.deepEqual(posts, [{ action: 'releases', ticketId: 'pt27_welcome_party', releases: [{ id: 'tier_1', nom: 'Community Release' }] }]);

  /* remettre une phase retirée */
  await p.locator('[data-rel-retablir="tier_6"]').click(); await p.waitForTimeout(400);
  assert.deepEqual(posts.at(-1).releases.at(-1), { id: 'tier_6', nom: 'Final Release' });

  /* ajouter : nouvelle marche au bout, prête à régler */
  await p.locator('[data-rel-ajouter="pt27_welcome_party"]').click();
  const neuve = p.locator('[data-palier="pt27_welcome_party:neuve-1"]');
  await neuve.locator('[data-rel-nom]').fill('Last Call');
  await neuve.locator('[data-prix]').fill('60');
  await neuve.locator('[data-capacite]').fill('50');
  const table = p.locator('[data-bp-panneau]');
  const tailles = await table.evaluate(x => [...x.querySelectorAll('input')].map(i => parseFloat(getComputedStyle(i).fontSize)));
  assert.ok(tailles.every(t => t >= 16), 'champs ≥ 16 px ' + JSON.stringify(await table.evaluate(x => [...x.querySelectorAll('input')].map(i => [i.id, i.type, getComputedStyle(i).fontSize]))));
  /* Zone de toucher ≥ 44 px : la boîte du bouton, agrandie par un ::after invisible (petits boutons ✓ et × du téléphone). */
  const petits = await table.evaluate(x => [...x.querySelectorAll('button')].filter(c => {
    if (!c.offsetParent) return false;
    const a = getComputedStyle(c, '::after'), deborde = a.content !== 'none' && a.position === 'absolute' ? Math.max(0, -parseFloat(a.top) || 0) : 0;
    return c.getBoundingClientRect().height + 2 * deborde < 44;
  }).length);
  assert.equal(petits, 0, 'zones de toucher ≥ 44 px');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'pas de débordement');
  await table.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/releases-${largeur}.png` });
  await enregistrer(p);
  assert.deepEqual(posts.at(-1), { action: 'releases', ticketId: 'pt27_welcome_party', releases: [
    { id: 'tier_1', nom: 'Community Release' }, { id: 'tier_2', nom: 'Early Bird' }, { nom: 'Last Call', prix: 6000, capacite: 50 }] });
  await p.context().close();
});

test('nom vide : erreur sous la phase, rien envoyé', async () => {
  const posts = [];
  const p = await ouvrirAdmin(b, srv, { routes: ROUTES(posts) });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt27_welcome_party');
  const l = await phase(p, 'tier_1');
  await l.locator('[data-rel-nom]').fill('');
  await phase(p, 'tier_2'); /* autre phase affichée : Enregistrer ramène à celle qui bloque */
  await p.click('[data-enregistrer]');
  await p.waitForTimeout(200);
  assert.equal(posts.length, 0);
  assert.match(await l.locator('.mka-err').textContent(), /nom|name/i);
  await p.context().close();
});

for (const largeur of [375, 1280]) test(`${largeur} px : places vendues protégées, sans limite, compteur, abandon demandé`, async () => {
  const posts = [], avecVentes = [{ ...TICKETS[0], tiers: TICKETS[0].tiers.map((x, i) => ({ ...x, vendues: i ? 0 : 12, active: !i, epuisee: false })) }];
  const p = await ouvrirAdmin(b, srv, { largeur, routes: { ...ROUTES(posts), '**/.netlify/functions/admin-ticket-config': r => { if (r.request().method() === 'POST') posts.push(r.request().postDataJSON()); return r.fulfill(json(200, { tickets: avecVentes })); } } });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt27_welcome_party');
  const l = await phase(p, 'tier_1');
  await l.locator('[data-capacite]').fill('5');
  await p.click('[data-enregistrer]');
  assert.match(await l.locator('.mka-err').textContent(), /12/, 'jamais moins que les places vendues');
  await l.locator('[data-bi-sans-limite]').click();
  assert.equal(await l.locator('[data-capacite]').inputValue(), '');
  await l.locator('.bl-pas button').nth(1).click();
  assert.equal(await l.locator('[data-prix]').inputValue(), '16', '+ ajoute 1');
  /* fermer avec une saisie : question ; « Annuler » rend le panneau tel quel */
  await p.click('[data-vz-fermer]');
  await p.click('[data-bl-non]');
  assert.equal(await l.locator('[data-prix]').inputValue(), '16');
  await enregistrer(p);
  assert.deepEqual(posts, [{ ticketId: 'pt27_welcome_party', tierId: 'tier_1', priceCents: 1600, capacity: null }]);
  await (await phase(p, 'tier_2')).locator('[data-prix]').fill('10');
  assert.match(await p.textContent('.bl-alerte'), /Community Release/, 'moins cher que la phase d’avant : signalé');
  await p.click('[data-vz-fermer]');
  await p.click('[data-bl-oui]');
  await p.waitForFunction(() => !document.querySelector('.vz-pan')?.open);
  assert.equal(posts.length, 1, 'abandon : rien envoyé');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
