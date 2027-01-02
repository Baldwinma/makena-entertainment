// Carte « prochain événement » (formulaires, 404, guides) et fenêtre de sortie : la destination choisie fait foi.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cibleAuto } from '../netlify/functions/lib/site/cible-auto.mjs';
import { chargerPage, chargerCommun } from '../netlify/functions/lib/site/contenu.mjs';

const DEST = { _id: 'dc', _chemin: '/afro-plus-dc', titre: 'AfroPlusFest DC', ville: 'Washington D.C.', debut: '2027-08-20', fin: '2027-08-23',
  accroche: 'Accroche DC', photo_haut: '/dc.webp' };

test('cibleAuto : titre, dates, texte, photo et lien de la destination ; lieu et bouton saisis gardés', () => {
  const c = cibleAuto({ destination: 'dc', titre: 'Vieux', debut: '2026-01-01', lieu: 'Ici', bouton: 'Go', texte: 'vieux' }, DEST);
  assert.equal(c.titre, 'AfroPlusFest DC'); assert.equal(c.debut, '2027-08-20'); assert.equal(c.fin, '2027-08-23');
  assert.equal(c.lien, '/afro-plus-dc'); assert.equal(c.texte, 'Accroche DC'); assert.equal(c.photo, '/dc.webp');
  assert.equal(c.lieu, 'Ici'); assert.equal(c.bouton, 'Go');
  assert.equal(cibleAuto({ destination: 'dc', titre: 'x' }, DEST).lieu, 'Washington D.C.', 'lieu vide : la ville');
  const sans = { titre: 'Saisi', debut: '2027-01-01' };
  assert.deepEqual(cibleAuto(sans, null), sans, 'sans destination : saisie gardée');
});

function lecteur(pages) {
  return async cle => (Object.hasOwn(pages, cle) ? JSON.stringify(pages[cle]) : null);
}

test('sign-up, 404 et guide : la carte suit la destination choisie', async () => {
  const { DEFAUTS } = await import('../netlify/functions/lib/site/defauts.gen.mjs');
  const pages = {};
  for (const id of ['sign-up', '404', 'boat-parties-portimao']) pages['site:page:en:' + id] = { ...DEFAUTS[id], cible: { ...DEFAUTS[id].cible, destination: 'dc' } };
  const lire = lecteur(pages);
  for (const chemin of ['/sign-up', '/boat-parties-portimao']) {
    const r = await chargerPage({ chemin, lireReglage: lire });
    assert.equal(r.contenu.cible.lien, '/afro-plus-dc', chemin);
    assert.equal(r.contenu.cible.debut, (await chargerPage({ id: 'dc', lireReglage: lire })).contenu.debut);
  }
  const r404 = await chargerPage({ id: '404', lireReglage: lire });
  assert.equal(r404.contenu.cible.lien, '/afro-plus-dc');
});

test('fenêtre de sortie : la destination choisie passe en première suggestion', async () => {
  const { DEFAUTS } = await import('../netlify/functions/lib/site/defauts.gen.mjs');
  const lire = lecteur({ 'site:page:en:commun': { ...DEFAUTS.commun, sortie: { ...DEFAUTS.commun.sortie, destination: 'dc' } } });
  const c = await chargerCommun(lire, 'en', { maintenant: new Date('2026-12-14') });
  assert.equal(c.sortie.suggestions[0].href, '/afro-plus-dc');
  assert.ok(c.sortie.suggestions.length <= 3);
  assert.equal(new Set(c.sortie.suggestions.map(s => s.href)).size, c.sortie.suggestions.length);
});

test('fenêtre de sortie : suggestions sans lien ou sans texte écartées avant de garder 3', async () => {
  const { DEFAUTS } = await import('../netlify/functions/lib/site/defauts.gen.mjs');
  const sugg = [{ texte: 'A', href: '' }, { texte: '', href: '/x' }, { texte: 'B', href: '/b' }, { texte: 'C', href: '/c' }, { texte: 'Double', href: 'https://makenaevents.com/afro-plus-dc/' }];
  const lire = lecteur({ 'site:page:en:commun': { ...DEFAUTS.commun, sortie: { ...DEFAUTS.commun.sortie, destination: 'dc', suggestions: sugg } } });
  const c = await chargerCommun(lire, 'en', { maintenant: new Date('2026-12-14') });
  assert.deepEqual(c.sortie.suggestions.map(s => s.href), ['/afro-plus-dc', '/b', '/c']);
});
