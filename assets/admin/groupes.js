// Ventes › Clients › Groupes : paiements groupés (un lien par ami). Ceux qui attendent d'abord, délai le plus proche en haut ;
// une case par part, qui manque encore. Un groupe touché s'ouvre dans le panneau. Lit admin-groupes.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { feuille } from './mouvement.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { argent, nombre, rang, sommes, vide } from './ventes-pieces.js';
import { sansRetires, etatGroupe, groupesPresses, rangerGroupes, resteEncaisser, tempsRestant } from './listes-calc.js';
import { bouton, dateCourte, dateHeure, erreur, puces, recherche, trio } from './listes-pieces.js';

etendre({
  gr_note: ['Chaque ami paie sa part avec son lien. Une part non payée au délai est remise en vente ; les parts payées gardent leur billet.', 'Each friend pays their share with their own link. A share unpaid at the deadline goes back on sale; paid shares keep their ticket.'],
  gr_n_cours: ['en cours', 'open'], gr_n_parts: ['parts payées', 'shares paid'], gr_n_reste: ['à encaisser', 'left to collect'], gr_sur: ['{p} sur {n}', '{p} of {n}'],
  gr_filtre: ['Filtrer les groupes', 'Filter groups'], gr_tous: ['Tous', 'All'], gr_f_cours: ['En cours', 'Open'], gr_f_complet: ['Tout payé', 'Fully paid'], gr_f_fini: ['Terminés', 'Closed'], gr_f_annule: ['Annulés', 'Cancelled'],
  gr_chercher: ['Chercher un groupe', 'Find a group'], gr_chercher_ex: ['Soirée, nom, e-mail', 'Event, name, email'],
  gr_payees: ['{p} sur {n} payées', '{p} of {n} paid'], gr_de: ['Groupe de {n}, {d}', '{n}’s group, {d}'], gr_manque: ['Manque : {l}', 'Missing: {l}'], gr_et: ['{l} et {n} autres', '{l} and {n} more'],
  gr_reste_j: ['reste {j} j {h} h', '{j}d {h}h left'], gr_reste_h: ['reste {h} h {m}', '{h}h {m}m left'], gr_reste_m: ['reste {m} min', '{m} min left'], gr_passe: ['délai passé', 'deadline passed'],
  gr_complet: ['Tout payé', 'Fully paid'], gr_fini: ['Terminé', 'Closed'], gr_annule: ['Annulé', 'Cancelled'],
  gr_paye: ['Payé', 'Paid'], gr_attente: ['En attente', 'Waiting'], gr_libere: ['Remise en vente', 'Back on sale'],
  gr_part: ['par personne', 'per person'], gr_encaisse: ['encaissés', 'collected'], gr_delai: ['délai', 'deadline'], gr_personnes: ['Les personnes', 'People'],
  gr_relancer: ['Relancer les {n} qui manquent', 'Remind the {n} missing'], gr_lien: ['Renvoyer son lien', 'Resend their link'],
  gr_relance_ok: ['Lien renvoyé à {q}.', 'Link sent to {q}.'], gr_relances_ok: ['Liens renvoyés : {n}.', 'Links sent: {n}.'], gr_relance_le: ['relancé le {d}', 'reminded {d}'], gr_refuses: ['E-mails refusés : {n}.', 'Emails refused: {n}.'],
  gr_plus24: ['Donner 24 h de plus', 'Give 24 more hours'], gr_plus24_conf: ['Donner 24 h de plus au groupe « {n} » ? Les places restent bloquées, et ceux qui n’ont pas payé reçoivent un e-mail avec le nouveau délai.', 'Give the group “{n}” 24 more hours? Spots stay held, and those who haven’t paid get an email with the new deadline.'],
  gr_plus24_ok: ['Nouveau délai : {d}.', 'New deadline: {d}.'],
  gr_e_recent: ['Déjà relancé il y a moins de 10 minutes. Réessayez un peu plus tard.', 'Reminded less than 10 minutes ago. Try again a bit later.'], gr_e_personne: ['Plus personne à relancer : la liste a changé.', 'Nobody left to remind: the list changed.'],
  gr_e_refuse: ['L’e-mail n’est pas parti. Vérifiez l’adresse, puis réessayez.', 'The email was not sent. Check the address, then try again.'], gr_e_ferme: ['Ce groupe est fini : son délai est passé.', 'This group is closed: its deadline passed.'],
  gr_e_maximum: ['Impossible d’aller plus loin : 7 jours au plus, et jamais après la soirée.', 'Can’t go further: 7 days at most, and never past the party.'],
  gr_annuler: ['Annuler le groupe', 'Cancel the group'],
  gr_annuler_conf: ['Annuler le groupe « {n} » ? Les places non payées repartent en vente tout de suite, les billets déjà payés restent valables, et les amis qui n’ont pas payé reçoivent un e-mail. Action définitive.', 'Cancel the group “{n}”? Unpaid spots go back on sale right away, paid tickets stay valid, and friends who haven’t paid get an email. This can’t be undone.'],
  gr_annule_ok: ['Groupe annulé, places remises en vente.', 'Group cancelled, spots back on sale.'],
  gr_vide: ['Aucun groupe pour l’instant. Ils apparaissent quand un client partage sa commande depuis le panier.', 'No groups yet. They show up when a customer splits their order from the cart.'],
  gr_rien: ['Aucun groupe ne correspond.', 'No group matches.'], gr_plus: ['Voir la suite ({n})', 'Show more ({n})'],
});

