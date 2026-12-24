import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rendu, serveur, chromium, horsLigne, enVente, enAnnonce } from './aide.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { valider } from '../netlify/functions/lib/site/champs.mjs';
import { construire } from '../netlify/functions/sitemap.mjs';
import { lireIndex, chargerPage } from '../netlify/functions/lib/site/contenu.mjs';

const lds = h => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const INTERDIT = /(official|partner|sponsor|presents)[^.<]{0,40}afro ?nation|afro ?nation[^.<]{0,40}(official|partner|sponsor|presents)/i;

test('/links : un seul h1 avec le nom, phrase courte, billets puis soirées puis groupe puis réseaux ; ordre réglable', async () => {
  const h = await rendu('/links');
  assert.ok(h, 'page rendue');
  assert.equal((h.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(h, /<h1[^>]*>Makena Entertainment<\/h1>/);
  assert.match(h, /The most iconic parties of your life/);
  const suivi = (h, blocs) => { const o = blocs.map(x => h.indexOf(`class="lk-${x}`)); assert.ok(o.every((x, i) => x > 0 && (!i || x > o[i - 1])), 'ordre : ' + o); };
  suivi(h, ['pr', 'ev', 'gd', 'fin', 'soc']);
  const avant = await rendu('/links', avec(c => { c.affichage = { groupe_apres: false }; }));
  suivi(avant, ['pr', 'gd', 'ev', 'fin', 'soc']);
  /* les vagues de couleur suivent toujours la photo, une seule fois */
  for (const [x, bloc] of [[h, 'ev'], [avant, 'gd'], [await rendu('/links', avec(c => { c.affichage = { soirees: false }; })), 'gd']]) {
    assert.equal(x.split('class="q1"').length, 2, 'vagues une fois');
    assert.match(x, new RegExp(`class="lk-${bloc} lk-co"><span class="lk-fd" aria-hidden="true">(?:(?!</span>).)*class="q1"`));
  }
});

test('/links : le haut mène aux billets de Portimão, prix automatique', async () => {
  const h = await rendu('/links');
  const pr = h.match(/<a class="lk-pr[\s\S]*?<\/a>/)[0];
  assert.match(pr, /href="\/portimao#programme"/);
  assert.match(pr, /Buy now/);
  assert.match(pr, /from €15/);
  assert.match(pr, /Jun 5–13, 2027/);
  assert.match(pr, /src="\/images\/liens\/portimao\.webp"/);
});

test('/links : 3 soirées, les pass, les autres lieux ; passées absentes', async () => {
  const h = await rendu('/links', async () => null);
  assert.equal((h.match(/data-lk-ev="liens_soiree"/g) || []).length, 3);
  assert.match(h, /href="\/portimao#passes"/);
  assert.match(h, /data-s="paris"[\s\S]*?Get notified/);
  assert.match(h, /data-s="jamaica"[\s\S]*?Join the list/);
  assert.doesNotMatch(h, /punta-cana/);
});

test('/links : ni stock, ni compte à rebours, ni remise, ni carte à retourner', async () => {
  const h = (await rendu('/links')).replace(/<script[\s\S]*?<\/script>/g, '');
  assert.doesNotMatch(h, /10 ?%|\bleft\b|remaining|countdown|lk-dos|lk-bt/i);
});

test('/links : groupe et réseaux s’ouvrent dans un nouvel onglet', async () => {
  const h = await rendu('/links');
  assert.match(h, /<a class="lk-bo[^"]*"[^>]*href="https:\/\/chat\.whatsapp\.com\/BiAHKgTKzhQ3KXasjOwDRs"[^>]*target="_blank" rel="noopener"[^>]*data-lk-ev="liens_groupe"/);
  assert.match(h, /class="lk-soc"[\s\S]*instagram\.com\/makena_entertainment/);
  for (const ev of ['liens_billets', 'liens_groupe', 'liens_soiree', 'liens_pass', 'liens_plus', 'liens_reseau']) assert.match(h, new RegExp(`data-lk-ev="${ev}"`));
});

const avec = f => { const c = structuredClone(DEFAUTS.liens); f(c); return async k => (k === 'site:page:en:liens' ? JSON.stringify(c) : enVente(k)); };

test('Admin : photo du haut, groupes par ville, Snapchat reconnu par son adresse, textes', async () => {
  const lien = (nom, url) => ({ nom, url, icone: 'lien', visible: true, valide: true });
  const h = await rendu('/links', avec(c => {
    c.haut.photo = 'images/accueil/red.webp';
    c.groupes = [lien('Portimão', 'https://chat.whatsapp.com/aaa'), lien('Paris', 'https://chat.whatsapp.com/bbb')];
    c.reseaux.push(lien('Snapchat', 'https://www.snapchat.com/add/test'));
    c.textes.titre_billets = 'Grab *yours.*';
  }));
  assert.match(h, /<a class="lk-pr[\s\S]*?src="\/images\/accueil\/red\.webp"/);
  assert.match(h, /chat\.whatsapp\.com\/aaa[\s\S]*?Portimão[\s\S]*?chat\.whatsapp\.com\/bbb[\s\S]*?Paris/);
  assert.match(h, /aria-label="Snapchat"[^>]*data-ic="snapchat"/);
  assert.match(h, /Grab<br><em>yours\.<\/em>/);
});

test('pass en éventail, en première ligne : nom, nombre de soirées, prix d’appel ; en bas ou cachés depuis l’Admin', async () => {
  const bloc = h => h.match(/class="lk-ev [\s\S]*?<\/section>/)[0], ordre = x => [x.indexOf('liens_pass'), x.indexOf('liens_soiree')];
  const h = bloc(await rendu('/links', async () => null));
  assert.ok(ordre(h)[0] < ordre(h)[1], 'pass avant les soirées');
  assert.deepEqual([...h.matchAll(/<b>([^<]*)<\/b><small>([^<]*(?:13|3|5) parties)/g)].map(m => m.slice(1)), [['3X Access', '3 parties'], ['Elite', '5 parties'], ['VIP Infinite', 'All 13 parties']]);
  assert.match(h, /data-lk-des="pt27_pass_3 pt27_pass_5 pt27_pass_all"[^>]*>from €39</);
  const bas = bloc(await rendu('/links', avec(c => { c.affichage = { passes_haut: false }; })));
  assert.ok(ordre(bas)[0] > ordre(bas)[1]); assert.match(bas, /3X Access, Elite, VIP Infinite/);
  const deux = bloc(await rendu('/links', avec(c => { c.destinations = [{ ref: 'portimao', passes_masques: ['pt27_pass_3'] }]; })));
  assert.doesNotMatch(deux, /3X Access/); assert.match(deux, />from €59</);
});

test('soirées ★ en tête, dans l’ordre choisi, puis les prochaines', async () => {
  const h = await rendu('/links', avec(c => { c.destinations = [{ ref: 'portimao', avant: ['closing-night', 'all-white-night'] }]; }));
  const noms = [...h.matchAll(/data-lk-ev="liens_soiree" data-s="([^"]*)"/g)].map(m => m[1]);
  assert.equal(noms.length, 3); assert.match(noms[0], /Closing/); assert.match(noms[1], /All White Night/); assert.match(noms[2], /Welcome/);
});

test('cadrage des couvertures : 84 % au départ, réglable, borné', async () => {
  for (const [v, x] of [[undefined, 84], [40, 40], [250, 100]]) assert.match(await rendu('/links', avec(c => { c.affichage = { cadrage: v }; })), new RegExp(`--lk-x:${x}%`));
});

test('nombre de soirées réglé dans l’Admin : 5 puis 10 sur la page', async () => {
  for (const n of [5, 10]) {
    const h = await rendu('/links', avec(c => { c.affichage = { nombre: n }; }));
    assert.equal((h.match(/data-lk-ev="liens_soiree"/g) || []).length, n);
  }
});

test('chaque élément se masque seul ; tout le reste demeure', async () => {
  const MARQUES = { logo: 'class="lk-logo-l"', accroche: 'The most iconic parties of your life</p>', billets: 'class="lk-pr', photo: 'fetchpriority="high"', dates: 'class="lk-pr-d', prix: 'from €15', groupe: 'class="lk-gd', soirees: 'class="lk-ev', tout: 'class="lk-tout"', passes: 'data-lk-ev="liens_pass"', vignettes: 'class="lk-th', lieux: 'data-s="paris"', site: 'data-lk-ev="liens_site"', externes: 'data-lk-ev="liens_externe"', reseaux: 'class="lk-soc"', barre: 'class="lk-dock' };
  const DEPEND = { billets: ['photo', 'dates'], soirees: ['tout', 'passes'] };
  const page = async a => (await rendu('/links', avec(c => {
    c.affichage = a; c.externes.push({ nom: 'Shotgun', url: 'https://shotgun.live/x', icone: 'lien', visible: true, valide: true });
  }))).replace(/<script[\s\S]*?<\/script>/g, '');
  const vus = async a => { const h = await page(a); return Object.keys(MARQUES).filter(k => !h.includes(MARQUES[k])); };
  assert.deepEqual(await vus({}), []);
  for (const k of Object.keys(MARQUES)) assert.deepEqual(await vus({ [k]: false }), Object.keys(MARQUES).filter(x => x === k || DEPEND[k]?.includes(x)), k);
  const sansNom = await page({ nom: false });
  assert.match(sansNom, /<h1 class="mk-vh">Makena Entertainment<\/h1>/, 'nom gardé pour Google et les lecteurs d’écran');
  const rien = await page(Object.fromEntries([...Object.keys(MARQUES), 'nom'].map(k => [k, false])));
  assert.match(rien, /<h1/);
  assert.doesNotMatch(rien, /lk-haut|lk-pr|lk-dock/);
});

test('ancien contenu enregistré (diaporama, anciens textes) : la nouvelle page s’affiche quand même', async () => {
  const h = await rendu('/links', avec(c => {
    delete c.groupes; delete c.haut.accroche;
    c.haut = { nom: 'Makena Entertainment', bio: 'Old bio', photos: [{ image: 'images/accueil/white.webp' }], duree: 5, diaporama: true };
    c.textes = { titre_dest: 'Destinations', repli: 'x', plus: 'More {name}' };
    c.destinations = [{ ref: 'dc', visible: false }, { ref: 'jamaica', visible: false }];
  }));
  assert.match(h, /Get<br><em>tickets\.<\/em>/);
  assert.match(h, /Buy now/);
  assert.doesNotMatch(h, /data-s="(dc|jamaica)"/);
});

test('ventes fermées : « Get notified » sans prix dans le haut', async () => {
  const h = await rendu('/links', enAnnonce('portimao'));
  const pr = h.match(/<a class="lk-pr[\s\S]*?<\/a>/)[0];
  assert.match(pr, /Get notified/);
  assert.doesNotMatch(pr, /Buy now|€/);
});

test('rubans : ils commencent au-dessus du bord, cachés sous l’en-tête', async () => {
  const h = await rendu('/links');
  const pr = h.match(/<a class="lk-pr[\s\S]*?<\/a>/)[0];
  const y = [...pr.matchAll(/ d="M[\d.-]+ (-?[\d.]+)/g)].map(m => Number(m[1]));
  assert.equal(y.filter(v => v <= -20).length, 3, 'trois rubans : ' + y);
});

test('/links : SEO — titre, JSON-LD Organization + ItemList, aucun mot interdit près d’Afro Nation', async () => {
  const h = await rendu('/links');
  assert.match(h, /<title>[^<]*Afro Nation Week Portimão after parties[^<]*<\/title>/);
  assert.doesNotMatch(h, /name="robots" content="noindex"/);
  const l = lds(h);
  const org = l.find(o => o['@type'] === 'Organization');
  assert.ok(org && org.sameAs.some(u => /instagram\.com/.test(u)), 'Organization + sameAs');
  const liste = l.find(o => o['@type'] === 'ItemList');
  assert.ok(liste, 'ItemList');
  assert.ok(liste.itemListElement.some(x => x.url === 'https://makenaevents.com/portimao'));
  assert.doesNotMatch(h.replace(/<script[\s\S]*?<\/script>/g, ''), INTERDIT);
  assert.doesNotMatch(JSON.stringify(l), INTERDIT);
});

test('/links : dans le sitemap', async () => {
  assert.match(construire(await lireIndex(async () => null)), /<loc>https:\/\/makenaevents\.com\/links<\/loc>/);
});

test('schéma : tout facultatif sauf le nom ; lien javascript: refusé', () => {
  const m = MODELES.liens;
  assert.ok(m, 'modèle enregistré');
  for (const cle of ['haut', 'textes', 'destinations', 'annonces', 'groupes', 'externes', 'reseaux', 'seo_titre', 'indexer']) assert.ok(m.schema.some(c => c.cle === cle), cle);
  const ok = valider(m.schema, { haut: { nom: 'Makena' } });
  assert.deepEqual(ok.erreurs.filter(e => !/^seo_/.test(e.champ)), []);
  const r = valider(m.schema, { haut: { nom: 'Makena' }, externes: [{ nom: 'X', url: 'javascript:alert(1)', visible: true, valide: true }] });
  assert.ok(r.erreurs.some(e => /externes/.test(e.champ)));
});

test('base en panne : page rendue depuis le défaut du dépôt', async () => {
  const r = await chargerPage({ chemin: '/links', lireReglage: async () => { throw new Error('panne'); } });
  assert.ok(r && r.page.modele === 'liens');
  assert.ok(r.contenu._lignes.destinations.length >= 1);
});

/* ---------- navigateur : achat, thème, rubans, barre du bas, mesure ---------- */
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const ouvrir = async (o = {}, avant = null) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...o }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(() => { window.__ev = []; Object.defineProperty(window, 'mkMesure', { configurable: true, get: () => (n, x) => window.__ev.push([n, x]), set: () => {} }); });
  if (avant) await avant(p);
  await p.goto(srv.url + '/links', { waitUntil: 'load' });
  return p;
};

test('premier écran : acheter et le prix des pass visibles sans descendre', async () => {
  for (const [width, height] of [[390, 844], [360, 660]]) {
    const p = await ouvrir({ viewport: { width, height }, reducedMotion: 'reduce' });
    const [achat, pass, larg] = await p.evaluate(() => [document.querySelector('.lk-pr .lk-bo').getBoundingClientRect().bottom, document.querySelector('.lk-ps .lk-pi').getBoundingClientRect().bottom, (i => i.width / i.height)(document.querySelector('.lk-pr img').getBoundingClientRect())]);
    assert.ok(achat < height && pass < height, `${width} × ${height} : ${achat}, ${pass}`);
    assert.ok(Math.abs(larg - .75) < .01, 'photo 3/4 : ' + larg);
    assert.deepEqual(p.errs, []);
  }
});

test('fond clair et fond sombre : ceux du site', async () => {
  const fond = async colorScheme => { const p = await ouvrir({ colorScheme }); return p.$eval('.lk', x => getComputedStyle(x).backgroundColor); };
  assert.equal(await fond('light'), 'rgb(244, 237, 226)');
  assert.equal(await fond('dark'), 'rgb(0, 0, 0)');
});

test('barre du bas : cachée en haut, visible une fois les billets passés', async () => {
  const p = await ouvrir({ reducedMotion: 'reduce' });
  assert.equal(await p.$eval('.lk-dock', x => x.inert), true);
  await p.evaluate(() => scrollTo({ top: 700, behavior: 'instant' }));
  await p.waitForFunction(() => !document.querySelector('.lk-dock').inert);
  assert.match(await p.textContent('.lk-dock'), /Get tickets/);
});

test('mouvement réduit : aucune animation', async () => {
  const p = await ouvrir({ reducedMotion: 'reduce' });
  assert.equal(await p.evaluate(() => document.getAnimations().filter(a => a.effect?.target?.closest('.lk')).length), 0);
});

test('prix en direct : la release en cours remplace le prix, une soirée complète le dit', async () => {
  const p = await ouvrir({}, async p => p.route('**/ticket-availability', r => r.fulfill({ json: { events: [
    { ticketId: 'pt27_welcome_party', soldOut: true, tiers: [], activeTier: null },
    { ticketId: 'pt27_brunch_day_party_june_6', soldOut: false, tiers: [], activeTier: { amount: 2500, currency: 'eur' } }] } })));
  await p.waitForFunction(() => /Sold out/.test(document.querySelector('[data-lk-prix="pt27_welcome_party"]').textContent));
  assert.equal(await p.textContent('[data-lk-prix="pt27_brunch_day_party_june_6"]'), '€25');
});

test('ouvrir une page : les vagues couvrent l’écran sans retarder le départ', async () => {
  const p = await ouvrir();
  /* le départ est retenu après le script de la page : on voit ce qu'il a fait */
  await p.evaluate(() => addEventListener('click', e => { window.__retenu = e.defaultPrevented; e.preventDefault(); }));
  await p.click('.lk-pr');
  assert.equal(await p.evaluate(() => window.__retenu), false, 'le lien part tout de suite');
  await p.waitForSelector('.lk-ouvre.on');
});

test('pas de débordement à 375 et 1280 px', async () => {
  for (const width of [375, 1280]) {
    const p = await ouvrir({ viewport: { width, height: 900 } });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px`);
  }
});

test('mesure : billets, groupe, soirée, réseau', async () => {
  const p = await ouvrir();
  await p.evaluate(() => document.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); }, true));
  for (const x of ['.lk-pr', '.lk-gd .lk-bo', '[data-lk-ev="liens_soiree"]', '.lk-soc a']) await p.click(x + ' >> nth=0');
  const ev = await p.evaluate(() => window.__ev);
  assert.deepEqual(ev.map(x => x[0]), ['liens_billets', 'liens_groupe', 'liens_soiree', 'liens_reseau']);
  assert.deepEqual(ev[0][1], { s: 'portimao' });
});

test('/links : page isolée — ni en-tête, ni menu, ni pied, titres simples ; les autres pages les gardent', async () => {
  const h = await rendu('/links');
  assert.ok(!/id="mk-top"|id="mk-menu"|<footer/.test(h), 'aucun habillage du site');
  assert.ok(!/mk-tt-h/.test(h), 'titres de section sans le style « affiche »');
  assert.match(h, /<a class="lk-logo-l" href="\/" aria-label="[^"]*home[^"]*">/, 'le logo ramène au site');
  const autre = await rendu('/portimao');
  assert.match(autre, /id="mk-top"/); assert.match(autre, /<footer/);
});

test('/links : aucun bandeau cookies, rien vers Meta ; il apparaît en entrant sur le site', async () => {
  const meta = [];
  const p = await ouvrir({}, async p => p.route('https://connect.facebook.net/**', r => { meta.push(r.request().url()); return r.abort(); }));
  await p.waitForTimeout(600);
  assert.equal(await p.locator('#mk-cookies').count(), 0);
  assert.deepEqual([meta, p.errs], [[], []]);
  await p.goto(srv.url + '/portimao');
  await p.locator('#mk-cookies').waitFor({ state: 'visible' });
  assert.deepEqual(meta, []);
});

test('prix masqués : « View » partout, mais une soirée complète le dit encore', async () => {
  const c = structuredClone(DEFAUTS.liens); c.affichage = { prix: false };
  const autre = await serveur(async k => (k === 'site:page:en:liens' ? JSON.stringify(c) : enVente(k)));
  try {
    const x = await b.newContext({ viewport: { width: 390, height: 844 } }); await horsLigne(x);
    const p = await x.newPage();
    await p.route('**/ticket-availability', r => r.fulfill({ json: { events: [
      { ticketId: 'pt27_welcome_party', soldOut: true, tiers: [], activeTier: null },
      { ticketId: 'pt27_brunch_day_party_june_6', soldOut: false, tiers: [], activeTier: { amount: 2500, currency: 'eur' } }] } }));
    await p.goto(autre.url + '/links');
    await p.waitForFunction(() => /Sold out/.test(document.querySelector('[data-lk-prix="pt27_welcome_party"]').textContent));
    assert.equal(await p.textContent('[data-lk-prix="pt27_brunch_day_party_june_6"]'), 'View');
    assert.doesNotMatch(await p.textContent('.lk'), /€/);
  } finally { autre.close(); }
});

test('grande photo masquée : le bouton ne touche pas les dates', async () => {
  const c = structuredClone(DEFAUTS.liens); c.affichage = { photo: false };
  const autre = await serveur(async k => (k === 'site:page:en:liens' ? JSON.stringify(c) : enVente(k)));
  try {
    for (const [width, height] of [[390, 844], [360, 660]]) {
      const x = await b.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }); await horsLigne(x);
      const p = await x.newPage(); await p.goto(autre.url + '/links');
      const [bas, haut] = await p.evaluate(() => [document.querySelector('.lk-pr-d').getBoundingClientRect().bottom, document.querySelector('.lk-pr .lk-bo').getBoundingClientRect().top]);
      assert.ok(haut - bas >= 16, `${width} : ${haut - bas}`);
    }
  } finally { autre.close(); }
});

test('pass animés : balancement et reflet sans mise en page, au repos hors de l’écran, coupés par l’interrupteur ou le mouvement réduit', async () => {
  assert.match(await rendu('/links'), /class="lk-ev3 vif"/);
  assert.match(await rendu('/links', avec(c => { c.affichage = { passes_animes: false }; })), /class="lk-ev3"/);
  const etats = p => p.evaluate(() => document.getAnimations().filter(a => /^lk-(balance|leve|reflet)$/.test(a.animationName || '')).map(a => [a.playState, ...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)))].filter(x => !/offset|easing|composite|Offset/.test(x)).join()));
  const p = await ouvrir({});
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await p.waitForFunction(() => document.querySelector('.lk-ev').classList.contains('dort') || document.querySelector('.lk-ev').getBoundingClientRect().top < innerHeight + 140);
  await p.evaluate(() => document.querySelector('.lk-ps').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await p.waitForFunction(() => !document.querySelector('.lk-ev').classList.contains('dort'));
  const l = await etats(p);
  assert.equal(l.length, 9);
  assert.ok(l.every(x => /^running,(rotate|translate|scale|,)+$/.test(x)), l.join(' | '));
  /* puis le bouton de prix, pendant le tour du dernier pass */
  const l2 = await p.evaluate(() => document.getAnimations().filter(a => /^lk-(appel|anneau)$/.test(a.animationName || '')).map(a => [a.animationName, a.effect.getTiming().delay, a.effect.getTiming().duration].join()));
  assert.deepEqual(l2.sort(), ['lk-anneau,2100,4200', 'lk-appel,2100,4200']);
});

test('pass en verre : chacun sort un peu par le haut du bloc et y rentre, jamais par les côtés, logo d’une seule couleur sans fond, police des titres, réglage noir ou blanc', async () => {
  for (const width of [320, 360, 390, 430]) {
    const p = await ouvrir({ viewport: { width, height: 800 } });
    const r = await p.evaluate(() => {
      const ca = document.querySelector('.lk-ps').closest('.lk-ca').getBoundingClientRect(), bas = document.querySelector('.lk-ps-b'); let m = 1e9; const sorties = [1e9, 1e9, 1e9], repos = [-1e9, -1e9, -1e9];
      const a = document.getAnimations().filter(x => /^lk-(balance|leve|appel)$/.test(x.animationName || ''));
      for (let t = 0; t < 9000; t += 60) { a.forEach(x => { x.pause(); x.currentTime = t; });
        for (const [n, b] of [...document.querySelectorAll('.lk-bd')].entries()) { const k = b.getBoundingClientRect(); sorties[n] = Math.min(sorties[n], k.top - ca.top); repos[n] = Math.max(repos[n], k.top - ca.top); m = Math.min(m, k.left - ca.left, ca.right - k.right, bas.getBoundingClientRect().top - k.bottom); } }
      const i = getComputedStyle(document.querySelector('.lk-bd img')), n = document.querySelectorAll('.lk-bd b,.lk-bd small');
      return { m, sorties, repos, fond: i.backgroundColor, filtre: i.filter, police: getComputedStyle(document.querySelector('.lk-bd b')).fontFamily, coupes: [...n].filter(x => x.scrollWidth > x.clientWidth + 1).length, reflet: getComputedStyle(document.querySelector('.lk-rf')).clipPath, trait: getComputedStyle(document.querySelector('.lk-rf')).backgroundImage };
    });
    assert.ok(r.m >= 4, `${width} : ${r.m}`);
    assert.ok(r.sorties.every(x => x <= -8 && x >= -28), `${width}, sortie nette mais petite : ${r.sorties}`); assert.ok(r.repos.every(x => x >= 4), `${width}, rentré : ${r.repos}`);
    assert.equal(r.fond, 'rgba(0, 0, 0, 0)'); assert.equal(r.filtre, 'brightness(0)'); assert.match(r.police, /Unbounded/); assert.equal(r.coupes, 0); assert.match(r.reflet, /inset/); assert.equal(r.trait, 'none', 'aucun trait en travers du verre');
    await p.context().close();
  }
  assert.match(await rendu('/links', avec(c => { c.affichage = { logo_passes: 'blanc' }; })), /class="lk-ev3 vif blanc"/);
});

test('pass en petite pile : la carte du milieu recouvre un peu ses voisines, jamais leurs textes', async () => {
  for (const width of [320, 390, 430]) {
    const p = await ouvrir({ viewport: { width, height: 800 } });
    await p.evaluate(() => document.querySelector('.lk-ps').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await p.waitForFunction(() => !document.querySelector('.lk-ev').classList.contains('dort')); await p.waitForTimeout(1000);
    const [chevauche, caches] = await p.evaluate(() => {
      const an = document.getAnimations().filter(a => /^lk-(leve|balance)$/.test(a.animationName || '')), c = [...document.querySelectorAll('.lk-bd')], u = c[1].offsetWidth; let caches = 0;
      for (let t = 0; t < 9000; t += 90) {
        an.forEach(a => { a.pause(); a.currentTime = t; });
        for (const i of [0, 2]) for (const e of c[i].querySelectorAll('b,small')) { const g = document.createRange(); g.selectNodeContents(e); const q = g.getBoundingClientRect(), y = (q.top + q.bottom) / 2; if ([q.left + 3, q.right - 3].some(x => c[1].contains(document.elementFromPoint(x, y)))) caches++; }
      }
      const x = b => new DOMMatrix(getComputedStyle(b).transform).e; return [[u + x(c[0]), u - x(c[2])].map(v => v / u), caches];
    });
    assert.ok(chevauche.every(v => v > .1 && v < .25), `${width} : ${chevauche}`); assert.equal(caches, 0, `${width} : textes cachés`);
    await p.context().close();
  }
});

test('premier écran : le haut des pass se voit déjà ; la vague ne mord pas le bouton', async () => {
  for (const [width, height] of [[360, 640], [390, 664], [412, 780]]) {
    const p = await ouvrir({ viewport: { width, height }, reducedMotion: 'reduce' });
    const haut = await p.$eval('.lk-bd--fort', x => x.getBoundingClientRect().top);
    assert.ok(haut <= height - 25, `${width} × ${height} : ${haut}`);
    /* points du contour du bouton (pilule), comparés au vrai tracé des trois vagues */
    const mordus = await p.evaluate(() => {
      const r = document.querySelector('.lk-pr .lk-bo').getBoundingClientRect(), ray = r.height / 2, pts = [];
      for (let x = r.left + ray; x <= r.right - ray; x += 4) pts.push([x, r.bottom]);
      for (let a = 0; a <= 90; a += 10) pts.push([r.right - ray + ray * Math.sin(a * Math.PI / 180), r.bottom - ray + ray * Math.cos(a * Math.PI / 180)]);
      const traces = [...document.querySelectorAll('.lk-ev .lk-fd [class^=q] path, .lk-ev .lk-fd path[class^=q]')];
      return [traces.length, traces.flatMap(t => { const m = t.getScreenCTM().inverse(); return pts.filter(([x, y]) => t.isPointInFill(new DOMPoint(x, y).matrixTransform(m))); }).length];
    });
    assert.ok(mordus[0] >= 3, 'tracés trouvés : ' + mordus[0]);
    assert.equal(mordus[1], 0, 'bouton dégagé à ' + width);
  }
});

test('défilement : la pente est posée sur les fonds seuls, jamais sur la page entière', async () => {
  const p = await ouvrir({});
  await p.evaluate(() => new Promise(ok => { let i = 0; (function f() { scrollBy({ top: 30, behavior: 'instant' }); i++ < 8 ? requestAnimationFrame(f) : ok(); })(); }));
  assert.equal(await p.$eval('.lk', x => x.getAttribute('style')?.includes('--lk-a') ?? false), false);
  assert.match(await p.$eval('.lk-ev .lk-fd', x => x.style.transform), /skewY/);
  assert.equal(await p.$eval('.lk-ev .lk-fd', x => getComputedStyle(x).willChange), 'transform');
  assert.equal(await p.$eval('.lk-ev', x => getComputedStyle(x).animationName), 'none');
});
