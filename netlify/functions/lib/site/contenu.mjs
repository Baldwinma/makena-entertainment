// Trouve la page d'un chemin et son contenu : brouillon (aperçu) → publié (app_settings) → défaut du dépôt.
import { INDEX, DEFAUTS } from './defauts.gen.mjs';
import { accueilAuto } from './accueil-auto.mjs';
import { MODELES } from './modeles/index.mjs';
import { completer, sansMasques } from './champs.mjs';
import { periodeCourte, prixBillet } from './format.mjs';
import { imageSure } from './echappe.mjs';
import catalogue from '../ticket-catalog.js';
import fins from '../fin-releases.js';
import siteTickets from '../site-tickets.js';
import { reduite } from './reduite.mjs';
import fenetre from '../fenetre-paiement.js';
import { programmeAuto } from './programme-auto.mjs';
import { guideAuto, besoinProgramme } from './guide-auto.mjs';
import { voyagesAuto } from './voyages-auto.mjs';
import { voyagesAccueil } from './voyages-accueil.mjs';
import { cibleAuto, suggestionDe } from './cible-auto.mjs';
import { lienNotif, enVenteAujourdhui } from './modeles/festival.mjs';
import { liensAuto } from './liens-auto.mjs';
import { statutDuJour, destinationAVenir, dernierJour } from './dates-passees.mjs';

export const BASE = 'https://makenaevents.com';
export const cle = { index: 'site:index', page: (l, id) => `site:page:${l}:${id}`, brouillon: (l, id) => `site:brouillon:${l}:${id}`, historique: (l, id) => `site:historique:${l}:${id}` };

async function lireJson(lireReglage, k) {
  try {
    const v = await lireReglage(k);
    return v == null ? null : JSON.parse(v);
  } catch {
    return null; // base en panne ou valeur illisible : on se rabat sur la suite
  }
}