const PAR_PAGE = 20, MANQUE_MAX = 3, URGENT_MIN = 360, ETATS = ['cours', 'complet', 'fini', 'annule'];
const statut = p => ({ paye: 'gr_paye', attente: 'gr_attente' }[p.statut] || 'gr_libere');
const attendus = g => g.parts.filter(p => p.statut === 'attente');

function delai(g) {
  const e = etatGroupe(g);
  if (e !== 'cours') return el('span', { class: 'lg-etat', 'data-gr-etat': e, texte: t('gr_' + e) });
  const r = tempsRestant(g.expire);
  return el('span', { class: 'lg-etat', 'data-gr-etat': !r || r.minutes < URGENT_MIN ? 'urgent' : 'cours', texte: !r ? t('gr_passe') : r.j ? t('gr_reste_j', r) : r.h ? t('gr_reste_h', { h: r.h, m: String(r.m).padStart(2, '0') }) : t('gr_reste_m', { m: r.m }) });
}
/* une case par part, payées d'abord : on voit d'un coup d'œil ce qui manque */
const cases = g => el('span', { class: 'lg-parts', 'aria-hidden': 'true' }, ...['paye', 'attente', 'libere'].flatMap(s => g.parts.filter(p => p.statut === s)).map(p => el('i', { 'data-p': p.statut })));
function manque(g) {
  const l = attendus(g).map(p => p.nom || p.email), debut = l.slice(0, MANQUE_MAX).join(', ');
  return t('gr_manque', { l: l.length > MANQUE_MAX ? t('gr_et', { l: debut, n: l.length - MANQUE_MAX }) : debut });
}

function ligneGroupe(g, outils) {
  const cours = etatGroupe(g) === 'cours';
  return el('button', { type: 'button', class: 'lg-groupe', 'data-gr-groupe': g.id, onclick: () => panneauGroupe(g, outils) },
    el('b', { class: 'lg-nom', texte: g.nomSoiree }), el('b', { class: 'lg-compte', texte: t('gr_payees', { p: nombre(g.payees), n: nombre(g.parts.length) }) }), cases(g),
    el('small', { class: 'lg-qui', texte: cours ? manque(g) : t('gr_de', { n: g.parts[0]?.nom || g.parts[0]?.email || '', d: dateCourte(g.cree) }) }), delai(g));
}

function boutonAnnuler(g, { fonction, annoncer, signaler, recharger }) {
  const b = bouton(t('gr_annuler'), async () => {
    if (!window.confirm(t('gr_annuler_conf', { n: g.nomSoiree }))) return;
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    try { await fonction('admin-groupes', { methode: 'POST', corps: { id: g.id } }); fermerPanneau(); await recharger(); annoncer?.(t('gr_annule_ok'), { ton: 'ok' }); }
    catch (e) { b.disabled = false; b.removeAttribute('aria-busy'); signaler(e); }
  }, { 'data-gr-annuler': g.id });
  b.classList.add('vz-bt--mal');
  return b;
}

/** Agit sur le groupe, relit la liste, puis rouvre la fiche à jour. */
async function agir(b, g, corps, dire, outils) {
  b.disabled = true; b.setAttribute('aria-busy', 'true');
  try {
    const r = await outils.fonction('admin-groupes', { methode: 'POST', corps: { id: g.id, ...corps } }), groupes = await outils.recharger(), neuf = (groupes || []).find(x => x.id === g.id);
    if (neuf) panneauGroupe(neuf, outils);
    outils.annoncer?.([dire(r), r.refuses ? t('gr_refuses', { n: r.refuses }) : ''].filter(Boolean).join(' '), { ton: r.refuses ? 'erreur' : 'ok' });
  } catch (e) {
    b.disabled = false; b.removeAttribute('aria-busy');
    const code = 'gr_e_' + e.corps?.code, texte = e.corps?.code ? t(code) : code;
    if (texte !== code) outils.annoncer?.(texte, { ton: 'erreur' }); else outils.signaler(e);
  }
}
const agirSur = (texte, attrs, g, corps, dire, outils) => { const b = bouton(texte, () => agir(b, g, corps, dire, outils), attrs); return b; };

function lignePart(p, g, cours, outils) {
  const qui = p.nom || p.email;
  return el('li', { 'data-gr-statut': p.statut }, rang({ nom: qui, valeur: el('span', { class: 'lg-st', texte: t(statut(p)) }), sous: [p.email, p.relance ? t('gr_relance_le', { d: dateHeure(p.relance) }) : ''].filter(Boolean).join(', ') }),
    cours && p.statut === 'attente' ? agirSur(t('gr_lien'), { 'data-gr-lien': p.k, 'aria-label': `${t('gr_lien')} : ${qui}` }, g, { action: 'relancer', k: p.k }, () => t('gr_relance_ok', { q: qui }), outils) : null);
}

