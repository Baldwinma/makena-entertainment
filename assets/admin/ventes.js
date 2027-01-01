// Écran « Ventes » (propriétaire). Lit admin-event-content et admin-sales-summary, puis montre la page à onglets
// (ventes-tableau.js). Si le tableau n'a pas pu être calculé : vue simple de secours (chiffres clés, 30 jours, classement),
// suivie du détail d'une soirée, des voyages et des listes.
import { t, etendre, pct, nomme } from './i18n.js';
import { el, dollars, remplir, squelette } from './dom.js';
import { tuiles, histogramme, classement } from './apercu.js';
import { tableauVentes } from './ventes-tableau.js';
import { detailSoiree } from './ventes-soiree.js';
import { fermerPanneau } from './ventes-panneau.js';

etendre({
  ve_nouvelles: ['De nouvelles ventes sont arrivées.', 'New sales came in.'],
  ve_actualiser: ['Actualiser', 'Refresh'],
  ve_ancien: ['Chiffres de votre dernière visite : la mise à jour n’a pas abouti.', 'Figures from your last visit: the update failed.'],
  ve_titre: ['Ventes', 'Sales'],
  ve_apercu: ['Vue d’ensemble', 'Overview'],
  ve_apercu_err: ['Vue d’ensemble indisponible pour le moment.', 'Overview unavailable right now.'],
  ve_t_encaisse: ['Encaissé', 'Collected'],
  ve_t_commandes: ['Commandes', 'Orders'],
  ve_t_billets: ['Billets vendus', 'Tickets sold'],
  ve_t_panier: ['Panier moyen', 'Average order'],
  ve_t_acheteurs: ['Acheteurs', 'Buyers'],
  ve_t_30: ['30 j : {m}', '30 d: {m}'],
  ve_t_evol: ['{p} · 30 j : {m}', '{p} · 30 d: {m}'],
  ve_brut: ['Montants payés, avant remboursements. Les remboursements se lisent dans le détail d’une soirée.', 'Amounts paid, before refunds. Refunds show in an event’s detail.'],
  ve_histo: ['Encaissé par jour · 30 jours', 'Collected per day · 30 days'],
  ve_histo_resume: ['Encaissé par jour sur 30 jours : {m} au total, meilleur jour {j} avec {b}.', 'Collected per day over 30 days: {m} in total, best day {j} with {b}.'],
  ve_histo_vide: ['Encaissé par jour sur 30 jours : aucune vente.', 'Collected per day over 30 days: no sales.'],
  ve_histo_voir: ['Voir les chiffres par jour', 'See the daily figures'],
  ve_col_jour: ['Jour', 'Day'],
  ve_col_montant: ['Encaissé', 'Collected'],
  ve_classement: ['Par soirée', 'By event'],
  ve_classement_vide: ['Aucune vente pour l’instant.', 'No sales yet.'],
  ve_classement_d: ['{c} commandes · {b} billets', '{c} orders · {b} tickets'],
  ve_ouvrir_detail: ['Ouvrir le détail', 'Open the detail'],
  ve_recentes: ['Dernières commandes', 'Latest orders'],
  ve_detail: ['Détail d’une soirée', 'Event detail'],
  ve_soiree: ['Soirée ou pass', 'Event or pass'],
  ve_choisir: ['Choisir', 'Choose'],
});

