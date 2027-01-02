// Group trip en une fois (Admin › Pages › Ajouter un voyage) : une seule saisie donne la page du voyage, sa page de réservation
// et le séjour vendu (prix, acompte, e-mails). Tout reste en brouillon ; rien n'est inventé : seules les réponses saisies et les
// textes déjà utilisés par les voyages en ligne sont écrits. Sans réservation : la page du voyage seule, en liste d'intérêt.
import { periode, MOIS } from './format.mjs';
import { dateOk } from './champs.mjs';

const L = (fr, en) => ({ fr, en });
const JOUR_MS = 86400000, CHAMBRES_MAX = 6, PERSONNES_MAX = 10, PRIX_MAX = 50000;
const PHOTO = { photo: 'images/accueil/hero.webp', photo_alt: 'Makena guests together on the beach during a group trip' };
const CODES_PAYS = { jamaica: 'JM', 'dominican republic': 'DO', 'united states': 'US', usa: 'US', mexico: 'MX', ghana: 'GH', nigeria: 'NG', senegal: 'SN', 'ivory coast': 'CI', cameroon: 'CM', kenya: 'KE', tanzania: 'TZ', 'south africa': 'ZA', morocco: 'MA', egypt: 'EG', 'cape verde': 'CV', portugal: 'PT', spain: 'ES', france: 'FR', italy: 'IT', greece: 'GR', turkey: 'TR', 'united kingdom': 'GB', brazil: 'BR', colombia: 'CO', barbados: 'BB', bahamas: 'BS', 'trinidad and tobago': 'TT', aruba: 'AW', 'puerto rico': 'PR', indonesia: 'ID', thailand: 'TH', 'united arab emirates': 'AE', canada: 'CA' };

const txt = v => (typeof v === 'string' ? v.trim() : '');
const nombre = v => (v === '' || v === null || v === undefined ? NaN : Number(v));
const simple = s => txt(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const lignes = v => txt(v).split('\n').map(x => x.trim()).filter(Boolean);
const dollars = n => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const jourLong = iso => { const [a, m, j] = iso.split('-').map(Number); return `${MOIS[m - 1]} ${j}, ${a}`; };
const plus = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * JOUR_MS).toISOString().slice(0, 10);
const court = iso => { const [, m, j] = iso.split('-').map(Number); return `${MOIS[m - 1]} ${j}`; };
export const nuits = (debut, fin) => Math.round((Date.parse(fin + 'T00:00:00Z') - Date.parse(debut + 'T00:00:00Z')) / JOUR_MS);

/** Codes de chambre uniques, valables pour la page (a-z0-9-) et pour le séjour (a-z0-9_). Un code déjà en place est gardé. */
function codesChambres(liste) {
  const pris = new Set();
  return liste.map(c => {
    const base = (/^[a-z0-9]{1,20}$/.test(c.id || '') ? c.id : simple(c.nom).replace(/[^a-z0-9]+/g, '').slice(0, 18)) || 'room';
    let id = base; for (let n = 2; pris.has(id); n++) id = base + n;
    pris.add(id); return { ...c, id };
  });
}

