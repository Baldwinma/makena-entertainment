// Landing par soirée (maquette LE1) : une soirée dont l'interrupteur « Page ouverte (landing) » est allumé dans l'admin
// est servie (plus de renvoi 302) avec un billet en haut, les releases et la quantité (Checkout direct), Who is Makena
// (sans photos), The vibe en deux colonnes qui défilent, Know before you go, Make it a week, Coming with friends et une
// bande en bas (− / + et Checkout) qui apparaît quand les releases quittent l'écran. Sections activables.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, enVente, rendu } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';

const PAGE = '/events/portimao-2027-welcome-party';
const BRUT = JSON.parse(readFileSync(new URL('../donnees/pages/portimao-2027-welcome-party.json', import.meta.url), 'utf8'));
/** lecteur : la Welcome Party en vente, landing allumée (options en plus), le reste comme dans le dépôt (en vente) */
const lecteur = (extra = {}) => async k => (k === 'site:page:en:portimao-2027-welcome-party'
  ? JSON.stringify({ ...BRUT, statut: 'en_vente', ouverture: '', landing: true, ...extra }) : enVente(k));

let srv, b;
before(async () => { delete process.env.MK_SOIREES_OUVERTES; srv = await serveur(lecteur()); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const DISPO = { events: [{ ticketId: 'pt27_welcome_party', soldOut: false, tiers: [
  { id: 'tier_1', name: 'Community Release', amount: 1500, currency: 'eur', reste: 40, soldOut: false, active: true },
  { id: 'tier_2', name: 'Early Bird', amount: 2000, currency: 'eur', reste: 100, soldOut: false, active: false },
  { id: 'tier_3', name: 'First Release', amount: 2500, currency: 'eur', reste: 100, soldOut: false, active: false }] }] };

async function ouvrir(w = 375, { schema = 'light', reduit = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: schema, reducedMotion: reduit ? 'reduce' : 'no-preference' });
  await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISPO) }));
  const p = await ctx.newPage(); await p.goto(srv.url + PAGE);
  return { ctx, p };
}

test('landing allumée : la page est servie (pas de renvoi) ; éteinte : renvoi vers la destination', async () => {
  const { default: page } = await import('../netlify/functions/page.mjs');
  const on = await page(new Request('https://makenaevents.com' + PAGE), {}, lecteur());
  assert.equal(on.status, 200);
  const off = await page(new Request('https://makenaevents.com' + PAGE), {}, lecteur({ landing: false }));
  assert.equal(off.status, 302);
});

