// Fréquentation : visites par page, provenance, étapes d'achat et clics de /links, comptés sans cookies, lus dans l'Admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne, rendu } from './aide.mjs';
import { baseMemoire, ouvrirAdmin, createAdminToken } from './aide-admin.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { lireEnvoi, compter, lireLiens, lirePassages, provenance } from '../netlify/functions/lib/site/passages.mjs';
import { recevoir } from '../netlify/functions/passages.mjs';

const J = new Date('2026-12-23T12:00:00Z');
const env = (e, p = '/links', o = {}) => lireEnvoi(JSON.stringify({ e, p, ...o }));
const vue = (p, u = '', i = 0) => env('vue', p, { u, i });
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('envoi : événements et adresses connus seulement, robots et corps douteux ignorés', () => {
  assert.deepEqual(env('liens_billets', '/links', { s: 'portimao' }), [['clics', 'liens_billets|portimao']]);
  assert.equal(env('liens_groupe', '/links', { s: 'a|<b>' + 'x'.repeat(99) })[0][1].length, 'liens_groupe|'.length + 60);
  assert.deepEqual(env('add_to_cart', '/portimao', { s: 'pt27_welcome_party' }), [['etapes', 'ajout|/portimao'], ['ajouts', 'pt27_welcome_party']]);
  assert.deepEqual(vue('/portimao', '', 1), [['pages', '/portimao']]);
  for (const x of ['', 'null', '[]', '{"e":"autre","p":"/"}', '{"e":"constructor","p":"/"}', '{"e":"vue"}', '{"e":"vue","p":"/<b>"}', '{"e":"vue","p":"javascript:1"}', 'x'.repeat(2000)]) assert.equal(lireEnvoi(x), null, x.slice(0, 40));
  assert.equal(lireEnvoi('{"e":"vue","p":"/"}', 'Googlebot/2.1'), null);
});

test('provenance : étiquette, page d’avant, puis appli', () => {
  assert.equal(provenance({ utm: 'tiktok_bio', avant: 'l.instagram.com' }), 'tiktok');
  assert.equal(provenance({ avant: 'l.instagram.com' }), 'instagram');
  assert.equal(provenance({ avant: 'example.com' }), 'autre');
  assert.equal(provenance({ agent: 'Mozilla/5.0 (iPhone) Instagram 300.0' }), 'instagram');
  assert.equal(provenance({ agent: 'Mozilla/5.0 (iPhone) Safari' }), 'direct');
});

test('visites en même temps : celles annoncées comptées le sont toutes', async () => {
  const base = baseMemoire(), lire = base.lire;
  base.lire = async k => { const l = await lire(k); await new Promise(r => setTimeout(r, 2)); return l; };
  const faits = (await Promise.all(Array.from({ length: 8 }, () => compter(base, vue('/'), { date: J })))).filter(Boolean).length;
  assert.equal((await lirePassages(base, { du: '2026-12-23', au: '2026-12-23' }, J)).parcours.visites, faits);
  assert.ok(faits >= 7);
});

test('Links : jours hors période exclus, passage de mois compris, totaux par type, autres pages à part', async () => {
  const base = baseMemoire(), le = (x, d) => compter(base, x, { date: new Date(d + 'T12:00:00Z') });
  await le(vue('/links', 'instagram'), '2026-12-23'); await le(vue('/links'), '2026-12-17'); await le(vue('/links'), '2026-12-16'); await le(vue('/links'), '2026-11-30'); await le(vue('/portimao', 'tiktok'), '2026-12-23');
  await le(env('liens_billets', '/links', { s: 'portimao' }), '2026-12-23'); await le(env('liens_soiree', '/links', { s: 'Welcome Party' }), '2026-12-23'); await le(env('liens_groupe', '/links', { s: 'WhatsApp' }), '2026-12-22');
  const s = await lireLiens(base, 7, J);
  assert.deepEqual([s.vues, s.billets, s.groupe, s.clicsTotal], [2, 2, 1, 3]);
  assert.ok(!s.sources.some(x => x.source === 'tiktok'));
  assert.equal((await lireLiens(base, 30, J)).vues, 4);
  assert.equal((await lireLiens(base, 999, J)).jours, 7);
});