const langueEn = () => document.documentElement.lang === 'en';
const jour = iso => (iso ? new Date(iso).toLocaleDateString(langueEn() ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const jourJ = j => new Date(j + 'T12:00:00Z').toLocaleDateString(langueEn() ? 'en-US' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const nombre = n => Number(n || 0).toLocaleString(langueEn() ? 'en-US' : 'fr-FR');
const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Variation en % arrondie, signe compris ; null sans période de comparaison. */
function evolution(actuel, avant) {
  if (!avant) return null;
  const p = Math.round(((actuel - avant) / avant) * 100);
  return { texte: (p > 0 ? '+' : p < 0 ? '−' : '') + pct(Math.abs(p)), ton: p > 0 ? 'hausse' : p < 0 ? 'baisse' : null };
}

/* Dernière vue des ventes, gardée en mémoire seulement (jamais sur l'appareil) et pour cette connexion :
   revenir sur l'écran l'affiche tout de suite, puis la mise à jour se fait derrière. */
let garde = null, affiche = null; /* affiche : dernier tableau montré, pour garder onglet et filtres */

/** aJour : nouveaux chiffres déjà gardés ; relu : bouton Actualiser, données relues au serveur juste avant. Les deux gardent l'onglet et les filtres. */
export async function afficherVentes(main, ctx, { aJour = false, relu = false } = {}) {
  const { fonction, annoncer, signaler, session = '' } = ctx;
  main.className = 'mka-main mka-main--large';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('ve_titre') }), squelette(t('chargement'), 'tuiles'));
  const depart = (aJour || relu) && garde?.session === session ? affiche?.vue() : undefined;
  if (relu || garde?.session !== session) garde = null;
  /* frais : relue au serveur, pas dans la mémoire courte de l'admin (cette vue a déjà la sienne) */
  const lire = (frais = false) => Promise.allSettled([fonction('admin-event-content', { frais }), fonction('admin-sales-summary', { frais })]);
  const vus = garde?.lus;
  const [rSoirees, rResume] = vus || await lire();
  const reussi = l => l.every(r => r.status === 'fulfilled');
  if (!vus && reussi([rSoirees, rResume])) garde = { session, lus: [rSoirees, rResume] };
  main.removeAttribute('aria-busy');
  // Liste des soirées indisponible : on le signale, le reste de l'écran (ventes, voyages) s'affiche quand même
  if (rSoirees.status === 'rejected') signaler(rSoirees.reason, () => afficherVentes(main, { fonction, annoncer, signaler }));
  const soirees = rSoirees.status === 'fulfilled' ? rSoirees.value.events || [] : [];
  const outils = { fonction, annoncer, signaler, destinations: (rResume.status === 'fulfilled' && rResume.value?.tableau?.destinations) || [] };
  const detail = detailSoiree({ ...outils, surChangement: () => { garde = null; } });
  /* voyages, Afriskii, listes et groupes : chargés quand leur bloc s'ouvre */
  const charge = (module, montrer) => zone => { remplir(zone, squelette(t('chargement'), 'court')); return module().then(m => montrer(m, zone)).catch(e => { console.error('ventes : bloc non chargé', e); remplir(zone, el('p', { class: 'mka-err', role: 'alert', texte: t('ecran_err') })); }); };
  const lectures = {
    voyages: charge(() => import('./voyages.js'), (m, z) => m.afficherVoyages(z, outils)), afriskii: charge(() => import('./partenaire.js'), (m, z) => m.afficherAfriskii(z, outils)),
    listes: charge(() => import('./listes.js'), (m, z) => m.afficherListes(z, outils)), groupes: charge(() => import('./groupes.js'), (m, z) => m.afficherGroupes(z, outils)),
    fois: charge(() => import('./paiements-fois.js'), (m, z) => m.afficherFois(z, outils)), plan: id => import('./paiements-fois.js').then(m => m.ouvrirPlan(id, outils)).catch(signaler),
    alerte: () => Promise.all([fonction('admin-groupes'), import('./listes-calc.js')]).then(([r, c]) => c.groupesPresses(r.groupes || [])),
  };
  const surVoyages = location.hash.startsWith('#/voyages');
  let principal = null;
  montrer(rResume.status === 'fulfilled' ? rResume.value : null);
  if (vus && !aJour) actualiser();

  /** r : réponse de admin-sales-summary, null si elle a échoué. Sans « tableau » : tout à la suite, sans onglets. */
  function montrer(r) {
    if (r?.tableau) {
      principal = tableauVentes(r.tableau, { titre: el('h1', { texte: t('ve_titre') }), catalogue: soirees, fonction, detail, lectures, depart });
      affiche = principal;
      remplir(main, principal);
      if (surVoyages) principal.ouvrirVoyages();
      return;
    }
    const secours = suite();
    principal = r ? apercu(r, secours.ouvrir) : apercuErreur();
    remplir(main, el('h1', { texte: t('ve_titre') }), principal, ...secours.blocs);
    secours.lire();
  }

  function suite() {
    const choix = el('select', { id: 've-soiree' }, el('option', { value: '', texte: t('ve_choisir') }), ...soirees.map(s => el('option', { value: s.id, texte: [s.name, s.date].filter(Boolean).join(', ') })));
    const commandes = el('div'), email = el('div');
    const charger = () => { if (!choix.value) { commandes.replaceChildren(); email.replaceChildren(); return; } detail.commandes(commandes, choix.value); detail.email(email, choix.value); };
    choix.addEventListener('change', charger);
    const bloc = el('section', { class: 'mka-ve-detail', id: 've-detail', 'aria-labelledby': 've-detail-t' }, el('h2', { id: 've-detail-t', texte: t('ve_detail') }),
      el('div', { class: 'mka-champ mka-champ--court' }, el('label', { for: 've-soiree', texte: t('ve_soiree') }), choix), commandes, email);
    const zones = { voyages: el('section', { id: 've-voyages', 'data-ve-voyages': true }), afriskii: el('section', { 'data-ve-afriskii': true }), listes: el('div', { 'data-ve-listes': true }), groupes: el('div', { 'data-ve-groupes': true }), fois: el('div', { 'data-ve-fois': true }) };
    const titres = { listes: 'lg_inscrits', groupes: 'lg_groupes', fois: 'lg_fois' };
    const vers = n => n.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    return { blocs: [bloc, ...Object.entries(zones).map(([k, z]) => (titres[k] ? el('section', {}, el('h2', { texte: t(titres[k]) }), z) : z))],
      ouvrir: id => { if (![...choix.options].some(x => x.value === id)) return; choix.value = id; charger(); vers(bloc); choix.focus({ preventScroll: true }); },
      lire: () => { const l = Object.entries(zones).map(([k, z]) => lectures[k](z)); if (surVoyages) l[0].then(() => vers(zones.voyages)); } };
  }

  /** Vue gardée affichée : relit les ventes. Écran remplacé s'il n'a pas servi, sinon un bouton le propose (rien n'est perdu). */
  async function actualiser() {
    let touche = false;
    const noter = () => { touche = true; };
    for (const e of ['pointerdown', 'keydown']) main.addEventListener(e, noter, { once: true });
    const neufs = await lire(true);
    for (const e of ['pointerdown', 'keydown']) main.removeEventListener(e, noter);
    if (!principal.isConnected) return;
    if (!reussi(neufs)) { garde = null; annoncer(t('ve_ancien'), { ton: 'erreur', action: { texte: t('recharger'), faire: () => afficherVentes(main, ctx) } }); return; }
    const pareil = JSON.stringify(neufs) === JSON.stringify(vus);
    garde = { session, lus: neufs };
    if (pareil) return;
    const refaire = () => { annoncer(''); fermerPanneau(); garde = { session, lus: neufs }; afficherVentes(main, ctx, { aJour: true }); };
    if (touche || surVoyages) annoncer(t('ve_nouvelles'), { action: { texte: t('ve_actualiser'), faire: refaire } }); else refaire();
  }

  function apercuErreur() {
    const bloc = el('section', { class: 'mka-ve-apercu', 'data-ve-apercu': true },
      el('h2', { class: 'mka-cache', texte: t('ve_apercu') }),
      el('div', { class: 'mka-carte mka-ve-apercu-err' }, el('p', { class: 'mka-err', role: 'alert', texte: t('ve_apercu_err') }),
        el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('recharger'), onclick: async () => {
          bloc.setAttribute('aria-busy', 'true');
          try { montrer(await fonction('admin-sales-summary')); } catch (e) { bloc.removeAttribute('aria-busy'); signaler(e); }
        } })));
    return bloc;
  }
}

