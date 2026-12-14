// Programme d'une destination :
// - partage discret (maquette S3) : icône lien à droite du nom, copie un lien qui ouvre le programme sur le jour et la soirée ;
// - bandeau pass au-dessus du total (U1, « Switch » testé dans conversion.test.mjs) : 2 soirées → plus petit pass au-delà, 3 → le suivant, 4 et plus → le plus grand (or) ;
// - billets d'une soirée (B1) : description facultative et autres billets avec leurs propres releases.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, toutVoir } from './aide.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const page = async (chemin = '/afronation', o = {}) => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' }); await toutVoir(p); return p;
};

test('partage : une icône discrète de 44 px à droite du nom de chaque soirée, nom toujours sur une ligne', async () => {
  const p = await page();
  const r = await p.$$eval('#programme .fs-ev', l => l.map(a => {
    const bt = a.querySelector('.fs-nt > h4 + .fs-sh'), h = a.querySelector('.fs-nt h4'), q = bt && bt.getBoundingClientRect();
    return { id: a.id, ok: !!bt, w: q && q.width, hh: q && q.height, label: bt && bt.getAttribute('aria-label'), nom: h.textContent, lignes: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)), texte: bt && bt.textContent.trim() };
  }));
  assert.ok(r.length >= 10);
  for (const x of r) {
    assert.ok(x.ok, `bouton partage dans ${x.id}`);
    assert.match(x.id, /^soiree-[\w-]+$/);
    assert.ok(x.w >= 44 && x.hh >= 44, '44 px');
    assert.equal(x.label, `Copy the link to ${x.nom}`);
    assert.equal(x.texte, '', 'icône seule, discrète');
    assert.equal(x.lignes, 1, `${x.nom} sur une ligne`);
  }
  assert.deepEqual(p.errs, []);
});

test('partage : le clic copie le lien de la soirée et l’annonce', async () => {
  const p = await page('/afronation', { permissions: ['clipboard-read', 'clipboard-write'] });
  const a = (await p.$$('#programme .fs-ev'))[3];
  const id = await a.getAttribute('id');
  await (await a.$('.fs-sh')).click();
  await p.waitForSelector('.fs-toast.on');
  assert.equal(await p.textContent('.fs-toast'), 'Link copied');
  assert.equal(await p.getAttribute('.fs-toast', 'role'), 'status');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), `${srv.url}/afronation#${id}`);
});

test('partage : le lien ouvre le programme sur le jour de la soirée et la montre', async () => {
  const p0 = await page();
  const cible = await p0.$$eval('#programme .fs-jour', js => { const j = js[2]; return { j: j.dataset.j, id: j.querySelector('.fs-ev').id }; });
  const p = await page('/afronation#' + cible.id);
  await p.waitForTimeout(900);
  const r = await p.evaluate(c => {
    const a = document.getElementById(c.id), q = a.getBoundingClientRect();
    return { presse: document.querySelector(`#programme .fs-seg button[data-j="${c.j}"]`).getAttribute('aria-pressed'), autres: [...document.querySelectorAll('#programme .fs-jour')].filter(j => !j.hidden).map(j => j.dataset.j), haut: q.top, vu: q.top >= 0 && q.top < innerHeight };
  }, cible);
  assert.equal(r.presse, 'true');
  assert.deepEqual(r.autres, [cible.j]);
  assert.ok(r.vu, `soirée à l’écran (${r.haut})`);
  assert.deepEqual(p.errs, []);
});

