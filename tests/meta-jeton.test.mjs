// Jeton de l'API Conversions de Meta saisi dans l'Admin (Réglages › Meta) : écrit seulement, jamais renvoyé au navigateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';
const require = createRequire(import.meta.url);
const capi = require('../netlify/functions/lib/meta-capi.js');

const JETON = 'EAAB' + 'x'.repeat(40) + '_Z-9';
const CLE = 'site:secret:meta-capi';
const appel = (base, { methode = 'GET', query = '?action=meta-jeton', corps, jeton = createAdminToken('lea') } = {}) => traiter(
  new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, {
    method: methode, headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined,
  }), { base, purger: async () => true });

test('jeton Meta : absent au départ', async () => {
  const r = await appel(baseMemoire());
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { enregistre: false });
});

test('jeton Meta : enregistré, puis seulement « enregistré le … par … », jamais sa valeur', async () => {
  const b = baseMemoire();
  const r = await appel(b, { methode: 'POST', corps: { action: 'meta-jeton', jeton: '  ' + JETON + '\n' } });
  assert.equal(r.status, 200);
  const txt = await r.text();
  assert.ok(!txt.includes(JETON));
  assert.equal(JSON.parse(b.m.get(CLE).value).jeton, JETON);
  const g = await appel(b);
  const t = await g.text();
  assert.ok(!t.includes('xxxx'), 'la valeur ne revient jamais');
  const c = JSON.parse(t);
  assert.equal(c.enregistre, true);
  assert.equal(c.par, 'lea');
  assert.ok(c.le);
  /* aucune autre lecture de l'admin ne le renvoie */
  assert.equal((await appel(b, { query: '?action=reglage&nom=meta-capi' })).status, 400);
});

test('jeton Meta : remplacé sans demander l’ancien, puis supprimé', async () => {
  const b = baseMemoire();
  await appel(b, { methode: 'POST', corps: { action: 'meta-jeton', jeton: JETON } });
  const autre = 'EAAC' + 'y'.repeat(60);
  assert.equal((await appel(b, { methode: 'POST', corps: { action: 'meta-jeton', jeton: autre } })).status, 200);
  assert.equal(JSON.parse(b.m.get(CLE).value).jeton, autre);
  assert.equal((await appel(b, { methode: 'POST', corps: { action: 'meta-jeton', jeton: '' } })).status, 200);
  assert.equal(b.m.has(CLE), false);
  assert.deepEqual(await (await appel(b)).json(), { enregistre: false });
});

test('jeton Meta : valeur douteuse refusée, rien n’est écrit', async () => {
  const b = baseMemoire();
  for (const jeton of ['court', 'EAAB avec espaces dedans 123456789', 'x'.repeat(600), 42, null]) {
    const r = await appel(b, { methode: 'POST', corps: { action: 'meta-jeton', jeton } });
    assert.equal(r.status, 400, String(jeton));
  }
  assert.equal(b.m.has(CLE), false);
});

test('jeton Meta : éditeur refusé (lecture et écriture)', async () => {
  const ed = createAdminToken('ed', { role: 'editeur' });
  assert.equal((await appel(baseMemoire(), { jeton: ed })).status, 403);
  assert.equal((await appel(baseMemoire(), { methode: 'POST', corps: { action: 'meta-jeton', jeton: JETON }, jeton: ed })).status, 403);
});

test('achat : le jeton de l’Admin est utilisé, sans variable Netlify', async () => {
  const appels = [];
  const f = async (url, o) => { appels.push(JSON.parse(o.body)); return { ok: true, status: 200, text: async () => '{}' }; };
  const session = { id: 'cs_1', amount_total: 1000, currency: 'eur', customer_details: { email: 'a@b.co' }, metadata: { mk_meta: '1' } };
  const r = await capi.envoyerAchat(session, { env: {}, f, lireCommun: async () => ({}), lireJeton: async () => JETON, quantite: 1 });
  assert.equal(r.envoye, true);
  assert.equal(appels[0].access_token, JETON);
  /* ni Admin ni Netlify : rien n'est envoyé */
  const r2 = await capi.envoyerAchat(session, { env: {}, f, lireCommun: async () => ({}), lireJeton: async () => null });
  assert.equal(r2.envoye, false);
  /* base en panne : la variable Netlify prend le relais */
  const r3 = await capi.envoyerAchat(session, { env: { META_CAPI_TOKEN: 'jeton-netlify' }, f, lireCommun: async () => ({}), lireJeton: async () => { throw new Error('base'); } });
  assert.equal(r3.envoye, true);
  assert.equal(appels.at(-1).access_token, 'jeton-netlify');
});

test('écran Réglages › Meta : coller le jeton, il n’est plus jamais affiché ; supprimer', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    for (const largeur of [1280, 375]) {
      const base = baseMemoire();
      const p = await ouvrirAdmin(nav, srv, { base, largeur });
      await p.goto(srv.url + '/admin#/reglages/meta');
      await p.waitForSelector('[data-rg="meta"] [data-meta-etat]');
      assert.equal(await p.getAttribute('[data-rg-onglet="meta"]', 'aria-selected'), 'true');
      assert.match(await p.textContent('[data-meta-etat]'), /aucun jeton/i);
      assert.equal(await p.getAttribute('[data-meta-jeton]', 'type'), 'password');
      assert.equal(await p.getAttribute('[data-meta-jeton]', 'autocomplete'), 'off');
      /* valeur douteuse : message sous le champ, rien n'est envoyé */
      await p.fill('[data-meta-jeton]', 'court');
      await p.click('[data-meta-enregistrer]');
      await p.waitForSelector('[data-meta-err]:not(:empty)');
      assert.equal(base.m.has(CLE), false);
      await p.fill('[data-meta-jeton]', JETON);
      await p.click('[data-meta-enregistrer]');
      await p.waitForFunction(() => /enregistré/i.test(document.querySelector('[data-meta-etat]')?.textContent || '') && !/aucun/i.test(document.querySelector('[data-meta-etat]').textContent));
      assert.equal(JSON.parse(base.m.get(CLE).value).jeton, JETON);
      assert.equal(await p.inputValue('[data-meta-jeton]'), '');
      assert.ok(!(await p.content()).includes(JETON), 'jamais dans la page');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      const h = await p.locator('[data-meta-enregistrer], [data-meta-supprimer]').evaluateAll(l => l.map(b => b.getBoundingClientRect().height));
      assert.ok(h.every(x => x >= 44), String(h));
      await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/meta-jeton-${largeur}.png` });
      /* supprimer : confirmation demandée */
      p.once('dialog', d => d.accept());
      await p.click('[data-meta-supprimer]');
      await p.waitForFunction(() => /aucun jeton/i.test(document.querySelector('[data-meta-etat]')?.textContent || ''));
      assert.equal(base.m.has(CLE), false);
      assert.deepEqual(p.errs, []);
      await p.context().close();
    }
  } finally { await nav.close(); srv.close(); }
});
