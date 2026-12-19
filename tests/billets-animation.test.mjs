// Pick your tickets : à chaque + la release en cours se vide (niveau selon le nombre choisi), un billet en sort,
// vole jusqu'au total et s'y fond ; le fond du total ne change qu'à l'arrivée et s'intensifie à chaque billet.
// − fait l'inverse. Mouvement réduit : pas de vol, tout change d'un coup. Textes du total toujours lisibles.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const PAGE = '/events/portimao-2027-all-white-night';
/* forme publique : jamais de stock, seulement la part restante arrondie à 5 % */
const T = (id, nom, montant, cap, rest, extra = {}) => ({ id, name: nom, amount: montant, currency: 'eur', reste: Math.min(100, Math.max(5, Math.round(rest / cap * 20) * 5)), soldOut: rest === 0, lowInventory: false, active: false, ...extra });
const DISPO = { events: [{ ticketId: 'pt27_all_white_night', soldOut: false,
  tiers: [T('tier_1', 'Community Release', 1500, 20, 0), T('tier_2', 'Early Bird', 2000, 30, 0), T('tier_3', 'First Release', 2500, 80, 40, { active: true }),
    T('tier_4', 'Second Release', 3000, 170, 170), T('tier_5', 'Third Release', 4000, 200, 200), T('tier_6', 'Final Release', 5000, 100, 100)] }] };

async function page({ w = 375, schema = 'light', reduit = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: schema, reducedMotion: reduit ? 'reduce' : 'no-preference' });
  await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISPO) }));
  const p = await ctx.newPage(); await p.goto(srv.url + PAGE);
  await p.waitForSelector('#tickets .ev-rl li.now');
  await p.evaluate(() => document.querySelector('#tickets').scrollIntoView({ block: 'center' }));
  return { ctx, p };
}
/* niveau de la release en cours (calque ::before) et intensité du total */
const etat = p => p.evaluate(() => {
  const now = document.querySelector('#tickets .ev-rl li.now'), tot = document.querySelector('#tickets .ev-tot');
  const m = getComputedStyle(now, '::before').transform, sy = m === 'none' ? 1 : +m.slice(7, -1).split(',')[3];
  return { niveau: sy, k: +getComputedStyle(tot).getPropertyValue('--k') || 0, fond: getComputedStyle(tot).backgroundColor,
    vol: document.querySelectorAll('.ev-fly').length, somme: tot.querySelector('b').textContent };
});

test('+ : la release se vide selon le nombre, un billet vole, le total ne se colore qu’à l’arrivée et s’intensifie à chaque ajout', async () => {
  const { ctx, p } = await page();
  const e0 = await etat(p);
  assert.ok(Math.abs(e0.niveau - 1) < 0.01, `release pleine au départ (${e0.niveau})`);
  assert.equal(e0.k, 0);
  await p.click('#tickets .ev-pl');
  await p.waitForTimeout(120);
  const e1 = await etat(p);
  assert.equal(e1.vol, 1, 'un billet en vol');
  assert.equal(e1.k, 0, 'fond du total inchangé pendant le vol');
  assert.equal(e1.fond, e0.fond);
  await p.waitForFunction(() => +getComputedStyle(document.querySelector('#tickets .ev-tot')).getPropertyValue('--k') > 0, null, { timeout: 2500 });
  await p.waitForTimeout(900);
  const e2 = await etat(p);
  assert.ok(Math.abs(e2.niveau - 0.9) < 0.02, `niveau à 9/10 (${e2.niveau})`);
  assert.ok(Math.abs(e2.k - 0.2) < 0.01, `intensité 20 % (${e2.k})`);
  assert.notEqual(e2.fond, e0.fond, 'tout le fond du total a changé');
  assert.equal(e2.vol, 0, 'billet fondu puis retiré');
  assert.match(e2.somme, /€25/);
  await p.click('#tickets .ev-pl');
  await p.waitForTimeout(120);
  assert.equal((await etat(p)).vol, 1, 'le billet vole aussi au deuxième ajout');
  await p.waitForTimeout(1700);
  const e3 = await etat(p);
  assert.ok(e3.k > e2.k + 0.05, `couleur plus forte (${e3.k})`);
  assert.ok(Math.abs(e3.niveau - 0.8) < 0.02, `niveau à 8/10 (${e3.niveau})`);
  assert.match(e3.somme, /€50/);
  await ctx.close();
});

