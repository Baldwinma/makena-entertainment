// Ouverture de l'admin (Pat, 24/12/2026 : « le démarrage ») : le code de l'écran demandé et ses données partent tout de suite,
// ensemble, au lieu de s'attendre l'un l'autre (admin.js → module de l'écran → données).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { ROUTES, baseRemplie } from './donnees-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });
const court = u => { const x = new URL(u); return x.pathname.split('/').pop() + x.search; };
const attendre = async (vrai, quoi) => { for (let i = 0; i < 100; i++) { if (vrai()) return; await new Promise(ok => setTimeout(ok, 50)); } assert.fail('jamais vu : ' + quoi()); };
/** Ouvre l'écran en retenant `retenu` ; rend la page, les adresses demandées et de quoi lâcher le fichier. */
async function ouvrir(hash, retenu, o = {}) {
  let lacher; const libre = new Promise(ok => { lacher = ok; });
  const vues = [];
  const p = await ouvrirAdmin(b, srv, { largeur: 390, routes: ROUTES, base: baseRemplie(), ...o });
  await p.goto('about:blank');
  await p.route('**/' + retenu, async r => { await libre; await r.continue().catch(() => {}); });
  p.on('request', r => { if (r.url().startsWith(srv.url)) vues.push(court(r.url())); });
  p.goto(srv.url + '/admin' + hash).catch(() => {});
  return { p, vues, lacher };
}

test('le code et le style de l’écran partent avant que admin.js soit arrivé', async () => {
  for (const [hash, fichiers] of [['#/ventes', ['ventes.js', 'ventes-tableau.js']], ['#/reglages/textes', ['reglages.js', 'ecran-reglages.css']], ['', ['pages-liste.js', 'ecran-pages.css']], ['#/page/portimao', ['pages-editeur.js', 'formulaire.js']], ['#/voyages', ['ventes.js']]]) {
    const { p, vues, lacher } = await ouvrir(hash, 'admin.js');
    await attendre(() => fichiers.every(f => vues.includes(f)), () => `${hash} : ${fichiers.filter(f => !vues.includes(f))}`);
    lacher(); await p.context().close();
  }
});

test('les données de l’écran partent sans attendre son module, et ne sont lues qu’une fois', async () => {
  for (const [hash, module, cles, sel] of [['#/ventes', 'ventes.js', ['admin-sales-summary', 'admin-event-content'], '[data-vt]'], ['#/page/portimao', 'pages-editeur.js', ['admin-site?action=page&id=portimao'], '[data-chemin]'],
    ['#/reglages/sejours', 'reglages.js', ['admin-site?action=reglage&nom=sejours'], '[data-rg-sejour]'], ['', 'pages-liste.js', ['admin-site?action=liste'], '[data-ad-groupe], [data-pg-liste], [data-pg-fiche]']]) {
    const { p, vues, lacher } = await ouvrir(hash, module);
    await attendre(() => cles.every(c => vues.includes(c)), () => `${hash} : ${cles.filter(c => !vues.includes(c))}`);
    lacher(); await p.waitForSelector(sel, { state: 'attached' });
    for (const c of cles) assert.equal(vues.filter(v => v === c).length, 1, `${hash} : ${c} lu une fois`);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('sans connexion : ni module d’écran ni donnée demandés d’avance', async () => {
  const { p, vues, lacher } = await ouvrir('#/ventes', 'rien.js', { connecte: false });
  await p.waitForSelector('#mka-login');
  assert.deepEqual(vues.filter(v => /^(ventes(-tableau)?\.js|admin-sales)/.test(v)), []);
  lacher(); await p.context().close();
});
