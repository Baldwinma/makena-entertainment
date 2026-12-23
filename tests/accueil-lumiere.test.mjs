// Haut de l'accueil : la lumière glisse vers la ligne allumée, puis s'arrête (plus aucun redessin) jusqu'à la ligne suivante.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); await horsLigne(c); const p = await c.newPage(); await p.goto(srv.url + '/'); return p; };
/* instants (ms) où la position de la lumière change, pendant la durée donnée */
const redessins = (p, ms) => p.evaluate(ms => new Promise(ok => {
  const hb = document.querySelector('#hb'), l = []; let v = hb.style.getPropertyValue('--x') + hb.style.getPropertyValue('--y');
  new MutationObserver(() => { const n = hb.style.getPropertyValue('--x') + hb.style.getPropertyValue('--y'); if (n !== v) { v = n; l.push(performance.now()); } }).observe(hb, { attributes: true, attributeFilter: ['style'] });
  setTimeout(() => ok(l), ms);
}), ms);

test('la lumière se repose entre deux lignes, puis repart', async () => {
  const l = await redessins(await page(), 9000);
  const pauses = l.slice(1).map((t, i) => t - l[i]);
  assert.ok(pauses.filter(d => d > 600).length >= 2, `au moins deux repos de plus de 600 ms : ${Math.round(Math.max(...pauses))} ms au plus`);
});

test('elle suit toujours le doigt ou la souris, même au repos', async () => {
  const p = await page();
  /* un point du haut de page, à droite, qui n'est ni sous l'en-tête ni sur un lien */
  const [x, y] = await p.evaluate(() => { for (let y = 80; y < 700; y += 10) { const e = document.elementFromPoint(370, y); if (e?.closest('#hero') && !e.closest('a,button')) return [370, y]; } });
  await p.waitForTimeout(2000);
  await p.mouse.move(x, y);
  await p.waitForFunction(() => parseFloat(document.querySelector('#hb').style.getPropertyValue('--x')) > 85, null, { timeout: 5000 });
});
