// Page /groupe : création du groupe depuis le panier, puis suivi « qui a payé » avec un lien par ami.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne, rendu } from './aide.mjs';

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });

const VUE = {
  groupe: 'a1b2c3d4e5f6', ticketId: 'pt27_welcome_party', nomSoiree: 'Welcome Party', montant: 4500, devise: 'eur', expire: new Date(Date.now() + 40 * 3600e3).toISOString(), moi: 0, organisateur: true,
  parts: [{ nom: 'Lionel', statut: 'attente' }, { nom: 'Ana', statut: 'paye' }, { nom: 'Bruno', statut: 'attente', t: 'jetonBrunoAAAAAAAAAA' }],
};

async function page(largeur, routes = {}) {
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 800 }, reducedMotion: 'reduce' });
  await horsLigne(ctx);
  const p = await ctx.newPage();
  const appels = [];
  await p.route('**/.netlify/functions/**', async r => {
    const nom = new URL(r.request().url()).pathname.split('/').pop();
    appels.push({ nom, corps: r.request().postData() ? JSON.parse(r.request().postData()) : null, url: r.request().url() });
    const rep = routes[nom] || { status: 404, body: {} };
    await r.fulfill({ status: rep.status || 200, contentType: 'application/json', body: JSON.stringify(rep.body) });
  });
  await p.route('**/fin-test', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>ok</p>' }));
  return { p, ctx, appels };
}
const debordement = p => p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const titreSurUneLigne = p => p.evaluate(() => { const h = document.querySelector('[data-grp-titre]'); return h.scrollWidth <= h.clientWidth + 1 && h.getBoundingClientRect().height < parseFloat(getComputedStyle(h).fontSize) * 1.6; });

test('page /groupe : hors index, sans quantités ni e-mails, script du groupe chargé', async () => {
  const html = await rendu('/groupe');
  assert.match(html, /noindex/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/, 'le jeton du lien ne part pas vers d’autres sites');
  assert.match(html, /\/assets\/site\/groupe\.js/);
  assert.match(html, /data-grp-titre/);
  assert.match(html, /"groupe\.payer":"Pay my share"/);
});

for (const largeur of [375, 1280]) {
  test(`création (${largeur}px) : une ligne par personne, erreur au départ du champ, envoi puis ouverture du groupe`, async () => {
    const { p, ctx, appels } = await page(largeur, { 'groupe-creer': { body: { groupe: 'a1b2c3d4e5f6', lien: '/fin-test' } } });
    await p.goto(`${srv.url}/groupe?nouveau=pt27_welcome_party&n=3&pe=s1,s2`);
    await p.waitForSelector('form.grp-f');
    assert.equal(await p.locator('.grp-z fieldset').count(), 3);
    assert.equal(await p.locator('.grp-z legend').first().textContent(), 'You');
    assert.equal(await p.locator('.grp-z legend').nth(2).textContent(), 'Friend 2');
    await p.fill('#gp-e1', 'pas-un-email'); await p.locator('#gp-n1').focus();
    assert.equal(await p.textContent('#gp-e1-e'), 'Enter a valid email address.');
    await p.fill('#gp-e1', 'ana@example.com');
    assert.equal(await p.textContent('#gp-e1-e'), '');
    assert.equal(await debordement(p), false);
    assert.ok(await titreSurUneLigne(p));
    const hauteurs = await p.$$eval('input, .grp-b', l => l.map(e => e.getBoundingClientRect().height));
    assert.ok(hauteurs.every(h => h >= 44), hauteurs.join(','));
    assert.ok((await p.$$eval('input', l => l.map(e => parseFloat(getComputedStyle(e).fontSize)))).every(f => f >= 16));
    for (const [k, n, e] of [[0, 'Lionel', 'lio@example.com'], [1, 'Ana', 'ana@example.com'], [2, 'Bruno', 'bruno@example.com']]) { await p.fill(`#gp-n${k}`, n); await p.fill(`#gp-e${k}`, e); }
    await Promise.all([p.waitForURL('**/fin-test'), p.click('.grp-f button[type=submit]')]);
    const envoi = appels.find(a => a.nom === 'groupe-creer').corps;
    assert.deepEqual(envoi, { ticketId: 'pt27_welcome_party', packageEvents: ['s1', 's2'], organisateur: { nom: 'Lionel', email: 'lio@example.com' }, amis: [{ nom: 'Ana', email: 'ana@example.com' }, { nom: 'Bruno', email: 'bruno@example.com' }] });
    await ctx.close();
  });

  test(`suivi organisateur (${largeur}px) : statuts, payer sa part, payer pour un ami, copier son lien`, async () => {
    const { p, ctx, appels } = await page(largeur, { 'groupe-etat': { body: VUE }, 'groupe-payer': { body: { url: '/fin-test' } } });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.url });
    await p.addInitScript(() => { delete Navigator.prototype.share; });
    await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
    await p.waitForSelector('.grp-ls');
    assert.deepEqual(await p.$$eval('.grp-st', l => l.map(e => e.textContent)), ['Waiting', 'Paid', 'Waiting']);
    assert.match(await p.textContent('[data-grp-intro]'), /^Welcome Party\. Unpaid spots go back on sale on /);
    assert.equal(await p.textContent('.grp-part'), 'Your share: €45 + card fee');
    assert.equal(await p.locator('[data-pour]').count(), 1, 'seul l’ami en attente a ses boutons');
    assert.equal(await p.textContent('[data-pour]'), 'Pay for Bruno');
    assert.equal(await debordement(p), false);
    assert.ok(await titreSurUneLigne(p));
    const cibles = await p.$$eval('.grp-z button', l => l.map(e => e.getBoundingClientRect().height));
    assert.ok(cibles.every(h => h >= 44), cibles.join(','));
    await p.click('[data-lien]');
    await p.waitForFunction(() => document.querySelector('[data-grp-msg]').textContent);
    assert.equal(await p.textContent('[data-grp-msg]'), 'Link copied');
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), `${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonBrunoAAAAAAAAAA`);
    await Promise.all([p.waitForURL('**/fin-test'), p.click('[data-pour]')]);
    assert.deepEqual(appels.find(a => a.nom === 'groupe-payer').corps, { g: 'a1b2c3d4e5f6', t: 'jetonBrunoAAAAAAAAAA' });
    await ctx.close();
  });
}