test('site : parcours d’achat, pages triées avec leur nom, provenance sans les passages internes', async () => {
  const base = baseMemoire(), ok = x => compter(base, x, { date: J });
  for (const x of [vue('/portimao', 'instagram'), vue('/portimao', '', 1), vue('/'), env('add_to_cart', '/portimao', { s: 'pt27_welcome_party' }), env('checkout_start', '/portimao'), env('trip_checkout_start', '/jamaica'), env('purchase', '/checkout-success'), env('signup_sent', '/sign-up')]) await ok(x);
  const s = await lirePassages(base, { du: '', au: '' }, J);
  assert.deepEqual(s.parcours, { visites: 3, ajout: 1, paiement: 2, achat: 1, inscription: 1 });
  assert.equal(s.pages[0].page, '/portimao');
  assert.notEqual(s.pages[0].titre, '/portimao');
  assert.deepEqual([s.pages[0].visites, s.pages[0].ajouts, s.pages[0].paiements], [2, 1, 1]);
  assert.equal(s.sources.reduce((n, x) => n + x.n, 0), 2);
  assert.deepEqual(s.ajouts, [{ billet: 'pt27_welcome_party', n: 1 }]);
  assert.equal((await lirePassages(base, { du: '2026-12-01', au: '2026-12-22' }, J)).parcours.visites, 0);
});

test('Get notified : billet ouvert puis e-mail laissé, par page ; visites des seules pages concernées ; e-mails = une provenance', async () => {
  const base = baseMemoire(), ok = x => compter(base, x, { date: J });
  for (const x of [vue('/paris'), vue('/paris'), vue('/paris'), vue('/portimao'), env('notif_open', '/paris'), env('notif_open', '/paris'), env('notif_sent', '/paris')]) await ok(x);
  const s = await lirePassages(base, { du: '', au: '' }, J);
  assert.deepEqual(s.notif, { visites: 3, notif: 2, mail: 1 });
  assert.deepEqual([s.pages[0].page, s.pages[0].notifs, s.pages[0].mails], ['/paris', 2, 1]);
  assert.equal(s.parcours.inscription, 0, 'compté à part');
  assert.equal(provenance({ utm: 'get_notified' }), 'email');
});

test('fonction : compte, refuse un autre site, base en panne sans erreur pour le visiteur', async () => {
  const base = baseMemoire(), req = (h = {}) => new Request('http://x/', { method: 'POST', headers: h, body: '{"e":"vue","p":"/"}' });
  assert.equal((await recevoir(req(), base)).status, 204);
  assert.equal((await recevoir(req({ 'sec-fetch-site': 'cross-site' }), base)).status, 403);
  assert.equal((await recevoir(new Request('http://x/'), base)).status, 405);
  assert.equal((await lirePassages(base, {})).parcours.visites, 1);
  assert.equal((await recevoir(req(), { lire: async () => { throw new Error('panne'); } })).status, 204);
});

test('Ventes : le parcours d’achat est réservé au propriétaire ; un éditeur lit seulement Links', async () => {
  const lire = (action, role) => traiter(new Request('https://x/?action=' + action, { headers: { authorization: 'Bearer ' + createAdminToken('kim', { role }) } }), { base: baseMemoire(), purger: async () => true }).then(r => r.status);
  assert.deepEqual([await lire('passages', 'editeur'), await lire('passages', 'proprietaire'), await lire('liens-stats', 'editeur')], [403, 200, 200]);
});

