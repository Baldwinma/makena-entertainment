// Page Ventes : pièces communes aux vues (section, ligne touchable, barres, jauge, lecture des visites) et formats.
import { t, etendre, pct } from './i18n.js';
import { el, remplir, squelette, titre as enAffiche } from './dom.js';
import { pousser } from './mouvement.js';

etendre({
  vz_err_visites: ['Impossible de charger les visites.', 'Could not load visits.'], vz_reessayer: ['Réessayer', 'Try again'],
  vz_charge_visites: ['Visites en cours de lecture', 'Loading visits'],
});

export const enAnglais = () => document.documentElement.lang === 'en';
const langue = () => (enAnglais() ? 'en-US' : 'fr-FR');
export const nombre = n => Number(n || 0).toLocaleString(langue());
export const pourcent = x => pct(Number(x || 0).toLocaleString(langue(), { maximumFractionDigits: 1 }));
export const part = (n, sur) => (sur ? pourcent(100 * n / sur) : pct(0));
/** Montant en centimes ; les centimes seulement quand il y en a. */
export const argent = (c, devise = 'eur') => (Number(c || 0) / 100).toLocaleString(langue(), { style: 'currency', currency: String(devise || 'eur').toUpperCase(), minimumFractionDigits: Number(c || 0) % 100 ? 2 : 0, maximumFractionDigits: 2 });
/** Montant sans centimes, pour les grands chiffres. */
export const argentRond = (c, devise) => argent(Math.round(Number(c || 0) / 100) * 100, devise);
/* en-tête des tableaux : montants par devise, mis bout à bout quand le taux manque */
export const sommes = s => { const e = Object.entries(s || {}).filter(([, v]) => v); return e.length ? e.map(([d, v]) => argent(v, d)).join(' + ') : argent(0, 'eur'); };
export const jour = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => (iso ? new Date(String(iso).slice(0, 10) + 'T12:00:00Z').toLocaleDateString(langue(), { ...opts, timeZone: 'UTC' }) : '');
export const jourMois = iso => jour(iso, { day: 'numeric', month: 'short' });
export const jourHeure = iso => (iso ? new Date(iso).toLocaleString(langue(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

/* couleur d'une destination : fixe (ordre des pages), jamais selon le classement ; les voyages gardent la leur */
const COULEURS = ['var(--vz-tq)', 'var(--vz-mg)', 'var(--vz-or)'];
export const couleurDe = (destinations, id) => (id === 'voyages' ? 'var(--vz-vi)' : COULEURS[(destinations || []).findIndex(d => d.id === id)] || 'var(--mut)');

/** Section titrée ; `lien` : { texte, faire, cle }. */
export function section(cle, titre, { lien, droite, point, attrs = {} } = {}, ...corps) {
  const id = 'vz-' + cle + '-t';
  return el('section', { class: 'vz-sec', 'data-vz-bloc': cle, 'aria-labelledby': id, ...attrs },
    el('header', { class: 'vz-sec-t' }, el('h2', { id }, point ? el('i', { class: 'vz-pt', style: `--c:${point}`, 'aria-hidden': 'true' }) : null, (typeof titre === 'string' && enAffiche(titre)) || titre),
      droite ? el('b', { class: 'vz-droite', texte: droite }) : null,
      lien ? el('button', { type: 'button', class: 'vz-lien', 'data-vz-aller': lien.cle || null, onclick: lien.faire, texte: lien.texte }) : null),
    ...corps);
}

/** Ligne : nom et valeur en haut, deux petits textes dessous, puis un élément (jauge, barre) sur toute la largeur. Bouton si `faire`. */
export function rang({ nom, valeur, sous, sousDroite, bas, point, faire, attrs = {} }) {
  const corps = [el('b', { class: 'vz-r-n' }, point ? el('i', { class: 'vz-pt', style: `--c:${point}`, 'aria-hidden': 'true' }) : null, nom), el('b', { class: 'vz-r-v' }, valeur ?? ''),
    sous || sousDroite ? el('small', { texte: sous || '' }) : null, sous || sousDroite ? el('small', { class: 'vz-r-v' }, ...[sousDroite].flat().filter(Boolean)) : null, bas || null];
  return faire ? el('button', { type: 'button', class: 'vz-rang', onclick: faire, ...attrs }, ...corps) : el('div', { class: 'vz-rang', ...attrs }, ...corps);
}

/** Barre qui pousse de son ancienne longueur à la nouvelle (`cle` : même barre d'un filtre à l'autre). */
export const barre = (v, max, couleur, cle) => el('span', { class: 'vz-barre', 'aria-hidden': 'true' }, pousser(el('i', { style: `--c:${couleur || 'var(--vz-tq)'}` }), 'width', `${v ? Math.min(100, Math.max(1, 100 * v / Math.max(1, max))) : 0}%`, { cle: cle && 'barre.' + cle }));

/** Liste à barres : lignes [{ nom, v, texte, sous, couleur, faire, attrs }] ; `presse` = filtre actif. */
export function barres(lignes, { couleur, attrs = {} } = {}) {
  const max = Math.max(1, ...lignes.map(l => l.v));
  return el('ul', { class: 'vz-liste', role: 'list', ...attrs }, ...lignes.map(l => el('li', l.li || {}, rang({ nom: l.nom, valeur: l.texte ?? nombre(l.v), sous: l.sous, sousDroite: l.sousDroite, point: l.couleur, faire: l.faire, attrs: l.attrs, bas: barre(l.v, max, l.couleur || couleur, Object.keys(attrs)[0] && Object.keys(attrs)[0] + l.nom) }))));
}

/** Jauge d'une soirée : un segment par phase (largeur = places), rempli selon les ventes. Sans capacité : pas de jauge. */
export function jauge(ligne, couleur) {
  if (!ligne.capacite) return null;
  return el('span', { class: 'vz-jauge', style: `--c:${couleur}`, 'aria-hidden': 'true' }, ...ligne.releases.filter(r => r.capacite).map(r => pousser(el('i', { style: `flex:${r.capacite}` }), '--p', `${Math.min(100, 100 * r.vendus / r.capacite)}%`, { cle: ligne.id && `jauge.${ligne.id}.${r.nom}` })));
}

export const vide = texte => el('p', { class: 'vz-vide', texte });
export const deux = (...x) => el('div', { class: 'vz-deux' }, ...x);

/** Zone remplie par les visites de la période : squelette, contenu, ou erreur avec « Réessayer ». */
export function zoneVisites(ctx, rendre) {
  const zone = el('div', { 'data-vz-visites': true });
  const lire = async () => {
    const deja = ctx.visitesLues();
    if (deja) return void remplir(zone, ...[rendre(deja)].flat());
    remplir(zone, squelette(t('vz_charge_visites'), 'court'));
    try { remplir(zone, ...[rendre(await ctx.visites())].flat()); } catch (e) {
      console.error('visites non lues', e);
      remplir(zone, el('p', { class: 'mka-err', role: 'alert', texte: t('vz_err_visites') }), el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-vz-reessayer': true, texte: t('vz_reessayer'), onclick: lire }));
    }
  };
  lire();
  return zone;
}
