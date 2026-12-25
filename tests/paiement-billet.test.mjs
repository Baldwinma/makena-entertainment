// Fenêtre de paiement « La liasse » : la fenêtre entière est le billet (affiches, formulaire Stripe, talon), pour tout achat,
// aux couleurs du thème du site. Le formulaire et son cadre ont toujours la même couleur ; rien n'empêche de payer.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, serveur, horsLigne, enVente, RACINE } from './aide.mjs';
import { ouvrirAdmin, baseMemoire } from './aide-admin.mjs';
import { ROUTES } from './donnees-admin.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
const require = createRequire(import.meta.url);
const fenetre = require('../netlify/functions/lib/fenetre-paiement.js');

/* ── Serveur : couleurs du formulaire ── */
const stripeFaux = refus => { const appels = []; return { appels, checkout: { sessions: { create: async (...a) => { const [p] = a; appels.push(a);
  if (refus && p.branding_settings) throw Object.assign(new Error(refus.message || 'Received unknown parameter: branding_settings'), { type: refus.type }); return { id: 'cs_1', client_secret: 's' }; } } } }; };
const P = { mode: 'payment', ui_mode: 'embedded' };

test('formulaire Stripe : couleurs du thème envoyées avec la version d’API qui les connaît', async () => {
  for (const [theme, forme] of [['dark', 'sombre'], ['light', 'clair']]) {
    const s = stripeFaux(), r = await fenetre.creerSession(s, P, { theme, reglage: fenetre.DEFAUTS });
    assert.equal(r.formulaire, forme);
    assert.equal(s.appels.length, 1);
    const [p, o] = s.appels[0];
    assert.equal(o.apiVersion, '2025-09-30.clover');
    assert.equal(p.branding_settings.background_color, fenetre.COULEURS[forme].fond);
    assert.equal(p.branding_settings.button_color, fenetre.COULEURS[forme].bouton);
    assert.equal(p.branding_settings.border_style, 'rounded');
    assert.equal(p.branding_settings.font_family, 'be_vietnam_pro');
  }
});

test('couleurs refusées par Stripe : le même paiement repart sans elles ; une vraie panne n’est pas rejouée', async () => {
  const err = console.error; console.error = () => {};
  try {
    const s = stripeFaux({ type: 'StripeInvalidRequestError' }), r = await fenetre.creerSession(s, P, { theme: 'dark', reglage: fenetre.DEFAUTS });
    assert.equal(r.formulaire, null); assert.equal(r.session.id, 'cs_1');
    assert.deepEqual(s.appels[1], [P], 'sans couleurs, version d’API habituelle');
    const k = stripeFaux({ type: 'StripeConnectionError' });
    await assert.rejects(fenetre.creerSession(k, P, { theme: 'dark', reglage: fenetre.DEFAUTS }));
    assert.equal(k.appels.length, 1);
  } finally { console.error = err; }
});

test('thème inconnu ou absent : session habituelle ; réglage « couleurs » éteint : formulaire toujours clair', async () => {
  for (const theme of [undefined, 'rose', { a: 1 }]) { const s = stripeFaux(), r = await fenetre.creerSession(s, P, { theme, reglage: fenetre.DEFAUTS }); assert.equal(r.formulaire, null); assert.deepEqual(s.appels, [[P]]); }
  const s = stripeFaux(), r = await fenetre.creerSession(s, P, { theme: 'dark', reglage: { ...fenetre.DEFAUTS, couleurs: false } });
  assert.equal(r.formulaire, 'clair');
});

test('réglage illisible : valeurs par défaut, jamais d’erreur', async () => {
  const err = console.error; console.error = () => {};
  try { assert.deepEqual(await fenetre.lire({ from: () => { throw new Error('panne'); } }), fenetre.DEFAUTS); } finally { console.error = err; }
  assert.deepEqual(fenetre.normaliser({ couleurs: false, liasse: 'non' }), { couleurs: false, affiches: true, liasse: true });
});