test('HTML : billet en haut, releases avec quantité, sections et barre ; textes sans stock', async () => {
  const h = await rendu(PAGE, lecteur());
  assert.match(h, /class="[^"]*ld-hero[^"]*" id="top"/);
  assert.match(h, /<h1[^>]*>Welcome Party<\/h1>/);
  assert.match(h, /href="#tickets"[^>]*>[^<]*Get tickets/);
  for (const id of ['tickets', 'qui', 'vibe', 'infos', 'semaine', 'amis']) assert.match(h, new RegExp(`id="${id}"`), `section ${id}`);
  assert.ok(h.indexOf('id="vibe"') < h.indexOf('id="tickets"'), 'The vibe avant Prices go up');
  assert.match(h, /20,000\+/); assert.match(h, /class="mk-sb/);
  assert.match(h, /Apple Pay · Google Pay/);
  assert.doesNotMatch(h, /Door price/i);
  assert.match(h, /\/groupe\?nouveau=pt27_welcome_party&amp;n=2/);
  assert.doesNotMatch(h, /\b\d+ (left|remaining)\b/i);
  assert.doesNotMatch(h, /class="ev-bil"/, 'plus de billet « What to expect » sur la landing');
});

test('titres « affiche » comme la page destination (autocollant, dernier mot en couleur), description longue en paragraphes, Know before you go sans paragraphe', async () => {
  const h = await rendu(PAGE, lecteur());
  assert.match(h, /<div class="mk-tt[^"]*"[^>]*><div class="mk-tt-l"><span class="mk-tt-ic"[^]*?<h2 class="ld-h2 mk-tt-h">Prices go <em>up<\/em><\/h2>/);
  assert.match(h, /<h2 class="ld-h2 mk-tt-h">The <em>vibe<\/em><\/h2>/);
  assert.doesNotMatch(h.slice(h.indexOf('class="ld"'), h.indexOf('class="mk-sb')), /<h2 class="ld-h2" data-brut>/, 'plus de titre simple');
  const desc = h.slice(h.indexOf('id="soiree"'), h.indexOf('id="vibe"'));
  assert.match(desc, /<h2 class="ld-h2 mk-tt-h">The first <em>night\.<\/em><\/h2>/);
  assert.equal((desc.match(/<p>/g) || []).length, 6, 'un paragraphe <p> par paragraphe du texte (6)');
  assert.match(desc, /sold out editions in the Dominican Republic, Paris and Portimão/);
  const infos = h.slice(h.indexOf('id="infos"'), h.indexOf('id="semaine"'));
  assert.doesNotMatch(infos, /ld-sub/, 'Know before you go : lignes seules');
  assert.match(h, /class="ld-trust"><span>[^]*?Secure payment<\/span><span>Apple Pay · Google Pay<\/span><span>[^]*?Tickets by email<\/span>/);
});

test('The Programme garde la description courte, la landing la longue', async () => {
  const h = await rendu('/portimao', lecteur());
  assert.match(h, /Festival week starts here\. The Makena welcome night opens Portimão 2027\./);
  assert.doesNotMatch(h, /sold out editions in the Dominican Republic/);
});

test('sections éteintes dans l’admin : absentes', async () => {
  const h = await rendu(PAGE, lecteur({ ld_qui: false, ld_vibe: false, ld_semaine: false, ld_amis: false }));
  for (const id of ['qui', 'vibe', 'semaine', 'amis']) assert.doesNotMatch(h, new RegExp(`id="${id}"`), `section ${id} absente`);
  assert.match(h, /id="tickets"/); assert.match(h, /id="infos"/);
});

test('Know before you go et proposition de pass : interrupteurs dans l’admin (allumés par défaut)', async () => {
  const { schema: champs } = await import('../netlify/functions/lib/site/modeles/evenement.mjs');
  for (const cle of ['ld_infos', 'ld_offre']) {
    const c = champs.find(x => x.cle === cle);
    assert.ok(c, cle + ' dans l’admin'); assert.equal(c.type, 'booleen'); assert.equal(c.defaut, true);
  }
  const on = await rendu(PAGE, lecteur());
  assert.match(on, /id="infos"/); assert.match(on, /class="ld-of"/);
  const off = await rendu(PAGE, lecteur({ ld_infos: false, ld_offre: false }));
  assert.doesNotMatch(off, /id="infos"/, 'Know before you go absent');
  assert.doesNotMatch(off, /class="ld-of"/, 'pas de proposition de pass');
  assert.match(off, /id="tickets"/); assert.match(off, /class="mk-sb ld-sb"/, 'la barre reste');
});

test('Make it a week : les autres soirées de la destination, sans celle-ci', async () => {
  const h = await rendu(PAGE, lecteur());
  const sem = h.slice(h.indexOf('id="semaine"'), h.indexOf('id="amis"'));
  assert.doesNotMatch(sem, /data-ticket-id="pt27_welcome_party"/);
  assert.match(sem, /data-ticket-id="pt27_closing_night"/);
  assert.match(sem, /href="\/portimao#programme"/);
});

for (const w of [375, 1280]) for (const schema of ['light', 'dark']) test(`${w} px ${schema} : mise en page LE1, sans débordement, textes ≥ 12 px, cibles 44 px`, async () => {
  const { ctx, p } = await ouvrir(w, { schema });
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  const r = await p.evaluate(() => {
    const ph = document.querySelector('#top .ld-ph img').getBoundingClientRect();
    const lis = [...document.querySelectorAll('#tickets .ev-rl li')].filter(x => !x.hidden);
    const txt = [...document.querySelectorAll('main *')].filter(x => x.offsetParent && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
    const cibles = [...document.querySelectorAll('#tickets button, #semaine button, #amis a, #amis button, #top a.ld-cta, .mk-sb button')].filter(x => x.offsetParent);
    return {
      ratio: ph.width / ph.height,
      faits: [...document.querySelectorAll('#top .ld-f > div')].map(x => x.textContent.trim()),
      vertical: lis.length >= 2 && lis[1].getBoundingClientRect().top > lis[0].getBoundingClientRect().bottom - 1,
      cols: document.querySelectorAll('#vibe .ld-col').length,
      stats: [...document.querySelectorAll('#qui .ld-st b')].map(x => x.textContent),
      photosQui: document.querySelectorAll('#qui img').length,
      mini: Math.min(...txt.map(x => parseFloat(getComputedStyle(x).fontSize))),
      petite: cibles.filter(x => x.getBoundingClientRect().height < 44).map(x => x.className + ' ' + x.textContent.trim()),
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      confiance: (t => [t.getBoundingClientRect().height, t.scrollWidth - t.clientWidth])(document.querySelector('#top .ld-trust span')),
      infosADroite: document.querySelector('#infos').getBoundingClientRect().left > document.querySelector('#tickets').getBoundingClientRect().right,
      actionSombre: getComputedStyle(document.querySelector('#tickets li.now')).backgroundColor,
      bandeAction: getComputedStyle(document.querySelector('.mk-sb .ld-go')).backgroundColor,
    };
  });
  assert.ok(Math.abs(r.ratio - 3) < 0.05, `image 3:1 comme dans le programme (${r.ratio.toFixed(2)})`);
  assert.equal(r.faits.length, 3, `3 faits (âge masqué) : ${r.faits}`);
  assert.ok(r.vertical, 'releases empilées verticalement');
  assert.equal(r.cols, 2, 'The vibe : deux colonnes');
  assert.deepEqual(r.stats, ['20+', '5+', '3+', '2027']);
  assert.equal(r.photosQui, 0, 'Who is Makena sans photos');
  assert.ok(r.mini >= 12, `texte ≥ 12 px (${r.mini})`);
  assert.deepEqual(r.petite, [], 'cibles de 44 px');
  assert.equal(r.ov, 0);
  assert.ok(r.confiance[0] < 24 && r.confiance[1] <= 0, `ligne de confiance sur une ligne, entière (${r.confiance})`);
  assert.equal(r.infosADroite, w >= 1000, 'PC : Know before you go à droite des releases');
  assert.equal(r.bandeAction, r.actionSombre, 'bande du bas : même couleur d\'action que la release ouverte');
  if (schema === 'dark') assert.equal(r.actionSombre, 'rgb(47, 198, 192)', 'thème sombre : couleur d\'action du thème (cyan)');
  await ctx.close();
});

/** demande de paiement envoyée au serveur (lignes ticketId × quantité) */
async function paiement(ctx) {
  let res; const vu = new Promise(r => { res = r; });
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { res(JSON.parse(r.request().postData() || '{}')); r.fulfill({ status: 500, body: '{}' }); });
  return vu;
}
const lignes = body => (body.items || [{ ticketId: body.ticketId, quantity: body.quantity }]).map(l => [l.ticketId, l.quantity]);

test('quantité dans la release en cours : + deux fois, « Checkout · €30 » paie ces 2 billets seulement (panier existant non ajouté)', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  await p.evaluate(() => localStorage.setItem('makena_cart', JSON.stringify([{ ticketId: 'pt27_closing_night', name: 'Closing Night', price: 1500, currency: 'eur', quantity: 1 }])));
  const demande = paiement(ctx);
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  assert.equal(await p.$eval('#tickets .ev-co', x => x.disabled), true, 'quantité à 0 : Checkout grisé');
  await p.click('#tickets .ev-pl'); await p.click('#tickets .ev-pl');
  assert.equal(await p.$eval('#tickets output', x => x.textContent), '2');
  assert.match(await p.$eval('#tickets .ev-co', x => x.textContent), /Checkout · €30/);
  await p.click('#tickets .ev-co');
  assert.deepEqual(lignes(await demande), [['pt27_welcome_party', 2]]);
  const panier = await p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart')));
  assert.deepEqual(panier.map(l => l.ticketId), ['pt27_closing_night'], 'panier laissé tel quel');
  await ctx.close();
});