export function normaliser(chemin) {
  let c = String(chemin || '/').split(/[?#]/)[0].replace(/\/{2,}/g, '/');
  if (c.endsWith('.html')) c = c.slice(0, -5);
  if (c.endsWith('/index')) c = c.slice(0, -5);
  if (c.length > 1 && c.endsWith('/')) c = c.slice(0, -1);
  return c || '/';
}

export async function lireIndex(lireReglage) {
  const i = await lireJson(lireReglage, cle.index);
  return Array.isArray(i) && i.every(p => p && p.id && p.modele && p.chemin) ? i : INDEX;
}

/** { page, contenu } ou null. `id` permet de charger une page sans passer par son chemin (404, admin). */
/** Page enregistrée avant l'arrivée de la photo et des choix du billet Get notified : ceux du dépôt. Vidé dans l'admin : reste vide. */
/** VIP des pages enregistrées : la liste d'avantages d'origine, jamais retouchée, prend celle du dépôt ; dans une liste
 *  retouchée, seule la phrase fausse est corrigée (le VIP reçoit un seul code, valable une fois à chaque soirée). */
const VIP_FAUX = 'One QR code per party, sent by email', VIP_JUSTE = 'One QR code for the whole week';
const VIP_ORIGINE = `All 13 parties, zero exceptions\n${VIP_FAUX}\nNo picking: just show up`;
export function avecCodeVip(contenu, depot) {
  const l = contenu?.packages?.liste;
  if (!Array.isArray(l) || !l.some(p => String(p?.avantages || '').includes(VIP_FAUX))) return contenu;
  const neuf = p => (depot?.packages?.liste || []).find(x => x.billet_id === p?.billet_id)?.avantages;
  const juste = p => { const a = String(p?.avantages || ''); return (a.trim() === VIP_ORIGINE && neuf(p)) || a.replace(VIP_FAUX, VIP_JUSTE); };
  return { ...contenu, packages: { ...contenu.packages, liste: l.map(p => ({ ...p, avantages: juste(p) })) } };
}
/** FAQ enregistrée qui promet encore les 10% du bloc du pied de page, masqué par défaut : la réponse du dépôt. */
const DIX = 'Join the guest list at the bottom of any page to get 10% off your first party. Ambassadors also share their own code.';
const SANS_DIX = 'Passes cost less per party than single tickets. Ambassadors also share their own code.';
const sansDix = contenu => { const t = JSON.stringify(contenu); return t && t.includes(DIX) ? JSON.parse(t.replaceAll(DIX, SANS_DIX)) : contenu; };
export function avecNotif(page, contenu) {
  const depot = page.modele === 'festival' && DEFAUTS[page.id];
  if (!depot) return sansDix(contenu);
  const manque = ['notif_photo', 'notif_choix'].filter(k => contenu[k] === undefined && depot[k]);
  const juste = avecCodeVip(contenu, depot);
  return manque.length ? { ...juste, ...Object.fromEntries(manque.map(k => [k, depot[k]])) } : juste;
}
/** Adresse d'aujourd'hui d'un lien interne : la page a pu déménager (champ `anciens` de l'index). */
export function adresseActuelle(lien, index) {
  const interne = String(lien || '').replace(/^https?:\/\/(www\.)?makenaevents\.com(?=\/|$)/i, '') || '/';
  if (!interne.startsWith('/')) return String(lien);
  const c = normaliser(interne);
  if (index.some(p => p.chemin === c && p.statut === 'publie')) return c;
  return index.find(p => p.statut === 'publie' && Array.isArray(p.anciens) && p.anciens.some(a => normaliser(a) === c))?.chemin || c;
}
const signUp = lien => !lien || lien === '/sign-up';

export async function chargerPage({ chemin, id, langue = 'en', apercu = false, lireReglage, sansLiens = false, contenuForce = null, suivre = false }) {
  const index = await lireIndex(lireReglage);
  /* suivre : lien écrit avant un changement d'adresse */
  const c = chemin && (suivre ? adresseActuelle(chemin, index) : normaliser(chemin));
  const page = index.find(p => (id ? p.id === id : p.chemin === c) && (p.statut === 'publie' || (apercu && p.statut !== 'archive')));
  if (!page || !MODELES[page.modele]) return null;
  const langues = langue === 'en' ? ['en'] : [langue, 'en'];
  /* aperçu en direct de l'éditeur : contenu en cours de saisie, jamais enregistré */
  let contenu = contenuForce && typeof contenuForce === 'object' && !Array.isArray(contenuForce) ? contenuForce : null;
  for (const l of contenu ? [] : langues) {
    if (apercu) contenu = await lireJson(lireReglage, cle.brouillon(l, page.id));
    contenu = contenu || await lireJson(lireReglage, cle.page(l, page.id));
    if (contenu) break;
  }
  contenu = contenu || DEFAUTS[page.id];
  if (!contenu || typeof contenu !== 'object') return null;
  /* masqué dans l'admin : absent du site ; date passée : statut « passé » */
  const complet = statutDuJour(page.modele, sansMasques(MODELES[page.modele].schema, completer(MODELES[page.modele].schema, avecNotif(page, contenu))));
  if (sansLiens) return { page, contenu: complet };
  await chargerFins(lireReglage); /* prix encore ouverts (« From … », release en cours) */
  if (page.modele === 'accueil') {
    const auto = accueilAuto(complet, await pagesLiees(lireReglage, ['festival'], { index })); /* Coming up : une carte par destination publiée */
    if (auto.voyages_afficher) Object.assign(auto, voyagesAccueil(auto, await pagesLiees(lireReglage, ['voyage'], { index }).catch(() => ({})))); /* Group trips, si allumé */
    return { page, contenu: await chiffresAuto(await datesLiees(auto, index, lireReglage), index, lireReglage) };
  }
  if (complet.cible && complet.cible.destination && ['guide', 'formulaire', 'simple'].includes(page.modele)) {
    /* carte « prochain événement » : la destination choisie fait foi (dates, titre, photo, lien) */
    /* finie : la prochaine prend la place ; un guide garde la sienne (ses textes parlent d'elle) */
    const voulue = await destinationLiee(complet.cible.destination, lireReglage, index);
    const d = page.modele === 'guide' ? voulue : await aVenir(voulue, lireReglage, index);
    if (voulue && !d) complet.cible = null;
    if (d) {
      /* lieu et description de la photo saisis pour l'ancienne : ceux de la nouvelle */
      complet.cible = cibleAuto(voulue && d._id !== voulue._id ? { ...complet.cible, lieu: '', photo_alt: '' } : complet.cible, d);
      if (signUp(complet.cible.inscription)) complet.cible.inscription = lienNotif(d, d._chemin) || complet.cible.inscription;
    }
  }
  if (page.modele === 'guide') return { page, contenu: await festivalLie(complet, lireReglage) };
  if (page.modele === 'festival') {
    /* programme : les pages soirée publiées qui citent cette destination (une page illisible est ignorée) */
    const soirees = await pagesLiees(lireReglage, ['evenement'], { index }).catch(() => ({}));
    return { page, contenu: { ...complet, evenements: programmeAuto(complet, [page.chemin, ...(page.anciens || [])], soirees) } };
  }
  if (page.modele === 'evenement' && complet.statut === 'passe' && !complet.inscription_formulaire && signUp(complet.inscription)) {
    /* soirée passée : Get notified ouvre le billet de sa destination, pour la prochaine édition */
    const parent = String(complet.festival?.lien || '').split('#')[0], p = index.find(x => x.modele === 'festival' && (x.chemin === parent || (x.anciens || []).includes(parent)));
    const d = p && await destinationLiee(p.id, lireReglage, index);
    if (d) complet._notif = lienNotif(d, d._chemin);
  }
  if (page.modele === 'evenement' && complet.landing === true) return { page, contenu: await landingLiee(complet, lireReglage, index) };
  if (page.modele === 'liens') {
    /* /links : destinations et voyages publiés + soirées ★ (une page illisible est ignorée) */
    const [pages, soirees] = await Promise.all([pagesLiees(lireReglage, ['festival', 'voyage'], { index }).catch(() => ({})), pagesLiees(lireReglage, ['evenement'], { index }).catch(() => ({}))]);
    return { page, contenu: { ...complet, _lignes: liensAuto(complet, pages, soirees) } };
  }
  if (page.modele === 'voyages') {
    /* /trips (et le menu Trips) : dates et statut repris des pages voyage publiées, voyages absents ajoutés */
    const voyages = await pagesLiees(lireReglage, ['voyage'], { index }).catch(() => ({}));
    return { page, contenu: { ...complet, voyages: voyagesAuto(complet, voyages) } };
  }
  return { page, contenu: complet };
}

/** Pages publiées des modèles donnés : identifiant → contenu complété, avec _id, _chemin et _modele.
 *  Sert aux pages qui reprennent une autre page (une seule saisie) ; une page illisible est ignorée. */
export async function pagesLiees(lireReglage, modeles, { index } = {}) {
  const ix = index || await lireIndex(lireReglage);
  const pages = ix.filter(p => modeles.includes(p.modele) && p.statut === 'publie');
  const lus = await Promise.all(pages.map(p => chargerPage({ id: p.id, lireReglage, sansLiens: true }).catch(() => null)));
  return Object.fromEntries(lus.filter(Boolean).map(({ page, contenu }) => [page.id, { ...contenu, _id: page.id, _chemin: page.chemin, _anciens: page.anciens || [], _modele: page.modele }]));
}

/** Page destination publiée citée par son identifiant, avec _chemin, ou null (page illisible ou autre modèle). */
async function destinationLiee(id, lireReglage, index) {
  const p = typeof id === 'string' && (index || await lireIndex(lireReglage)).find(x => x.id === id && x.modele === 'festival' && x.statut === 'publie');
  const r = p && await chargerPage({ id: p.id, lireReglage, sansLiens: true }).catch(() => null);
  return r ? { ...r.contenu, _id: p.id, _chemin: p.chemin } : null;
}

/** La destination choisie tant qu'elle n'est pas finie, sinon la prochaine publiée, ou null. */
async function aVenir(voulue, lireReglage, index) {
  return !voulue || destinationAVenir(voulue) ? voulue && destinationAVenir(voulue) : destinationAVenir(null, await pagesLiees(lireReglage, ['festival'], { index }).catch(() => ({})));
}

/** Page citée par un champ « ref » de page, ou null. */
export const lier = (pages, id) => (typeof id === 'string' && id && pages && Object.hasOwn(pages, id) ? pages[id] : null);

/** Guide « Plan your week » avec un type de soirées : il reprend les soirées de la destination de son compte à rebours
 *  (une seule saisie des soirées et des billets). Page illisible ou autre modèle : le guide reste sans soirées. */
async function festivalLie(contenu, lireReglage) {
  const lien = normaliser(String(contenu?.cible?.lien || '').replace(SITE, '/'));
  if (!(contenu.filtre || besoinProgramme(contenu)) || !lien.startsWith('/')) return contenu;
  const r = await chargerPage({ chemin: lien, suivre: true, lireReglage }).catch(() => null);
  if (!r || r.page.modele !== 'festival') return contenu;
  const f = { ...r.contenu, page_lien: r.page.chemin };
  return { ...guideAuto(contenu, f), _festival: f }; /* FAQ automatique : soirées et chiffres tirés du programme */
}

/** Billetterie de l'Admin lue pour cette page : billets créés, releases, prix, dates limites ; illisible : les dernières valeurs connues restent. */
export const CLES_BILLETTERIE = [siteTickets.CLE_BILLETS, siteTickets.CLE_PALIERS, fins.CLE_PRIX, fins.CLE];
export async function chargerFins(lireReglage) {
  if (fins.luDirectement()) return;
  /* échec : undefined ; le lecteur le note, la page est gardée peu de temps */
  const [billets, paliers, prix, dates] = await Promise.all(CLES_BILLETTERIE.map(async k => { try { return await lireReglage(k); } catch { return undefined; } }));
  siteTickets.definirPourPages({ billets, paliers });
  if (prix) fins.definirPrix(prix);
  if (dates !== undefined) fins.definir(dates);
}

/** Une seule saisie des dates : une carte de l'accueil dont le bouton mène à une page destination ou voyage
 *  publiée reprend les dates de cette page (une page illisible laisse les dates de l'accueil). */
/** Adresse complète du site (avec ou sans www) ramenée à son chemin. */
const SITE = /^https?:\/\/(www\.)?makenaevents\.com(\/|$)/i;

async function datesLiees(contenu, index, lireReglage) {
  const liees = index.filter(p => (p.modele === 'festival' || p.modele === 'voyage') && p.statut === 'publie');
  const dates = new Map((await Promise.all(liees.map(async p => {
    const r = await chargerPage({ id: p.id, lireReglage, sansLiens: true }).catch(() => null); /* dates seules : sans les soirées */
    const d = r?.contenu;
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d.debut || '') ? [p.chemin, d] : null;
  }))).filter(Boolean));
  if (!dates.size) return contenu;
  const relier = l => (Array.isArray(l) ? l.map(e => { const d = dates.get(normaliser(String(e?.bouton?.href || '').replace(SITE, '/'))); return d ? { ...e, debut: d.debut, fin: d.fin || null, ...venteLiee(e, d), ...prixDes(d) } : e; }) : l);
  return { ...contenu, evenements: relier(contenu.evenements), voyages: relier(contenu.voyages) };
}

/** Plus petit prix des billets d'une destination (soirées du programme et autres billets), pour « From … » : { prix_des } ou rien. */
export function prixDes(page) {
  const ids = (page.evenements || []).flatMap(ev => [ev.billet_id, ...(ev.autres_billets || []).map(x => x.billet_id)]).filter(Boolean);
  let min = null;
  for (const id of ids) {
    const b = fins.billetCourant(id);
    if (!b) continue;
    for (const t of fins.paliersOuverts(b)) if (Number.isFinite(t.amount) && (!min || t.amount < min.a)) min = { a: t.amount, c: b.currency || 'eur' };
  }
  return min ? { prix_des: prixBillet(min.a, min.c) } : {};
}

/** Vente d'une carte de l'accueil liée à une page : statut de la page (en vente dès sa date d'ouverture atteinte)
 *  et date d'ouverture de la page, sauf si la carte a la sienne. */
export function venteLiee(carte, page, auj = new Date().toISOString().slice(0, 10)) {
  const o = /^\d{4}-\d{2}-\d{2}$/.test(page.ouverture || '') ? page.ouverture : '';
  const statut_lie = (page.statut === 'annonce' || page.statut === 'annonce_cache') && o && o <= auj ? 'en_vente' : page.statut || '';
  return o && !carte.ouverture ? { statut_lie, ouverture: o } : { statut_lie };
}

/** Landing d'une soirée : chiffres de l'accueil, photos et programme de sa destination. Une lecture en échec retire seulement son bloc. */
async function landingLiee(contenu, lireReglage, index) {
  const out = { ...contenu };
  try {
    const a = await chargerPage({ id: 'accueil', lireReglage, sansLiens: true });
    if (a?.contenu?.records) out._records = (await chiffresAuto(a.contenu, index, lireReglage)).records;
  } catch { /* pas de chiffres : bloc « Who is Makena? » absent */ }
  const lien = typeof contenu.festival?.lien === 'string' ? contenu.festival.lien.split('#')[0] : '';
  if (lien.startsWith('/') && !lien.startsWith('//')) {
    try {
      const f = await chargerPage({ chemin: lien, suivre: true, lireReglage });
      if (f?.page?.modele === 'festival') {
        /* The vibe, réglé sur la destination pour toutes ses landings : médias réservés aux landings d'abord, puis la
           galerie de la destination, sans doublon ; étendue ensuite par la médiathèque au rendu (même étiquette) */
        const cle = g => g.photo + '|' + (g.video || ''), vu = new Set();
        out.galerie = [...(Array.isArray(f.contenu.vibe_landing) ? f.contenu.vibe_landing : []), ...(f.contenu.galerie || [])]
          .filter(g => g && g.photo && !vu.has(cle(g)) && vu.add(cle(g)));
        out.galerie_etiquette = f.contenu.galerie_etiquette || '';
        out._programme = f.contenu.evenements || [];
        out._dest_statut = f.contenu.statut || ''; /* « Make it a week » : seulement si la destination est en vente */
        /* soirée en annonce vendue par le programme de sa destination (ventes ouvertes) : la landing vend aussi */
        const auj = new Date().toISOString().slice(0, 10), jour = /^\d{4}-\d{2}-\d{2}$/;
        const o = [contenu.ouverture, f.contenu.ouverture].find(x => jour.test(x || ''));
        if ((contenu.statut === 'annonce' || contenu.statut === 'annonce_cache') && f.contenu.statut === 'en_vente'
          && (!o || o <= auj) && (!jour.test(contenu.date || '') || contenu.date >= auj)) out.statut = 'en_vente';
      }
    } catch { /* destination illisible : ni ambiance ni semaine */ }
  }
  return out;
}

/** Chiffres clés de l'accueil marqués « auto » : comptés depuis les pages publiées (une page illisible est ignorée). */
async function chiffresAuto(contenu, index, lireReglage) {
  const r = contenu.records;
  if (!r || !['evenements', 'destinations', 'voyages'].some(k => r[k] && r[k].auto)) return contenu;
  const publiees = m => index.filter(p => p.modele === m && p.statut === 'publie');
  const lire = async m => (await Promise.all(publiees(m).map(p => chargerPage({ id: p.id, lireReglage, sansLiens: true }).catch(() => null)))).filter(Boolean).map(x => x.contenu);
  const out = { ...r };
  if (r.evenements?.auto) out.evenements = { ...r.evenements, nombre: publiees('evenement').length };
  if (r.destinations?.auto) {
    const villes = [], vu = new Set(), cle = v => String(v || '').toLowerCase().replace(/^washington\s+/, '').trim();
    const ajouter = (affiche, ...alias) => { if (!affiche || alias.concat(affiche).some(a => vu.has(cle(a)))) return; alias.concat(affiche).forEach(a => vu.add(cle(a))); villes.push(affiche); };
    (contenu.evenements || []).forEach(e => ajouter(e.court || e.ville, e.ville));
    (await lire('festival')).forEach(d => ajouter(d.ville));
    out.destinations = { ...r.destinations, nombre: villes.length, lieux: villes.map(texte => ({ texte })) }; /* la liste suit les villes comptées */
  }
  if (r.voyages?.auto) {
    const voyages = await lire('voyage');
    const pays = [...new Set(voyages.map(d => d.pays).filter(Boolean))];
    out.voyages = { ...r.voyages, nombre: publiees('voyage').length, lieux: r.voyages.lieux?.length ? r.voyages.lieux : pays.map(texte => ({ texte })) };
  }
  return { ...contenu, records: out };
}

/** Destinations publiées (modèle festival) : ville, dates courtes, photo, lien ; prochaines d'abord, passées ensuite. */
export async function chargerDestinations(lireReglage, { maintenant = new Date() } = {}) {
  const auj = maintenant.toISOString().slice(0, 10);
  const pages = (await lireIndex(lireReglage)).filter(p => p.modele === 'festival' && p.statut === 'publie');
  const liste = (await Promise.all(pages.map(p => chargerPage({ id: p.id, lireReglage, sansLiens: true }).catch(() => null)))).filter(Boolean)
    .filter(({ contenu: d }) => d.ville && /^\d{4}-\d{2}-\d{2}$/.test(d.debut || ''))
    .map(({ page, contenu: d }) => ({ texte: d.ville, info: periodeCourte(d.debut, d.fin), href: page.chemin, image: d.photo_haut || '', debut: d.debut, passe: (d.fin || d.debut) < auj }));
  const prochaines = liste.filter(x => !x.passe).sort((a, b) => a.debut.localeCompare(b.debut));
  const passees = liste.filter(x => x.passe).sort((a, b) => b.debut.localeCompare(a.debut));
  return [...prochaines, ...passees].map(({ texte, info, href, image }) => ({ texte, info, href, image }));
}

/** Voyages de la page Trips pour le menu : titre, dates courtes, photo, lien ; à venir d'abord, passés ensuite. */
export async function chargerVoyagesMenu(lireReglage, { maintenant = new Date() } = {}) {
  const auj = maintenant.toISOString().slice(0, 10);
  const p = (await lireIndex(lireReglage)).find(x => x.modele === 'voyages' && x.statut === 'publie');
  const r = p && await chargerPage({ id: p.id, lireReglage }).catch(() => null);
  const liste = ((r && r.contenu.voyages) || []).filter(v => v.titre && v.lien && /^\d{4}-\d{2}-\d{2}$/.test(v.debut || ''))
    .map(v => ({ texte: v.titre, info: periodeCourte(v.debut, v.fin), href: v.lien, image: v.photo || '', debut: v.debut, passe: (v.fin || v.debut) < auj }));
  const prochains = liste.filter(x => !x.passe).sort((a, b) => a.debut.localeCompare(b.debut));
  const passes = liste.filter(x => x.passe).sort((a, b) => b.debut.localeCompare(a.debut));
  return [...prochains, ...passes].map(({ texte, info, href, image }) => ({ texte, info, href, image }));
}

/** Contenu commun (en-tête, menu, pied) : publié, sinon celui du dépôt ; toujours complété.
 *  Un élément du menu marqué « auto » reçoit les destinations publiées avant ses sous-liens saisis à la main. */
export async function chargerCommun(lireReglage, langue = 'en', { maintenant, apercu = false } = {}) {
  let c = null;
  for (const l of langue === 'en' ? ['en'] : [langue, 'en']) {
    if (apercu) c = await lireJson(lireReglage, cle.brouillon(l, 'commun')); /* aperçu : le brouillon d'abord */
    c = c || await lireJson(lireReglage, cle.page(l, 'commun'));
    if (c) break;
  }
  const commun = sansMasques(MODELES.commun.schema, completer(MODELES.commun.schema, c && typeof c === 'object' ? c : DEFAUTS.commun));
  const avecMenu = commun.menu.some(m => m.auto || m.voyages_auto) ? await menuAuto(commun, lireReglage, maintenant) : commun;
  return sortieLiee(avecMenu, lireReglage);
}

/** Fenêtre de sortie : la destination choisie passe en tête des suggestions (3 au plus, sans doublon). */
async function sortieLiee(commun, lireReglage) {
  const x = commun.sortie;
  const d = x && x.destination && await aVenir(await destinationLiee(x.destination, lireReglage), lireReglage);
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d.debut || '')) return commun;
  const lien = h => normaliser(String(h || '').replace(SITE, '/'));
  /* destination ou voyage fini : plus proposé */
  const finis = new Set(Object.values(await pagesLiees(lireReglage, ['festival', 'voyage']).catch(() => ({}))).filter(p => p.statut === 'passe').map(p => p._chemin));
  const base = ((x.suggestions || []).length ? x.suggestions : commun.menu.flatMap(m => m.sous || [])).filter(s => s && !finis.has(lien(s.href)));
  const suggestions = [suggestionDe(d, periodeCourte(d.debut, d.fin)), ...base.filter(s => s && s.href && s.texte && lien(s.href) !== d._chemin)].slice(0, 3);
  return { ...commun, sortie: { ...x, suggestions, fin: dernierJour(d) } }; /* fin : la page en cache expire quand la destination finit */
}

