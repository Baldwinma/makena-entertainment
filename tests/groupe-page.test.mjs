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
    assert.equal(await p.locator('.grp-z legend > span:last-child').first().textContent(), 'You');
    assert.equal(await p.locator('.grp-z legend > span:last-child').nth(2).textContent(), 'Friend 2');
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
    assert.deepEqual(await p.$$eval('.grp-ls .grp-pil', l => l.map(e => [e.textContent, e.dataset.s])), [['Waiting', 'attente'], ['Paid', 'paye'], ['Waiting', 'attente']]);
    const couleurs = await p.$$eval('.grp-ls .grp-pil', l => l.map(e => getComputedStyle(e).backgroundColor));
    assert.notEqual(couleurs[0], couleurs[1], 'payé et en attente ont chacun leur couleur');
    assert.equal(await p.textContent('.grp-tag'), 'Welcome Party');
    assert.equal(await p.textContent('.grp-suivi-h b'), '1 of 3 paid');
    assert.match(await p.textContent('[data-grp-reste]'), /^(39|40):\d\d:\d\d$/);
    assert.deepEqual(await p.$$eval('.grp-barre span', l => l.map(e => e.dataset.s)), ['attente', 'paye', 'attente']);
    assert.match(await p.textContent('.grp-suivi .grp-cap'), /^Unpaid spots go back on sale on /);
    assert.equal(await p.textContent('.grp-part .grp-prix'), '€45'); assert.equal(await p.textContent('.grp-part [data-payer]'), 'Pay my share');
    assert.equal(await p.locator('[data-retirer]').count(), 1, 'seul l’ami en attente peut être retiré');
    assert.equal(await p.locator('[data-annuler]').count(), 1);
    assert.equal(await p.locator('[data-pour]').count(), 1, 'seul l’ami en attente a ses boutons');
    assert.equal(await p.textContent('[data-pour]'), 'Pay for Bruno');
    assert.equal(await debordement(p), false);
    assert.ok(await titreSurUneLigne(p));
    const cibles = await p.$$eval('.grp-z button', l => l.filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().height));
    assert.ok(await p.$eval('[data-annuler]', e => getComputedStyle(e).color === 'rgb(180, 35, 24)'), 'annuler en rouge');
    assert.ok(cibles.every(h => h >= 44), cibles.join(','));
    await p.click('[data-lien]');
    await p.waitForFunction(() => document.querySelector('[data-grp-msg]').textContent);
    assert.equal(await p.textContent('[data-grp-msg]'), 'Link copied');
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), `${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonBrunoAAAAAAAAAA`);
    await Promise.all([p.waitForURL('**/fin-test'), p.click('[data-pour]')]);
    assert.deepEqual(appels.find(a => a.nom === 'groupe-payer').corps, { g: 'a1b2c3d4e5f6', t: 'jetonBrunoAAAAAAAAAA', retour: 'jetonOrgaAAAAAAAAAAAA' });
    await ctx.close();
  });
}

