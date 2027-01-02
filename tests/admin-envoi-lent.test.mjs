// Admin, réponse lente ou en panne : rien de ce qui est tapé ne se perd, rien ne s'applique deux fois.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, ouvrirSoiree } from './aide-admin.mjs';
import { ROUTES, BILLETS, baseRemplie } from './donnees-admin.mjs';
const J = (status, x) => ({ status, contentType: 'application/json', body: JSON.stringify(x) });
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
/* prix des billets simulés : chaque envoi passe par `avant`, qui peut attendre ou casser (rend un code) */
function billetterie(avant) {
  const tk = structuredClone(BILLETS), posts = [];
  return { tk, posts, routes: { ...ROUTES, '**/.netlify/functions/admin-ticket-config*': async r => {
    if (r.request().method() === 'GET') return r.fulfill(J(200, { tickets: tk }));
    const c = r.request().postDataJSON(); posts.push(c);
    const code = await avant(posts.length); if (code) return r.fulfill(J(code, { error: 'x' }));
    const p = tk.find(x => x.id === c.ticketId).tiers.find(x => x.id === c.tierId); p.effectivePrice = c.priceCents; p.effectiveCapacity = c.capacity;
    return r.fulfill(J(200, { ok: true }));
  } } };
}
const porte = () => { let ouvrir; const p = new Promise(r => { ouvrir = r; }); return { p, ouvrir }; };

test('billet : pendant un envoi lent les champs sont figés ; panneau fermé entre-temps, aucune question périmée', async () => {
  const g = porte(), m = billetterie(() => g.p);
  const p = await ouvrirAdmin(b, srv, { base: baseRemplie(), routes: m.routes });
  await p.goto(srv.url + '/admin#/billets'); await ouvrirSoiree(p, 'pt27_welcome_party'); await p.click('[data-bi-marche="tier_2"]');
  const bloc = '[data-palier="pt27_welcome_party:tier_2"] ';
  await p.fill(bloc + '[data-prix]', '22'); await p.click('[data-enregistrer]');
  await p.waitForFunction(() => document.querySelector('[data-enregistrer][aria-busy]'));
  assert.equal(await p.evaluate(s => { const x = document.querySelector(s); x.focus(); return document.activeElement === x; }, bloc + '[data-capacite]'), false, 'champ figé');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  assert.equal(await p.$('[data-bl-oui]'), null, 'pas de question pendant l’envoi');
  g.ouvrir(); await p.waitForFunction(() => /enregistr/i.test(document.querySelector('[data-ad-etat]')?.textContent || ''));
  await p.waitForTimeout(300);
  assert.equal(await p.$('[data-bl-oui]'), null); assert.equal(m.tk.find(x => x.id === 'pt27_welcome_party').tiers[1].effectivePrice, 2200); assert.deepEqual(p.errs, []);
});

test('changement en masse : un refus, seul le refusé est renvoyé, avec la même valeur', async () => {
  const m = billetterie(n => (n === 2 ? 500 : 0));
  const avant = new Map(m.tk.flatMap(t => t.tiers.map(x => [t.id + x.id, x.effectivePrice])));
  const p = await ouvrirAdmin(b, srv, { base: baseRemplie(), routes: m.routes });
  await p.goto(srv.url + '/admin#/billets'); await p.waitForSelector('[data-bp-carte]');
  await p.click('[data-bi-choisir]'); await p.click('[data-ba-tout]'); await p.click('[data-ba-ouvrir]');
  await p.click('[data-ba-appliquer]'); await p.click('[data-bl-oui]');
  await p.waitForFunction(() => /1 refus/.test(document.querySelector('[data-ad-etat]')?.textContent || ''));
  const n = m.posts.length; assert.ok(n > 2);
  assert.equal(await p.$$eval('[data-ba-resume] .bl-avap > div', l => l.length), 1, 'le refusé est nommé');
  await p.click('[data-ba-appliquer]'); await p.click('[data-bl-oui]');
  await p.waitForFunction(() => /1 changement enregistr/.test(document.querySelector('[data-ad-etat]')?.textContent || ''));
  assert.equal(m.posts.length, n + 1); assert.deepEqual(m.posts[n], m.posts[1]);
  for (const c of m.posts) assert.equal(m.tk.find(x => x.id === c.ticketId).tiers.find(x => x.id === c.tierId).effectivePrice, avant.get(c.ticketId + c.tierId) + 500);
  assert.deepEqual(p.errs, []);
});

