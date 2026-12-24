// Admin › Pages › Links : une ligne par destination / lien, avec interrupteur, ★, ✎, 🗑 (confirmation rouge), ✓ et tri.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async (largeur = 1280) => {
  const p = await ouvrirAdmin(b, srv, { largeur });
  await p.goto(srv.url + '/admin#/page/liens');
  await p.waitForSelector('[data-lk-rang="portimao"]');
  return p;
};
const enregistrer = async p => {
  const brouillons = () => p.requetes.filter(r => r.corps?.action === 'brouillon');
  const avant = brouillons().length;
  await p.click('[data-ad-action="brouillon"]');
  for (let i = 0; i < 50 && brouillons().length === avant; i++) await p.waitForTimeout(100);
  return brouillons().at(-1).corps.contenu;
};

test('une ligne par destination : tout sur la même ligne, interrupteur, ★, ✎, ✓', async () => {
  const p = await ouvrir();
  const r = await p.$eval('[data-lk-rang="portimao"]', li => {
    const y = x => Math.round(li.querySelector(x).getBoundingClientRect().top + li.querySelector(x).getBoundingClientRect().height / 2);
    return { sw: li.querySelector('[role="switch"]')?.getAttribute('aria-checked'), ys: ['[role="switch"]', '[data-lk-etoiles]', '[data-lk-modifier]', '[data-lk-valider]', '[data-lk-poignee]'].map(y) };
  });
  assert.equal(r.sw, 'true');
  assert.ok(Math.max(...r.ys) - Math.min(...r.ys) <= 4, 'même ligne : ' + r.ys);
  assert.deepEqual(p.errs, []);
});

test('masquer, valider, renommer (Entrée / Échap), ★ : écrit dans le contenu', async () => {
  const p = await ouvrir();
  const rang = '[data-lk-rang="portimao"]';
  await p.click(`${rang} [role="switch"]`);
  assert.equal(await p.getAttribute(`${rang} [role="switch"]`, 'aria-checked'), 'false');
  await p.click(`[data-lk-rang="afriskii"] [data-lk-valider]`);
  assert.equal(await p.getAttribute(`[data-lk-rang="afriskii"] [data-lk-valider]`, 'aria-pressed'), 'true');
  await p.click(`${rang} [data-lk-modifier]`);
  await p.fill(`${rang} input[data-lk-nom]`, 'Algarve');
  await p.press(`${rang} input[data-lk-nom]`, 'Escape');
  assert.match(await p.textContent(`${rang} [data-lk-titre]`), /Portimão/);
  await p.click(`${rang} [data-lk-modifier]`);
  await p.fill(`${rang} input[data-lk-nom]`, 'Algarve');
  await p.press(`${rang} input[data-lk-nom]`, 'Enter');
  assert.match(await p.textContent(`${rang} [data-lk-titre]`), /Algarve/);
  await p.click(`${rang} [data-lk-etoiles]`);
  await p.click(`[data-lk-etoile="welcome-party"]`);
  const c = await enregistrer(p);
  const d = c.destinations.find(x => x.ref === 'portimao');
  assert.equal(d.visible, false);
  assert.equal(d.nom, 'Algarve');
  assert.deepEqual(d.avant, ['welcome-party']);
  assert.equal(c.destinations.find(x => x.ref === "afriskii").valide, true);
});

test('tri : Paris tout en haut, ordre écrit pour chaque ligne', async () => {
  const p = await ouvrir();
  const ordre = () => p.$$eval('[data-lk-liste="destinations"] [data-lk-rang]', l => l.map(x => x.dataset.lkRang));
  const avant = await ordre();
  for (let i = avant.indexOf('paris'); i > 0; i--) await p.click('[data-lk-rang="paris"] [data-lk-haut]');
  assert.equal((await ordre())[0], 'paris');
  const c = await enregistrer(p);
  assert.equal(c.destinations.find(x => x.ref === 'paris').ordre, 1);
  assert.equal(c.annonces[0].ordre > 1, true);
});

