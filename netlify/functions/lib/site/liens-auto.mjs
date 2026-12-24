/* Page Liens (/links) : chaque destination et voyage publié donne sa ligne ; la première en vente passe en vedette.
   Les réglages saisis dans l'Admin ne changent que l'affichage sur /links (champ vide = valeur de la page). */
import { periodeCourte, horaire, jour, MOIS, JOURS } from './format.mjs';
import catalogue from '../ticket-catalog.js';
import { programmeAuto } from './programme-auto.mjs';
import { lienSur } from './echappe.mjs';
import { NOMBRE_SOIREES, MAX_SOIREES } from './liens-reglages.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const plein = v => typeof v === 'string' && v.trim() !== '';
const photosDe = l => (Array.isArray(l) ? l.map(p => (typeof p === 'string' ? p : p && p.image)).filter(plein) : []);
const datesDe = (debut, fin) => (DATE.test(debut || '') ? `${periodeCourte(debut, fin)}, ${String(fin || debut).slice(0, 4)}` : '');

/* photos au format 3/4 du dépôt, prises quand l'Admin n'en a pas choisi */
const VERTICALES = { portimao: 'images/liens/portimao.webp', paris: 'images/liens/paris.webp', dc: 'images/liens/dc.webp', jamaica: 'images/liens/jamaica.webp' };
/* les visuels provisoires de Portimão 2027 sont des titres écrits, illisibles en vignette : même soirée, en photo */
const PROVISOIRE = /^\/?images\/festival\/portimao-2027\/([\w-]+\.webp)$/;
const photoSoiree = u => String(u || '').replace(PROVISOIRE, 'images/liens/soirees/$1');
const BOUTONS = { en_vente: 'Get tickets', prevenir: 'Get notified', liste: 'Join the list', voyage: 'See the trip' };

/** Vente à ce jour : « ouvert », « apercu » (prix montrés, achat fermé) ou « cache » (ni prix ni achat). */
function venteDe(d, auj, ouverture = d.ouverture) {
  const annonce = d.statut === 'annonce' || d.statut === 'annonce_cache';
  const date = DATE.test(ouverture || '') ? ouverture : '';
  if (d.statut === 'en_vente' || (annonce && date && date <= auj)) return date && date > auj ? 'apercu' : 'ouvert';
  return d.statut === 'annonce' ? 'apercu' : 'cache';
}

/** Plus petit prix des releases du billet (catalogue du serveur), ou null. */
function prixDe(id) {
  const b = plein(id) && catalogue.getTicketDefinition(id);
  const montants = b ? catalogue.getTicketTiers(b).map(t => t.amount).filter(Number.isFinite) : [];
  return montants.length ? { prix: Math.min(...montants), devise: b.currency || 'eur' } : null;
}

function soiree(ev, d, auj) {
  const [, m, j] = String(ev.date).split('-');
  const vente = venteDe(d, auj, ev.ouverture || d.ouverture);
  const p = vente === 'cache' ? null : prixDe(ev.billet_id);
  return { id: ev.id, jour: j, mois: MOIS[Number(m) - 1].toUpperCase(), nom: ev.nom || '', horaire: horaire(ev), lien: lienSur(ev.page) || `${d._chemin}#programme`,
    date: ev.date, quand: `${JOURS[jour(ev.date).js]}, ${MOIS[Number(m) - 1]} ${Number(j)}`, photo: photoSoiree(ev.photo),
    enVente: vente === 'ouvert', billet: p ? ev.billet_id : '', prix: p ? p.prix : null, devise: p ? p.devise : '' };
}

/** Pass de la destination : nombre de soirées (0 = toutes) et prix, lus dans le catalogue du serveur. */
function passesDe(d, total) {
  return ((d.packages && d.packages.liste) || []).filter(p => plein(p?.nom)).map(p => {
    const def = plein(p.billet_id) ? catalogue.getTicketDefinition(p.billet_id) : null, prix = prixDe(p.billet_id);
    const toutes = !!def?.toutes;
    return { id: p.billet_id || p.nom, nom: p.nom.replace(/\s+pass$/i, ''), toutes, nombre: toutes ? total : def?.choix?.nombre || 0,
      billet: prix ? p.billet_id : '', prix: prix ? prix.prix : null, devise: prix ? prix.devise : '', or: p.palette === 'or', vedette: p.vedette === true };
  });
}

