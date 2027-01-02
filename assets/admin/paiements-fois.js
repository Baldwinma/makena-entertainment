// Ventes › Clients › Plusieurs fois : chaque client qui paie en plusieurs fois (payé, reste, prochaine date). Cartes refusées
// d'abord. Un client touché s'ouvre dans le panneau avec ses dates. Lit admin-paiements-fois (Stripe) ; ne prélève rien.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { feuille } from './mouvement.js';
import { ouvrirPanneau } from './ventes-panneau.js';
import { argent, jour, nombre, rang, sommes, vide } from './ventes-pieces.js';
import { ETATS, filtrer, ranger, totaux } from './paiements-fois-calc.js';
import { bouton, erreur, puces, recherche, trio } from './listes-pieces.js';

etendre({
  pf_note: ['Lu dans Stripe. Une carte refusée est réessayée toute seule ; le client reçoit un lien pour changer de carte.', 'Read from Stripe. A declined card is retried automatically; the customer gets a link to change it.'],
  pf_n_paye: ['encaissés', 'collected'], pf_n_reste: ['à encaisser', 'left to collect'], pf_n_clients: ['en cours', 'open'],
  pf_chercher: ['Chercher un client', 'Find a customer'], pf_chercher_ex: ['Nom, e-mail, pass', 'Name, email, pass'],
  pf_billet: ['Pass ou soirée', 'Pass or event'], pf_tous_billets: ['Tous', 'All'], pf_filtre: ['Filtrer par état', 'Filter by status'], pf_tous: ['Tous', 'All'],
  pf_f_refuse: ['Carte refusée', 'Card declined'], pf_f_cours: ['En cours', 'Open'], pf_f_solde: ['Tout payé', 'Fully paid'], pf_f_echoue: ['Arrêtés, non payés', 'Stopped, unpaid'], pf_f_annule: ['Arrêtés après remboursement', 'Stopped after a refund'],
  pf_sur: ['{p} sur {n} payés', '{p} of {n} paid'], pf_montants: ['{p} payés, reste {r}', '{p} paid, {r} left'], pf_montant: ['{p} payés', '{p} paid'],
  pf_prochain: ['Prochain le {d}', 'Next on {d}'], pf_essai: ['Carte refusée, nouvel essai le {d}', 'Card declined, retry on {d}'],
  pf_e_solde: ['Tout payé', 'Fully paid'], pf_e_echoue: ['Arrêté, non payé', 'Stopped, unpaid'], pf_e_annule: ['Arrêté après remboursement', 'Stopped after a refund'],
  pf_p_paye: ['payés', 'paid'], pf_p_reste: ['à payer', 'left to pay'], pf_p_sur: ['{p} sur {n}', '{p} of {n}'], pf_p_total: ['paiements faits', 'payments made'], pf_dates: ['Les paiements', 'Payments'], pf_rang: ['Paiement {n}', 'Payment {n}'],
  pf_l_paye: ['Payé', 'Paid'], pf_l_a_payer: ['À venir', 'Scheduled'], pf_l_refuse: ['Carte refusée', 'Card declined'], pf_l_arrete: ['Arrêté', 'Stopped'], pf_reessai: ['{d}, nouvel essai le {r}', '{d}, retry on {r}'],
  pf_echoue_aide: ['La carte a été refusée trop de fois : les billets ne sont plus valables. L’argent déjà payé n’a pas été rendu.', 'The card was declined too many times: the tickets are no longer valid. Money already paid was not returned.'],
  pf_annule_aide: ['Le premier paiement a été remboursé : plus rien ne sera prélevé. Les paiements suivants déjà faits se remboursent dans Stripe.', 'The first payment was refunded: nothing more will be charged. Later payments already made are refunded in Stripe.'],
  pf_stripe: ['Ouvrir dans Stripe', 'Open in Stripe'], pf_ecrire: ['Écrire au client', 'Email the customer'],
  pf_rendu: ['Rendu au client', 'Returned to the customer'],
  pf_vide: ['Personne ne paie en plusieurs fois pour l’instant.', 'Nobody is paying in installments yet.'], pf_rien: ['Aucun client ne correspond.', 'No customer matches.'], pf_plus: ['Voir la suite ({n})', 'Show more ({n})'],
  pf_illisibles: ['{n} paiement(s) impossible(s) à lire : regardez-les dans Stripe.', '{n} payment(s) could not be read: check them in Stripe.'],
  pf_absent: ['Ce paiement n’est pas encore visible dans Stripe. Réessayez dans une minute.', 'This payment is not visible in Stripe yet. Try again in a minute.'],
});

