// Modèle « groupe » : paiement groupé, un lien par ami. Créer le groupe (depuis une ligne du panier) ou suivre qui a payé.
// La page est la même pour tous : le groupe est lu par le navigateur (groupe.js), jamais mis en cache côté serveur.
// Les textes sont dans Réglages › Textes › Paiement groupé.
import { echappe as e } from '../echappe.mjs';
import { th } from '../textes.mjs';

const L = (fr, en) => ({ fr, en });
export const schema = [
  { cle: 'titre', type: 'texte', requis: true, max: 60, libelle: L('Titre de l’onglet', 'Tab title'), aide: L('Les textes de la page sont dans Réglages › Textes › Paiement groupé.', 'Page texts are in Settings › Texts › Group payment.') },
];

export function rendre(d, ctx) {
  return { sans_sortie: true,
    titre: `${d.titre} | ${ctx.marque.nom}`,
    description: d.titre,
    noindex: true,
    tete: '<meta name="referrer" content="no-referrer"><link rel="stylesheet" href="/assets/site/groupe.css"><script src="/assets/site/groupe.js" defer></script>',
    classe: 'grp',
    corps: `<section class="grp-c"><div class="mk-wrap grp-w" data-groupe>
 <h1 class="grp-h" data-grp-titre>${th('groupe.titre')}</h1>
 <p class="grp-p" data-grp-intro></p>
 <p class="grp-msg" data-grp-msg role="status" aria-live="polite"></p>
 <div class="grp-z" data-grp-zone></div>
 <noscript><p class="grp-p">${e('Turn on JavaScript to see your group.')}</p></noscript>
</div></section>`,
  };
}