async function menuAuto(commun, lireReglage, maintenant) {
  const [dest, voy] = await Promise.all([
    commun.menu.some(m => m.auto) ? chargerDestinations(lireReglage, { maintenant }) : [],
    commun.menu.some(m => m.voyages_auto) ? chargerVoyagesMenu(lireReglage, { maintenant }) : []]);
  const ajout = (m, auto) => { const vus = new Set(auto.map(d => d.href)); return { ...m, sous: [...auto, ...(m.sous || []).filter(s => !vus.has(s.href))] }; };
  return { ...commun, menu: commun.menu.map(m => (m.auto ? ajout(m, dest) : m.voyages_auto ? ajout(m, voy) : m)) };
}

/** Nouvelle adresse d'une ancienne (champ `anciens` de l'index), sinon null. */
export async function ancienneAdresse(chemin, lireReglage) {
  const c = normaliser(chemin);
  const p = (await lireIndex(lireReglage)).find(x => x.statut === 'publie' && Array.isArray(x.anciens) && x.anciens.some(a => normaliser(a) === c));
  return p ? p.chemin : null;
}

/** Propositions du panier : soirées à venir en vente (prix du catalogue, rattachées à leur destination), plus proches d'abord,
 *  et pass des destinations en vente (soirées qu'ils couvrent, nombre à choisir). Une page illisible est ignorée. */
