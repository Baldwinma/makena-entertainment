// Pages « Plan your week » (modèle guide) : les soirées de la destination liée s'affichent d'elles-mêmes (filtrées par
// type), chacune avec son lien billetterie ; puis quelques soirées de l'an dernier ; plus aucune liste recopiée à la main.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async (chemin, w = 375) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' });
  return { p, ctx };
};
const lire = p => p.evaluate(() => {
  const s = id => [...document.querySelectorAll(`#${id} .fs-ev`)].map(c => ({ type: c.dataset.type, nom: c.querySelector('h4').textContent.trim(), cmd: !!c.querySelector('.fs-dr .fs-add'), bientot: !!c.querySelector('.fs-bientot'), lien: c.querySelector('a[href^="/events/"]')?.getAttribute('href') || '', id: c.querySelector('.fs-dr')?.dataset.ticketId || '' }));
  return { avenir: s('a-venir'), passe: s('l-an-dernier'), voirPasse: document.querySelector('#l-an-dernier a[href*="#recap"]')?.getAttribute('href') || '', mots: document.querySelector('main').innerText.split(/\s+/).length };
});

const CAS = [
  ['/afronation-after-parties-portimao', 'nuit', 9],
  ['/pool-parties-portimao', 'jour', 4],
  ['/afronation-after-party-portimao', 'nuit', 9],
];
for (const [chemin, type, n] of CAS) test(`${chemin} : soirées ${type} de 2027 avec billetterie, puis l'an dernier`, async () => {
  const { p, ctx } = await ouvrir(chemin);
  const r = await lire(p);
  assert.equal(r.avenir.length, n, 'toutes les soirées du type');
  assert.ok(r.avenir.every(c => c.type === type), 'filtrées par type');
  assert.ok(r.avenir.every(c => c.cmd || c.bientot), 'billetterie sur chaque soirée');
  assert.ok(r.avenir.every(c => c.lien === ''), 'pages des soirées archivées : plus de lien vers elles');
  assert.equal(new Set(r.avenir.map(c => c.nom + c.id)).size, r.avenir.length, 'aucun doublon');
  assert.ok(r.passe.length >= 1 && r.passe.length <= 4, `l'an dernier : ${r.passe.length}`);
  assert.ok(r.passe.every(c => c.type === type && !c.cmd));
  const ids = await p.$$eval('[id^="soiree-"]', l => l.map(x => x.id));
  assert.equal(new Set(ids).size, ids.length, 'une adresse par soirée : celle de l\'an dernier ne prend pas celle de 2027');
  assert.equal(r.voirPasse, '', 'plus de lien vers le bloc retiré de la page destination');
  assert.ok(r.mots > 350, `texte assez riche (${r.mots} mots)`);
  assert.deepEqual(p.errs, []);
  await ctx.close();
});

test('bateau : aucune croisière au programme 2027, la page montre la semaine en vente et la croisière de 2026', async () => {
  const { p, ctx } = await ouvrir('/boat-parties-portimao');
  const r = await lire(p);
  assert.ok(r.avenir.length >= 4, 'soirées en vente proposées');
  assert.ok(r.avenir.every(c => c.cmd || c.bientot));
  assert.ok(r.passe.some(c => c.type === 'bateau'), 'la croisière de 2026');
  await ctx.close();
});

test('Add to cart d\'un guide met la soirée dans le panier, sans quitter la page, et montre la barre', async () => {
  const { p, ctx } = await ouvrir('/pool-parties-portimao', 1280);
  const dr = p.locator('#a-venir .fs-dr').first();
  const id = await dr.getAttribute('data-ticket-id');
  await dr.locator('.fs-add').click();
  await p.waitForFunction(i => JSON.parse(localStorage.getItem('makena_cart') || '[]').some(l => l.ticketId === i), id);
  assert.equal(new URL(p.url()).pathname, '/pool-parties-portimao');
  await p.locator('.fs-cb').waitFor();
  assert.deepEqual(p.errs, []);
  await ctx.close();
});

test('carte du prochain événement : la carte premium de Sign up (photo, lieu, description, secondes), plus l\'ancien encart', async () => {
  const { p, ctx } = await ouvrir('/pool-parties-portimao', 1280);
  const r = await p.evaluate(() => {
    const c = document.querySelector('.gd-top .fo-ev');
    return c && { vieux: !!document.querySelector('.gd-next'), nom: c.querySelector('.fo-ev-n')?.textContent, lieu: c.querySelector('.fo-ev-l')?.textContent || '', texte: !!c.querySelector('.fo-ev-t'),
      photo: getComputedStyle(c.querySelector('.fo-ev-ph')).backgroundImage, secondes: !!c.querySelector('.fs-cd [data-u="s"]'), bouton: c.querySelector('.fo-ev-bt')?.getAttribute('href'), rayon: getComputedStyle(c).borderRadius };
  });
  assert.ok(r, 'carte .fo-ev présente');
  assert.equal(r.vieux, false);
  assert.match(r.nom, /Makena returns to Portimão/); /* titre repris de la page destination choisie */
  assert.match(r.lieu, /Portimão/);
  assert.ok(r.texte);
  assert.match(r.photo, /url\(/);
  assert.ok(r.secondes, 'compte à rebours avec secondes');
  assert.equal(r.bouton, '/portimao');
  assert.notEqual(r.rayon, '0px', 'styles de la carte chargés');
  await ctx.close();
});

for (const chemin of ['/pool-parties-portimao', '/sign-up']) test(`${chemin} : compte à rebours centré dans la carte du prochain événement`, async () => {
  const { p, ctx } = await ouvrir(chemin, 375);
  await p.waitForFunction(() => !document.querySelector('.fo-ev .fs-cd')?.hidden);
  const r = await p.evaluate(() => {
    const c = document.querySelector('.fo-ev .fs-cd').getBoundingClientRect(), u = document.querySelector('.fo-ev .fs-cd .fs-u').getBoundingClientRect();
    return { g: u.left - c.left, d: c.right - u.right };
  });
  assert.ok(Math.abs(r.g - r.d) <= 2, `centré (gauche ${r.g}px, droite ${r.d}px)`);
  await ctx.close();
});