/** Saisie brute → { erreurs: { champ: {fr, en} }, s }. `ouvrir` : voyage déjà en place, seules les réservations s'ouvrent. */
export function lireSaisie(brut, { ouvrir = false, aujourdhui = new Date().toISOString().slice(0, 10) } = {}) {
  const b = brut && typeof brut === 'object' && !Array.isArray(brut) ? brut : {}, erreurs = {};
  const requis = L('À remplir.', 'Required.');
  const texte = (cle, max, oblige = true) => { const v = txt(b[cle]); if (!v && oblige) erreurs[cle] = requis; else if (v.length > max) erreurs[cle] = L(`${max} caractères au plus.`, `${max} characters at most.`); return v; };
  const s = { vente: ouvrir || b.vente === true };
  if (!ouvrir) {
    s.nom = texte('nom', 40); s.accroche = texte('accroche', 300); s.lieu = texte('lieu', 80); s.pays = texte('pays', 60);
    s.debut = txt(b.debut); s.fin = txt(b.fin);
    if (!dateOk(s.debut)) erreurs.debut = requis; else if (s.debut <= aujourdhui) erreurs.debut = L('Le premier jour doit être à venir.', 'The first day must be in the future.');
    if (!dateOk(s.fin)) erreurs.fin = requis; else if (erreurs.debut) { /* le premier jour est à corriger d'abord */ } else if (s.fin <= s.debut) erreurs.fin = L('Le dernier jour doit venir après le premier.', 'The last day must be after the first one.');
    else if (nuits(s.debut, s.fin) > 60) erreurs.fin = L('60 nuits au plus.', '60 nights at most.');
    s.inclus = lignes(b.inclus); s.non_inclus = lignes(b.non_inclus);
    for (const k of ['inclus', 'non_inclus']) if (s[k].some(x => x.length > 80)) erreurs[k] = L('80 caractères au plus par ligne.', '80 characters at most per line.');
    s.programme = lignes(b.programme).map(x => { const i = x.indexOf(':'); return { titre: (i < 0 ? '' : x.slice(0, i)).trim(), texte: (i < 0 ? '' : x.slice(i + 1)).trim() }; });
    if (s.programme.some(x => !x.titre || !x.texte || x.titre.length > 80)) erreurs.programme = L('Une ligne par jour, écrite « Titre : ce qui se passe ».', 'One line per day, written “Title: what happens”.');
    else if (!erreurs.debut && !erreurs.fin && s.programme.length > nuits(s.debut, s.fin) + 1) erreurs.programme = L('Plus de lignes que de jours de voyage.', 'More lines than trip days.');
  }
  s.hebergement = texte('hebergement', 120, false);
  s.whatsapp = txt(b.whatsapp);
  if (s.whatsapp && !/^https:\/\/\S{4,480}$/.test(s.whatsapp)) erreurs.whatsapp = L('Collez le lien complet, qui commence par https://', 'Paste the full link, starting with https://');
  const brutes = (Array.isArray(b.chambres) ? b.chambres : []).filter(c => c && (txt(c.nom) || txt(String(c.prix ?? ''))));
  const chambres = brutes.map(c => ({ id: txt(c.id), nom: txt(c.nom), personnes: nombre(c.personnes), prix: nombre(c.prix) }));
  if (!chambres.length) erreurs.chambres = L('Ajoutez au moins une chambre et son prix.', 'Add at least one room and its price.');
  else if (chambres.length > CHAMBRES_MAX) erreurs.chambres = L(`${CHAMBRES_MAX} chambres au plus.`, `${CHAMBRES_MAX} rooms at most.`);
  else if (chambres.some(c => !c.nom || c.nom.length > 40 || !(c.prix > 0 && c.prix <= PRIX_MAX) || !(Number.isInteger(c.personnes) && c.personnes >= 1 && c.personnes <= PERSONNES_MAX))) erreurs.chambres = L('Chaque chambre demande un nom, un nombre de personnes (1 à 10) et un prix.', 'Each room needs a name, a number of people (1 to 10) and a price.');
  s.chambres = codesChambres(chambres);
  if (s.vente) {
    s.acompte = nombre(b.acompte); s.solde_avant = txt(b.solde_avant);
    if (!(s.acompte > 0)) erreurs.acompte = requis;
    else if (chambres.some(c => c.prix <= s.acompte)) erreurs.acompte = L('L’acompte doit être plus bas que le prix de chaque chambre.', 'The deposit must be lower than every room price.');
    const debut = ouvrir ? txt(b.debut) : s.debut;
    if (!dateOk(s.solde_avant)) erreurs.solde_avant = requis;
    else if (s.solde_avant <= aujourdhui) erreurs.solde_avant = L('Cette date est déjà passée.', 'This date has already passed.');
    else if (!erreurs.debut && dateOk(debut) && s.solde_avant >= debut) erreurs.solde_avant = L('Le solde se paie avant le départ.', 'The balance is due before the trip starts.');
  }
  return { erreurs, s };
}

function cartes(s, n, anciennes = []) {
  return s.chambres.map(c => {
    const avant = anciennes.find(x => x.valeur === c.id) || {};
    return { ...avant, valeur: c.id, nom: c.nom, prix: (s.vente ? '' : '~') + dollars(c.prix), details: avant.details || `${c.personnes === 1 ? 'Private room' : `${c.personnes} people · 1 room`} · ${n} night${n > 1 ? 's' : ''}`, vedette: !!avant.vedette };
  });
}
const venteDe = (s, code, chemin) => ({ reserver: { texte: 'Book my spot', href: '#book' },
  reservation: { sejour: code, page: chemin, solde_avant: jourLong(s.solde_avant), mention: 'Non-refundable deposit · Limited spots' },
  intro: `Pay a ${dollars(s.acompte)} deposit per person now, the balance by ${jourLong(s.solde_avant)}.` });