test('suivi ami : payer sa part envoie son propre jeton ; aucun bouton pour les autres', async () => {
  const vue = { ...VUE, moi: 2, organisateur: false, parts: VUE.parts.map(({ t, ...p }) => p) };
  const { p, ctx, appels } = await page(375, { 'groupe-etat': { body: vue }, 'groupe-payer': { body: { url: '/fin-test' } } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonBrunoAAAAAAAAAA`);
  await p.waitForSelector('[data-payer]');
  assert.equal(await p.locator('[data-pour], [data-lien]').count(), 0);
  assert.match(await p.textContent('.grp-l:nth-child(3) .grp-nom'), /Bruno \(you\)/);
  await Promise.all([p.waitForURL('**/fin-test'), p.click('[data-payer]')]);
  assert.deepEqual(appels.find(a => a.nom === 'groupe-payer').corps, { g: 'a1b2c3d4e5f6', t: 'jetonBrunoAAAAAAAAAA' });
  await ctx.close();
});

test('pixel Meta accepté : la part payée part avec l’accord (le serveur enverra l’achat à Meta)', async () => {
  const vue = { ...VUE, moi: 2, organisateur: false, parts: VUE.parts.map(({ t, ...p }) => p) };
  const { p, ctx, appels } = await page(375, { 'groupe-etat': { body: vue }, 'groupe-payer': { body: { url: '/fin-test' } } });
  await ctx.route('https://connect.facebook.net/**', r => r.fulfill({ contentType: 'text/javascript', body: 'window.fbq=window.fbq||function(){}' }));
  await ctx.addInitScript(() => localStorage.setItem('mk-cookies', JSON.stringify({ c: 'oui', t: Date.now() })));
  await ctx.addCookies([{ name: '_fbp', value: 'fb.1.123.456', url: srv.url }]);
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonBrunoAAAAAAAAAA`);
  await p.waitForSelector('[data-payer]');
  await Promise.all([p.waitForURL('**/fin-test'), p.click('[data-payer]')]);
  const corps = appels.find(a => a.nom === 'groupe-payer').corps;
  assert.equal(corps.t, 'jetonBrunoAAAAAAAAAA');
  assert.equal(corps.meta.accord, true);
  assert.equal(corps.meta.fbp, 'fb.1.123.456');
  assert.match(corps.meta.page, /\/groupe\?g=/);
  await ctx.close();
});

test('tout le monde a payé : message de fin, pas de bouton de paiement', async () => {
  const vue = { ...VUE, parts: VUE.parts.map(p => ({ nom: p.nom, statut: 'paye' })) };
  const { p, ctx } = await page(375, { 'groupe-etat': { body: vue } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
  await p.waitForSelector('.grp-ls');
  assert.equal(await p.locator('[data-payer], [data-pour]').count(), 0);
  assert.equal(await p.textContent('[data-grp-msg]'), 'Everyone has paid. Tickets are on their way by email.');
  await ctx.close();
});

test('lien inconnu : message clair, rien d’autre', async () => {
  const { p, ctx } = await page(375);
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonFauxAAAAAAAAAAAA`);
  await p.waitForFunction(() => document.querySelector('[data-grp-msg]').textContent);
  assert.equal(await p.textContent('[data-grp-msg]'), 'This group link doesn’t work. Ask your friend to send it again.');
  assert.equal(await p.locator('.grp-z *').count(), 0);
  await ctx.close();
});
