// Derniers textes visibles ou lus par les lecteurs d'écran qui étaient figés dans le code : modifiables dans Réglages › Textes.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendrePage } from '../netlify/functions/lib/site/rendu.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { completer } from '../netlify/functions/lib/site/champs.mjs';

const commun = () => completer(MODELES.commun.schema, DEFAUTS.commun);
const page = (id, modele, textes) => rendrePage({ id, modele, chemin: '/x' }, completer(MODELES[modele].schema, DEFAUTS[id]), { commun: commun(), textes });
/* l'e-mail d'exemple est dans le champ de « Get on the list » (forme à champ, réglable dans l'admin) */
const accueilAChamp = textes => rendrePage({ id: 'accueil', modele: 'accueil', chemin: '/x' }, completer(MODELES.accueil.schema, { ...DEFAUTS.accueil, liste: { ...DEFAUTS.accueil.liste, ancien: true } }), { commun: commun(), textes });

test('valeurs par défaut inchangées', () => {
  const h = page('accueil', 'accueil');
  assert.match(h, /<nav aria-label="Main">/);
  assert.match(h, /aria-label="Footer"/);
  assert.match(h, /aria-label="Help"/);
  assert.match(accueilAChamp(), /placeholder="your@email.com"/);
});

test('textes du réglage repris : navigation, pied, aide, e-mail d’exemple, lien des guides', () => {
  const textes = { commun: { nav_principale: 'Navigation', nav_pied: 'Plan', nav_aide: 'Infos', email_exemple: 'toi@mail.fr' }, pages: { voir_soiree: 'Voir la soirée →' } };
  const h = page('accueil', 'accueil', textes);
  assert.match(h, /<nav aria-label="Navigation">/);
  assert.match(h, /aria-label="Plan"/);
  assert.match(h, /aria-label="Infos"/);
  assert.match(accueilAChamp(textes), /placeholder="toi@mail.fr"/);
  /* guide avec une carte saisie à la main et liée (les guides de Portimão reprennent désormais les soirées de la destination) */
  const g0 = DEFAUTS['guide-pool'] || Object.values(DEFAUTS).find(d => d && d.cible && Array.isArray(d.sections));
  const guide = completer(MODELES.guide.schema, { ...g0, sections: [{ titre: 'Soirées', texte: '', cartes: [{ nom: 'Pool', quand: 'Jun 6', type: 'jour', lien: '/events/x' }] }] });
  const h2 = rendrePage({ id: 'g', modele: 'guide', chemin: '/x' }, guide, { commun: commun(), textes });
  assert.match(h2, /Voir la soirée →/);
  assert.doesNotMatch(h2, /See the party/);
});