test('− : le billet ressort du total et retourne dans la release', async () => {
  const { ctx, p } = await page();
  for (let i = 0; i < 2; i++) await p.click('#tickets .ev-pl');
  /* la couleur du total ne se pose qu'à la fin de l'onde (vol 800 ms + onde 900 ms) : on attend que tout soit fini */
  await p.waitForFunction(() => !document.querySelector('.ev-fly, #tickets .ev-sp') && document.querySelector('#tickets .ev-tot b').textContent.includes('50'), null, { timeout: 5000 });
  const avant = await etat(p);
  await p.click('#tickets .ev-mi');
  await p.waitForTimeout(120);
  const pendant = await etat(p);
  assert.equal(pendant.vol, 1, 'billet en vol retour');
  assert.ok(pendant.k < avant.k, 'le total perd de sa couleur');
  await p.waitForTimeout(1500);
  const apres = await etat(p);
  assert.ok(Math.abs(apres.niveau - 0.9) < 0.02, `niveau remonte à 9/10 (${apres.niveau})`);
  assert.equal(apres.vol, 0);
  assert.match(apres.somme, /€25/);
  await ctx.close();
});

test('mouvement réduit : pas de vol, niveau et couleur changent tout de suite', async () => {
  const { ctx, p } = await page({ reduit: true });
  await p.click('#tickets .ev-pl');
  const e = await etat(p);
  assert.equal(e.vol, 0);
  assert.ok(Math.abs(e.niveau - 0.9) < 0.02, `niveau ${e.niveau}`);
  assert.ok(Math.abs(e.k - 0.2) < 0.01);
  assert.match(e.somme, /€25/);
  await ctx.close();
});

for (const schema of ['light', 'dark']) test(`${schema} : textes et bouton du total lisibles de 1 à 10 billets, release lisible`, async () => {
  const { ctx, p } = await page({ schema, reduit: true });
  for (let q = 1; q <= 10; q++) {
    await p.click('#tickets .ev-pl');
    const r = await p.evaluate(() => {
      const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgb = s => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const L = s => { const [r, g, b] = rgb(s).map(x => lin(x / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const C = (a, b2) => { const x = L(a), y = L(b2); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const tot = document.querySelector('#tickets .ev-tot'), fond = getComputedStyle(tot).backgroundColor;
      const textes = ['.mk-mono', 'b', 'small', '.ev-ajout'].map(s => C(getComputedStyle(tot.querySelector(s)).color, fond));
      const co = tot.querySelector('.ev-co'), cs = getComputedStyle(co);
      const now = document.querySelector('#tickets .ev-rl li.now'), nb = getComputedStyle(now, '::after').backgroundColor;
      return { textes, bouton: C(cs.color, cs.backgroundColor), release: Math.min(C(getComputedStyle(now).color, nb), C(getComputedStyle(now).color, getComputedStyle(now, '::before').backgroundColor)) };
    });
    r.textes.forEach((c, i) => assert.ok(c >= 4.5, `q=${q} texte ${i} contraste ${c.toFixed(2)}`));
    assert.ok(r.bouton >= 4.5, `q=${q} Checkout ${r.bouton.toFixed(2)}`);
    assert.ok(r.release >= 4.5, `q=${q} release ${r.release.toFixed(2)}`);
  }
  await ctx.close();
});

test('375 px : rien ne déborde pendant le vol', async () => {
  const { ctx, p } = await page();
  await p.click('#tickets .ev-pl');
  for (let i = 0; i < 8; i++) {
    await p.waitForTimeout(150);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  }
  await ctx.close();
});
