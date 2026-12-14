// Prix en dollars US par défaut ; euro possible (billets d'une soirée en Europe). Un panier reste dans une seule devise.
// Schéma des billets ajoutés dans l'admin (clé app_settings « site:billets ») : sert au formulaire et à la validation.
const L = (fr, en) => ({ fr, en });
export const SCHEMA_BILLETS = [{
  cle: 'billets', type: 'liste', unique: 'id', libelle: L('Billets ajoutés dans l’admin', 'Tickets added in the admin'),
  aide: L('Ils s’ajoutent aux billets existants sans les changer. Mettez l’identifiant dans le champ « Billet » des tarifs d’une page pour le vendre.', 'They add to the existing tickets without changing them. Put the id in the “Ticket” field of a page’s prices to sell it.'),
  champs: [
    { cle: 'id', type: 'texte', requis: true, max: 65, motif: '^site_[a-z0-9_]{1,60}$', libelle: L('Identifiant (site_…)', 'Id (site_…)'), aide: L('Ex. site_dc_sunset_brunch : minuscules, chiffres, « _ ». Ne plus le changer après la première vente.', 'E.g. site_dc_sunset_brunch: lowercase, digits, “_”. Never change it after the first sale.') },
    { cle: 'nom', type: 'texte', requis: true, max: 200, libelle: L('Nom sur le billet et chez Stripe', 'Name on the ticket and in Stripe'), aide: L('Différent des billets existants. Ne plus le changer après la première vente : les places vendues sont comptées par nom.', 'Different from existing tickets. Never change it after the first sale: sold seats are counted by name.') },
    { cle: 'description', type: 'texte_long', max: 1000, libelle: L('Description', 'Description') },
    { cle: 'devise', type: 'choix', valeurs: ['usd', 'eur'], defaut: 'usd', libelle: L('Devise des prix', 'Price currency'), aide: L('usd : dollars, eur : euros. Prenez la devise des autres billets de la page (Portimão : eur).', 'usd: dollars, eur: euros. Use the currency of the page’s other tickets (Portimão: eur).') },
    { cle: 'date', type: 'date', requis: true, libelle: L('Date', 'Date') },
    { cle: 'heure', type: 'texte', max: 80, libelle: L('Horaires affichés', 'Times shown'), aide: L('Ex. 10:00 PM - 3:00 AM', 'E.g. 10:00 PM - 3:00 AM') },
    { cle: 'lieu', type: 'texte', max: 200, libelle: L('Lieu', 'Venue') },
    { cle: 'actif', type: 'booleen', libelle: L('En vente', 'On sale'), aide: L('Décoché : le billet s’affiche « Sold out ».', 'Unchecked: the ticket shows “Sold out”.') },
    { cle: 'inclut', type: 'liste', unique: 'billet', libelle: L('Pass : soirées incluses (vide : billet d’une seule soirée)', 'Pass: parties included (empty: single-party ticket)'),
      aide: L('Au moins deux identifiants de billets d’une soirée (ex. dc_welcome_party ou site_…). L’acheteur reçoit un billet par soirée et le pass compte dans les commandes de chacune.', 'At least two single-party ticket ids (e.g. dc_welcome_party or site_…). The buyer gets one ticket per party and the pass counts in each party’s orders.'),
      champs: [{ cle: 'billet', type: 'texte', requis: true, max: 65, motif: '^[a-z0-9_]{1,65}$', libelle: L('Identifiant du billet de la soirée', 'Party ticket id') }] },
    { cle: 'paliers', type: 'liste', requis: true, libelle: L('Paliers de prix (dans l’ordre de vente)', 'Price tiers (in selling order)'), champs: [
      { cle: 'id', type: 'texte', max: 40, motif: '^tier_[0-9]{1,6}$', libelle: L('Code du palier (automatique)', 'Tier code (automatic)'), aide: L('Rempli à l’enregistrement. Ne pas modifier : il relie le palier à ses ventes et à son prix.', 'Filled in on save. Do not edit: it links the tier to its sales and price.') },
      { cle: 'nom', type: 'texte', requis: true, max: 80, libelle: L('Nom du palier', 'Tier name') },
      { cle: 'prix', type: 'nombre', requis: true, libelle: L('Prix (ex. 25 ou 35.50)', 'Price (e.g. 25 or 35.50)') },
      { cle: 'capacite', type: 'nombre', libelle: L('Places (vide : illimité)', 'Seats (empty: unlimited)') },
      { cle: 'seuil', type: 'nombre', defaut: 10, libelle: L('« Plus que X places » à partir de', '“Only X left” from') },
    ] },
  ],
}];