/* ajoute la soirée n° i (ordre du programme) au panier */
const ajouter = async (p, i, q = 1) => {
  const dr = (await p.$$('#programme .fs-dr'))[i];
  for (let k = 1; k < q; k++) await (await dr.$('.fs-qp')).click();
  await (await dr.$('.fs-add')).click();
  await p.waitForFunction(n => document.querySelectorAll('.fs-cb-ls li').length === n || (document.querySelector('.fs-cb') && !document.querySelector('.fs-cb').hidden && document.querySelectorAll('.fs-cb-ls li').length >= n), i + 1);
};
/* la proposition arrive 3 s après le dernier changement du panier */
const offre = async p => (await p.waitForTimeout(3200), p.evaluate(() => { const o = document.querySelector('.fs-cb-of'); return o && !o.hidden ? { texte: o.querySelector('p').textContent, pass: o.querySelector('button').dataset.pass, vip: o.classList.contains('vip'), bouton: o.querySelector('button').textContent } : null; }));
const passes = p => p.$$eval('#passes .pk-c', l => l.map(c => ({ id: c.dataset.pass, n: +c.dataset.nombre || c.dataset.soirees.split(' ').length, titre: c.dataset.titre, or: c.classList.contains('pk-or') })).sort((x, y) => x.n - y.n));

test('bandeau pass : rien pour 1 soirée, 3X pour 2, le pass suivant pour 3, le VIP (or) dès 4', async () => {
  const p = await page();
  const ps = await passes(p);
  assert.ok(ps.length >= 3);
  await ajouter(p, 0); assert.equal(await offre(p), null, '1 soirée : rien');
  await ajouter(p, 1);
  let o = await offre(p);
  assert.equal(o.pass, ps.find(x => x.n > 2).id); assert.match(o.texte, /^One more party for €\d+\./); assert.equal(o.bouton, 'Switch to pass'); assert.equal(o.vip, false);
  await ajouter(p, 2);
  o = await offre(p);
  assert.equal(o.pass, ps.find(x => x.n > 3).id); assert.match(o.texte, /more parties for €\d+\./);
  await ajouter(p, 3);
  o = await offre(p);
  assert.equal(o.pass, ps.at(-1).id); assert.match(o.texte, /^All \d+ parties for €\d+ more\./); assert.equal(o.vip, ps.at(-1).or);
  assert.deepEqual(p.errs, []);
});

test('bandeau pass : une seule soirée pour 2 personnes propose le 3X, pour 3 le pass au choix suivant, rien quand le pass ne fait pas monter le panier', async () => {
  const p = await page();
  const ps = (await passes(p)).filter(x => !x.or);
  await ajouter(p, 0, 2);
  let o = await offre(p);
  assert.ok(o, 'bandeau affiché pour 2 places');
  assert.equal(o.pass, ps.find(x => x.n > 2).id); assert.match(o.texte, /^One more party for €\d+\./);
  const p2 = await page();
  await ajouter(p2, 0, 3);
  o = await offre(p2);
  assert.equal(o.pass, ps.find(x => x.n > 3).id);
  const p3 = await page();
  await ajouter(p3, 0, 4);
  assert.equal(await offre(p3), null, '4 × 15 € : Elite à 59 € ne fait pas monter le panier, pas de proposition');
  assert.deepEqual(p.errs, []);
});

test('après Add to cart, changer la quantité transforme « In cart » en « Add more »', async () => {
  const p = await page();
  await ajouter(p, 0);
  const dr = (await p.$$('#programme .fs-dr'))[0], aj = await dr.$('.fs-add');
  assert.match(await aj.textContent(), /In cart · 1/);
  await (await dr.$('.fs-qp')).click();
  assert.equal((await aj.textContent()).trim(), 'Add more');
  await aj.click();
  await p.waitForFunction(() => /In cart · 3/.test(document.querySelector('#programme .fs-dr .fs-add').textContent));
  assert.deepEqual(p.errs, []);
});

test('bandeau pass : couleur du thème (orange clair, cyan sombre), lisible, au-dessus du total', async () => {
  for (const [sch, fond] of [['light', 'rgb(255, 122, 61)'], ['dark', 'rgb(51, 195, 214)']]) {
    const p = await page('/afronation', { colorScheme: sch });
    await ajouter(p, 0); await ajouter(p, 1);
    const r = await p.evaluate(() => { const o = document.querySelector('.fs-cb-of'), t = document.querySelector('.fs-cb-r'); return { bg: getComputedStyle(o).backgroundColor, avant: o.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1, page: document.documentElement.scrollWidth <= innerWidth }; });
    assert.ok([fond, 'rgb(255, 138, 31)'].includes(r.bg), `${sch} : ${r.bg}`);
    assert.ok(r.avant); assert.ok(r.page);
  }
});

