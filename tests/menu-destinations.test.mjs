// Menu « Destinations » rempli tout seul : chaque page destination publiée (modèle festival) y figure avec
// sa ville, ses dates et sa photo ; les prochaines d'abord, les passées ensuite ; liens saisis à la main gardés après.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargerCommun } from '../netlify/functions/lib/site/contenu.mjs';
import { DEFAUTS, INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';

const lecteur = (m = {}) => async k => (k in m ? JSON.stringify(m[k]) : null);
const groupe = c => c.menu.find(m => m.auto);

test('par défaut : les trois destinations publiées, triées par date, puis « All events »', async () => {
  const c = await chargerCommun(lecteur(), 'en', { maintenant: new Date('2026-12-10') });
  const g = groupe(c);
  assert.equal(g.texte, 'Destinations');
  assert.deepEqual(g.sous.map(s => s.href), ['/afronation', '/fete-de-la-musique', '/afro-plus-dc', '/#events']);
  assert.deepEqual(g.sous.slice(0, 3).map(s => [s.texte, s.info, s.image]), [
    ['Portimão', 'Jun 5–13', 'images/accueil/boat.webp'], ['Paris', 'Jun 18–22', 'images/accueil/roof.webp'], ['Washington D.C.', 'Sep 2–6', 'images/accueil/white.webp']]);
});

test('les dates publiées d’une destination remplacent celles du dépôt ; un lien manuel en double est ignoré', async () => {
  const commun = structuredClone(DEFAUTS.commun);
  groupe(commun).sous.unshift({ texte: 'D.C. (manuel)', href: '/afro-plus-dc' });
  const c = await chargerCommun(lecteur({ 'site:page:en:commun': commun, 'site:page:en:dc': { ...DEFAUTS.dc, debut: '2027-10-01', fin: '2027-10-04' } }), 'en', { maintenant: new Date('2026-12-10') });
  const s = groupe(c).sous;
  assert.equal(s.filter(x => x.href === '/afro-plus-dc').length, 1);
  assert.equal(s.find(x => x.href === '/afro-plus-dc').info, 'Oct 1–4');
});

test('nouvelle destination publiée : ajoutée ; destination non publiée : absente ; passées après les prochaines', async () => {
  const index = [...INDEX, { id: 'lagos', modele: 'festival', chemin: '/lagos', titre: 'Lagos', statut: 'publie' }, { id: 'rome', modele: 'festival', chemin: '/rome', titre: 'Rome', statut: 'brouillon' }];
  const c = await chargerCommun(lecteur({ 'site:index': index, 'site:page:en:lagos': { ...DEFAUTS.dc, ville: 'Lagos', debut: '2027-12-20', fin: '2027-12-23' } }), 'en', { maintenant: new Date('2027-07-01') });
  assert.deepEqual(groupe(c).sous.map(s => s.href), ['/afro-plus-dc', '/lagos', '/fete-de-la-musique', '/afronation', '/#events']);
});

test('base en panne : menu du dépôt avec ses destinations, sans erreur', async () => {
  const c = await chargerCommun(async () => { throw new Error('down'); }, 'en', { maintenant: new Date('2026-12-10') });
  assert.equal(groupe(c).sous.length, 4);
});

test('téléphone : les photos de survol du menu ne sont pas téléchargées', async () => {
  const { serveur, chromium, horsLigne } = await import('./aide.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const ctx = await nav.newContext({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true });
    await horsLigne(ctx);
    const p = await ctx.newPage(); const vues = [];
    p.on('request', r => { if (r.resourceType() === 'image') vues.push(r.url()); });
    await p.goto(srv.url + '/privacy'); await p.waitForLoadState('load'); await p.waitForTimeout(300);
    const photos = await p.evaluate(() => [...document.querySelectorAll('.mk-menu-ph')].map(i => new URL(i.src).pathname));
    assert.ok(photos.length > 0, 'des photos de menu existent');
    assert.deepEqual(vues.filter(u => photos.includes(new URL(u).pathname)), []);
  } finally { await nav.close(); srv.close(); }
});