test('chaque page porte son adresse à compter', async () => {
  for (const c of ['/', '/portimao', '/links', '/checkout-success', '/sign-up']) assert.match(await rendu(c), new RegExp(`mesure\\.js[^>]*data-page="${c}"`), c);
  assert.match(await rendu('/nexiste-pas'), /data-page="\/404"/);
});

async function espionner(chemin, admin = false) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await horsLigne(ctx);
  if (admin) await ctx.addInitScript(() => localStorage.setItem('makena_admin_token', 'x'));
  const p = await ctx.newPage(), envois = [];
  await p.route('**/.netlify/functions/passages', r => { envois.push(JSON.parse(r.request().postData())); r.fulfill({ status: 204 }); });
  await p.goto(srv.url + chemin);
  const attendre = async n => { for (let i = 0; i < 40 && envois.length < n; i++) await p.waitForTimeout(100); };
  return { p, ctx, envois, attendre };
}

test('/links : visite puis clic envoyés tout de suite, sans cookies', async () => {
  const { p, ctx, envois, attendre } = await espionner('/links?utm_source=instagram');
  await p.evaluate(() => { document.addEventListener('click', e => e.preventDefault()); document.querySelector('.lk-pr .lk-bo, a.lk-pr').click(); });
  await attendre(2);
  assert.deepEqual(envois.map(x => x.e), ['vue', 'liens_billets']);
  assert.deepEqual([envois[0].u, envois[0].p, envois[0].i], ['instagram', '/links', 0]);
  assert.deepEqual(await ctx.cookies(), []);
});

test('destination : ajout au panier compté avec son billet ; passage interne marqué', async () => {
  const { p, envois, attendre } = await espionner('/portimao');
  const c = p.locator('#programme .fs-ev[data-id="welcome-party"]'); await c.scrollIntoViewIfNeeded();
  await c.locator('.fs-add').click();
  await attendre(2);
  assert.deepEqual(envois[1], { p: '/portimao', e: 'add_to_cart', s: 'pt27_welcome_party' });
  await p.evaluate(() => { location.href = '/sign-up'; });
  await attendre(3);
  assert.deepEqual([envois[2].p, envois[2].i], ['/sign-up', 1]);
});