const PAR_PAGE = 20;
const ouvert = p => p.etat === 'cours' || p.etat === 'refuse';
/* une case par paiement ; un plan arrêté n'attend plus rien */
const cases = p => el('span', { class: 'lg-parts', 'aria-hidden': 'true' }, ...p.echeances.map(e => el('i', { 'data-p': e.etat === 'paye' ? 'paye' : !ouvert(p) ? 'libere' : e.etat === 'refuse' ? 'refuse' : 'attente' })));
const suite = p => (p.etat === 'refuse' ? t('pf_essai', { d: jour(p.prochaine?.date) }) : p.etat === 'cours' ? t('pf_prochain', { d: jour(p.prochaine?.date) }) : t('pf_e_' + p.etat));

function lignePlan(p) {
  return el('button', { type: 'button', class: 'lg-groupe', 'data-pf-plan': p.id, onclick: () => panneauPlan(p) },
    el('b', { class: 'lg-nom', texte: p.nom || p.email || '—' }), el('b', { class: 'lg-compte', texte: t('pf_sur', { p: nombre(p.payes), n: nombre(p.fois) }) }), cases(p),
    el('small', { class: 'lg-qui', texte: p.billet }), el('small', { class: 'pf-montant', texte: t(p.reste ? 'pf_montants' : 'pf_montant', { p: argent(p.paye, p.devise), r: argent(p.reste, p.devise) }) }),
    el('span', { class: 'lg-etat pf-suite', 'data-pf-etat': p.etat, texte: suite(p) }));
}

function ligneDate(p, e, i) {
  const etat = e.etat !== 'paye' && !ouvert(p) ? 'arrete' : e.etat;
  return el('li', {}, rang({ nom: t('pf_rang', { n: i + 1 }), valeur: argent(e.montant, p.devise), sous: etat === 'refuse' && e.prochain ? t('pf_reessai', { d: jour(e.date), r: jour(e.prochain) }) : jour(e.date),
    sousDroite: el('span', { class: 'pf-l', 'data-pf-l': etat, texte: t('pf_l_' + etat) }) }));
}

function panneauPlan(p) {
  ouvrirPanneau({ titre: p.nom || p.email || '—', sous: p.billet, cle: 'fois:' + p.id },
    trio([[argent(p.paye, p.devise), t('pf_p_paye')], [argent(p.reste, p.devise), t('pf_p_reste')], [t('pf_p_sur', { p: nombre(p.payes), n: nombre(p.fois) }), t('pf_p_total')]]),
    p.etat === 'echoue' || p.etat === 'annule' ? el('p', { class: 'mka-aide', 'data-pf-aide': true, texte: t(`pf_${p.etat}_aide`) }) : null,
    p.rendu ? rang({ nom: t('pf_rendu'), valeur: argent(p.rendu, p.devise) }) : null,
    el('section', { 'data-pf-dates': p.id }, el('h3', { texte: t('pf_dates') }), el('ul', { class: 'vz-liste', role: 'list' }, ...p.echeances.map((e, i) => ligneDate(p, e, i)))),
    el('div', { class: 'vz-actes' },
      p.email ? el('a', { class: 'vz-bt', href: 'mailto:' + encodeURIComponent(p.email).replace('%40', '@'), texte: t('pf_ecrire') }) : null,
      el('a', { class: 'vz-bt', href: 'https://dashboard.stripe.com/payments/' + encodeURIComponent(p.id), target: '_blank', rel: 'noopener', 'data-pf-stripe': true, texte: t('pf_stripe') })));
}