test('code promo : changé ailleurs, « Recharger » puis « Reprendre » s’enregistre ; fermé pendant un envoi en panne, la saisie se reprend', async () => {
  const base = baseRemplie(); let panne = null;
  const p = await ouvrirAdmin(b, srv, { base, routes: ROUTES, api: async q => (panne && q.method() === 'POST' ? (await panne.p, J(500, { erreur: 'x' })) : null) });
  await p.goto(srv.url + '/admin#/codes'); await p.click('[data-cp-creer]'); await p.fill('#cp-code', 'NEUF99');
  const k = [...base.m.keys()].find(x => /codes_promo/.test(x)), d = JSON.parse(base.m.get(k).value), codes = () => JSON.parse(base.m.get(k).value).codes.map(x => x.code);
  d.codes.push({ ...d.codes[0], code: 'AILLEURS' }); base.m.set(k, { value: JSON.stringify(d), updated_at: '2026-12-12T10:00:00+00:00', updated_by: 'kofi' });
  const bouton = '[data-ad-etat] button', etat = re => p.waitForFunction(s => new RegExp(s).test(document.querySelector('[data-ad-etat]')?.innerText || ''), re);
  await p.click('[data-cp-enregistrer]'); await p.click(bouton); await etat('Reprendre'); await p.waitForSelector('[data-cp-code="AILLEURS"]');
  await p.click(bouton); assert.equal(await p.inputValue('#cp-code'), 'NEUF99');
  await p.click('[data-cp-enregistrer]'); await p.waitForSelector('[data-cp-code="NEUF99"]');
  assert.ok(codes().includes('NEUF99') && codes().includes('AILLEURS'));

  panne = porte(); await p.click('[data-cp-creer]'); await p.fill('#cp-code', 'PANNE50'); await p.click('[data-cp-enregistrer]');
  assert.equal(await p.evaluate(() => { const x = document.querySelector('#cp-note'); x.focus(); return document.activeElement === x; }), false, 'champ figé pendant l’envoi');
  await p.keyboard.press('Escape'); panne.ouvrir(); await etat('Reprendre'); panne = null;
  await p.click(bouton); assert.equal(await p.inputValue('#cp-code'), 'PANNE50');
  await p.click('[data-cp-enregistrer]'); await p.waitForSelector('[data-cp-code="PANNE50"]'); assert.ok(codes().includes('PANNE50')); assert.deepEqual(p.errs, []);
});

/* session coupée au n-ième envoi : tout répond 401 jusqu'à la reconnexion */
async function coupee(m, hash, { au = 1, utilisateur = 'lea' } = {}) {
  const e = { off: false, base: baseRemplie() }; let n = 0;
  const coupe = q => { if (q.method() === 'POST' && ++n === au) e.off = true; return e.off; };
  const routes = Object.fromEntries(Object.entries(m.routes).map(([k, f]) => [k, r => (coupe(r.request()) ? r.fulfill(J(401, { error: 'x' })) : f(r))]));
  const p = e.p = await ouvrirAdmin(b, srv, { base: e.base, routes, api: async q => (coupe(q) ? J(401, { erreur: 'connexion' }) : null) });
  await p.goto(srv.url + '/admin' + hash);
  e.connecter = async () => {
    await p.waitForSelector('#mka-login');
    assert.ok(await p.evaluate(() => { const i = document.querySelector('#mka-user'), r = i.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === i; }), 'connexion atteignable');
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); assert.ok(await p.isVisible('#mka-user'), 'Échap ne la ferme pas');
    e.off = false; await p.fill('#mka-user', utilisateur); await p.fill('#mka-pass', 'bon'); await p.click('#mka-login [type=submit]');
    await p.waitForSelector('#mka-login', { state: 'detached' });
  };
  return e;
}
const gardees = p => p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('mk-admin-reprise')));

test('session expirée, fiche billet ouverte : connexion par-dessus, le prix tapé est là et s’enregistre', async () => {
  const m = billetterie(() => 0), e = await coupee(m, '#/billets'), p = e.p;
  await ouvrirSoiree(p, 'pt27_welcome_party'); await p.click('[data-bi-marche="tier_2"]');
  const prix = '[data-palier="pt27_welcome_party:tier_2"] [data-prix]';
  await p.fill(prix, '22'); await p.click('[data-enregistrer]'); await e.connecter();
  assert.equal(await p.inputValue(prix), '22'); assert.deepEqual(await gardees(p), []);
  await p.click('[data-enregistrer]'); await p.waitForFunction(() => /enregistr/i.test(document.querySelector('[data-ad-etat]')?.textContent || '') && !document.querySelector('[data-enregistrer][aria-busy]'));
  assert.equal(m.tk.find(x => x.id === 'pt27_welcome_party').tiers[1].effectivePrice, 2200); assert.deepEqual(p.errs, []);
});