test('les deux paiements passent par ce chemin et rendent la couleur du formulaire', () => {
  for (const f of ['create-checkout-session', 'trip-booking-checkout']) {
    const src = readFileSync(RACINE + `netlify/functions/${f}.js`, 'utf8');
    assert.match(src, /fenetre\.creerSession\(stripe, \{/); assert.match(src, /formulaire,?/);
    assert.doesNotMatch(src, /checkout\.sessions\.create\(/);
  }
});

/* ── Site ── */
const MAINTENANT = new Date('2026-12-11T12:00:00Z');
let srv, b, O;
before(async () => { srv = await serveur(); b = await chromium.launch(); O = await chargerOffres(enVente, { maintenant: MAINTENANT }); });
after(async () => { await b.close(); srv.close(); });

test('offres : ville, pays et photo de chaque destination, réglage de la fenêtre', async () => {
  const l = O.lieux.find(x => x.groupe === '/portimao');
  assert.equal(l.ville, 'Portimão'); assert.equal(l.pays, 'Portugal'); assert.match(l.photo, /^\/images\//);
  assert.deepEqual(O.fenetre, fenetre.DEFAUTS);
  const eteint = await chargerOffres(async k => (k === fenetre.CLE ? '{"liasse":false}' : enVente(k)), { maintenant: MAINTENANT });
  assert.equal(eteint.fenetre.liasse, false);
});

const STRIPE = `window.Stripe=()=>({initEmbeddedCheckout:async()=>({mount(x){const e=typeof x==='string'?document.querySelector(x):x;e.innerHTML='<div data-faux-stripe style="height:640px"></div>'},destroy(){}})})`;
const s = i => O.soirees[i].id;
const ligne = (id, quantity = 1, plus = {}) => { const o = O.soirees.find(x => x.id === id) || O.passes.find(x => x.id === id); return { ticketId: id, quantity, name: o.nom, price: o.prix, currency: o.devise, ...plus }; };
async function payer(cart, { w = 375, theme = 'light', schema = 'light', formulaire = theme === 'dark' ? 'sombre' : 'clair', offres = O, statut = 200 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 }, colorScheme: schema, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const json = (r, o, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
  ctx.posts = [];
  await ctx.route('**/.netlify/functions/offres', r => (offres ? json(r, offres) : r.abort('failed')));
  await ctx.route('**/.netlify/functions/ticket-availability', r => json(r, { events: [] }));
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { ctx.posts.push(JSON.parse(r.request().postData())); return json(r, statut === 200 ? { clientSecret: 's', publishableKey: 'pk', formulaire } : { error: 'x' }, statut); });
  await ctx.route('https://js.stripe.com/**', r => r.fulfill({ contentType: 'text/javascript', body: STRIPE }));
  await ctx.addInitScript(([c, t]) => { localStorage.setItem('makena_cart', JSON.stringify(c)); if (t) localStorage.setItem('makena-theme', t); }, [cart, theme]);
  const p = await ctx.newPage(); p.ctx = ctx; p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('#makena-cart-checkout').click();
  await p.locator(statut === 200 ? '[data-faux-stripe]' : '.checkout-modal__error').waitFor();
  return p;
}
const vue = p => p.evaluate(() => { const m = document.querySelector('#makena-checkout-modal'), t = s => m.querySelector(s)?.textContent.trim() ?? null, f = (s, k, ps) => getComputedStyle(m.querySelector(s), ps)[k];
  return { affiches: [...m.querySelectorAll('.bp-rail img')].map(i => i.alt), sous: m.querySelectorAll('.bp-sous').length, titre: t('.bp-titre'), infos: t('.bp-infos'), n: t('.bp-n'), talon: t('.bp-bas'), or: m.querySelectorAll('.bp--or').length,
    haut: f('.bp-haut', 'backgroundColor'), corps: f('.bp-corps', 'backgroundColor', '::before'), police: f('.bp-infos', 'fontFamily'), grande: f('.bp-bas b', 'fontFamily'),
    large: document.documentElement.scrollWidth <= innerWidth, deborde: (d => d.scrollWidth <= d.clientWidth)(m.querySelector('.checkout-modal__dialog')) }; });
const rgb = h => `rgb(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;

test('tout achat : une soirée, plusieurs, pass au choix, VIP, panier mélangé', async () => {
  const [trois, elite, vip] = ['pt27_pass_3', 'pt27_pass_5', 'pt27_pass_all'];
  const cas = [
    [[ligne(s(0))], { aff: 1, sous: 1, n: /^1 ticket$/, talon: /Your ticket is held for 30 minutes/, infos: /QR code sent by email/ }],
    [[ligne(s(0), 2), ligne(s(1)), ligne(s(2)), ligne(s(3))], { aff: 4, sous: 3, n: /^5 tickets$/, talon: /Your 5 tickets are held/, infos: /Portimão, Portugal/ }],
    [[ligne(elite, 1, { events: [s(0), s(2), s(5), s(8), s(12)] })], { aff: 5, sous: 3, n: /^5 parties$/, titre: /Elite Pass/, talon: /Your spots are held/, infos: /QR codes sent by email/ }],
    [[ligne(vip)], { aff: 13, sous: 3, n: /^13 parties$/, titre: /VIP Infinite Pass/, or: 1, infos: /QR code sent by email/ }],
    [[ligne(trois, 1, { events: [s(1), s(4), s(6)] }), ligne(s(8)), ligne(s(12))], { aff: 5, sous: 3, n: /^5 parties$/, titre: /3X Access Pass/ }],
  ];
  for (const w of [360, 1280]) for (const [cart, a] of cas) {
    const p = await payer(cart, { w }), v = await vue(p);
    assert.equal(v.affiches.length, a.aff); assert.ok(v.affiches.every(Boolean), 'chaque affiche porte le nom de sa soirée');
    assert.equal(v.sous, a.sous); assert.match(v.n, a.n); assert.match(v.infos, a.infos || /./); assert.equal(v.or, a.or || 0);
    if (a.titre) assert.match(v.titre, a.titre);
    if (a.talon) assert.match(v.talon, a.talon);
    assert.ok(v.large && v.deborde, 'rien ne déborde à ' + w); assert.deepEqual(p.errs, []);
    assert.ok(await p.evaluate(() => { const r = document.querySelector('.checkout-modal__close').getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.top >= 0 && r.right <= innerWidth; }));
    await p.ctx.close();
  }
});

test('couleurs et polices du site : clair, sombre, et thème suivi depuis l’appareil', async () => {
  for (const [theme, schema, forme] of [['light', 'dark', 'clair'], ['dark', 'light', 'sombre'], ['', 'dark', 'sombre'], ['', 'light', 'clair']]) {
    const p = await payer([ligne(s(0))], { theme, schema, formulaire: forme }), v = await vue(p), fond = rgb(fenetre.COULEURS[forme].fond);
    assert.equal(v.haut, fond, 'haut du billet ' + theme + schema); assert.equal(v.corps, fond, 'autour du formulaire');
    assert.match(v.police, /DM Sans/); assert.match(v.grande, /Unbounded/);
    assert.equal(p.ctx.posts[0].theme, forme === 'sombre' ? 'dark' : 'light');
    await p.ctx.close();
  }
});

test('couleurs non acceptées par Stripe : le tour du formulaire redevient blanc comme lui ; formulaire clair forcé en thème sombre', async () => {
  let p = await payer([ligne(s(0))], { theme: 'dark', formulaire: null });
  assert.equal((await vue(p)).corps, 'rgb(255, 255, 255)'); await p.ctx.close();
  p = await payer([ligne(s(0))], { theme: 'dark', formulaire: 'clair' });
  const v = await vue(p); assert.equal(v.corps, rgb(fenetre.COULEURS.clair.fond)); assert.equal(v.haut, rgb(fenetre.COULEURS.sombre.fond));
});

test('offres injoignables : billet sans affiche, le paiement s’ouvre quand même', async () => {
  const p = await payer([ligne(s(0))], { offres: null }), v = await vue(p);
  assert.equal(v.affiches.length, 0); assert.match(v.titre, new RegExp(O.soirees[0].nom)); assert.match(v.n, /1 ticket/); assert.deepEqual(p.errs, []);
});

test('échec du paiement : le talon ne promet pas de places gardées', async () => {
  const p = await payer([ligne(s(0))], { statut: 500 });
  assert.equal(await p.locator('.bp-garde').isVisible(), false);
});

test('réglages Admin : sans affiches ni billets derrière', async () => {
  const p = await payer([ligne(s(0)), ligne(s(1))], { offres: { ...O, fenetre: { couleurs: true, affiches: false, liasse: false } } }), v = await vue(p);
  assert.equal(v.affiches.length, 0); assert.equal(v.sous, 0);
});

test('fermer : la croix, Échap et un toucher à côté du billet', async () => {
  for (const geste of [p => p.locator('.checkout-modal__close').click(), p => p.keyboard.press('Escape'), async p => { await p.waitForTimeout(650); await p.mouse.click(3, 300); }]) {
    const p = await payer([ligne(s(0))], { w: 1280 });
    await geste(p);
    await p.waitForFunction(() => !document.querySelector('.checkout-modal--open'), null, { timeout: 1500 });
    await p.ctx.close();
  }
});

test('réservation d’un séjour : au paiement la fenêtre devient le billet, aux couleurs du thème, sans dépasser', async () => {
  for (const [w, theme, forme] of [[375, 'light', 'clair'], [1280, 'dark', 'sombre']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 812 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
    let envoi; await ctx.addInitScript(t => localStorage.setItem('makena-theme', t), theme);
    await ctx.route('https://js.stripe.com/**', r => r.fulfill({ contentType: 'text/javascript', body: STRIPE }));
    await ctx.route('**/.netlify/functions/trip-booking-checkout', r => { envoi = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ clientSecret: 's', publishableKey: 'pk', formulaire: forme, liasse: true }) }); });
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(srv.url + '/afriskii-snow-escape?room=private', { waitUntil: 'load' });
    await p.click('[data-sj-reserver]'); await p.click('[data-sj-etape="1"] [data-sj-aller="2"]');
    for (const [k, v] of [['firstName', 'Ada'], ['email', 'ada@example.com'], ['phone', '123456789']]) await p.fill(`[data-champ="${k}"] >> nth=0`, v);
    await p.selectOption('[data-champ="country"] >> nth=0', { index: 1 });
    await p.click('[data-sj-etape="2"] [data-sj-aller="3"]'); await p.check('#sj-conditions'); await p.click('[data-sj-payer]');
    await p.locator('[data-faux-stripe]').waitFor();
    const v = await p.evaluate(() => { const d = document.querySelector('[data-sj-dialogue]'), x = d.querySelector('.sj-x').getBoundingClientRect(); return { x: [x.top, x.right, x.width, d.scrollWidth, d.clientWidth], fond: getComputedStyle(d.querySelector('.bp-corps'), '::before').backgroundColor, haut: getComputedStyle(d.querySelector('.bp-haut')).backgroundColor, bas: d.querySelector('.bp-bas').textContent, infos: d.querySelector('.bp-infos').textContent, ok: d.scrollWidth <= d.clientWidth && document.documentElement.scrollWidth <= innerWidth, croix: x.top >= 0 && x.right <= innerWidth && x.width >= 44, sous: d.querySelectorAll('.bp-sous').length }; });
    assert.equal(envoi.theme, theme); assert.equal(v.fond, rgb(fenetre.COULEURS[forme].fond)); assert.equal(v.haut, v.fond);
    assert.match(v.bas, /1 guest/); assert.match(v.bas, /Booking confirmation sent by email/); assert.match(v.infos, /Private/i); assert.ok(v.ok, 'rien ne déborde'); assert.ok(v.croix, 'croix visible ' + JSON.stringify(v.x)); assert.equal(v.sous, 1); assert.deepEqual(errs, []);
    if (process.env.MK_VUES) await p.screenshot({ path: `${process.env.MK_VUES}/voyage-${w}-${theme}.png` });
    await p.click('[data-sj-fermer]'); await p.waitForFunction(() => !document.querySelector('[data-sj-dialogue]').open);
    await p.click('[data-sj-reserver]'); assert.equal(await p.locator('.sj-dlg--billet').count(), 0, 'rouverte : fenêtre habituelle');
    await ctx.close();
  }
});

/* pixel au milieu d'une encoche du petit billet (2 px du bord) et juste au-dessus de lui : la même couleur, sinon un rond se voit */
async function encoches(p, sel) {
  const el = p.locator(sel); await el.waitFor(); await p.addStyleTag({ content: '.mkc-b{display:none}' }); await p.waitForTimeout(900);
  const r = await el.evaluate(e => { e.scrollIntoView({ block: 'center' }); const x = e.getBoundingClientRect(); return { x: x.x, y: x.y, width: x.width, height: x.height }; });
  const png = (await p.screenshot({ clip: { x: r.x, y: r.y - 6, width: r.width, height: r.height + 6 } })).toString('base64');
  const q = await b.newPage();
  const v = await q.evaluate(async ([d, w, h]) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const lire = (x, y) => [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3).join(); return { fond: lire(w / 2, 1), gauche: lire(2, 6 + h / 2), droite: lire(w - 3, 6 + h / 2), bord: lire(0, 6 + h / 2), corps: lire(w / 2 - 20, 12) }; }, [png, r.width, r.height]);
  await q.close(); return v;
}
test('petit billet d’attente : ses encoches laissent voir le fond, en clair comme en sombre (panier et séjour)', async () => {
  for (const theme of ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await horsLigne(ctx);
    const json = (r, o) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
    await ctx.route('**/.netlify/functions/offres', r => json(r, O)); await ctx.route('**/.netlify/functions/ticket-availability', r => json(r, { events: [] }));
    await ctx.route('**/.netlify/functions/create-checkout-session', () => {}); await ctx.route('https://js.stripe.com/**', () => {});
    await ctx.route('**/.netlify/functions/trip-booking-checkout', r => json(r, { clientSecret: 's', publishableKey: 'pk', formulaire: theme === 'dark' ? 'sombre' : 'clair', liasse: true }));
    await ctx.addInitScript(([c, t]) => { localStorage.setItem('makena_cart', JSON.stringify(c)); localStorage.setItem('makena-theme', t); }, [[ligne(s(0))], theme]);
    const p = await ctx.newPage(); await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
    await p.evaluate(() => window.MK.chargerPanier().then(c => c.open())); await p.locator('#makena-cart-checkout').click();
    const q = await ctx.newPage(); await q.goto(srv.url + '/afriskii-snow-escape?room=private', { waitUntil: 'load' });
    await q.click('[data-sj-reserver]'); await q.click('[data-sj-etape="1"] [data-sj-aller="2"]');
    for (const [k, v] of [['firstName', 'Ada'], ['email', 'ada@example.com'], ['phone', '123456789']]) await q.fill(`[data-champ="${k}"] >> nth=0`, v);
    await q.selectOption('[data-champ="country"] >> nth=0', { index: 1 });
    await q.click('[data-sj-etape="2"] [data-sj-aller="3"]'); await q.check('#sj-conditions'); await q.click('[data-sj-payer]');
    for (const [nom, page, sel] of [['panier', p, '.checkout-modal .mkc-seul'], ['séjour', q, '[data-sj-dialogue] .mkc-seul']]) {
      await page.bringToFront(); const v = await encoches(page, sel);
      if (process.env.MK_VUES) { const r = await page.locator(sel).boundingBox(); await page.screenshot({ path: `${process.env.MK_VUES}/attente-${nom}-${theme}.png`, clip: { x: r.x - 60, y: r.y - 30, width: r.width + 120, height: 130 } }); }
      assert.equal(v.gauche, v.fond, `${nom} ${theme}, gauche`); assert.equal(v.droite, v.fond, `${nom} ${theme}, droite`); assert.notEqual(v.corps, v.fond, 'le billet se voit');
    }
    assert.equal(await q.locator('[data-sj-stripe]').evaluate(e => getComputedStyle(e).textAlign), 'center', 'texte sous le billet, au milieu');
    /* un bouton qui se change en billet : mêmes encoches, sans trait de couleur au bord */
    const t = await ctx.newPage(); await t.goto(srv.url + '/sign-up', { waitUntil: 'load' });
    await t.locator('.vo-envoi').evaluate(e => { e.scrollIntoView({ block: 'center' }); window.mkCharge(e, 'Sending…'); });
    await t.waitForTimeout(300); const v = await encoches(t, '.vo-envoi.mkc');
    for (const k of ['gauche', 'droite', 'bord']) assert.equal(v[k], v.fond, `bouton ${theme}, ${k}`);
    await ctx.close();
  }
});

test('Admin › Réglages › Règles : trois interrupteurs, enregistrés dans leur propre document', async () => {
  const base = baseMemoire(), p = await ouvrirAdmin(b, srv, { largeur: 390, base, routes: ROUTES });
  await p.goto(srv.url + '/admin#/reglages/paiement'); await p.waitForSelector('[data-rg="paiement"]');
  for (const k of ['couleurs', 'affiches', 'liasse']) assert.equal(await p.getAttribute(`[data-rg="paiement"] [data-chemin="${k}"]`, 'aria-checked'), 'true');
  await p.click('[data-rg="paiement"] [data-chemin="couleurs"]');
  await p.click('[data-rg-barre] [data-ad-action="reglage"]');
  await p.waitForFunction(() => /tout est enregistré/i.test(document.querySelector('[data-rg-etat]')?.textContent || ''));
  assert.deepEqual(JSON.parse(base.m.get(fenetre.CLE).value), { couleurs: false, affiches: true, liasse: true });
});
