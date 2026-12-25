// Catalogue des modèles de page : { id: { schema, rendre } }. Chaque schéma reçoit les champs SEO communs.
import * as festival from './festival.mjs';
import * as simple from './simple.mjs';
import * as accueil from './accueil.mjs';
import * as commun from './commun.mjs';
import * as evenement from './evenement.mjs';
import * as voyage from './voyage.mjs';
import * as voyages from './voyages.mjs';
import * as guide from './guide.mjs';
import * as formulaire from './formulaire.mjs';
import * as commande from './commande.mjs';
import * as reservation from './reservation.mjs';
import * as groupe from './groupe.mjs';
import * as liens from './liens.mjs';

const L = (fr, en) => ({ fr, en });
export const SEO = [
  { cle: 'seo_titre', type: 'texte', max: 70, libelle: L('Titre Google (facultatif)', 'Google title (optional)'), aide: L('60 caractères environ. Vide : titre automatique.', 'About 60 characters. Empty: automatic title.') },
  { cle: 'seo_description', type: 'texte', max: 170, libelle: L('Description Google (facultatif)', 'Google description (optional)'), aide: L('150 caractères environ. Vide : description automatique.', 'About 150 characters. Empty: automatic description.') },
  { cle: 'seo_image', type: 'image', libelle: L('Image de partage (facultatif)', 'Share image (optional)'), aide: L('1200×630, affichée quand le lien est partagé (WhatsApp, Instagram…). Vide : photo de la page.', '1200×630, shown when the link is shared (WhatsApp, Instagram…). Empty: the page photo.') },
];
/* Champs techniques, réglés une fois : l'éditeur les range dans « Avancé », après le contenu. */
const AVANCE = {
  accueil: ['image_partage', 'image_partage_alt', 'galerie_etiquette'],
  festival: ['slug', 'pays', 'code_pays', 'region', 'image_partage', 'inscription', 'inscription_formulaire', 'notif_choix', 'galerie_etiquette'],
  evenement: ['slug', 'pays', 'code_pays', 'ville_google', 'region', 'billet_id', 'billets', 'inscription', 'inscription_formulaire', 'notif_choix'],
  voyage: ['slug', 'pays', 'code_pays', 'inscription_formulaire', 'notif_choix', 'galerie_etiquette'],
  guide: ['slug'], formulaire: ['type', 'slug', 'ancre'], reservation: ['slug', 'sejour', 'groupe'], simple: ['indexer'], liens: ['indexer'],
};
const avecSeo = (m, id) => ({ ...m, schema: [...m.schema.map(c => (AVANCE[id]?.includes(c.cle) ? { ...c, avance: true } : c)), ...SEO] });

/* commun n'est pas une page : il n'a pas de champs SEO et n'a pas de chemin. */
export const MODELES = { accueil: avecSeo(accueil, 'accueil'), festival: avecSeo(festival, 'festival'), simple: avecSeo(simple, 'simple'), evenement: avecSeo(evenement, 'evenement'), voyage: avecSeo(voyage, 'voyage'), voyages: avecSeo(voyages, 'voyages'), guide: avecSeo(guide, 'guide'), formulaire: avecSeo(formulaire, 'formulaire'), reservation: avecSeo(reservation, 'reservation'), liens: avecSeo(liens, 'liens'), commande, groupe, commun };