test('session expirée au milieu d’un changement en masse : seul le reste est proposé, rien ne s’applique deux fois', async () => {
  const m = billetterie(() => 0), avant = new Map(m.tk.flatMap(t => t.tiers.map(x => [t.id + x.id, x.effectivePrice])));
  const e = await coupee(m, '#/billets', { au: 3 }), p = e.p; await p.waitForSelector('[data-bp-carte]');
  await p.click('[data-bi-choisir]'); await p.click('[data-ba-tout]'); await p.click('[data-ba-ouvrir]');
  await p.click('[data-ba-appliquer]'); await p.click('[data-bl-oui]'); await e.connecter();
  assert.equal(m.posts.length, 2); assert.match(await p.textContent('[data-ba-resume]'), /2 changements enregistrés/);
  await p.click('[data-ba-appliquer]'); await p.click('[data-bl-oui]'); await p.waitForFunction(() => !document.querySelector('#vz-pan').open);
  assert.ok(m.posts.length > 3); assert.equal(new Set(m.posts.map(c => c.ticketId + c.tierId)).size, m.posts.length, 'chacun une fois');
  for (const c of m.posts) assert.equal(c.priceCents, avant.get(c.ticketId + c.tierId) + 500);
  assert.deepEqual(p.errs, []);
});

test('session expirée pendant un nouveau code, un nouveau billet, une nouvelle page : rien à retaper', async () => {
  const e = await coupee({ routes: ROUTES }, '#/codes'), p = e.p;
  await p.click('[data-cp-creer]'); await p.fill('#cp-code', 'NEUF99'); await p.click('[data-cp-enregistrer]'); await e.connecter();
  assert.equal(await p.inputValue('#cp-code'), 'NEUF99'); await p.click('[data-cp-enregistrer]'); await p.waitForSelector('[data-cp-code="NEUF99"]');
  const f = await coupee({ routes: ROUTES }, '#/billets'), q = f.p;
  await q.click('[data-bp-ajouter]'); await q.fill('#bn-nom', 'Beach Day'); await q.fill('#bn-date', '2027-07-04'); await q.click('[data-bn-creer]'); await f.connecter();
  assert.equal(await q.inputValue('#bn-nom'), 'Beach Day');
  const g = await coupee({ routes: ROUTES }, '#/'), r = g.p;
  await r.evaluate(async () => { const { ouvrirCreation } = await import('/assets/admin/creer.js'); window.fin = ouvrirCreation({ pages: [], versionIndex: null, api: async () => { dispatchEvent(new Event('ad:session-expiree')); throw Object.assign(new Error('x'), { statut: 401 }); } }); });
  await r.fill('#cr-titre', 'Nouvelle page'); g.off = true; await r.click('#mka-creer [type=submit]'); await g.connecter();
  assert.equal(await r.inputValue('#cr-titre'), 'Nouvelle page');
  assert.deepEqual([...p.errs, ...q.errs, ...r.errs], []);
});

test('pendant un envoi, le panneau ne se ferme pas et « Annuler » ne répond pas ; en masse, le refusé reste affiché', async () => {
  const g = porte(), m = billetterie(() => g.p);
  const p = await ouvrirAdmin(b, srv, { base: baseRemplie(), routes: m.routes });
  await p.goto(srv.url + '/admin#/billets'); await ouvrirSoiree(p, 'pt27_welcome_party'); await p.click('[data-bi-marche="tier_2"]');
  await p.fill('[data-palier="pt27_welcome_party:tier_2"] [data-prix]', '22'); await p.click('[data-enregistrer]');
  await p.waitForFunction(() => document.querySelector('[data-enregistrer][aria-busy]'));
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await p.waitForTimeout(300);
  assert.ok(await p.isVisible('[data-bp-panneau="pt27_welcome_party"]'), 'panneau toujours là');
  assert.ok(await p.evaluate(() => !!document.querySelector('[data-bl-annuler]').closest('[inert]')));
  g.ouvrir(); await p.waitForFunction(() => /enregistr/i.test(document.querySelector('[data-ad-etat]')?.textContent || ''));
  await p.click('[data-vz-fermer]'); await p.waitForFunction(() => !document.querySelector('#vz-pan').open);

  const h = porte(), n = billetterie(async i => { if (i === 2) { await h.p; return 500; } });
  const q = await ouvrirAdmin(b, srv, { base: baseRemplie(), routes: n.routes });
  await q.goto(srv.url + '/admin#/billets'); await q.waitForSelector('[data-bp-carte]');
  await q.click('[data-bi-choisir]'); await q.click('[data-ba-tout]'); await q.click('[data-ba-ouvrir]'); await q.click('[data-ba-appliquer]'); await q.click('[data-bl-oui]');
  while (n.posts.length < 2) await q.waitForTimeout(30);
  await q.keyboard.press('Escape'); await q.keyboard.press('Escape'); h.ouvrir();
  await q.waitForFunction(() => /1 refus/.test(document.querySelector('[data-ad-etat]')?.textContent || ''));
  assert.equal(await q.$$eval('[data-ba-resume] .bl-avap > div', l => l.length), 1); assert.ok(await q.isVisible('[data-ba-appliquer]'));
  assert.deepEqual([...p.errs, ...q.errs], []);
});

