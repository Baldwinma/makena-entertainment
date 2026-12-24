// Toucher un texte ou une photo dans l'aperçu ouvre son champ : éditeur de page, et Réglages › Textes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';
import page from '../netlify/functions/page.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const cadre = async p => { await p.waitForFunction(() => document.querySelector('[data-ad-direct] iframe')?.srcdoc); const f = p.frames().find(x => x !== p.mainFrame()); await f.waitForSelector('[data-mk-pret]', { state: 'attached' }); return f; };
const html = corps => `<!doctype html><html><head><title>x</title></head><body>${corps}</body></html>`;

test('éditeur : le texte touché ouvre sa section et son champ ; un lien touché ne quitte pas l’aperçu', async () => {
  for (const largeur of [1280, 390]) {
    const p = await ouvrirAdmin(b, srv, { largeur, sections: 'une' });
    await p.route('**/portimao?apercu=1', r => { if (r.request().method() !== 'POST') return r.fulfill({ contentType: 'text/html', body: html('') }); const c = r.request().postDataJSON().contenu; r.fulfill({ contentType: 'text/html', body: html(`<h1>${c.titre.replace(/\*/g, '')}</h1><a href="/links" id="l"><b>${c.faq[1].q}</b></a><img id="i" width="200" height="90" src="/.netlify/images?url=${encodeURIComponent('/' + String(c.photo_haut).replace(/^\//, ''))}&w=800"><p id="n">Nothing here comes from this page</p>`) }); });
    await p.goto(srv.url + '/admin#/page/portimao');
    let f = await cadre(p);
    await f.click('#l');
    await p.waitForFunction(() => /^faq\[1\]\.q$/.test(document.activeElement?.dataset?.chemin || ''));
    assert.ok(await p.isVisible('[data-chemin="faq[1].q"]'));
    assert.match(await f.evaluate(() => location.href), /srcdoc/);
    f = await cadre(p); await f.click('#i');
    await p.waitForFunction(() => document.activeElement?.dataset?.chemin === 'photo_haut');
    await f.click('h1');
    await p.waitForFunction(() => document.activeElement?.dataset?.chemin === 'titre');
    await f.click('#n');
    await p.waitForFunction(() => /ne se change pas ici/i.test(document.querySelector('[data-ad-etat]').textContent));
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('Réglages › Textes : le mot touché ouvre son champ, même avec une ville à la place de {city} ; plusieurs champs : tous montrés', async () => {
  for (const largeur of [1280, 390]) {
    const p = await ouvrirAdmin(b, srv, { largeur });
    const envois = [];
    await p.route('**/*?apercu=1', r => { /* l’écran Pages, ouvert juste avant, demande aussi des aperçus (GET) */ if (r.request().method() === 'POST') envois.push({ url: r.request().url(), corps: r.request().postDataJSON() }); r.fulfill({ contentType: 'text/html', body: html('<button id="a">Get notified</button><p id="v">Complete your Portimão week</p>') }); });
    await p.goto(srv.url + '/admin#/reglages/textes');
    const f = await cadre(p);
    assert.ok(envois[0].corps.textes, 'les textes en cours partent avec l’aperçu');
    assert.equal(envois[0].corps.contenu, undefined);
    await f.click('#v');
    await p.waitForFunction(() => document.activeElement?.placeholder === 'Complete your {city} week' || /Complete your \{/.test(document.activeElement?.placeholder || ''));
    await f.click('#a');
    await p.waitForFunction(() => document.activeElement?.dataset?.chemin && /get notified/i.test(document.activeElement.value || document.activeElement.placeholder));
    const vus = await p.$$eval('[data-rg="textes"] .mka-champ [data-chemin]', l => l.filter(x => x.offsetParent).map(x => x.value || x.placeholder));
    assert.ok(vus.length && vus.every(x => /^\*?get notified/i.test(x)), vus.join(' | '));
    /* la saisie se voit tout de suite dans l'aperçu */
    const ch = await p.evaluate(() => document.activeElement.dataset.chemin);
    await p.keyboard.type('Tell me');
    await p.waitForFunction(() => true); await p.waitForTimeout(1100);
    const [g, k] = ch.split('.');
    assert.match(envois.at(-1).corps.textes[g][k], /Tell me/);
    /* une autre page */
    await p.selectOption('[data-rg-page]', { index: 1 }); await p.waitForTimeout(300);
    assert.notEqual(new URL(envois.at(-1).url).pathname, new URL(envois[0].url).pathname);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('serveur : l’aperçu accepte des textes pas encore enregistrés, échappés, sans rien écrire ; refusé sans session', async () => {
  const base = baseMemoire(), lire = async k => (await base.lire(k))?.value ?? null;
  const appel = (corps, jeton = createAdminToken('lea')) => page(new Request('https://makenaevents.com/portimao?apercu=1', { method: 'POST', headers: { ...(jeton ? { authorization: 'Bearer ' + jeton } : {}), 'content-type': 'application/json' }, body: JSON.stringify(corps) }), {}, lire);
  const r = await appel({ textes: { commun: { menu: 'Zzmenu<b>' } } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control'), /no-store/);
  assert.ok(!(await r.text()).includes('Zzmenu<b>'));
  assert.equal(base.m.size, 0);
  assert.equal((await appel({ textes: {} }, null)).status, 401);
  for (const x of [{}, { textes: [] }, { textes: 'x' }]) assert.equal((await appel(x)).status, 400, JSON.stringify(x));
});

const apercus = (p, corps) => p.route('**/*?apercu=1', r => r.fulfill({ contentType: 'text/html', body: html(r.request().method() === 'POST' ? corps : '') }));

test('Réglages › Textes : un mot qui vient de la page ouvre son champ dans cette page ; rien d’enregistré : on demande d’abord', async () => {
  for (const largeur of [1280, 390]) {
    const p = await ouvrirAdmin(b, srv, { largeur, sections: 'une', avant: () => { try { localStorage.setItem('mk-textes-page', '/portimao'); } catch { /* cadre isolé */ } } });
    const q = await p.evaluate(async () => { const j = localStorage.getItem('makena_admin_token'); const r = await fetch('/.netlify/functions/admin-site?action=page&id=portimao', { headers: { Authorization: 'Bearer ' + j } }); return (await r.json()).contenu.faq[1].q; });
    await apercus(p, `<p id="q">${q}</p>`);
    await p.goto(srv.url + '/admin#/reglages/textes');
    await (await cadre(p)).click('#q');
    await p.waitForFunction(() => location.hash === '#/page/portimao' && document.activeElement?.dataset?.chemin === 'faq[1].q');
    assert.ok(await p.isVisible('[data-chemin="faq[1].q"]'));
    /* un texte changé, pas enregistré : on ne quitte pas l'écran sans le dire */
    await p.goto(srv.url + '/admin#/reglages/textes');
    const f = await cadre(p);
    await p.fill('[data-rg-chercher]', 'Get notified');
    await p.locator('[data-rg="textes"] .mka-champ:not(.mka-rg-hors) [data-chemin]').first().fill('Tell me');
    await f.waitForTimeout(900);
    await (await cadre(p)).click('#q');
    await p.waitForSelector('[data-ad-etat] button');
    assert.equal(await p.evaluate(() => location.hash), '#/reglages/textes');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('éditeur : un mot de l’interface touché mène à son champ dans Réglages › Textes', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390, sections: 'une' });
  await apercus(p, '<button id="a">Coming with friends?</button>');
  await p.goto(srv.url + '/admin#/page/portimao');
  await (await cadre(p)).click('#a');
  await p.waitForSelector('[data-ad-etat] button');
  assert.match(await p.textContent('[data-ad-etat]'), /Réglages › Textes/);
  await p.click('[data-ad-etat] button');
  await p.waitForFunction(() => location.hash === '#/reglages/textes' && /coming with friends/i.test(document.activeElement?.placeholder || ''));
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Réglages › Textes : même texte à plusieurs endroits, changé partout en un geste ; jamais d’office', async () => {
  for (const largeur of [1280, 390]) {
    const p = await ouvrirAdmin(b, srv, { largeur }), v = c => p.inputValue(`[data-chemin="${c}"]`);
    await apercus(p, '<p>x</p>');
    await p.goto(srv.url + '/admin#/reglages/textes');
    await p.fill('[data-rg-chercher]', '{n} tickets');
    await p.fill('[data-chemin="panier.n_billets"]', '{n} entries');
    assert.equal(await v('evenement.billets_n'), '{n} tickets');
    await p.waitForSelector('[data-rg-jumeaux]');
    assert.ok((await p.locator('[data-rg-partout]').boundingBox()).height >= 44);
    await p.click('[data-rg-partout]');
    assert.equal(await v('evenement.billets_n'), '{n} entries');
    assert.equal(await p.locator('[data-rg-jumeaux]').count(), 0);
    await p.click('[data-rg-barre] [data-ad-action="reglage"]');
    await p.waitForFunction(() => document.querySelector('[data-rg-barre]')?.dataset.rgBarre !== 'sale');
    const envoi = p.requetes.filter(r => r.methode === 'POST' && r.corps.nom === 'textes').at(-1).corps.contenu;
    assert.equal(envoi.evenement.billets_n, '{n} entries'); assert.equal(envoi.panier.n_billets, '{n} entries');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