test('suivi ami : payer sa part envoie son propre jeton ; aucun bouton pour les autres', async () => {
  const vue = { ...VUE, moi: 2, organisateur: false, parts: VUE.parts.map(({ t, ...p }) => p) };
  const { p, ctx, appels } = await page(375, { 'groupe-etat': { body: vue }, 'groupe-payer': { body: { url: '/fin-test' } } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonBrunoAAAAAAAAAA`);
  await p.waitForSelector('[data-payer]');
  assert.equal(await p.locator('[data-pour], [data-lien], [data-retirer], [data-annuler]').count(), 0, 'un ami ne peut ni retirer ni annuler');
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
  assert.match(corps.meta.page, /\/groupe$/);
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

test('retirer un ami : confirmation (garder = rien), puis place remise en vente', async () => {
  const apres = { ...VUE, parts: VUE.parts.map((p, k) => (k === 2 ? { nom: p.nom, statut: 'libere' } : p)) };
  const { p, ctx, appels } = await page(375, { 'groupe-etat': { body: VUE }, 'groupe-annuler': { body: apres } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
  await p.click('[data-retirer]');
  await p.waitForSelector('dialog.grp-dlg[open]');
  assert.equal(await p.textContent('.grp-dlg-t'), 'Remove Bruno?');
  await p.click('.grp-dlg [value=non]');
  assert.equal(appels.filter(a => a.nom === 'groupe-annuler').length, 0);
  await p.click('[data-retirer]');
  assert.equal(await p.$eval('.grp-dlg [value=oui]', e => getComputedStyle(e).backgroundColor), 'rgb(180, 35, 24)');
  await p.click('.grp-dlg [value=oui]');
  await p.waitForSelector('.grp-l:nth-child(3)[data-statut=libere]');
  assert.deepEqual(appels.find(a => a.nom === 'groupe-annuler').corps, { g: 'a1b2c3d4e5f6', t: 'jetonOrgaAAAAAAAAAAAA', ami: 2 });
  assert.equal(await p.textContent('.grp-l:nth-child(3) .grp-pil'), 'Back on sale');
  assert.equal(await p.locator('[data-retirer], [data-pour]').count(), 0);
  await ctx.close();
});

test('annuler le groupe : confirmation, puis groupe annulé sans bouton de paiement', async () => {
  const apres = { ...VUE, annule: new Date().toISOString(), parts: VUE.parts.map(p => ({ nom: p.nom, statut: p.statut === 'paye' ? 'paye' : 'libere' })) };
  const { p, ctx, appels } = await page(375, { 'groupe-etat': { body: VUE }, 'groupe-annuler': { body: apres } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
  await p.click('[data-annuler]');
  await p.waitForSelector('dialog.grp-dlg[open]');
  assert.equal(await p.textContent('.grp-dlg-t'), 'Cancel this group?');
  assert.match(await p.textContent('.grp-dlg-p'), /Unpaid spots for Welcome Party go back on sale now/);
  await p.click('.grp-dlg [value=oui]');
  await p.waitForSelector('.grp-tete .grp-pil');
  assert.deepEqual(appels.find(a => a.nom === 'groupe-annuler').corps, { g: 'a1b2c3d4e5f6', t: 'jetonOrgaAAAAAAAAAAAA' });
  assert.equal(await p.textContent('.grp-tete .grp-pil'), 'Cancelled');
  assert.equal(await p.locator('[data-payer], [data-pour], [data-retirer], [data-annuler], [data-grp-reste]').count(), 0);
  assert.match(await p.textContent('[data-grp-msg]'), /This group was cancelled/);
  assert.equal(await p.locator('.grp-tete').count(), 1);
  await ctx.close();
});

test('ajouter un ami : formulaire (erreur au départ du champ), envoi, nouvelle ligne en attente', async () => {
  const apres = { ...VUE, parts: [...VUE.parts, { nom: 'Ines', statut: 'attente', t: 'jetonInesAAAAAAAAAAAA' }] };
  const { p, ctx, appels } = await page(375, { 'groupe-etat': { body: VUE }, 'groupe-ajouter': { body: apres } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
  await p.click('[data-ouvrir="ami"]');
  assert.equal(await p.getAttribute('[data-ouvrir="ami"]', 'aria-expanded'), 'true');
  await p.fill('#ga-e', 'pas-un-email'); await p.locator('#ga-n').focus();
  assert.equal(await p.textContent('#ga-e-e'), 'Enter a valid email address.');
  await p.fill('#ga-n', 'Ines'); await p.fill('#ga-e', 'ines@example.com');
  await p.click('.grp-ajout button[type=submit]');
  await p.waitForSelector('.grp-l:nth-child(4)');
  assert.deepEqual(appels.find(a => a.nom === 'groupe-ajouter').corps, { g: 'a1b2c3d4e5f6', t: 'jetonOrgaAAAAAAAAAAAA', ami: { nom: 'Ines', email: 'ines@example.com' } });
  assert.equal(await p.textContent('.grp-suivi-h b'), '1 of 4 paid');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ctx.close();
});

test('autre soirée : liste des soirées de la même destination, choix = nouveau groupe avec les mêmes personnes', async () => {
  const offres = { soirees: [
    { id: 'pt27_welcome_party', nom: 'Welcome Party', groupe: '/portimao', quand: 'Jun 5', prix: 4500, devise: 'eur' },
    { id: 'pt27_closing_night', nom: 'Closing Night', groupe: '/portimao', quand: 'Jun 13', prix: 2500, devise: 'eur' },
    { id: 'dc_welcome_party', nom: 'DC Welcome', groupe: '/dc', quand: 'Sep 4', prix: 3000, devise: 'usd' }], passes: [] };
  const { p, ctx, appels } = await page(375, { 'groupe-etat': { body: VUE }, offres: { body: offres }, 'groupe-creer': { body: { groupe: 'bbbbbbbbbbbb', lien: '/fin-test' } } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
  await p.click('[data-ouvrir="soiree"]');
  await p.waitForSelector('[data-autre]');
  assert.equal(await p.locator('[data-volet="ami"]').isVisible(), false, 'formulaire ami fermé');
  assert.deepEqual(await p.$$eval('[data-autre]', l => l.map(b => b.dataset.autre)), ['pt27_closing_night'], 'même destination, sans la soirée du groupe');
  await Promise.all([p.waitForURL('**/fin-test'), p.click('[data-autre]')]);
  assert.deepEqual(appels.find(a => a.nom === 'groupe-creer').corps, { ticketId: 'pt27_closing_night', depuis: { g: 'a1b2c3d4e5f6', t: 'jetonOrgaAAAAAAAAAAAA' } });
  await ctx.close();
});

test('autre soirée, réseau coupé : le message le dit, et rouvrir la liste réessaie', async () => {
  const { p, ctx } = await page(375, { 'groupe-etat': { body: VUE } });
  let coupe = true;
  await p.route('**/.netlify/functions/offres', r => (coupe ? r.abort() : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ soirees: [{ id: 'pt27_closing_night', nom: 'Closing Night', groupe: '/portimao', quand: 'Jun 13', prix: 2500, devise: 'eur' }], passes: [] }) })));
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
  const b = '[data-ouvrir="soiree"]'; await p.click(b);
  await p.waitForFunction(() => /Check your connection/.test(document.querySelector('[data-autres]').textContent));
  coupe = false; await p.click(b); await p.click(b); await p.waitForSelector('[data-autre]');
  await ctx.close();
});

test('même équipe : onglets des soirées en haut (sans étiquette répétée), lien propre à chacun, lisibles en sombre', async () => {
  const EQ = { ...VUE, equipe: [{ nomSoiree: 'Welcome Party', lien: '/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA', total: 3, payes: 1, actuel: true }, { nomSoiree: 'Closing Night', lien: '/groupe?g=bbbbbbbbbbbb&t=jetonOrgaBBBBBBBBBBBB', total: 3, payes: 0 }] };
  for (const [largeur, schema] of [[375, 'light'], [375, 'dark'], [1280, 'dark']]) {
    const { p, ctx } = await page(largeur, { 'groupe-etat': { body: EQ } });
    await p.emulateMedia({ colorScheme: schema });
    await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
    await p.waitForSelector('.grp-equipe');
    assert.equal(await p.locator('.grp-tete .grp-tag').count(), 0, 'nom de la soirée pas répété');
    const onglets = await p.$$eval('.grp-equipe .grp-onglet', l => l.map(e => ({ t: e.textContent.trim(), href: e.getAttribute('href'), cur: e.getAttribute('aria-current'), h: e.getBoundingClientRect().height, c: getComputedStyle(e).color, b: getComputedStyle(e).backgroundColor })));
    assert.equal(onglets.length, 2);
    assert.match(onglets[0].t, /Welcome Party\s*1 of 3 paid/);
    assert.equal(onglets[0].cur, 'page'); assert.equal(onglets[0].href, null, 'onglet actuel pas cliquable');
    assert.equal(onglets[1].href, '/groupe?g=bbbbbbbbbbbb&t=jetonOrgaBBBBBBBBBBBB');
    assert.ok(onglets.every(o => o.h >= 44), onglets.map(o => o.h).join(','));
    const lum = s => { const [r, g, b] = s.match(/\d+(\.\d+)?/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    assert.ok(Math.abs(lum(onglets[0].c) - lum(onglets[0].b)) > 100, `onglet actif lisible (${schema}) ${onglets[0].c} sur ${onglets[0].b}`);
    assert.equal(await debordement(p), false);
    await ctx.close();
  }
});

test('création : « Add a friend » ajoute une personne (jusqu’à 10), « Remove » retire un ami ajouté', async () => {
  const { p, ctx, appels } = await page(375, { 'groupe-creer': { body: { lien: '/fin-test' } } });
  await p.goto(`${srv.url}/groupe?nouveau=pt27_welcome_party&n=2`);
  const nb = () => p.locator('form.grp-f fieldset').count();
  assert.equal(await nb(), 2);
  const plus = p.getByRole('button', { name: /Add a friend/ });
  await plus.click();
  assert.equal(await nb(), 3);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'gp-n2', 'le focus va sur le prénom du nouvel ami');
  const h = await plus.evaluate(e => e.getBoundingClientRect().height); assert.ok(h >= 44, 'cible 44px');
  await p.getByRole('button', { name: /Remove/ }).click();
  assert.equal(await nb(), 2);
  for (let k = 0; k < 8; k++) await plus.click();
  assert.equal(await nb(), 10);
  assert.equal(await plus.isHidden(), true, 'plus de bouton à 10 personnes');
  assert.equal(await debordement(p), false);
  await p.getByRole('button', { name: /Remove/ }).last().click();
  for (let k = 0; k < 9; k++) { await p.fill(`#gp-n${k}`, 'P' + k); await p.fill(`#gp-e${k}`, `p${k}@exemple.com`); }
  await p.getByRole('button', { name: /Hold our spots/ }).click();
  await p.waitForURL('**/fin-test');
  const corps = appels.find(a => a.nom === 'groupe-creer').corps;
  assert.equal(corps.amis.length, 8);
  assert.deepEqual(corps.amis.map(a => a.nom), ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8']);
  await ctx.close();
});

test('création maquette C : avatars du groupe suivent les prénoms, compte de personnes, cartes numérotées', async () => {
  const { p, ctx } = await page(375);
  await p.goto(`${srv.url}/groupe?nouveau=pt27_welcome_party&n=2`);
  const av = () => p.locator('.grp-av span').allTextContents();
  assert.deepEqual(await av(), ['1', '2']);
  await p.fill('#gp-n0', 'lionel');
  assert.deepEqual(await av(), ['L', '2']);
  await p.getByRole('button', { name: /Add a friend/ }).click();
  assert.deepEqual(await av(), ['L', '2', '3']);
  assert.match(await p.locator('.grp-av p').textContent(), /^3 people/);
  assert.deepEqual(await p.locator('.grp-p1 legend .grp-num').allTextContents(), ['1', '2', '3']);
  assert.equal(await p.locator('.grp-av').getAttribute('aria-hidden'), null);
  const b = await p.locator('form.grp-f button[type=submit]').evaluate(e => [e.getBoundingClientRect().width, e.parentElement.getBoundingClientRect().width]);
  assert.ok(b[0] >= b[1] - 1, 'bouton pleine largeur');
  assert.equal(await debordement(p), false);
  await ctx.close();
});

test('ami retiré puis les autres ont payé : il n’est plus listé ni compté, et « tout le monde a payé » s’affiche', async () => {
  const vue = { ...VUE, parts: [{ nom: 'Lionel', statut: 'paye' }, { nom: 'Bruno', statut: 'libere', retire: true, t: 'jetonBrunoAAAAAAAAAA' }, { nom: 'Ana', statut: 'paye' }] };
  const { p, ctx } = await page(375, { 'groupe-etat': { body: vue } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
  await p.waitForSelector('.grp-ls');
  assert.deepEqual(await p.$$eval('.grp-l .grp-nom', l => l.map(e => e.textContent.replace(/\s*\(.*/, '').trim())), ['Lionel', 'Ana']);
  assert.equal(await p.textContent('.grp-suivi-h b'), '2 of 2 paid');
  assert.equal(await p.locator('.grp-barre span').count(), 2);
  assert.match(await p.textContent('[data-grp-msg]'), /^Everyone has paid\./);
  await ctx.close();
});

test('retour arrière depuis Stripe : le bouton payer revit et l’état du groupe est relu', async () => {
  const { p, ctx, appels } = await page(375, { 'groupe-etat': { body: VUE }, 'groupe-payer': { body: { url: '#paiement' } } });
  await p.goto(`${srv.url}/groupe?g=a1b2c3d4e5f6&t=jetonOrgaAAAAAAAAAAAA`);
  await p.click('[data-payer]');
  await p.waitForFunction(() => location.hash === '#paiement');
  assert.equal(await p.locator('[data-payer]').isDisabled(), true, 'pendant le départ : pas de deuxième clic');
  /* la page rendue par le cache du navigateur : même document, événement pageshow « persisted » */
  await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await p.waitForFunction(() => { const b = document.querySelector('[data-payer]'); return b && !b.disabled; });
  assert.equal((await p.textContent('[data-grp-msg]')).trim(), '');
  assert.equal(appels.filter(a => a.nom === 'groupe-etat').length, 2);
  await ctx.close();
});

test('création, retour arrière : la saisie reste et le bouton revit', async () => {
  const { p, ctx } = await page(375, { 'groupe-creer': { body: { groupe: 'a1b2c3d4e5f6', lien: '#groupe' } } });
  await p.goto(`${srv.url}/groupe?nouveau=pt27_welcome_party&n=2`);
  for (const [k, n] of [[0, 'Lionel'], [1, 'Ana']]) { await p.fill(`#gp-n${k}`, n); await p.fill(`#gp-e${k}`, n.toLowerCase() + '@example.com'); }
  await p.click('.grp-f button[type=submit]');
  await p.waitForFunction(() => location.hash === '#groupe');
  await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await p.waitForFunction(() => !document.querySelector('.grp-f button[type=submit]').disabled);
  assert.equal(await p.inputValue('#gp-n1'), 'Ana');
  await ctx.close();
});