/** Contenu de la page du voyage. `code` et `chemin` : séjour et page de réservation, quand elles s'ouvrent tout de suite. */
export function contenuVoyage(s, { slug, code, chemin }) {
  const n = nuits(s.debut, s.fin), annee = s.fin.slice(0, 4), v = s.vente ? venteDe(s, code, chemin) : null, nom = s.nom.includes(annee) ? s.nom : `${s.nom} ${annee}`;
  return {
    slug: slug.slice(0, 40), titre: s.nom, etiquette: 'Group trip', accroche: s.accroche, lieu: s.lieu, pays: s.pays, code_pays: CODES_PAYS[simple(s.pays)] || '',
    debut: s.debut, fin: s.fin, duree: `${n + 1} days, ${n} night${n > 1 ? 's' : ''}`, statut: s.vente ? 'en_vente' : 'interet', age_min: 18, age_affiche: false, ...PHOTO, ...(v ? { reserver: v.reserver } : {}),
    tarifs: { titre: s.vente ? 'Pick your room.' : 'Estimated prices.', intro: v ? v.intro : 'Final prices are confirmed when bookings open: join the list to hold your room preference.', liste: cartes(s, n), par_nuit: true, ...(v ? { reservation: v.reservation } : {}) },
    programme: s.programme.map((x, i) => ({ quand: court(plus(s.debut, i)), ...x })),
    inclus: s.inclus.map(texte => ({ texte })), non_inclus: s.non_inclus.map(texte => ({ texte })),
    interet: { trip: slug.slice(0, 60), titre: 'Join the interest list.', texte: 'No payment now. We contact this list first when bookings open.', avantages: 'No payment now\nFirst access when bookings open\nYour room preference saved', bouton: 'Put me on the list',
      note: 'No payment required. Spots are limited: first come, first served when deposits open.', succes_titre: 'You\'re on the list.', succes_texte: `We'll email you as soon as bookings open for ${nom}.`, whatsapp: s.whatsapp },
    faq: [s.vente ? { q: 'How much do I pay now?', r: `${dollars(s.acompte)} per person holds your spot. The balance is due by ${jourLong(s.solde_avant)}. You can also pay in full.` } : { q: 'Do I pay anything now?', r: 'No. Joining the list is free. We contact you first when deposits open.' },
      { q: 'How old do I need to be?', r: '18 or older, with a photo ID.' },
      ...(s.chambres.some(c => c.personnes > 1) ? [{ q: 'Can I come alone?', r: `Yes. Choose a shared room and we match you with roommates${s.chambres.some(c => c.personnes === 1) ? ', or take a single room' : ''}.` }] : [])],
    masquer: { interet: s.vente },
  };
}

/** Voyage en liste d'intérêt → en vente : statut, prix fermes et réservation ; les autres textes ne changent pas. */
export function ouvrirVente(contenu, s, { code, chemin }) {
  const v = venteDe(s, code, chemin), t = contenu.tarifs || {};
  return { ...contenu, statut: 'en_vente', reserver: v.reserver, masquer: { ...(contenu.masquer || {}), interet: true, prix: false },
    tarifs: { ...t, titre: !t.titre || /estimat/i.test(t.titre) ? 'Pick your room.' : t.titre, intro: v.intro, note: /estimat/i.test(t.note || '') ? '' : t.note, liste: cartes(s, nuits(contenu.debut, contenu.fin), t.liste || []), reservation: { ...(t.reservation || {}), ...v.reservation } } };
}

