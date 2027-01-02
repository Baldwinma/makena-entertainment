// Menu, accueil et offres ne lisent pas les pages soirée quand ils n'ont besoin que des dates et photos des destinations.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargerCommun, chargerDestinations, chargerPage } from '../netlify/functions/lib/site/contenu.mjs';
import { INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';

const soirees = new Set(INDEX.filter(p => p.modele === 'evenement').map(p => p.id));
function compteur() {
  const lus = [];
  const lire = async k => { lus.push(k); return null; };
  return { lire, soirees: () => lus.filter(k => soirees.has(k.split(':').pop())) };
}

test('menu (chargerCommun) et destinations : aucune page soirée lue', async () => {
  const c = compteur();
  await chargerCommun(c.lire, 'en', { maintenant: new Date('2026-12-14') });
  await chargerDestinations(c.lire, { maintenant: new Date('2026-12-14') });
  assert.deepEqual(c.soirees(), []);
});

test('accueil : aucune page soirée lue', async () => {
  const c = compteur();
  await chargerPage({ chemin: '/', lireReglage: c.lire });
  assert.deepEqual(c.soirees(), []);
});

test('page destination : ses soirées sont lues une seule fois chacune', async () => {
  const c = compteur();
  await chargerPage({ chemin: '/portimao', lireReglage: c.lire });
  const l = c.soirees();
  assert.ok(l.length > 0);
  assert.equal(l.length, new Set(l).size);
});
