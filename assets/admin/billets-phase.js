// Billetterie : la phase choisie dans le grand escalier (prix, places, nom) et le brouillon des phases d'un billet.
// Rien ne part tant qu'on n'a pas touché « Enregistrer » ; chaque saisie fait bouger la marche tout de suite.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { interrupteur } from './mouvement.js';
import { argent, nombre } from './ventes-pieces.js';
import { compteur, champ } from './billets-pieces.js';
import { resteDe } from './billets-calc.js';
import { choixFin, direFin } from './billets-fin.js';

etendre({
  bl_e_epuisee: ['Épuisée', 'Sold out'], bl_e_cours: ['En cours', 'On sale now'], bl_e_premier: ['Ouvre en premier', 'Opens first'], bl_e_avenir: ['À venir', 'Upcoming'], bl_e_neuve: ['Nouvelle', 'New'], bl_e_finie: ['Terminée', 'Ended'],
  bl_info_vendus: ['{v} vendus', '{v} sold'], bl_info_reste: ['{n} places restantes', '{n} spots left'], bl_info_reste_1: ['1 place restante', '1 spot left'], bl_info_libre: ['places sans limite', 'no limit on spots'],
  bl_info_puis: ['puis {p}', 'then {p}'], bl_info_places: ['{n} places', '{n} spots'], bl_info_inconnu: ['Ventes indisponibles pour l’instant.', 'Sales unavailable right now.'],
  bl_prix_de: ['Prix ({d})', 'Price ({d})'], bl_n_prix: ['prix', 'price'], bl_n_places: ['places', 'spots'], bl_sans: ['Sans limite de places', 'No limit on spots'],
  bl_nom: ['Nom de la phase', 'Phase name'], bl_retirer: ['Retirer cette phase', 'Remove this phase'],
  bl_err_nom: ['Donnez un nom à la phase.', 'Give the phase a name.'], bl_err_vendues: ['Au moins {n} places : elles sont déjà vendues.', 'At least {n} spots: they are already sold.'],
  bl_moins_cher: ['Attention : moins cher que {n}.', 'Careful: cheaper than {n}.'], bl_origine: ['Au départ : {p}, {k}.', 'Originally: {p}, {k}.'], bl_illimitees: ['places sans limite', 'no limit on spots'],
  bl_r_nom: ['Nom', 'Name'], bl_r_retiree: ['retirée', 'removed'], bl_r_libre: ['sans limite', 'no limit'], bl_nouvelle: ['Nouvelle phase', 'New phase'],
});

export const symbole = devise => argent(0, devise).replace(/[\d\s.,]/g, '') || devise;
const places = k => (k == null ? t('bl_illimitees') : t('bl_info_places', { n: nombre(k) }));

/** Brouillon des phases : copie modifiable. `texte*` : saisie refusée, gardée à l'écran avec son message. */
export const brouillonDe = b => ({ phases: b.phases.map(p => ({ ...p })), ajouts: 0 });

/** Ce qui change par rapport au serveur : [{ phase, type: prix|places|nom|neuve|retiree, avant, apres }]. */
export function changements(b, d) {
  const avant = new Map(b.phases.map(p => [p.id, p])), l = [];
  for (const p of d.phases) {
    const o = avant.get(p.id);
    if (!o) { l.push({ type: 'neuve', phase: p }); continue; }
    if (o.nom !== p.nom) l.push({ type: 'nom', phase: p, avant: o.nom, apres: p.nom });
    if (o.prix !== p.prix) l.push({ type: 'prix', phase: p, avant: o.prix, apres: p.prix });
    if (o.cap !== p.cap) l.push({ type: 'places', phase: p, avant: o.cap, apres: p.cap });
    if (o.fin && (o.fin.mode !== p.fin.mode || o.fin.date !== p.fin.date)) l.push({ type: 'fin', phase: p, avant: o.fin, apres: p.fin });
  }
  for (const o of b.phases) if (!d.phases.some(p => p.id === o.id)) l.push({ type: 'retiree', phase: o });
  return l;
}

