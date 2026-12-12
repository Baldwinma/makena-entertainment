// Contact : le formulaire se remplit comme une conversation (une question à la fois, réponses en bulles, barre d'avancement).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async (largeur = 375, options = {}) => {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 800 }, reducedMotion: 'reduce', ...options }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/contact');
  return { ctx, p };
};
const visible = (p, s) => p.locator(s).isVisible();

test('conversation : une seule question au départ, la suivante arrive après chaque réponse', async () => {
  const { ctx, p } = await ouvrir();
  assert.ok(await visible(p, '#name'));
  for (const s of ['#email', '.fo-cv-ch', '#message', '[data-formulaire] button[type="submit"]']) assert.equal(await visible(p, s), false, s);
  assert.equal(await p.getAttribute('.fo-cv-bar', 'aria-valuenow'), '0');
  await p.fill('#name', 'Keisha'); await p.press('#name', 'Enter');
  assert.ok(await visible(p, '#email'));
  assert.equal(await visible(p, '#name'), false);
  assert.equal((await p.textContent('[data-etape="name"] .fo-cv-a')).trim(), 'Keisha');
  assert.match(await p.textContent('[data-etape="email"] .fo-cv-q'), /Keisha/);
  assert.equal(await p.getAttribute('.fo-cv-bar', 'aria-valuenow'), '1');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'email');
  await ctx.close();
});

test('conversation : une réponse fausse reste sur la question avec son message', async () => {
  const { ctx, p } = await ouvrir();
  await p.click('[data-etape="name"] .fo-cv-ok');
  assert.equal(await p.getAttribute('#name', 'aria-invalid'), 'true');
  assert.ok((await p.textContent('#name-err')).length > 3);
  assert.equal(await visible(p, '#email'), false);
  await p.fill('#name', 'Keisha'); await p.click('[data-etape="name"] .fo-cv-ok');
  await p.fill('#email', 'pas-un-mail'); await p.press('#email', 'Enter');
  assert.equal(await p.getAttribute('#email', 'aria-invalid'), 'true');
  assert.equal(await visible(p, '.fo-cv-ch'), false);
  await ctx.close();
});

test('conversation : le sujet se choisit d’un toucher, une réponse se corrige en touchant sa bulle', async () => {
  const { ctx, p } = await ouvrir();
  await p.fill('#name', 'Keisha'); await p.press('#name', 'Enter');
  await p.fill('#email', 'k@mail.com'); await p.press('#email', 'Enter');
  const puces = p.locator('.fo-cv-ch button');
  assert.equal(await puces.count(), 5);
  for (const bx of await puces.evaluateAll(l => l.map(x => x.getBoundingClientRect().height))) assert.ok(bx >= 44, `puce ${bx}px`);
  await p.click('.fo-cv-ch button[data-v="trips"]');
  assert.equal(await p.inputValue('#topic'), 'trips');
  assert.ok(await visible(p, '#message'));
  assert.ok(await visible(p, '[data-formulaire] button[type="submit"]'));
  assert.equal(await p.getAttribute('.fo-cv-bar', 'aria-valuenow'), '3');
  await p.click('[data-etape="name"] .fo-cv-a');
  assert.ok(await visible(p, '#name'));
  assert.equal(await p.inputValue('#name'), 'Keisha');
  await p.fill('#name', 'Keisha B'); await p.press('#name', 'Enter');
  assert.equal((await p.textContent('[data-etape="name"] .fo-cv-a')).trim(), 'Keisha B');
  assert.ok(await visible(p, '#message'), 'les réponses suivantes restent');
  await ctx.close();
});

test('conversation : bulles du site à gauche, réponses à droite, rien ne déborde à 375 et 1280', async () => {
  for (const w of [375, 1280]) {
    const { ctx, p } = await ouvrir(w);
    await p.fill('#name', 'Keisha'); await p.press('#name', 'Enter');
    const m = await p.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect(), c = r('.fo-cv');
      return { q: r('[data-etape="name"] .fo-cv-q').left - c.left, a: c.right - r('[data-etape="name"] .fo-cv-a').right, aL: r('[data-etape="name"] .fo-cv-a').left - c.left,
        ok: r('[data-etape="email"] .fo-cv-ok'), deb: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    assert.ok(m.q < 4, `question à gauche (${w})`);
    assert.ok(m.a < 4 && m.aL > 30, `réponse à droite (${w})`);
    assert.ok(m.ok.width >= 44 && m.ok.height >= 44, `bouton suivant ${m.ok.width}px (${w})`);
    assert.equal(m.deb, 0, `débordement (${w})`);
    await ctx.close();
  }
});

test('conversation : sans script, tous les champs et le bouton d’envoi sont là', async () => {
  const { ctx, p } = await ouvrir(375, { javaScriptEnabled: false });
  for (const s of ['#name', '#email', '#topic', '#message', '[data-formulaire] button[type="submit"]']) assert.ok(await visible(p, s), s);
  await ctx.close();
});