/** Page de réservation : photo, dates et inclus viennent de la page du voyage. */
export function contenuReservation(s, voyage, { slug, code, chemin }) {
  const acompte = dollars(s.acompte), solde = jourLong(s.solde_avant), inclus = (voyage.inclus || []).map(x => x.texte).join('\n').slice(0, 600);
  const lieu = lieuDe(voyage), quand = periode(voyage.debut, voyage.fin);
  return {
    slug: slug.slice(0, 40), sejour: code, etiquette: `Group trip · ${quand}`.slice(0, 80), titre: voyage.titre.slice(0, 40), accroche: voyage.accroche, photo: voyage.photo, photo_alt: voyage.photo_alt,
    lieu: lieu.slice(0, 80), dates: quand, age_min: voyage.age_min || 18, solde_avant: solde, retour: { texte: 'Back to the trip', href: chemin },
    chambres: s.chambres.map(c => ({ type: c.id, nom: c.nom, inclus, personnes_max: Math.min(4, c.personnes), aide_nombre: c.personnes > 1 ? 'Booking for 1? Makena will match you with a roommate.' : '' })),
    etapes: [{ titre: 'Reserve', texte: `${acompte}/person deposit locks your spot today` }, { titre: 'Coordinate', texte: 'Makena handles room assignments and logistics' }, { titre: 'Pay balance', texte: `Balance due by ${solde}` }, { titre: 'Show up', texte: `${jourLong(voyage.debut)} · ${voyage.lieu}`.slice(0, 120) }],
    mention: 'Non-refundable deposit · Limited spots',
    conditions: `${acompte} non-refundable deposit required.\nBy proceeding, you acknowledge that: (i) this deposit is partial payment toward your total; (ii) the deposit is strictly non-refundable and non-transferable; (iii) the remaining balance is due by ${solde}; (iv) failure to pay the balance may result in forfeiture of your reservation. Rooms are assigned and coordinated by Makena Entertainment.`,
    case: 'I have read and agree to the deposit terms and cancellation policy above.', succes_titre: 'You\'re locked in!',
    succes_texte: 'We\'ll be in touch with room coordination and next steps before the trip.' + (s.whatsapp ? ' Get in the group chat in the meantime.' : ''), groupe: s.whatsapp,
  };
}
const lieuDe = v => (simple(v.lieu).includes(simple(v.pays)) ? v.lieu : `${v.lieu}, ${v.pays}`);

/** Code du séjour : deux lettres du nom et l'année (GH2027), puis GHB2027… s'il est pris. Figé ensuite. */
export function codeSejour(nom, annee, pris) {
  const lettres = simple(nom).replace(/[^a-z]/g, '').toUpperCase().slice(0, 2).padEnd(2, 'X');
  for (const x of ['', ...'BCDEFGHJKLMNPQRSTUVWXYZ']) if (!pris.includes(lettres + x + annee)) return lettres + x + annee;
  throw new Error('aucun code de séjour libre');
}

/** Séjour vendu (site:sejours) : mêmes montants que les pages, e-mails compris. */
export function sejourDe(s, voyage, { code, chemin }) {
  const annee = voyage.fin.slice(0, 4), nom = voyage.titre.includes(annee) ? voyage.titre : `${voyage.titre} ${annee}`, page = chemin.replace(/^\/+/, '');
  const groupe = s.whatsapp ? `Join the official Makena ${voyage.titre} group chat. All trip updates, logistics, balance payment info, and coordination happen here.` : 'All trip updates, logistics, and balance payment details will be sent directly to this email.';
  return { code, nom, produit: `Makena ${nom}`, destination: lieuDe(voyage), hebergement: s.hebergement, dates: `${periode(voyage.debut, voyage.fin)} · ${nuits(voyage.debut, voyage.fin) + 1} Days`, fin: voyage.fin,
    acompte: s.acompte, page_retour: page, colocation: s.chambres.some(c => c.personnes > 1), nombre_choisi: true, personnes_max: Math.max(4, ...s.chambres.map(c => c.personnes)),
    chambres: s.chambres.map(c => ({ id: c.id, libelle: `${nom} — ${c.nom}`, libelle_email: c.nom, libelle_colocation: '', personnes: c.personnes === 1 ? 1 : null, prix: c.prix })),
    solde_limite: /^\d{4}-\d{2}-\d{2}$/.test(s.solde_avant || '') ? s.solde_avant : '', solde_produit: `Makena ${nom} — {room} (Balance)`, solde_page: page, whatsapp: s.whatsapp, whatsapp_confirmation: groupe, whatsapp_colocation: groupe, whatsapp_solde: groupe, fin_texte: `See you in ${voyage.titre}.`, fin_emoji: '' };
}
