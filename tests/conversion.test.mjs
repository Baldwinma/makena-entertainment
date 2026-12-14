// Parcours d'achat du programme (destination) : idées de conversion.
// - « Switch » : le bandeau pass remplace les billets du panier par le pass, soirées déjà placées ;
// - économie visible (« instead of ») ; urgence de release sans jamais montrer de stock ;
// - partage natif quand le téléphone l'offre ; code ambassadeur gardé dans le lien et repris au paiement ;
// - « Most popular » sur les soirées les plus vendues, sans aucun chiffre.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, toutVoir } from './aide.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const page = async (chemin = '/afronation', o = {}, avant = null) => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx);
  if (avant) await avant(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' }); await toutVoir(p); return p;
};
const ajouter = async (p, i) => {
  const dr = (await p.$$('#programme .fs-dr'))[i];
  await (await dr.$('.fs-add')).click();
  await p.waitForFunction(n => document.querySelectorAll('.fs-cb-ls li').length >= n, i + 1);
};
const panier = p => p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]'));
/* la proposition arrive 3 s après le dernier changement du panier */
const bandeau = async p => (await p.waitForTimeout(3200), p.evaluate(() => { const o = document.querySelector('.fs-cb-of'); return o && !o.hidden ? { texte: o.querySelector('p').textContent, bouton: o.querySelector('button').textContent, pass: o.querySelector('button').dataset.pass } : null; }));

test('Switch : le pass remplace les billets seuls, soirées déjà placées, il reste à compléter', async () => {
  const p = await page();
  await ajouter(p, 0); await ajouter(p, 1);
  const o = await bandeau(p);
  assert.equal(o.bouton, 'Switch to pass');
  const ids = (await panier(p)).map(l => l.ticketId);
  await p.click('.fs-cb-ofb');
  await p.waitForFunction(() => document.querySelector('dialog.pk-sh') && document.querySelector('dialog.pk-sh').open);
  const placees = await p.$$eval('dialog.pk-sh .pk-o:not([hidden])', l => l.filter(o => o.querySelector('output').textContent === '1').map(o => o.dataset.e));
  assert.deepEqual(placees.sort(), [...ids].sort(), 'les soirées du panier sont déjà placées');
  /* compléter avec une autre soirée puis valider */
  await p.click('dialog.pk-sh .pk-o:not([hidden]):not(.on) .pk-pl');
  await p.click('dialog.pk-sh .pk-ok');
  await p.waitForFunction(id => JSON.parse(localStorage.getItem('makena_cart') || '[]').some(l => l.ticketId === id), o.pass);
  const c = await panier(p);
  assert.deepEqual(c.map(l => l.ticketId), [o.pass], 'les billets seuls sont retirés');
  assert.equal(c[0].events.length, 3);
  for (const id of ids) assert.ok(c[0].events.includes(id));
  assert.deepEqual(p.errs, []);
});

test('Switch : fermer la feuille sans valider garde les billets seuls', async () => {
  const p = await page();
  await ajouter(p, 0); await ajouter(p, 1);
  const avant = (await panier(p)).map(l => l.ticketId);
  await p.click('.fs-cb-ofb');
  await p.waitForFunction(() => document.querySelector('dialog.pk-sh').open);
  await p.click('dialog.pk-sh .pk-x');
  await p.waitForTimeout(300);
  assert.deepEqual((await panier(p)).map(l => l.ticketId), avant);
});

test('Switch : pass à soirées fixes (VIP dès 4 soirées) ajouté directement, billets seuls retirés', async () => {
  const p = await page();
  for (const i of [0, 1, 2, 3]) await ajouter(p, i);
  const o = await bandeau(p);
  assert.equal(o.bouton, 'Switch to pass');
  const fixe = await p.$eval(`#passes .pk-c[data-pass="${o.pass}"]`, c => c.dataset.nombre === '0');
  assert.ok(fixe, 'le plus grand pass a ses soirées fixées');
  await p.click('.fs-cb-ofb');
  await p.waitForFunction(id => { const c = JSON.parse(localStorage.getItem('makena_cart') || '[]'); return c.length === 1 && c[0].ticketId === id; }, o.pass);
  assert.deepEqual(p.errs, []);
});