test('création de page : réponse perdue, réessayer ouvre la page déjà créée au lieu de dire « adresse déjà utilisée »', async () => { for (const code of [0, 504]) {
  const p = await ouvrirAdmin(b, srv, { base: baseRemplie(), routes: ROUTES });
  await p.evaluate(async code => {
    const { ouvrirCreation } = await import('/assets/admin/creer.js'); let n = 0;
    const erreur = (statut, corps = {}) => Object.assign(new Error('x'), { statut, corps });
    ouvrirCreation({ pages: [], versionIndex: null, api: async q => { if (q) return { pages: [{ id: 'neuve', chemin: '/nouvelle-page' }] }; throw ++n === 1 ? erreur(code) : erreur(400, { erreur: 'chemin', raison: 'pris' }); } }).then(id => { window.cree = id; });
  }, code);
  await p.selectOption('#cr-modele', 'simple'); await p.fill('#cr-titre', 'Nouvelle page'); await p.click('#mka-creer [type=submit]');
  await p.waitForFunction(() => !document.querySelector('#mka-creer [type=submit]').disabled && document.querySelector('#mka-creer .mka-note').textContent);
  await p.click('#mka-creer [type=submit]'); await p.waitForFunction(() => window.cree === 'neuve'); assert.deepEqual(p.errs, []);
} });

test('écran quitté pendant un envoi : les panneaux suivants se ferment ; retour arrière sous la connexion : elle est utilisable', async () => {
  const g = porte(), m = billetterie(() => g.p);
  const p = await ouvrirAdmin(b, srv, { base: baseRemplie(), routes: m.routes });
  await p.goto(srv.url + '/admin#/codes'); await p.waitForSelector('[data-cp-creer]');
  await p.evaluate(() => { location.hash = '#/billets'; }); await p.waitForSelector('[data-bp-carte]');
  await p.click('[data-bi-choisir]'); await p.click('[data-ba-tout]'); await p.click('[data-ba-ouvrir]'); await p.click('[data-ba-appliquer]'); await p.click('[data-bl-oui]');
  while (!m.posts.length) await p.waitForTimeout(30);
  await p.goBack(); await p.waitForSelector('[data-cp-code]'); await p.click('[data-cp-creer]'); await p.click('[data-vz-fermer]');
  await p.waitForFunction(() => !document.querySelector('#vz-pan').open); g.ouvrir(); assert.deepEqual(p.errs, []);

  const e = await coupee({ routes: ROUTES }, '#/codes'), q = e.p; await q.waitForSelector('[data-cp-creer]');
  await q.evaluate(() => { location.hash = '#/'; }); await q.waitForSelector('[data-ad-arbre]');
  await q.evaluate(async () => { const { ouvrirCreation } = await import('/assets/admin/creer.js'); ouvrirCreation({ pages: [], versionIndex: null, api: async () => { dispatchEvent(new Event('ad:session-expiree')); throw Object.assign(new Error('x'), { statut: 401 }); } }); });
  await q.fill('#cr-titre', 'X'); e.off = true; await q.click('#mka-creer [type=submit]'); await q.waitForSelector('#mka-connexion');
  await q.goBack(); await q.waitForSelector('#mka-connexion', { state: 'detached' });
  e.off = false; await q.click('#mka-user', { timeout: 3000 }); await q.fill('#mka-user', 'lea'); await q.fill('#mka-pass', 'bon'); await q.click('#mka-login [type=submit]');
  await q.waitForSelector('[data-cp-creer]'); assert.deepEqual(q.errs, []);
});
