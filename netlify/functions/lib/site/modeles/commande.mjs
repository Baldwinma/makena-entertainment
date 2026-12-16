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
  { cle: 'propositions', type: 'booleen', defaut: true, libelle: L('Après le paiement : soirées à ajouter (même destination, sinon la suivante)', 'After payment: nights to add (same destination, else the next one)') },
  { cle: 'partage', type: 'booleen', defaut: true, libelle: L('Après le paiement : partager l’event et venir entre amis', 'After payment: share the event and come with friends') },
  { cle: 'invitation', type: 'booleen', defaut: true, libelle: L('Après le paiement : lien d’invitation (soirée offerte, réglée dans Réglages › Invitations)', 'After payment: invite link (free night, set in Settings › Invitations)') },
  { cle: 'bouton', type: 'groupe', libelle: L('Bouton', 'Button'), champs: [T('texte', 'Texte', 'Text', { requis: true, max: 40 }), { cle: 'href', type: 'lien', requis: true, libelle: L('Lien', 'Link') }] },
];

const pied = d => `<div class="cmd-pied">${d.aide ? `<p>${e(d.aide)}</p>` : ''}${d.bouton && d.bouton.href ? `<a class="mk-btn mk-btn--org" href="${e(lienSur(d.bouton.href) || '/')}">${e(d.bouton.texte)}</a>` : ''}</div>`;

export function rendre(d, ctx) {
  return { sans_sortie: true,
    titre: `${d.titre} | ${ctx.marque.nom}`,
    description: d.sous_titre || d.titre,
    noindex: true,
    tete: '<link rel="stylesheet" href="/assets/site/commande.css"><script src="/assets/site/commande.js" defer></script>',
    classe: 'cmd',
    corps: d.type === 'merci' ? `<section class="cmd-c" data-commande="merci"><div class="mk-wrap">
 <div class="cmd-gauche">${d.etiquette ? `<p class="mk-mono cmd-k">${e(d.etiquette)}</p>` : ''}<h1 data-cmd-titre>${e(d.titre)}</h1>
 <p class="cmd-st" data-cmd-sous>${e(d.sous_titre || '')}</p>
 <p class="cmd-msg" data-cmd-message role="status" aria-live="polite"></p>
 <div class="cmd-tk" data-cmd-ticket hidden></div>
 <div class="cmd-g" id="cmd-billets" data-cmd-billets hidden></div></div>
 <div class="cmd-plus">${d.propositions !== false ? `<section class="cmd-of" data-cmd-offres aria-labelledby="cmd-of-t" hidden><div class="cmd-of-t"><h2 id="cmd-of-t" data-cmd-offre-titre></h2><a data-cmd-tout hidden></a></div><p class="cmd-fl" data-cmd-offre-fomo></p><ul class="cmd-rail" role="list" data-cmd-rail></ul></section>` : ''}
 ${d.partage !== false ? `<ul class="cmd-amis" role="list" data-cmd-amis hidden></ul>` : ''}
 ${d.invitation !== false ? '<div data-cmd-invit-zone></div>' : ''}</div>
 ${pied(d)}
</div></section>` : `<section class="cmd-c" data-commande="${e(d.type)}"><div class="mk-wrap">
 ${d.etiquette ? `<p class="mk-mono cmd-k">${e(d.etiquette)}</p>` : ''}<h1 data-cmd-titre>${e(d.titre)}</h1>
 <p class="cmd-st" data-cmd-sous>${e(d.sous_titre || '')}</p>
 <p class="cmd-msg" data-cmd-message role="status" aria-live="polite"></p>
 <div class="cmd-g" data-cmd-billets></div>
 ${d.type === 'billet' ? `<form class="cmd-rt" data-cmd-retrouver hidden novalidate><label for="cmd-rt-m" data-rt-label>Your email</label><div class="cmd-rt-l"><input id="cmd-rt-m" type="email" inputmode="email" autocomplete="email" spellcheck="false" autocapitalize="none" enterkeyhint="send" maxlength="254" required aria-describedby="cmd-rt-a"><button class="mk-btn mk-btn--org" type="submit" data-rt-bouton>Email me my tickets</button></div><p class="cmd-rt-a" id="cmd-rt-a" data-rt-aide>We send a link to each of your upcoming tickets to the email used at checkout.</p></form>` : ''}
 ${pied(d)}
</div></section>`,
  };
}