export async function chargerOffres(lireReglage, { maintenant = new Date() } = {}) {
  const auj = maintenant.toISOString().slice(0, 10), jour = /^\d{4}-\d{2}-\d{2}$/;
  const toutes = await lireIndex(lireReglage), index = toutes.filter(p => ['evenement', 'festival'].includes(p.modele) && p.statut === 'publie');
  const pages = (await Promise.all(index.map(p => chargerPage({ id: p.id, lireReglage }).catch(() => null)))).filter(Boolean);
  const soirees = [], passes = [], lieux = [];
  for (const { page, contenu: d } of pages) {
    if (page.modele === 'evenement') {
      const b = d.statut === 'en_vente' && !d.billets && d.billet_id && fins.billetCourant(d.billet_id);
      if (!b || !jour.test(d.date || '') || d.date < auj) continue;
      soirees.push({ id: d.billet_id, nom: String(d.nom || b.name), date: d.date, quand: periodeCourte(d.date), href: page.chemin, image: imageSure(d.photo) || '',
        groupe: d.festival?.lien ? adresseActuelle(d.festival.lien, toutes) : '', ville: String(d.ville || ''), prix: b.amount, devise: b.currency || 'eur' });
    } else if (d.statut === 'en_vente' && jour.test(d.debut || '') && (d.fin || d.debut) >= auj) {
      lieux.push({ groupe: page.chemin, ville: String(d.ville || ''), pays: String(d.pays || ''), photo: reduite(imageSure(d.photo_haut)) || '' });
      for (const p of (d.packages && d.packages.liste) || []) {
        const b = fins.billetCourant(p.billet_id), choix = catalogue.choixDuPass(p.billet_id, d.evenements);
        const couvertes = choix ? choix.soirees || [] : b && catalogue.soireesIncluses(p.billet_id, d.evenements) || [];
        if (!b || !couvertes.length) continue;
        passes.push({ id: p.billet_id, nom: String(p.nom || b.name), href: page.chemin + '#passes', groupe: page.chemin, prix: b.amount, devise: b.currency || 'eur',
          nombre: choix ? choix.nombre : couvertes.length, choix: !!choix, soirees: couvertes });
      }
      /* soirées vendues par le programme de la destination (leurs pages peuvent rester en annonce), une fois les ventes ouvertes */
      for (const ev of d.evenements || []) {
        const b = !ev.billets && ev.billet_id && fins.billetCourant(ev.billet_id);
        const o = [ev.ouverture, d.ouverture].find(x => jour.test(x || ''));
        if (!b || !jour.test(ev.date || '') || ev.date < auj || (o && o > auj)) continue;
        soirees.push({ id: ev.billet_id, nom: String(ev.nom || b.name), date: ev.date, quand: periodeCourte(ev.date), href: ev.page || page.chemin + '#programme',
          image: imageSure(ev.photo) || '', groupe: page.chemin, ville: String(d.ville || ''), prix: b.amount, devise: b.currency || 'eur' });
      }
    }
  }
  const vues = new Set(); /* une soirée en vente par sa page et par le programme : proposée une fois (la page d'abord) */
  const uniques = soirees.filter(o => !vues.has(o.id) && vues.add(o.id));
  uniques.sort((a, b) => a.date.localeCompare(b.date) || a.nom.localeCompare(b.nom));
  /* lieux et fenetre : billet de la fenêtre de paiement (photo de la destination, réglages de l'admin) */
  return { soirees: uniques, passes, lieux, fenetre: fenetre.depuisTexte(await Promise.resolve(lireReglage(fenetre.CLE)).catch(() => null)) };
}