test('Get tickets du haut mène aux releases', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  assert.equal(await p.$eval('#top .ld-cta', a => a.getAttribute('href')), '#tickets');
  await ctx.close();
});

test('bande du bas : cachée sur les releases, visible quand elles quittent l’écran, quantité partagée', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  await p.$eval('#tickets', x => x.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(200);
  assert.equal(await p.$eval('.mk-sb', x => x.classList.contains('on')), false, 'releases à l’écran : pas de bande');
  await p.$eval('#infos', x => x.scrollIntoView({ block: 'start' }));
  await p.waitForFunction(() => document.querySelector('.mk-sb').classList.contains('on'));
  await p.click('.mk-sb .ev-pl'); await p.click('.mk-sb .ld-sbl li:first-child .ld-qp');
  assert.equal(await p.$eval('.mk-sb output', x => x.textContent), '2');
  assert.equal(await p.$eval('#tickets output', x => x.textContent), '2', 'même quantité dans la release');
  assert.match(await p.$eval('.mk-sb .ld-go', x => x.textContent), /Checkout/);
  await ctx.close();
});

test('Make it a week : « Add » choisit l’autre soirée, payée avec la soirée dans le même Checkout', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  const demande = paiement(ctx);
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  await p.click('#semaine [data-ticket-id="pt27_closing_night"] button');
  assert.equal(await p.$eval('#semaine [data-ticket-id="pt27_closing_night"] button', x => x.getAttribute('aria-pressed')), 'true');
  await p.click('#tickets .ev-pl');
  await p.click('#tickets .ev-co');
  assert.deepEqual(lignes(await demande), [['pt27_welcome_party', 1], ['pt27_closing_night', 1]]);
  await ctx.close();
});

