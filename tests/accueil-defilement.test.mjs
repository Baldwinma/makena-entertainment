// Accueil : le défilement ne mesure la page qu'une fois par image (pas à chaque événement scroll) ;
// le compte à rebours ne travaille pas quand l'onglet est caché.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('50 événements scroll dans la même image : la barre collante ne mesure la page qu’une fois', async () => {
  const c = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(c);
  const p = await c.newPage();
  await p.goto(srv.url + '/');
  await p.waitForSelector('#join');
  await p.evaluate(() => scrollTo(0, 1500));
  await p.waitForTimeout(300);
  const n = await p.evaluate(() => new Promise(ok => {
    const j = document.querySelector('#join'); let k = 0; const vrai = j.getBoundingClientRect.bind(j);
    j.getBoundingClientRect = () => { k++; return vrai(); };
    for (let i = 0; i < 50; i++) dispatchEvent(new Event('scroll'));
    requestAnimationFrame(() => requestAnimationFrame(() => ok(k)));
  }));
  assert.ok(n <= 2, `mesures de #join : ${n}`);
  await c.close();
});

test('onglet caché : le compte à rebours ne réécrit plus la page', async () => {
  const c = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(c);
  const p = await c.newPage();
  await p.goto(srv.url + '/');
  await p.waitForSelector('#ac-cd [data-u="s"]');
  const n = await p.evaluate(() => new Promise(ok => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    const s = document.querySelector('#ac-cd [data-u="s"]'); let k = 0;
    new MutationObserver(m => { k += m.length; }).observe(s, { childList: true, characterData: true, subtree: true });
    setTimeout(() => ok(k), 2500);
  }));
  assert.equal(n, 0);
  await c.close();
});