/** Ce qu'une page met en vente aujourd'hui, ou null. libre : achat par un lien, sans billet du catalogue à vérifier. */
export const VENTE = {
  festival: d => enVenteAujourdhui(d) && { ville: d.ville, debut: d.debut, fin: d.fin,
    billets: [...(d.evenements || []).flatMap(ev => [ev.billet_id, ...(Array.isArray(ev.billets) ? ev.billets.map(b => b && b.billet_id) : [])]), ...((d.packages && d.packages.liste) || []).map(p => p.billet_id)] },
  evenement: d => d.statut === 'en_vente' && { ville: d.nom, debut: d.date, fin: d.date, billets: [d.billet_id], libre: Boolean(d.billets), parent: String(d.festival?.lien || '').split('#')[0] },
  voyage: d => d.statut === 'en_vente' && { ville: d.titre, debut: d.debut, fin: d.fin, billets: (d.tarifs?.liste || []).map(t => t.billet_id),
    libre: (d.tarifs?.liste || []).some(t => t.lien) || /^(\/|https:)/.test(d.reserver?.href || '') },
};
/** Pages publiées (destinations, soirées, séjours) qui vendent aujourd'hui et ne sont pas finies : Map slug → { genre, chemin, ville, debut, fin, billets, libre, parent }.
 *  Page illisible : ignorée, on ne devine jamais une ouverture. */
