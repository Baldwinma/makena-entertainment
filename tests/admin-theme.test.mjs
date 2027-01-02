// Admin : thème sombre tout noir par défaut, thème clair au choix (bouton à côté de FR/EN), gardé sur l'appareil.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

/* le thème change en fondu : la couleur est lue une fois le fondu fini */
const fond = async p => { await p.waitForFunction(() => !document.documentElement.classList.contains('mka-theme-change')); return p.evaluate(() => getComputedStyle(document.body).backgroundColor); };

test('Admin : sombre = fond noir ; bouton Clair → fond clair, gardé après rechargement ; retour Sombre', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const p = await ouvrirAdmin(nav, srv, { largeur: 1280 });
    await p.goto(srv.url + '/admin#/reglages/textes');
    await p.waitForSelector('[data-ad-theme-bt="clair"]');
    assert.equal(await fond(p), 'rgb(0, 0, 0)');
    assert.equal(await p.getAttribute('[data-ad-theme-bt="sombre"]', 'aria-pressed'), 'true');
    await p.click('[data-ad-theme-bt="clair"]');
    assert.equal(await p.getAttribute('html', 'data-ad-theme'), 'clair');
    const clair = await fond(p);
    const [r, g, b] = clair.match(/\d+/g).map(Number);
    assert.ok(r > 235 && g > 235 && b > 230, clair);
    /* texte foncé sur fond clair, barre latérale claire aussi */
    const texte = await p.evaluate(() => getComputedStyle(document.querySelector('h1')).color);
    assert.ok(texte.match(/\d+/g).map(Number).every(x => x < 60), texte);
    const tete = await p.evaluate(() => getComputedStyle(document.querySelector('.mka-tete')).backgroundColor);
    assert.ok(tete.match(/\d+/g).slice(0, 3).map(Number).every(x => x > 225), tete);
    await p.reload();
    await p.waitForSelector('[data-ad-theme-bt="clair"][aria-pressed="true"]');
    assert.equal(await fond(p), clair);
    await p.click('[data-ad-theme-bt="sombre"]');
    assert.equal(await fond(p), 'rgb(0, 0, 0)');
    await p.close();
    /* téléphone : le choix est dans « Plus » */
    const m = await ouvrirAdmin(nav, srv, { largeur: 375 });
    await m.goto(srv.url + '/admin#/');
    await m.click('.mka-nav-plus');
    await m.click('.mka-feuille [data-ad-theme-bt="clair"]');
    assert.equal(await m.getAttribute('html', 'data-ad-theme'), 'clair');
    assert.equal(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    await m.close();
  } finally { await nav.close(); await srv.close(); }
});