test('Make it a week : un second clic retire la soirée choisie', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  const demande = paiement(ctx);
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  const bt = '#semaine [data-ticket-id="pt27_closing_night"] button';
  await p.click(bt); await p.click(bt);
  assert.equal(await p.$eval(bt, x => x.getAttribute('aria-pressed')), 'false');
  await p.click('#tickets .ev-pl'); await p.click('#tickets .ev-co');
  assert.deepEqual(lignes(await demande), [['pt27_welcome_party', 1]]);
  await ctx.close();
});

test('mouvement réduit : The vibe ne défile pas', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  const anim = await p.$eval('#vibe .ld-col > div', x => getComputedStyle(x).animationName);
  assert.equal(anim, 'none');
  await ctx.close();
});

test('The vibe : vidéos muettes de la galerie de la destination (médiathèque comprise)', async () => {
  const DEST = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
  const galerie = [{ photo: 'images/accueil/boat.webp', alt: 'Bateau', video: 'images/videos/clip.mp4' }, { photo: 'images/accueil/wet.webp', alt: 'Piscine' }];
  const lire = async k => (k === 'site:page:en:portimao' ? JSON.stringify({ ...DEST, statut: 'en_vente', galerie, galerie_etiquette: '' }) : lecteur()(k));
  const h = await rendu(PAGE, lire);
  const vibe = h.slice(h.indexOf('id="vibe"'), h.indexOf('id="tickets"'));
  assert.match(vibe, /<video class="mk-vd" data-muet src="\/images\/videos\/clip\.mp4" poster="\/images\/accueil\/boat\.webp"/);
  assert.equal((vibe.match(/<video [^>]*aria-label="Bateau"/g) || []).length, 1, 'une seule vidéo lisible, les copies de la boucle sont muettes pour les lecteurs');
});

test('page soirée en annonce, destination en vente : la landing vend (quantité et Checkout), pas « Not on sale yet »', async () => {
  const h = await rendu(PAGE, lecteur({ statut: 'annonce' }));
  const rel = h.slice(h.indexOf('id="tickets"'), h.indexOf('</section>', h.indexOf('id="tickets"')));
  assert.match(rel, /class="ld-buy"/);
  assert.match(rel, /data-ticket-id="pt27_welcome_party"/);
  assert.doesNotMatch(rel, /Not on sale yet/);
});

test('page soirée en annonce, ventes de la destination pas encore ouvertes : prix seuls', async () => {
  const lire = async k => {
    if (k === 'site:page:en:portimao') { const v = JSON.parse(await enVente(k)); return JSON.stringify({ ...v, ouverture: '2999-01-01' }); }
    return lecteur({ statut: 'annonce' })(k);
  };
  const h = await rendu(PAGE, lire);
  const rel = h.slice(h.indexOf('id="tickets"'), h.indexOf('</section>', h.indexOf('id="tickets"')));
  assert.doesNotMatch(rel, /class="ld-buy"/);
  assert.match(rel, /Not on sale yet/);
});