/** Résumé d'un changement : « Early Bird : 20 € → 25 € », avec le sens (monte, descend). */
export function direChangement(b, c) {
  const val = x => (c.type === 'prix' ? argent(x, b.devise) : c.type === 'places' ? (x == null ? t('bl_r_libre') : t('bl_info_places', { n: nombre(x) })) : c.type === 'fin' ? direFin(x) : x);
  const fin = c.type === 'neuve' ? `${argent(c.phase.prix, b.devise)}, ${places(c.phase.cap)}` : c.type === 'retiree' ? t('bl_r_retiree') : val(c.apres);
  const chiffre = c.type === 'prix' || c.type === 'places', sens = !chiffre ? '' : (c.apres ?? Infinity) > (c.avant ?? Infinity) ? 'monte' : 'descend';
  return el('p', { class: 'bl-chg', 'data-sens': sens || null }, el('span', { texte: c.type === 'nom' ? t('bl_r_nom') : c.phase.nom }), 'avant' in c ? el('s', { texte: val(c.avant) }) : null, el('b', { texte: fin }));
}

/** Nouvelle phase au bout de l'escalier : un peu plus chère que la dernière, à ajuster. */
export function ajouterPhase(d) {
  const der = d.phases.at(-1), noms = new Set(d.phases.map(p => p.nom));
  let nom = t('bl_nouvelle');
  for (let i = 2; noms.has(nom); i++) nom = `${t('bl_nouvelle')} ${i}`;
  const p = { id: 'neuve-' + ++d.ajouts, nom, prix: (der?.prix || 0) + ((der?.prix || 0) > 6000 ? 2000 : 500), cap: 50, vendus: 0, epuisee: false, active: false, neuve: true };
  d.phases.push(p);
  return p;
}

export const rangEnCours = d => { const a = d.phases.findIndex(p => p.active); return a >= 0 ? a : d.phases.findIndex(p => !p.epuisee); };

function etatPhase(b, d, i) {
  const p = d.phases[i], ici = rangEnCours(d);
  if (b.etat === 'passe') return 'finie';
  if (p.neuve) return 'neuve';
  if (p.terminee) return 'finie';
  return p.epuisee || ici < 0 || i < ici ? 'epuisee' : i > ici ? 'avenir' : b.etat === 'ferme' ? 'premier' : 'cours';
}

function info(b, d, i) {
  const p = d.phases[i], suite = d.phases[i + 1], n = resteDe(p);
  if (b.inconnu) return `${places(p.cap)}. ${t('bl_info_inconnu')}`;
  if (p.vendus == null) return places(p.cap);
  if (p.terminee) return t('bl_info_vendus', { v: nombre(p.vendus) });
  const reste = n == null ? t('bl_info_libre') : n === 1 ? t('bl_info_reste_1') : t('bl_info_reste', { n: nombre(n) });
  return [t('bl_info_vendus', { v: nombre(p.vendus) }), reste, i === rangEnCours(d) && suite ? t('bl_info_puis', { p: argent(suite.prix, b.devise) }) : ''].filter(Boolean).join(', ');
}

/**
 * Bloc d'édition de la phase `id`. tk : billet du serveur (prix de départ, catalogue) ; bouge() : une valeur a changé ; retirer(p).
 * fins : { dest, commune(p) } pour la date limite (absent : pas ce réglage).
 * Le nom et le retrait n'existent que pour un billet du catalogue (les autres se règlent dans « Billets créés ici »).
 */
