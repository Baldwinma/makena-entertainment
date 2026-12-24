// Écran « Avis » (propriétaire, AU6) : avis laissés depuis l'e-mail du lendemain. Ceux qui attendent se lisent un par un, en grand :
// Publier (il part à droite, la note en ligne bouge) ou Masquer (il part à gauche). Les publiés s'affichent sur la page destination dès 3.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { mouvementReduit } from './ventes-graphes.js';
import { jour, nombre } from './ventes-pieces.js';
import { echanger, onglets, retirer, tete } from './mouvement.js';
import { etoiles, noteEnLigne } from './avis-pieces.js';

etendre({
  av_o_attente: ['À lire, {n}', 'To read, {n}'], av_o_publie: ['Publiés, {n}', 'Live, {n}'], av_o_masque: ['Masqués, {n}', 'Hidden, {n}'],
  av_reste: ['Encore {n} à lire après celui-ci', '{n} more to read after this one'], av_dernier: ['C’est le dernier à lire', 'This is the last one to read'],
  av_lu: ['Tout est lu.', 'All read.'], av_lu_d: ['Les prochains avis arrivent le lendemain de chaque soirée.', 'New reviews arrive the day after each party.'],
  av_retenu: ['Assez d’étoiles pour se publier seul : il contient peut-être un lien ou un mot interdit.', 'Enough stars to publish by itself: it may contain a link or a banned word.'],
  av_regle: ['Le site montre les avis d’une destination dès 3 publiés.', 'The site shows a destination’s reviews from 3 published.'],
  av_seuil: ['À partir de {n} étoiles, un avis se publie tout seul.', 'From {n} stars, a review publishes itself.'], av_changer: ['Changer', 'Change'],
  av_annuler: ['Annuler', 'Undo'], av_ok_attente: ['Avis remis à lire.', 'Review back to read.'],
});

const STATUTS = ['attente', 'publie', 'masque'];
const DEPART_MS = 280;