export async function pagesEnVente(lireReglage, slugs, aujourdhui = new Date().toISOString().slice(0, 10)) {
  const index = (await lireIndex(lireReglage)).filter(p => Object.hasOwn(VENTE, p.modele) && p.statut === 'publie');
  const lire = (id, sansLiens) => chargerPage({ id, lireReglage, sansLiens }).catch(e => { console.error('page illisible', id, e.message); return null; });
  const voulues = (await Promise.all(index.map(async p => { const r = await lire(p.id, true); return r && slugs.has(r.contenu.slug) ? p : null; }))).filter(Boolean);
  const r = new Map();
  for (const x of await Promise.all(voulues.map(p => lire(p.id)))) {
    const v = x && VENTE[x.page.modele](x.contenu);
    if (!v || String(v.fin || v.debut || '') < aujourdhui) continue;
    r.set(x.contenu.slug, { ...v, genre: x.page.modele, chemin: x.page.chemin, ...(v.parent ? { parent: adresseActuelle(v.parent, index) } : {}), billets: [...new Set(v.billets.filter(id => typeof id === 'string' && id))] });
  }
  return r;
}

/** Titre de chaque séjour, par slug (liste d'intérêt de l'admin). */
export async function sejours(lireReglage) {
  return new Map(Object.values(await pagesLiees(lireReglage, ['voyage'])).map(d => [d.slug, d.titre]));
}