test('lien externe : ajouter, url javascript: refusée, supprimer avec confirmation rouge', async () => {
  const p = await ouvrir();
  const n = await p.$$eval('[data-lk-liste="externes"] [data-lk-rang]', l => l.length);
  await p.click('[data-lk-ajouter="externes"]');
  const r = `[data-lk-liste="externes"] [data-lk-rang]:nth-child(${n + 1})`;
  await p.fill(`${r} input[data-lk-nom]`, 'Shotgun');
  await p.fill(`${r} input[data-lk-url]`, 'javascript:alert(1)');
  await p.press(`${r} input[data-lk-url]`, 'Enter');
  assert.match(await p.textContent(`${r} [data-lk-err]`), /https/);
  await p.fill(`${r} input[data-lk-url]`, 'https://shotgun.live/makena');
  await p.press(`${r} input[data-lk-url]`, 'Enter');
  await p.click(`${r} [data-lk-supprimer]`);
  const oui = `${r} [data-lk-oui]`;
  assert.match(await p.textContent(`${r} [data-lk-conf]`), /Supprimer Shotgun \?/);
  const fond = await p.$eval(oui, x => getComputedStyle(x).backgroundColor);
  const [rr, g] = fond.match(/\d+/g).map(Number);
  assert.ok(rr > 180 && g < 110, 'bouton rouge : ' + fond);
  await p.click(oui);
  assert.equal(await p.$$eval('[data-lk-liste="externes"] [data-lk-rang]', l => l.length), n);
});

test('pas de débordement à 375 px, aucune erreur', async () => {
  const p = await ouvrir(375);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  assert.deepEqual(p.errs, []);
});