test('The vibe : un seul endroit (galerie de la destination), mêmes photos sur toutes les landings, nombre libre', async () => {
  const dest = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
  const soiree = id => JSON.parse(readFileSync(new URL(`../donnees/pages/${id}.json`, import.meta.url), 'utf8'));
  const photos = n => Array.from({ length: n }, (_, i) => ({ photo: `/images/accueil/vibe-test-${i}.webp`, alt: `Vibe ${i}` }));
  const lire = galerie => async k => {
    if (k === 'site:page:en:portimao') return JSON.stringify({ ...dest, galerie });
    for (const id of ['portimao-2027-welcome-party', 'portimao-2027-all-white-night'])
      if (k === `site:page:en:${id}`) return JSON.stringify({ ...soiree(id), statut: 'en_vente', ouverture: '', landing: true,
        galerie: [{ photo: '/images/accueil/propre-a-la-soiree.webp', alt: 'ignorée' }] });
    return enVente(k);
  };
  const srcs = h => [...h.slice(h.indexOf('id="vibe"'), h.indexOf('</section>', h.indexOf('id="vibe"'))).matchAll(/vibe-test-(\d+)/g)].map(m => +m[1]);
  for (const n of [2, 9]) {
    const a = await rendu('/events/portimao-2027-welcome-party', lire(photos(n)));
    const w = await rendu('/events/portimao-2027-all-white-night', lire(photos(n)));
    assert.deepEqual([...new Set(srcs(a))].sort((x, y) => x - y), [...Array(n).keys()], `${n} photos de la destination sur la Welcome Party`);
    assert.deepEqual([...new Set(srcs(w))].sort((x, y) => x - y), [...Array(n).keys()], `${n} photos de la destination sur All White Night`);
    assert.doesNotMatch(a + w, /propre-a-la-soiree/, 'la galerie propre à une soirée n’est pas utilisée');
  }
});