test('économie visible : le pass « instead of » le prix des mêmes soirées en billets seuls', async () => {
  const p = await page();
  await ajouter(p, 0); await ajouter(p, 1);
  const o = await bandeau(p);
  const m = o.texte.match(/: 3 parties, €(\d+) instead of €(\d+)/);
  assert.ok(m, o.texte);
  assert.ok(+m[2] > +m[1]);
});

test('urgence : la barre dit que la prochaine release coûte plus, sans stock', async () => {
  const p = await page();
  await ajouter(p, 0);
  const t = await p.$eval('.fs-cb-up', e => !e.hidden && e.textContent);
  assert.equal(t, 'Today’s release price. The next release costs more.');
  const barre = await p.$eval('.fs-cb', e => e.textContent);
  assert.doesNotMatch(barre, /\b(left|remaining|restant)/i);
});

test('partage natif : le téléphone ouvre sa feuille de partage avec le lien de la soirée', async () => {
  const p = await page('/afronation', {}, ctx => ctx.addInitScript(() => { navigator.share = d => { window.__part = d; return Promise.resolve(); }; }));
  const a = (await p.$$('#programme .fs-ev'))[2];
  const id = await a.getAttribute('id');
  await (await a.$('.fs-sh')).click();
  const d = await p.evaluate(() => window.__part);
  assert.equal(d.url, `${srv.url}/afronation#${id}`);
  assert.ok(d.title);
});

test('code ambassadeur : gardé depuis le lien, remis dans les liens partagés et envoyé au paiement', async () => {
  let corps = null;
  const p = await page('/afronation?ref=amb10', {}, ctx => ctx.addInitScript(() => { navigator.share = d => { window.__part = d; return Promise.resolve(); }; }));
  await p.route('**/create-checkout-session', r => { corps = JSON.parse(r.request().postData()); r.fulfill({ status: 500, body: '{}' }); });
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('makena_ref')).code), 'AMB10');
  const a = (await p.$$('#programme .fs-ev'))[1];
  await (await a.$('.fs-sh')).click();
  assert.match(await p.evaluate(() => window.__part.url), /\/afronation\?ref=AMB10#soiree-/);
  /* une autre visite, sans ?ref : le code est toujours là */
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await ajouter(p, 0);
  await p.click('.fs-cb-go');
  await p.waitForFunction(() => document.querySelector('#makena-checkout-modal'));
  await p.waitForTimeout(400);
  assert.equal(corps && corps.referralCode, 'AMB10');
});

test('code ambassadeur : un code mal formé est ignoré', async () => {
  const p = await page('/afronation?ref=%3Cscript%3E');
  assert.equal(await p.evaluate(() => localStorage.getItem('makena_ref')), null);
});

test('Most popular : les 3 soirées les plus vendues, sans aucun chiffre', async () => {
  const html = await (await fetch(srv.url + '/afronation')).text();
  const ids = [...new Set([...html.matchAll(/class="fs-dr"[^>]*data-ticket-id="([^"]+)"/g)].map(m => m[1]))];
  assert.ok(ids.length >= 6, 'billets des soirées');
  const ventes = [3, 40, 0, 12, 25, 1];
  const events = ids.slice(0, 6).map((id, i) => ({ ticketId: id, soldOut: false, tiers: [{ id: 'tier_1', amount: 1500, active: true }], ...(ventes[i] ? { rang: [...ventes].sort((a, b) => b - a).indexOf(ventes[i]) + 1 } : {}) }));
  const p = await page('/afronation', {}, ctx => ctx.route('**/ticket-availability', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events }) })));
  await p.waitForSelector('.fs-pop');
  const pop = await p.$$eval('#programme .fs-ev', l => l.filter(a => a.querySelector('.fs-pop')).map(a => a.querySelector('.fs-dr').dataset.ticketId));
  assert.deepEqual(pop.sort(), [ids[1], ids[3], ids[4]].sort());
  assert.equal(await p.$eval('.fs-pop', e => e.textContent), 'Most popular');
  for (const t of await p.$$eval('.fs-pop', l => l.map(e => e.textContent))) assert.doesNotMatch(t, /\d/);
  assert.doesNotMatch(await p.$eval('#programme', e => e.textContent), /\bsold\b|\bleft\b/i);
  assert.deepEqual(p.errs, []);
});