test('vignettes : chemin du site (pas /admin/images), image chargée', async () => {
  const p = await ouvrir();
  await p.locator('[data-lk-rang="portimao"]').scrollIntoViewIfNeeded(); /* image chargée à l'approche */
  await p.waitForFunction(() => document.querySelector('[data-lk-rang="portimao"] img')?.complete);
  const [src, w] = await p.$eval('[data-lk-rang="portimao"] img', i => [i.getAttribute('src'), i.naturalWidth]);
  assert.match(src, /^\/images\//);
  assert.ok(w > 0, 'image chargée');
});

test('375 px : nom et boutons sur une seule ligne (Portimão et Berlin avec 🗑)', async () => {
  const p = await ouvrir(375);
  for (const ref of ['portimao', 'annonce-0']) {
    const r = await p.$eval(`[data-lk-rang="${ref}"]`, li => {
      const c = x => { const b = li.querySelector(x).getBoundingClientRect(); return Math.round(b.top + b.height / 2); };
      return ['[data-lk-poignee]', '[data-lk-titre]', '[role="switch"]', '[data-lk-modifier]', '[data-lk-valider]'].map(c)
        .concat(li.querySelector('[data-lk-supprimer]') ? [c('[data-lk-supprimer]')] : []);
    });
    assert.ok(Math.max(...r) - Math.min(...r) <= 14, ref + ' : ' + r);
  }
});

test('groupes par ville : ajoutés dans l’Admin, écrits dans le contenu', async () => {
  const p = await ouvrir();
  await p.click('[data-lk-ajouter="groupes"]');
  const r = '[data-lk-liste="groupes"] [data-lk-rang]:nth-child(1)';
  await p.fill(`${r} input[data-lk-nom]`, 'Paris');
  await p.fill(`${r} input[data-lk-url]`, 'https://chat.whatsapp.com/test');
  await p.press(`${r} input[data-lk-url]`, 'Enter');
  await p.click(`${r} [data-lk-valider]`);
  const g = (await enregistrer(p)).groupes;
  assert.deepEqual([g.length, g[0].nom, g[0].url, g[0].valide], [1, 'Paris', 'https://chat.whatsapp.com/test', true]);
});

test('nombre de soirées : − et +, ou saisi au clavier, borné de 1 à 20', async () => {
  const p = await ouvrir(375);
  const champ = '[data-lk-nombre]';
  assert.equal(await p.inputValue(champ), '3');
  await p.click('[data-lk-plus]'); await p.click('[data-lk-plus]'); await p.click('[data-lk-moins]');
  assert.equal(await p.inputValue(champ), '4');
  assert.equal((await enregistrer(p)).affichage.nombre, 4);
  await p.fill(champ, '99'); await p.press(champ, 'Tab');
  assert.equal(await p.inputValue(champ), '20');
  assert.equal(await p.isDisabled('[data-lk-plus]'), true);
  await p.fill(champ, ''); await p.press(champ, 'Tab');
  assert.equal(await p.inputValue(champ), '20', 'vide : la valeur d’avant revient');
  const t = await p.$eval('[data-lk-plus]', x => x.getBoundingClientRect().toJSON());
  assert.ok(t.width >= 44 && t.height >= 44, 'cible tactile');
});

test('pass : cachés un par un sous ★ ; cadrage des couvertures au curseur', async () => {
  const p = await ouvrir(375);
  await p.click('[data-lk-rang="portimao"] [data-lk-etoiles]');
  assert.equal(await p.getAttribute('[data-lk-pass="pt27_pass_3"]', 'aria-pressed'), 'true');
  await p.click('[data-lk-pass="pt27_pass_3"]');
  assert.equal(await p.getAttribute('[data-lk-pass="pt27_pass_3"]', 'aria-pressed'), 'false');
  assert.equal(await p.inputValue('[data-lk-cadrage]'), '84');
  await p.fill('[data-lk-cadrage]', '60');
  const c = await enregistrer(p);
  assert.deepEqual(c.destinations.find(x => x.ref === 'portimao').passes_masques, ['pt27_pass_3']);
  assert.equal(c.affichage.cadrage, 60);
  assert.deepEqual(p.errs, []);
});

test('un interrupteur par élément de la page, écrit dans le contenu', async () => {
  const p = await ouvrir(375);
  const l = await p.$$eval('[data-lk-element]', x => x.map(b => [b.dataset.lkElement, b.getAttribute('aria-checked')]));
  assert.deepEqual(l.map(x => x[0]), ['logo', 'nom', 'accroche', 'billets', 'photo', 'dates', 'prix', 'groupe', 'groupe_apres', 'soirees', 'tout', 'passes', 'passes_haut', 'passes_animes', 'vignettes', 'lieux', 'site', 'externes', 'reseaux', 'barre']);
  assert.ok(l.every(x => x[1] === 'true'));
  await p.click('[data-lk-element="passes"]');
  assert.equal(await p.getAttribute('[data-lk-element="passes"]', 'aria-checked'), 'false');
  const a = (await enregistrer(p)).affichage;
  assert.equal(a.passes, false); assert.notEqual(a.soirees, false);
});

test('Snapchat : proposé, masqué par défaut ; l’allumer demande d’abord son adresse', async () => {
  const p = await ouvrir();
  const r = '[data-lk-rang="reseaux-snapchat"]';
  assert.match(await p.textContent(`${r} [data-lk-titre]`), /Snapchat/);
  assert.equal(await p.getAttribute(`${r} [role="switch"]`, 'aria-checked'), 'false');
  await p.click(`${r} [role="switch"]`);
  assert.equal(await p.getAttribute(`${r} [role="switch"]`, 'aria-checked'), 'false', 'pas d’adresse : reste masqué');
  await p.fill(`${r} input[data-lk-url]`, 'https://www.snapchat.com/add/makena');
  await p.press(`${r} input[data-lk-url]`, 'Enter');
  assert.equal(await p.getAttribute(`${r} [role="switch"]`, 'aria-checked'), 'true');
  const x = (await enregistrer(p)).reseaux.find(y => y.nom === 'Snapchat');
  assert.deepEqual([x.url, x.visible, x.valide], ['https://www.snapchat.com/add/makena', true, true]);
});