function ligne(d, r, soirees, auj, textes) {
  const festival = d._modele === 'festival';
  const nom = plein(r.nom) ? r.nom : (festival ? d.ville : (d.titre || d.lieu)) || '';
  const fin = d.fin || d.debut;
  const passe = fin < auj || d.statut === 'passe';
  const programme = festival ? programmeAuto(d, [d._chemin, ...(d._anciens || [])], soirees || {}).filter(ev => ev && ev.id && DATE.test(ev.date || '')) : [];
  const possibles = programme.filter(ev => ev.date >= auj).map(ev => soiree(ev, d, auj));
  const etoiles = Array.isArray(r.avant) ? r.avant : [];
  const photos = photosDe(r.photos), page = [festival ? d.photo_haut : d.photo].filter(plein);
  const vente = venteDe(d, auj), enVente = vente === 'ouvert';
  /* le prix d'appel vient d'un seul catalogue de devise : celle de la première soirée en vente */
  const ouvertes = possibles.filter(s => s.enVente && s.prix != null), memes = ouvertes.filter(s => s.devise === ouvertes[0].devise);
  const tousPasses = festival && vente !== 'cache' ? passesDe(d, programme.length) : [], masques = Array.isArray(r.passes_masques) ? r.passes_masques : [];
  const etat = enVente ? (festival ? 'en_vente' : 'voyage') : festival ? 'prevenir' : d.statut === 'interet' ? 'liste' : 'voyage';
  const lien = lienSur(r.lien) || d._chemin;
  return {
    ref: d._id, auto: true, modele: d._modele, debut: d.debut, fin, ouverture: d.ouverture || null, nom,
    dates: plein(r.dates) ? r.dates : datesDe(d.debut, d.fin),
    sous_titre: r.sous_titre || '',
    photos: photos.length ? photos : page,
    photo: photos[0] || (Object.hasOwn(VERTICALES, d._id) ? VERTICALES[d._id] : page[0]) || '',
    partage: d.image_partage || '',
    lien,
    billets: lienSur(r.lien) || (possibles.length ? `${d._chemin}#programme` : d._chemin),
    bouton: plein(r.bouton) ? r.bouton : textes?.[etat] || BOUTONS[etat],
    enVente, prix: memes.length ? Math.min(...memes.map(s => s.prix)) : null, devise: memes[0]?.devise || '', billets_prix: memes.map(s => s.billet),
    passes: tousPasses.filter(p => !masques.includes(p.id)), passes_possibles: tousPasses.map(({ id, nom: n }) => ({ id, nom: n })),
    lien_passes: `${d._chemin}#passes`,
    /* soirées ★ de l'Admin, dans l'ordre choisi ; composerLiens complète avec les prochaines */
    avant: etoiles.map(id => possibles.find(s => s.id === id)).filter(Boolean), possibles,
    visible: r.visible !== false && !passe,
    valide: r.valide === true, passe, absente: false,
    ordre: Number.isFinite(r.ordre) ? r.ordre : null,
  };
}

function annonce(a, i) {
  return {
    ref: `annonce-${i}`, auto: false, modele: 'annonce', debut: DATE.test(a.debut || '') ? a.debut : '', nom: a.nom || '',
    dates: a.dates || datesDe(a.debut, a.fin), sous_titre: a.sous_titre || '', photos: photosDe(a.photos), photo: photosDe(a.photos)[0] || '',
    lien: lienSur(a.lien) || '', bouton: a.bouton || '', avant: [], possibles: [],
    visible: a.visible !== false && !!lienSur(a.lien), valide: a.valide === true, passe: false, absente: false,
    ordre: Number.isFinite(a.ordre) ? a.ordre : null,
  };
}

const parOrdre = (a, b) => (a.ordre ?? Infinity) - (b.ordre ?? Infinity) || String(a.debut || '9').localeCompare(String(b.debut || '9'));