/* Vue d'ensemble : tuiles, ventes par jour, classement des soirées, dernières commandes. */
function apercu(r, ouvrir) {
  const { totaux, tendance, parJour, parSoiree, recentes } = r;
  const evo = evolution(tendance.revenu30, tendance.revenuPrec);
  const jours = parJour.map(j => ({ jour: j.jour, valeur: j.revenu }));
  const total30 = jours.reduce((s, j) => s + j.valeur, 0);
  const meilleur = jours.reduce((a, j) => (j.valeur > (a?.valeur || 0) ? j : a), null);
  return el('section', { class: 'mka-ve-apercu', 'data-ve-apercu': true, 'aria-labelledby': 've-apercu-t' },
    el('h2', { id: 've-apercu-t', class: 'mka-cache', texte: t('ve_apercu') }),
    tuiles([
      { cle: 'encaisse', libelle: t('ve_t_encaisse'), valeur: dollars(totaux.revenu), sous: evo ? t('ve_t_evol', { m: dollars(tendance.revenu30), p: evo.texte }) : t('ve_t_30', { m: dollars(tendance.revenu30) }), ton: evo?.ton },
      { cle: 'commandes', libelle: t('ve_t_commandes'), valeur: nombre(totaux.commandes) },
      { cle: 'billets', libelle: t('ve_t_billets'), valeur: nombre(totaux.billets) },
      { cle: 'panier', libelle: t('ve_t_panier'), valeur: dollars(totaux.panier) },
      { cle: 'acheteurs', libelle: t('ve_t_acheteurs'), valeur: nombre(totaux.acheteurs) },
    ]),
    el('p', { class: 'mka-aide mka-ve-brut', texte: t('ve_brut') }),
    el('div', { class: 'mka-apercu-grille' },
      el('div', { class: 'mka-apercu-col' }, histogramme(jours, { format: dollars, titre: t('ve_histo'), aujourdhui: aujourdhui(),
        resume: meilleur ? t('ve_histo_resume', { m: dollars(total30), j: jourJ(meilleur.jour), b: dollars(meilleur.valeur) }) : t('ve_histo_vide'),
        colonne: { voir: t('ve_histo_voir'), jour: t('ve_col_jour'), valeur: t('ve_col_montant') } }), recentesBloc(recentes, ouvrir)),
      classement(parSoiree.map(s => ({ cle: s.id, nom: s.nom, valeur: s.revenu, detail: t('ve_classement_d', { c: nombre(s.commandes), b: nombre(s.billets) }) })),
        { titre: t('ve_classement'), format: dollars, vide: t('ve_classement_vide'), action: l => ouvrir(l.cle), libelleAction: t('ve_ouvrir_detail') })));
}

function recentesBloc(recentes, ouvrir) {
  return recentes.length ? el('section', { class: 'mka-carte mka-ve-recentes', 'data-ve-recentes': true }, el('h2', { texte: t('ve_recentes') }),
      el('ul', { class: 'mka-recentes', role: 'list' }, ...recentes.map(c => {
        const corps = [el('span', { class: 'mka-recentes-n' }, el('span', { class: 'mka-recentes-nom', texte: c.nom || c.email || '—' }), el('span', { class: 'mka-recentes-d', texte: [c.soiree, c.billets ? '× ' + c.billets : null, jour(c.date)].filter(Boolean).join(' · ') })),
          el('span', { class: 'mka-recentes-v', texte: dollars(c.montant) })];
        return el('li', {}, c.id_soiree ? el('button', { type: 'button', class: 'mka-recentes-bt', 'data-recente': c.id, 'aria-label': `${nomme(t('ve_ouvrir_detail'), c.soiree)} · ${c.nom || c.email}`, onclick: () => ouvrir(c.id_soiree) }, ...corps) : el('div', { class: 'mka-recentes-bt mka-recentes-bt--fixe' }, ...corps));
      }))) : null;
}