test('Get notified : ouverture et envoi comptés sur la page', async () => {
  const { p, envois, attendre } = await espionner('/paris');
  await p.route('**/.netlify/functions/liste-courte', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await p.locator('[data-liste="notif:paris"]').first().evaluate(x => x.click());
  await attendre(2);
  await p.fill('#lb-e', 'ana@x.co'); await p.press('#lb-e', 'Enter');
  await attendre(3);
  assert.deepEqual(envois.map(x => [x.e, x.p]), [['vue', '/paris'], ['notif_open', '/paris'], ['notif_sent', '/paris']]);
  assert.doesNotMatch(JSON.stringify(envois), /ana@/);
});

test('appareil connecté à l’Admin : jamais compté', async () => {
  const { p, envois } = await espionner('/links', true);
  await p.waitForTimeout(500);
  assert.deepEqual(envois, []);
});

test('Admin › Links : résumé, chiffres, clics et provenance ; période lisible ; tient à 390 px', async () => {
  const base = baseMemoire();
  for (const x of [vue('/links', 'instagram'), vue('/links', 'instagram'), vue('/links', 'tiktok'), env('liens_billets', '/links', { s: 'portimao' }), env('liens_groupe', '/links', { s: 'WhatsApp community' })]) await compter(base, x);
  const p = await ouvrirAdmin(b, srv, { largeur: 390, base });
  await p.goto(srv.url + '/admin#/page/liens');
  await p.waitForFunction(() => /3 visites · 2 clics/.test(document.querySelector('[data-ls-resume]')?.textContent));
  await p.click('[data-ls="bloc"] summary');
  assert.equal(await p.textContent('[data-ls="vues"] dd'), '3');
  assert.match(await p.textContent('[data-ls-corps]'), /Bouton billets · Portimao1.*Instagram2/s);
  await p.click('[data-ls-jours="30"]');
  await p.waitForTimeout(400);
  const [texte, fond] = await p.$eval('[data-ls-jours="30"]', x => { const c = getComputedStyle(x); return [c.color, c.backgroundColor]; });
  const clarte = v => v.match(/[\d.]+/g).slice(0, 3).reduce((s, x) => s + Number(x), 0);
  assert.ok(Math.abs(clarte(texte) - clarte(fond)) > 380, `période choisie lisible : ${texte} sur ${fond}`);
  assert.doesNotMatch(await p.textContent('[data-pe-tete]'), /modeles\./);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(p.errs, []);
});

test('visite juste avant minuit UTC : comptée le même jour que les ventes et la période de l’Admin', async () => {
  const base = baseMemoire(), date = new Date('2026-12-23T23:47:00Z');
  await compter(base, vue('/portimao', 'instagram'), { date });
  assert.equal((await lirePassages(base, { du: '2026-12-17', au: '2026-12-23' }, date)).parcours.visites, 1);
});

test('Admin › Ventes › Visiteurs : parcours, pages, provenance, billets ; une lecture par période ; suit la période', async () => {
  const base = baseMemoire();
  const suite = [...Array(20)].map((_, i) => vue(i % 3 ? '/portimao' : '/', i % 2 ? 'instagram' : 'tiktok'));
  for (const x of [...suite, ...Array(5).fill(env('add_to_cart', '/portimao', { s: 'pt27_welcome_party' })), ...Array(2).fill(env('checkout_start', '/portimao')), env('purchase', '/checkout-success'), vue('/paris'), vue('/paris'), env('notif_open', '/paris'), env('notif_sent', '/paris')]) await compter(base, x);
  const json = c => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(c) });
  const tableau = { destinations: [], evenements: [{ id: 'pt27_welcome_party', nom: 'Welcome Party', type: 'soiree', devise: 'eur', prix: [] }], commandes: [], voyages: [], codes: [], taux: { usd: 1, eur: 0.8 } };
  for (const largeur of [390, 1280]) {
    const p = await ouvrirAdmin(b, srv, { largeur, base, routes: { '**/.netlify/functions/admin-event-content': json({ events: [] }), '**/.netlify/functions/admin-sales-summary': json({ totaux: {}, tendance: {}, parJour: [], parSoiree: [], recentes: [], tableau }) } });
    await p.goto(srv.url + '/admin#/ventes');
    const lus = () => p.requetes.filter(r => /action=passages/.test(r.url)).length;
    await p.click('[data-vt-onglet="visiteurs"]');
    await p.waitForSelector('[data-vv-page="/portimao"]');
    assert.deepEqual(await p.$$eval('[data-vz-bloc="tunnel"] [data-vz-etape] .vz-num', l => l.map(x => x.textContent)), ['22', '5', '2', '1']);
    assert.match(await p.textContent('[data-vz-etape="visites"]'), /22,7 % continuent/);
    assert.deepEqual(await p.$$eval('[data-vz-bloc="notif"] [data-vz-etape] .vz-num', l => l.map(x => x.textContent)), ['2', '1', '1']);
    assert.match(await p.textContent('[data-vz-bloc="notif"] .vz-tu-dire'), /50 % des visites laissent leur e-mail/);
    assert.match(await p.textContent('[data-vv-page="/paris"]'), /1/);
    assert.equal(lus(), 1, 'une seule lecture pour toutes les vues');
    assert.match(await p.textContent('[data-vt]'), /Instagram10.*Welcome Party5/s);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.VUE) { await p.waitForTimeout(300); await p.screenshot({ path: `${process.env.VUE}-${largeur}.png`, fullPage: true }); }
    await p.selectOption('#vt-periode', '7j');
    await p.waitForFunction(() => document.querySelector('[data-vv-page="/portimao"]'));
    assert.equal(lus(), 2);
    assert.deepEqual(p.errs, []);
  }
});