function liens(liste, tout) {
  const l = (Array.isArray(liste) ? liste : []).filter(Boolean).map(x => ({ ...x, url: lienSur(x.url) || '' }));
  return tout ? l : l.filter(x => x.url && x.visible !== false && x.valide === true);
}

/**
 * contenu : page Liens (réglages Admin) ; pages : pages festival/voyage publiées (pagesLiees) ;
 * soirees : pages soirée publiées ; auj : 'YYYY-MM-DD'. `tout` : l'Admin voit aussi les lignes masquées, passées, absentes.
 */
export function liensAuto(contenu, pages, soirees, auj = new Date().toISOString().slice(0, 10), { tout = false } = {}) {
  const c = contenu || {};
  const reglages = (Array.isArray(c.destinations) ? c.destinations : []).filter(r => r && plein(r.ref));
  const parRef = new Map(reglages.map(r => [r.ref, r]));
  const sources = Object.values(pages || {}).filter(d => d && (d._modele === 'festival' || d._modele === 'voyage') && d._id && DATE.test(d.debut || ''));
  const vues = new Set(sources.map(d => d._id));
  const auto = sources.map(d => ligne(d, parRef.get(d._id) || {}, soirees, auj, c.textes));
  const absentes = reglages.filter(r => !vues.has(r.ref)).map(r => ({
    ref: r.ref, auto: true, modele: '', debut: '', nom: r.nom || r.ref, dates: r.dates || '', sous_titre: r.sous_titre || '',
    photos: photosDe(r.photos), lien: lienSur(r.lien) || '', bouton: r.bouton || '', avant: [], possibles: [],
    visible: false, valide: r.valide === true, passe: false, absente: true, ordre: Number.isFinite(r.ordre) ? r.ordre : null }));
  const annonces = (Array.isArray(c.annonces) ? c.annonces : []).filter(Boolean).map(annonce);
  const toutes = [...auto, ...annonces, ...(tout ? absentes : [])].sort(parOrdre);
  const destinations = tout ? toutes : toutes.filter(d => d.visible && (d.auto || d.valide));
  return { destinations, externes: liens(c.externes, tout), reseaux: liens(c.reseaux, tout), groupes: liens(c.groupes, tout) };
}

const estWhatsapp = x => /^https?:\/\/(?:[\w-]+\.)?(?:whatsapp\.com|wa\.me)\//i.test(x.url);

/** Page affichée, à partir des lignes : une vedette (première en vente, sinon première avec des soirées), les soirées (toutes les ★ d'abord,
 *  complétées par les prochaines de la vedette jusqu'au nombre choisi), les autres lieux, les groupes (sans groupe saisi : les liens WhatsApp externes), et rien de répété. */
export function composerLiens({ destinations = [], externes = [], reseaux = [], groupes = [] } = {}, nombre = NOMBRE_SOIREES) {
  const auto = destinations.filter(d => d.auto);
  const vedette = auto.find(d => d.enVente && d.prix != null) || auto.find(d => d.enVente) || auto.find(d => d.possibles.length) || auto[0] || null;
  const voulu = Number.isFinite(nombre) && nombre >= 1 ? Math.min(MAX_SOIREES, Math.floor(nombre)) : NOMBRE_SOIREES;
  const libres = Math.max(0, voulu - auto.reduce((n, d) => n + d.avant.length, 0));
  const ajoutees = vedette ? vedette.possibles.filter(s => !vedette.avant.includes(s)).slice(0, libres) : [];
  const soirees = vedette ? [...vedette.avant, ...auto.filter(d => d !== vedette).flatMap(d => d.avant), ...ajoutees] : [];
  const enBas = new Set(reseaux.map(x => x.url));
  const chats = groupes.length ? groupes : externes.filter(estWhatsapp).slice(0, 1);
  const pris = new Set([...enBas, ...chats.map(x => x.url)]);
  return { vedette, soirees, lieux: destinations.filter(d => d !== vedette), groupes: chats, externes: externes.filter(x => !pris.has(x.url)), reseaux };
}