test('The vibe : médias réservés aux landings (réglés sur la destination), les mêmes sur toutes ses landings, absents de la destination', async () => {
  const dest = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
  const soiree = id => JSON.parse(readFileSync(new URL(`../donnees/pages/${id}.json`, import.meta.url), 'utf8'));
  const galerie = [0, 1, 2].map(i => ({ photo: `/images/accueil/vibe-dest-${i}.webp`, alt: `Dest ${i}` }));
  const vibe_landing = [{ photo: '/images/accueil/vibe-plus-0.webp', alt: 'Plus 0' }, { photo: '/images/accueil/vibe-plus-1.webp', alt: 'Plus 1', video: '' },
    { photo: '/images/accueil/vibe-dest-0.webp', alt: 'doublon de la galerie' }];
  const lire = async k => {
    if (k === 'site:page:en:portimao') return JSON.stringify({ ...dest, galerie, vibe_landing });
    for (const id of ['portimao-2027-welcome-party', 'portimao-2027-all-white-night'])
      if (k === `site:page:en:${id}`) return JSON.stringify({ ...soiree(id), statut: 'en_vente', ouverture: '', landing: true });
    return enVente(k);
  };
  const vus = h => [...new Set([...h.slice(h.indexOf('id="vibe"'), h.indexOf('</section>', h.indexOf('id="vibe"')))
    .matchAll(/vibe-(dest|plus)-(\d)\.webp" /g)].map(m => `${m[1]}${m[2]}`))].sort();
  const tout = ['dest0', 'dest1', 'dest2', 'plus0', 'plus1'];
  const a = await rendu('/events/portimao-2027-welcome-party', lire);
  assert.deepEqual(vus(a), tout, 'Welcome Party : médias des landings + galerie, sans doublon');
  assert.deepEqual(vus(await rendu('/events/portimao-2027-all-white-night', lire)), tout, 'All White Night : la même galerie');
  assert.ok(a.indexOf('vibe-plus-0') < a.indexOf('vibe-dest-1'), 'médias des landings en premier');
  assert.doesNotMatch(await rendu('/portimao', lire), /vibe-plus-/, 'pas sur la page destination');
  const { MODELES } = await import('../netlify/functions/lib/site/modeles/index.mjs');
  assert.ok(MODELES.festival.schema.some(c => c.cle === 'vibe_landing' && c.type === 'liste'), 'modifiable dans Admin (page destination)');
  assert.ok(!MODELES.evenement.schema.some(c => c.cle === 'vibe_plus'), 'rien à régler soirée par soirée');
});

test('Know before you go maquette C : liste en 2 colonnes, dernier élément seul sur toute la largeur, sans débord', async () => {
  for (const w of [375, 1280]) {
    const { ctx, p } = await ouvrir(w);
    const r = await p.evaluate(() => {
      const lis = [...document.querySelectorAll('#infos .ld-kl li')];
      const ul = document.querySelector('#infos .ld-kl').getBoundingClientRect();
      const bx = lis.map(l => l.getBoundingClientRect());
      return { n: lis.length, cols: getComputedStyle(document.querySelector('#infos .ld-kl')).gridTemplateColumns.split(' ').length,
        memeLigne: Math.abs(bx[0].top - bx[1].top) < 1 && bx[1].left > bx[0].right - 1,
        dernierLarge: Math.abs(bx.at(-1).width - ul.width) < 2,
        droiteBord: getComputedStyle(lis[1]).borderLeftWidth,
        ov: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    assert.equal(r.cols, 2, `${w} : deux colonnes`);
    assert.ok(r.memeLigne, `${w} : Entry et Doors côte à côte`);
    if (r.n % 2) assert.ok(r.dernierLarge, `${w} : dernier élément sur toute la largeur`);
    assert.equal(r.droiteBord, '1px', `${w} : trait entre les colonnes`);
    assert.equal(r.ov, 0);
    await ctx.close();
  }
});

test('bande du bas : détail des lignes comme sur la destination (soirée + soirées de la semaine, − + ✕, billets · soirées)', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  const lignesBande = () => p.$$eval('.mk-sb .ld-sbl li', ls => ls.map(l => [l.querySelector('.ld-sbn2').textContent.trim(), l.querySelector('.ld-sbq').textContent.trim()]));
  assert.equal(await p.$eval('.mk-sb .ld-sbl', x => x.hidden), true, 'rien de choisi : pas de liste');
  await p.$eval('#semaine', x => x.scrollIntoView({ block: 'start' }));
  await p.waitForFunction(() => document.querySelector('.mk-sb').classList.contains('on'));
  await p.click('#semaine [data-ticket-id="pt27_closing_night"] button');
  const un = await lignesBande();
  assert.equal(un.length, 1, 'la soirée ajoutée apparaît dans la bande');
  assert.equal(un[0][1], '× 1');
  assert.match(await p.$eval('.mk-sb .ld-sbl li', x => x.textContent), /[A-Z][a-z]{2} [A-Z][a-z]{2} \d+/, 'date de la soirée');
  assert.match(await p.$eval('.mk-sb .ld-sbn', x => x.textContent), /1 ticket · 1 party/);
  await p.click('#tickets .ev-pl');
  assert.equal((await lignesBande()).length, 2, 'cette soirée + la soirée de la semaine');
  await p.$eval('#semaine', x => x.scrollIntoView({ block: 'start' }));
  await p.waitForFunction(() => document.querySelector('.mk-sb').classList.contains('on'));
  await p.click('.mk-sb .ld-sbl li:first-child .ld-qp');
  assert.equal(await p.$eval('#tickets output', x => x.textContent), '2', '+ de la ligne = même quantité que la release');
  assert.match(await p.$eval('.mk-sb .ld-sbn', x => x.textContent), /3 tickets · 2 parties/);
  assert.equal(await p.$eval('.mk-sb .ev-stp', x => getComputedStyle(x).display), 'none', 'lignes affichées : le − + de la bande laisse la place');
  await p.click('.mk-sb .ld-sbl li:last-child .ld-qx');
  assert.equal(await p.$eval('#semaine [data-ticket-id="pt27_closing_night"] button', x => x.getAttribute('aria-pressed')), 'false', '✕ retire la soirée de la semaine');
  assert.equal((await lignesBande()).length, 1);
  const r = await p.evaluate(() => ({ ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    petit: [...document.querySelectorAll('.mk-sb button')].filter(b => b.getClientRects().length && b.getBoundingClientRect().height < 44).length }));
  assert.equal(r.ov, 0); assert.equal(r.petit, 0, 'boutons de 44 px');
  await ctx.close();
});

test('bande du bas : proposition de pass comme la destination (3 s après), « Switch » ouvre la destination avec le pass et ces soirées', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  const OFF = await chargerOffres(lecteur());
  await p.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFF) }));
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  await p.click('#tickets .ev-pl');
  await p.$eval('#semaine', x => x.scrollIntoView({ block: 'start' }));
  await p.click('#semaine [data-ticket-id="pt27_closing_night"] button');
  assert.equal(await p.$eval('.mk-sb .ld-of', x => x.hidden), true, 'pas tout de suite');
  await p.waitForFunction(() => !document.querySelector('.mk-sb .ld-of').hidden, null, { timeout: 6000 });
  assert.match(await p.$eval('.mk-sb .ld-of p', x => x.textContent), /One more party for €\d+\. .*Pass: 3 parties/);
  const l = await p.$eval('.mk-sb .ld-of p', x => { const b = x.querySelector('b'), sp = x.querySelector('span'), lh = n => parseFloat(getComputedStyle(n).lineHeight); return { b: b.getClientRects().length && Math.round(b.getBoundingClientRect().height / lh(b)), plein: b.scrollWidth <= b.clientWidth, s: Math.round(sp.getBoundingClientRect().height / lh(sp)) }; });
  assert.deepEqual(l, { b: 1, plein: true, s: 2 }, 'titre sur 1 ligne entière, détail sur 2 lignes au plus (375)');
  await p.$eval('#semaine', x => x.scrollIntoView({ block: 'start' }));
  await Promise.all([p.waitForURL(/\/portimao#passes$/), p.click('.mk-sb .ld-ofb')]);
  const rep = await p.evaluate(() => sessionStorage.getItem('mk_switch'));
  if (rep) assert.deepEqual(JSON.parse(rep).events, ['pt27_welcome_party', 'pt27_closing_night']);
  await p.waitForFunction(() => !sessionStorage.getItem('mk_switch'), null, { timeout: 5000 });
  await ctx.close();
});

test('bande du bas : une seule soirée pour une personne, pas de proposition de pass', async () => {
  const { ctx, p } = await ouvrir(375, { reduit: true });
  const OFF = await chargerOffres(lecteur());
  await p.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFF) }));
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  await p.click('#tickets .ev-pl');
  await p.waitForTimeout(3500);
  assert.equal(await p.$eval('.mk-sb .ld-of', x => x.hidden), true);
  await ctx.close();
});

