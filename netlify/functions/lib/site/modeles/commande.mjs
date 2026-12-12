// Modèle « commande » : retour de paiement Stripe et page d'un billet (QR code).
// La page est la même pour tous : les billets sont chargés par le navigateur (commande.js), jamais mis en cache côté serveur.
import { echappe as e, lienSur } from '../echappe.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });

export const schema = [
  { cle: 'type', type: 'choix', requis: true, valeurs: ['merci', 'billet'], libelle: L('Page', 'Page'), aide: L('merci : après le paiement ; billet : un billet et son QR code.', 'merci: after payment; billet: one ticket and its QR code.') },
  T('etiquette', 'Petit texte au-dessus du titre', 'Small line above the title', { max: 60 }),
  T('titre', 'Titre pendant le chargement', 'Title while loading', { requis: true, max: 60 }),
  TL('sous_titre', 'Texte sous le titre', 'Text under the title', { max: 200 }),
  TL('aide', 'Aide (sous les billets)', 'Help (under the tickets)', { max: 300 }),
  { cle: 'bouton', type: 'groupe', libelle: L('Bouton', 'Button'), champs: [T('texte', 'Texte', 'Text', { requis: true, max: 40 }), { cle: 'href', type: 'lien', requis: true, libelle: L('Lien', 'Link') }] },
];

export function rendre(d, ctx) {
  return { sans_sortie: true,
    titre: `${d.titre} | ${ctx.marque.nom}`,
    description: d.sous_titre || d.titre,
    noindex: true,
    tete: '<link rel="stylesheet" href="/assets/site/commande.css"><script src="/assets/site/commande.js" defer></script>',
    classe: 'cmd',
    corps: `<section class="cmd-c" data-commande="${e(d.type)}"><div class="mk-wrap">
 ${d.etiquette ? `<p class="mk-mono cmd-k">${e(d.etiquette)}</p>` : ''}<h1 data-cmd-titre>${e(d.titre)}</h1>
 <p class="cmd-st" data-cmd-sous>${e(d.sous_titre || '')}</p>
 <p class="cmd-msg" data-cmd-message role="status" aria-live="polite"></p>
 <div class="cmd-res" data-cmd-resume hidden></div>
 <div class="cmd-g" data-cmd-billets${d.type === 'merci' ? ' hidden' : ''}></div>
 <div class="cmd-pied">${d.aide ? `<p>${e(d.aide)}</p>` : ''}${d.bouton && d.bouton.href ? `<a class="mk-btn mk-btn--org" href="${e(lienSur(d.bouton.href) || '/')}">${e(d.bouton.texte)}</a>` : ''}</div>
</div></section>`,
  };
}