export function blocPhase({ b, tk, d, id, bouge, retirer, fins = null }) {
  const i = d.phases.findIndex(p => p.id === id), p = d.phases[i], net = String(`${b.id}-${id}`).replace(/[^a-z0-9_-]/gi, ''), modifiable = !!tk.catalogue;
  const err = el('p', { class: 'mka-err', id: 'err-' + net, role: 'alert' });
  const titre = el('h3', { class: 'bl-phn', texte: p.nom }), ligneInfo = el('p', { class: 'vz-s', 'data-vendues': true }), alerte = el('p', { class: 'bl-alerte', role: 'status' });
  const fautes = p.fautes ??= {};
  const dire = () => { err.textContent = Object.values(fautes)[0] || ''; };
  const poser = (cle, champ2, message, faire) => {
    if (message) { fautes[cle] = message; champ2.setAttribute('aria-invalid', 'true'); } else { delete fautes[cle]; champ2.removeAttribute('aria-invalid'); faire(); }
    dire(); actualiser(); bouge();
  };
  const cPrix = compteur({ id: 'px-' + net, valeur: p.prix == null ? '' : Number((p.prix / 100).toFixed(2)), nom: t('bl_n_prix'), attrs: { 'data-prix': true, 'aria-describedby': 'err-' + net }, surSaisie: v => {
    const c = Math.round(Number(v) * 100);
    poser('prix', cPrix.input, v === '' || !Number.isFinite(c) || c < 0 ? t('bi_prix_err') : '', () => { p.prix = c; });
  } });
  const cPlaces = compteur({ id: 'pl-' + net, valeur: p.cap ?? '', pas: 10, min: p.vendus || 0, nom: t('bl_n_places'), depart: () => p.vendus || 0, attrs: { 'data-capacite': true, inputmode: 'numeric', placeholder: t('bi_illimite'), 'aria-describedby': 'err-' + net }, surSaisie: v => {
    const n = Number(v), min = p.vendus || 0;
    poser('places', cPlaces.input, v === '' ? '' : !Number.isInteger(n) || n < 0 ? t('bi_places_err') : n < min ? t('bl_err_vendues', { n: nombre(min) }) : '', () => { p.cap = v === '' ? null : n; });
    sans.setAttribute('aria-checked', String(v === ''));
  } });
  let derniere = p.cap ?? 100;
  const sans = interrupteur({ actif: p.cap == null, nom: t('bl_sans'), attrs: { 'data-bi-sans-limite': true }, surChange: oui => {
    if (oui) derniere = p.cap ?? derniere;
    cPlaces.input.value = oui ? '' : Math.max(derniere, p.vendus || 0);
    cPlaces.input.dispatchEvent(new Event('input', { bubbles: true }));
  } });
  const nom = modifiable ? el('input', { id: 'nm-' + net, class: 'bl-f', 'data-rel-nom': true, value: p.nom, maxlength: 80, autocomplete: 'off', 'aria-describedby': 'err-' + net }) : null;
  nom?.addEventListener('input', () => { const v = nom.value.trim(); poser('nom', nom, v ? '' : t('bl_err_nom'), () => { p.nom = v; titre.textContent = v; }); });
  const source = (tk.tiers || []).find(x => x.id === id);
  const depart = source && Number.isFinite(source.defaultPrice) && (source.defaultPrice !== source.effectivePrice || (source.defaultCapacity ?? null) !== (source.effectiveCapacity ?? null))
    ? el('p', { class: 'vz-s', 'data-bi-origine': true, texte: t('bl_origine', { p: argent(source.defaultPrice, b.devise), k: places(source.defaultCapacity ?? null) }) }) : null;
  const etat = etatPhase(b, d, i);
  function actualiser() {
    const j = d.phases.indexOf(p), avant = d.phases[j - 1];
    ligneInfo.textContent = info(b, d, j);
    alerte.textContent = avant && p.prix != null && p.prix < avant.prix ? t('bl_moins_cher', { n: avant.nom }) : '';
  }
  const bloc = el('div', { class: 'bl-phase', 'data-palier': `${b.id}:${id}` },
    el('div', { class: 'bl-phase-t' }, titre, el('span', { class: 'bl-et', 'data-etat': etat, texte: t('bl_e_' + etat) })), ligneInfo,
    el('div', { class: 'bl-duo' }, champ(t('bl_prix_de', { d: symbole(b.devise) }), cPrix), champ(t('bi_places'), cPlaces)),
    alerte, err, depart,
    el('div', { class: 'bl-li bl-li--fin' }, el('span', { class: 'bl-li-t', texte: t('bl_sans') }), sans),
    /* sans phase suivante, une date ne ferait rien */
    fins && p.fin && i < d.phases.length - 1 ? choixFin({ p, id: net, dest: fins.dest, commune: fins.commune(p), poser: (champ2, message) => poser('fin', champ2, message, () => {}) }) : null,
    nom ? champ(t('bl_nom'), nom) : null,
    modifiable && d.phases.length > 1 ? el('button', { type: 'button', class: 'bl-mal', 'data-rel-retirer': true, texte: t('bl_retirer'), onclick: () => retirer(p) }) : null);
  dire(); actualiser();
  return Object.assign(bloc, { nom, focusFaute: () => bloc.querySelector('[aria-invalid]')?.focus() });
}