export async function afficherAvis(main, ctx) {
  const { fonction, annoncer, signaler, actif = () => true } = ctx;
  const recharger = () => afficherAvis(main, ctx);
  main.className = 'mka-main mka-main--avis';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('div', { class: 'vz' }, tete(t('av_nav')), squelette(t('chargement'))));
  let liste, seuil;
  try {
    [liste, seuil] = await Promise.all([fonction('admin-avis').then(d => d.avis || []),
      fonction('admin-site', { query: '?action=reglage&nom=emails' }).then(d => Number(d.contenu?.soiree_lendemain?.seuil_avis) || null, () => null)]);
  } catch (e) { main.removeAttribute('aria-busy'); if (actif()) signaler(e, recharger); return; }
  if (!actif()) return;
  main.removeAttribute('aria-busy');

  const par = s => liste.filter(a => a.statut === s);
  let filtre = par('attente').length || !liste.length ? 'attente' : 'publie', occupe = false;
  const zone = el('div', { id: 'av-zone', role: 'tabpanel', 'aria-label': t('av_titre'), tabindex: '-1' });
  const bilan = noteEnLigne();
  const nomOnglet = s => t('av_o_' + s, { n: nombre(par(s).length) });
  const barre = onglets({ titre: t('av_filtre'), panneau: 'av-zone', attr: 'data-av-filtre', actif: filtre, liste: STATUTS.map(s => ({ cle: s, nom: nomOnglet(s) })), surChoix: (s, sens) => { filtre = s; echanger(zone, sens, ...vue()); } });

  const signature = a => el('p', { class: 'av-qui' }, el('b', { texte: a.prenom || '—' }), ' ', el('small', { class: 'av-soiree', texte: [a.soiree || a.billet, jour(a.date, { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(', ') }), a.email ? el('small', { class: 'av-mail', texte: a.email }) : null);
  const bouton = (a, statut, classe, ligne) => el('button', { type: 'button', class: classe, [statut === 'publie' ? 'data-av-publier' : 'data-av-masquer']: a.cle, texte: t(statut === 'publie' ? 'av_publier' : 'av_masquer'), onclick: () => decider(a, statut, ligne()) });

  /* en attente : un seul avis à la fois */
  function lecture() {
    const l = par('attente'), a = l[0];
    if (!a) return [el('div', { class: 'av-fini', 'data-av-fini': true }, el('h2', { texte: t('av_lu') }), el('p', { texte: t('av_lu_d') }))];
    const carte = el('article', { class: 'av-carte', 'data-av': a.cle }, etoiles(a.note),
      el('blockquote', { class: a.texte ? 'av-texte' : 'av-texte av-sans', texte: a.texte || t('av_sans_texte') }), signature(a),
      seuil && a.note >= seuil ? el('p', { class: 'vz-s av-retenu', texte: t('av_retenu') }) : null);
    return [carte, el('div', { class: 'av-actes' }, bouton(a, 'masque', 'vz-bt', () => carte), bouton(a, 'publie', 'vz-bt vz-bt--plein', () => carte)),
      el('p', { class: 'vz-s av-reste', 'data-av-reste': l.length - 1, texte: l.length > 1 ? t('av_reste', { n: l.length - 1 }) : t('av_dernier') })];
  }
  const rangee = a => { const li = el('li', { class: 'av-ligne', 'data-av': a.cle, 'data-mv': a.cle }, etoiles(a.note), el('p', { class: a.texte ? 'av-l-texte' : 'av-l-texte av-sans', texte: a.texte || t('av_sans_texte') }),
    el('div', { class: 'av-l-bas' }, signature(a), bouton(a, a.statut === 'publie' ? 'masque' : 'publie', 'vz-lien', () => li))); return li; };
  const vue = () => {
    if (filtre === 'attente') return lecture();
    const l = par(filtre);
    return [l.length ? el('ul', { class: 'av-ul', role: 'list' }, ...l.map(rangee)) : el('p', { class: 'vz-vide', texte: t(liste.length ? 'av_vide_filtre' : 'av_vide') })];
  };
  const compteurs = () => { STATUTS.forEach(s => barre.renommer(s, nomOnglet(s))); bilan.peindre(par('publie')); };

  const poster = (a, statut) => fonction('admin-avis', { methode: 'POST', corps: { cle: a.cle, statut } }).then(() => { liste = liste.map(x => (x.cle === a.cle ? { ...x, statut } : x)); });

  /** L'avis part tout de suite du côté choisi ; si le serveur refuse, il revient à sa place. */
  async function decider(a, statut, noeud) {
    if (occupe) return;
    occupe = true;
    const boutons = [...zone.querySelectorAll('button')]; boutons.forEach(b => { b.disabled = true; });
    const sens = statut === 'publie' ? 1 : -1, avant = a.statut, seul = filtre === 'attente';
    const depart = seul && !mouvementReduit() ? noeud.animate?.([{ transform: 'none', opacity: 1 }, { transform: `translateX(${sens * 70}%) rotate(${sens * 5}deg)`, opacity: 0 }], { duration: DEPART_MS, easing: 'cubic-bezier(.4,0,.8,.4)', fill: 'forwards' }) : null;
    try {
      await Promise.all([poster(a, statut), depart?.finished]);
      compteurs();
      if (seul) echanger(zone, 0, ...vue()); else { await retirer(noeud, sens); if (!zone.querySelector('[data-av]')) echanger(zone, 0, ...vue()); }
      (zone.querySelector('[data-av-publier],[data-av-masquer]') || zone).focus({ preventScroll: true });
      annoncer(t(statut === 'publie' ? 'av_ok_publie' : 'av_ok_masque'), { ton: 'ok', action: { texte: t('av_annuler'), faire: () => remettre(a, avant) } });
    } catch (e) { depart?.cancel(); signaler(e); } finally { occupe = false; boutons.forEach(b => { b.disabled = false; }); }
  }
  async function remettre(a, statut) {
    if (occupe) return;
    occupe = true;
    try { await poster(a, statut); compteurs(); echanger(zone, 0, ...vue()); annoncer(t('av_ok_' + statut), { ton: 'ok' }); } catch (e) { signaler(e); } finally { occupe = false; }
  }

  remplir(main, el('div', { class: 'vz av' }, tete(t('av_nav')), barre,
    el('div', { class: 'av-deux' }, zone, el('div', { class: 'av-cote' }, bilan.noeud,
      el('p', { class: 'av-regle' }, t('av_regle'), ' ', seuil ? t('av_seuil', { n: seuil }) + ' ' : null, el('a', { class: 'av-lien', href: '#/reglages/avis', texte: t('av_changer') }))))));
  remplir(zone, ...vue());
  compteurs();
}
