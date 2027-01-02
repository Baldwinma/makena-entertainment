/* Accueil automatique : chaque destination publiée (page festival) donne sa carte « Coming up ».
   Ville, dates, photo, étiquette, vente et fiche Google viennent de la page destination (une seule saisie).
   La liste de l'accueil ne garde que les annonces : destinations sans page (Berlin, Londres…). */
import { normaliser, venteLiee } from './contenu.mjs';
import { dernierJour } from './dates-passees.mjs';

const SITE = /^https?:\/\/(www\.)?makenaevents\.com(\/|$)/i;
const chemin = h => normaliser(String(h || '').replace(SITE, '/'));
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Carte d'une destination ; `ancienne` (ligne saisie avant, même lien) ne sert qu'aux réglages de carte encore vides. */
function carte(d, ancienne = {}, auj) {
  const k = d.carte || {}, a = ancienne || {};
  const seo = a.seo && a.seo.nom ? a.seo : {};
  return {
    id: d._id, ville: d.ville, court: k.ville_courte || a.court || '', debut: d.debut, fin: d.fin || null,
    sous_titre: d.etiquette || a.sous_titre || d.titre || '', photo: d.photo_haut,
    couleur: k.couleur || a.couleur || 'orange', vedette: k.couleur ? !!k.vedette : (a.vedette ?? !!k.vedette),
    billets: 'auto', ouverture: '', etiquette: a.etiquette || '',
    bouton: { texte: k.bouton || a.bouton?.texte || 'See the week →', href: d._chemin },
    seo: { nom: seo.nom || d.titre || d.ville, description: seo.description || d.accroche || '', lieu: seo.lieu || d.ville, ville: d.ville, region: d.region || '', pays: d.code_pays || '' },
    ...venteLiee({}, d, auj),
  };
}

/** Contenu de l'accueil avec les cartes des destinations (à venir) et les annonces, triées par date. */
export function accueilAuto(contenu, destinations, auj = new Date().toISOString().slice(0, 10)) {
  const liste = Array.isArray(contenu.evenements) ? contenu.evenements : [];
  const toutes = Object.values(destinations || {}).filter(d => d && d._modele === 'festival' && DATE.test(d.debut || ''));
  const pages = toutes.filter(d => !d.carte?.masquer);
  /* Une ligne appartient à une destination par son lien (adresse actuelle ou ancienne, ex. /afronation → /portimao)
     ou par son identifiant : elle ne fait jamais de seconde carte, et une destination masquée ne revient pas par elle. */
  const parChemin = new Map(toutes.flatMap(d => [d._chemin, ...(d._anciens || [])].filter(Boolean).map(c => [normaliser(c), d._chemin])));
  const parId = new Map(toutes.map(d => [d._id, d._chemin]));
  const destination = e => parChemin.get(chemin(e?.bouton?.href)) || parId.get(e?.id);
  const annonces = liste.filter(e => !destination(e) && (dernierJour(e) || auj) >= auj); /* une annonce passée s'efface seule */
  const anciennes = new Map(liste.filter(e => destination(e)).map(e => [destination(e), e]));
  const avenir = pages.filter(d => (d.fin || d.debut) >= auj && d.statut !== 'passe').map(d => carte(d, anciennes.get(d._chemin), auj));
  const evenements = [...annonces, ...avenir].sort((x, y) => String(x.debut || '').localeCompare(String(y.debut || '')));
  const p = contenu.prochain || {};
  const voulu = (p.destination && destinations?.[p.destination]?._id) || p.evenement || '';
  const id = evenements.some(e => e.id === voulu) ? voulu : (evenements[0]?.id || ''); /* masquée ou passée : la suivante */
  return { ...contenu, evenements, prochain: { ...p, evenement: id, photo: evenements.some(e => e.id === id && avenir.includes(e)) ? '' : (p.photo || '') } };
}