/** Nom affiché de chaque billet (soirée ou pass), lu dans les pages publiées : Map billet_id → nom.
 *  Le programme de la destination l'emporte (les pages soirée renvoient vers lui) ; la page de la soirée complète. Base en panne ou page illisible : ignorée. */
/** Map billet_id → lien de la soirée : programme de la destination (#soiree-id), sinon sa propre page. Pages publiées seules. */
export async function liensSoirees(lireReglage) {
  const liens = new Map(), propres = new Map();
  const index = (await lireIndex(lireReglage)).filter(p => ['evenement', 'festival'].includes(p.modele) && p.statut === 'publie');
  const pages = (await Promise.all(index.map(p => chargerPage({ id: p.id, lireReglage, sansLiens: p.modele === 'evenement' }).catch(() => null)))).filter(Boolean);
  const ok = id => typeof id === 'string' && id;
  for (const { page, contenu: d } of pages) {
    if (typeof page.chemin !== 'string' || !page.chemin.startsWith('/')) continue;
    if (page.modele === 'evenement') { if (ok(d.billet_id)) propres.set(d.billet_id, page.chemin); continue; }
    for (const ev of d.evenements || []) if (ok(ev.billet_id) && /^[\w-]+$/.test(String(ev.id || '')) && !liens.has(ev.billet_id)) liens.set(ev.billet_id, `${page.chemin}#soiree-${ev.id}`);
  }
  for (const [id, chemin] of propres) if (!liens.has(id)) liens.set(id, chemin);
  return liens;
}

export async function nomsAffiches(lireReglage) {
  const noms = new Map(), deSoiree = new Map();
  const index = (await lireIndex(lireReglage)).filter(p => ['evenement', 'festival'].includes(p.modele) && p.statut === 'publie');
  /* destination lue entière : son programme reprend le nom des pages soirée, comme sur le site (une seule source) */
  const pages = (await Promise.all(index.map(p => chargerPage({ id: p.id, lireReglage, sansLiens: p.modele === 'evenement' }).catch(() => null)))).filter(Boolean);
  const noter = (carte, id, nom) => { if (typeof id === 'string' && id && typeof nom === 'string' && nom.trim()) carte.set(id, nom.trim()); };
  for (const { page, contenu: d } of pages) {
    if (page.modele === 'evenement') { noter(deSoiree, d.billet_id, d.nom); continue; }
    for (const ev of d.evenements || []) noter(noms, ev.billet_id, ev.nom);
    for (const p of (d.packages && d.packages.liste) || []) noter(noms, p.billet_id, p.nom);
  }
  for (const [id, nom] of deSoiree) if (!noms.has(id)) noms.set(id, nom);
  return noms;
}