function ecran(plans, illisibles) {
  const ranges = ranger(plans), e = { etat: 'tous', billet: '', q: '', max: PAR_PAGE }, corps = el('div', { class: 'lg-corps' }), chiffres = el('div');
  function dessiner() {
    const l = filtrer(ranges, e), reste = l.length - e.max;
    remplir(chiffres, trio([[nombre(l.filter(ouvert).length), t('pf_n_clients')], [sommes(totaux(l, 'paye')), t('pf_n_paye')], [sommes(totaux(l, 'reste')), t('pf_n_reste')]], { 'data-pf-compte': true, 'aria-live': 'polite' }));
    remplir(corps, l.length ? el('ul', { class: 'lg-liste lg-liste--groupes', role: 'list' }, ...l.slice(0, e.max).map(p => el('li', {}, lignePlan(p)))) : vide(t('pf_rien')),
      reste > 0 ? bouton(t('pf_plus', { n: nombre(reste) }), () => { const i = e.max; e.max += PAR_PAGE; dessiner(); corps.querySelectorAll('[data-pf-plan]')[i]?.focus({ preventScroll: true }); }, { 'data-pf-plus': true }) : null);
  }
  const changer = ch => { Object.assign(e, ch, { max: PAR_PAGE }); dessiner(); };
  dessiner();
  const billets = [...new Set(plans.map(p => p.billet).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const etats = ETATS.map(x => ({ cle: x, nom: t('pf_f_' + x), n: plans.filter(p => p.etat === x).length })).filter(x => x.n);
  return [
    chiffres,
    recherche({ id: 'pf-q', libelle: t('pf_chercher'), exemple: t('pf_chercher_ex'), surSaisie: q => changer({ q }) }),
    billets.length > 1 ? el('div', { class: 'mka-champ pf-billet' }, el('label', { for: 'pf-billet', texte: t('pf_billet') }),
      el('select', { id: 'pf-billet', onchange: ev => changer({ billet: ev.currentTarget.value }) }, el('option', { value: '', texte: t('pf_tous_billets') }), ...billets.map(b => el('option', { value: b, texte: b })))) : null,
    etats.length > 1 ? puces({ titre: t('pf_filtre'), attr: 'data-pf-filtre', actif: 'tous', surChoix: etat => changer({ etat }), liste: [{ cle: 'tous', nom: t('pf_tous'), n: plans.length }, ...etats] }) : null,
    corps, illisibles ? el('p', { class: 'mka-err', texte: t('pf_illisibles', { n: illisibles }) }) : null, el('p', { class: 'vz-s', texte: t('pf_note') }),
  ];
}

const lire = fonction => Promise.all([fonction('admin-paiements-fois'), feuille('listes')]).then(([r]) => r);

export async function afficherFois(zone, { fonction, signaler }) {
  const recharger = () => afficherFois(zone, { fonction, signaler });
  zone.setAttribute('aria-busy', 'true');
  remplir(zone, squelette(t('chargement'), 'court'));
  try {
    const r = await lire(fonction), plans = r.plans || [];
    remplir(zone, el('div', { class: 'vz lg' }, ...(plans.length || r.illisibles ? ecran(plans, r.illisibles) : [vide(t('pf_vide'))])));
  } catch (e) { erreur(zone, recharger); signaler(e, recharger); }
  zone.removeAttribute('aria-busy');
}

/** Depuis une commande : ouvre les dates de ce client (id : paiement Stripe). */
export async function ouvrirPlan(id, { fonction, signaler, annoncer }) {
  try {
    const p = ((await lire(fonction)).plans || []).find(x => x.id === id);
    if (p) panneauPlan(p); else annoncer?.(t('pf_absent'), { ton: 'erreur' });
  } catch (e) { signaler(e); }
}