function panneauGroupe(g, outils) {
  const cours = etatGroupe(g) === 'cours', l = attendus(g);
  const plus = bouton(t('gr_plus24'), () => { if (window.confirm(t('gr_plus24_conf', { n: g.nomSoiree }))) agir(plus, g, { action: 'prolonger' }, r => t('gr_plus24_ok', { d: dateHeure(r.expire) }), outils); }, { 'data-gr-plus24': true });
  const tous = l.length > 1 ? agirSur(t('gr_relancer', { n: l.length }), { 'data-gr-relancer': true }, g, { action: 'relancer' }, r => t('gr_relances_ok', { n: r.envoyes }), outils) : null;
  tous?.classList.add('vz-bt--plein');
  ouvrirPanneau({ titre: g.nomSoiree, sous: [g.tierName, t('gr_de', { n: g.parts[0]?.nom || '', d: dateCourte(g.cree) })].filter(Boolean).join(', '), cle: 'groupe:' + g.id },
    trio([[argent(g.montant, g.devise), t('gr_part')], [argent(g.montant * g.payees, g.devise), t('gr_encaisse')], [dateHeure(g.expire) || '—', t('gr_delai')]]),
    el('div', { class: 'lg' }, cases(g)),
    el('section', { 'data-gr-parts': g.id }, el('h3', { texte: t('gr_personnes') }), el('ul', { class: 'vz-liste lg-gens', role: 'list' }, ...g.parts.map(p => lignePart(p, g, cours, outils)))),
    cours ? el('div', { class: 'vz-actes' }, tous, plus, boutonAnnuler(g, outils)) : null);
}

function ecran(groupes, outils) {
  const ranges = rangerGroupes(groupes), e = { etat: 'tous', q: '', max: PAR_PAGE }, corps = el('div', { class: 'lg-corps' });
  const n = Object.fromEntries(ETATS.map(x => [x, ranges.filter(g => etatGroupe(g) === x).length]));
  const actifs = ranges.filter(g => etatGroupe(g) !== 'annule'), total = f => nombre(actifs.reduce((s, g) => s + f(g), 0));
  function dessiner() {
    const q = e.q.trim().toLowerCase();
    const l = ranges.filter(g => (e.etat === 'tous' || etatGroupe(g) === e.etat) && (!q || [g.nomSoiree, ...g.parts.flatMap(p => [p.nom, p.email])].join(' ').toLowerCase().includes(q)));
    const reste = l.length - e.max;
    remplir(corps, l.length ? el('ul', { class: 'lg-liste lg-liste--groupes', role: 'list' }, ...l.slice(0, e.max).map(g => el('li', {}, ligneGroupe(g, outils)))) : vide(t('gr_rien')),
      reste > 0 ? bouton(t('gr_plus', { n: nombre(reste) }), () => { const i = e.max; e.max += PAR_PAGE; dessiner(); corps.querySelectorAll('[data-gr-groupe]')[i]?.focus({ preventScroll: true }); }, { 'data-gr-plus': true }) : null);
  }
  dessiner();
  const etats = ETATS.filter(x => n[x]);
  return [
    trio([[nombre(n.cours), t('gr_n_cours')], [t('gr_sur', { p: total(g => g.payees), n: total(g => g.parts.length) }), t('gr_n_parts')], [sommes(resteEncaisser(ranges)), t('gr_n_reste')]], { 'data-gr-compte': true }),
    recherche({ id: 'gr-q', libelle: t('gr_chercher'), exemple: t('gr_chercher_ex'), surSaisie: v => { e.q = v; e.max = PAR_PAGE; dessiner(); } }),
    etats.length > 1 ? puces({ titre: t('gr_filtre'), attr: 'data-gr-filtre', actif: 'tous', surChoix: c => { e.etat = c; e.max = PAR_PAGE; dessiner(); }, liste: [{ cle: 'tous', nom: t('gr_tous'), n: ranges.length }, ...etats.map(x => ({ cle: x, nom: t('gr_f_' + x), n: n[x] }))] }) : null,
    corps, el('p', { class: 'vz-s', texte: t('gr_note') }),
  ];
}

export async function afficherGroupes(zone, outils) {
  const { fonction, signaler } = outils, recharger = () => { outils.annoncer?.(''); return afficherGroupes(zone, outils); };
  zone.setAttribute('aria-busy', 'true');
  remplir(zone, squelette(t('chargement'), 'court'));
  let r;
  try { [r] = await Promise.all([fonction('admin-groupes'), feuille('listes')]); } catch (e) { zone.removeAttribute('aria-busy'); erreur(zone, recharger); return signaler(e, recharger); }
  zone.removeAttribute('aria-busy');
  const groupes = (r.groupes || []).map(sansRetires);
  zone.dispatchEvent(new CustomEvent('lg-presses', { detail: groupesPresses(groupes), bubbles: true }));
  remplir(zone, el('div', { class: 'vz lg' }, ...(groupes.length ? ecran(groupes, { ...outils, recharger }) : [vide(t('gr_vide'))])));
  return groupes;
}