test('billets d’une soirée (B1) : description facultative et autre billet avec ses releases, chacun son Add to cart', async () => {
  const { DEFAUTS } = await import('../netlify/functions/lib/site/defauts.gen.mjs');
  const d = structuredClone(DEFAUTS.portimao);
  d.statut = 'en_vente'; d.ouverture = ''; /* en annonce, pas d’achat : la page doit être en vente */
  const ev0 = d.evenements[0], autre = d.evenements[1].billet_id;
  ev0.billet_note = 'Entry before 1 AM. Free welcome shot at the bar.';
  ev0.autres_billets = [{ billet_id: autre, nom: 'VIP table', note: 'Private table, bottle included.' }];
  const s2 = await serveur(async k => (k === 'site:page:en:portimao' ? JSON.stringify(d) : null));
  try {
    const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(s2.url + '/afronation', { waitUntil: 'load' });
    const r = await p.$eval(`#soiree-${ev0.id}`, a => [...a.querySelectorAll('.fs-dr')].map(t => ({ id: t.dataset.ticketId, ga: t.querySelector('.fs-ga').textContent, note: (t.querySelector('.fs-gn') || {}).textContent || '', rl: t.querySelectorAll('.fs-rl li').length, add: !!t.querySelector('.fs-add'), soiree: t.dataset.soiree })));
    assert.equal(r.length, 2);
    assert.match(r[0].ga, /^General admission · 18\+/); assert.equal(r[0].note, 'Entry before 1 AM. Free welcome shot at the bar.');
    assert.equal(r[1].id, autre); assert.match(r[1].ga, /^VIP table · 18\+/); assert.equal(r[1].note, 'Private table, bottle included.');
    assert.ok(r[1].add); assert.ok(r[1].rl >= 2, 'releases du second billet');
    assert.equal(r[1].soiree, `${ev0.nom} · VIP table`);
    /* sans description : pas de paragraphe vide */
    assert.equal(await p.$$eval(`#soiree-${d.evenements[2].id} .fs-gn`, l => l.length), 0);
    await ctx.close();
  } finally { s2.close(); }
});

test('admin : les champs « description » et « autres billets » existent dans une soirée, devise des billets du site', async () => {
  const { schema } = await import('../netlify/functions/lib/site/modeles/festival.mjs');
  const evs = schema.find(c => c.cle === 'evenements');
  const cles = evs.champs.map(c => c.cle);
  assert.ok(cles.includes('billet_note') && cles.includes('autres_billets') && cles.includes('billet_nom'));
  const autres = evs.champs.find(c => c.cle === 'autres_billets');
  assert.deepEqual(autres.champs.map(c => c.cle), ['billet_id', 'nom', 'note']);
  const { SCHEMA_BILLETS } = await import('../netlify/functions/lib/site/billets.mjs');
  assert.deepEqual(SCHEMA_BILLETS[0].champs.find(c => c.cle === 'devise').valeurs, ['usd', 'eur']);
  const { createRequire } = await import('node:module');
  const req = createRequire(import.meta.url);
  const st = req('../netlify/functions/lib/site-tickets.js');
  const cat = req('../netlify/functions/lib/ticket-catalog.js');
  const base = { nom: 'VIP table test', date: '2027-06-05', actif: true, paliers: [{ nom: 'Launch', prix: 240 }] };
  st.appliquer([{ id: 'site_vip_eur', devise: 'eur', ...base }, { id: 'site_vip_usd', ...base, nom: 'VIP table test 2' }]);
  assert.equal(cat.getTicketDefinition('site_vip_eur').currency, 'eur');
  assert.equal(cat.getTicketDefinition('site_vip_usd').currency, 'usd');
  st.appliquer([]);
});