for (const schema of ['light', 'dark']) test(`${schema} : sous-titres et mentions de frais lisibles (contraste ≥ 4,5:1)`, async () => {
  const { ctx, p } = await ouvrir(375, { schema, reduit: true });
  await p.waitForSelector('#tickets .ev-rl li.now .ev-stp');
  const r = await p.evaluate(() => {
    const rgb = c => { let m = c.match(/[\d.]+/g).map(Number); if (c.startsWith('color(srgb')) m = m.map(v => v * 255); return m; };
    const lum = m => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
    const fond = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c) && (rgb(c)[3] ?? 1) > .9) return rgb(c); e = e.parentElement; } return [255, 255, 255]; };
    /* couleur réellement peinte : la couleur du texte mêlée au fond selon l'opacité cumulée */
    const peinte = e => { let o = 1, x = e; while (x) { o *= +getComputedStyle(x).opacity; x = x.parentElement; } const c = rgb(getComputedStyle(e).color), a = (c[3] ?? 1) * o, f = fond(e); return c.slice(0, 3).map((v, i) => v * a + f[i] * (1 - a)); };
    return [...document.querySelectorAll('main .ld-sub, main .ld-fee, main .ld-note, main .ld-from small')].filter(e => e.offsetParent).map(e => { const a = lum(peinte(e)), b = lum(fond(e)); return [e.className + ':' + e.textContent.trim().slice(0, 16), +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2)]; });
  });
  await ctx.close();
  assert.ok(r.length >= 3, 'sous-titres et frais trouvés : ' + r.length);
  assert.deepEqual(r.filter(([, c]) => c < 4.5), []);
});
