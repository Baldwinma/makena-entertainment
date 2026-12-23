// Ventes › Dashboard › Visiteurs : parcours d'achat (visites → panier → paiement → achat), visites par page, provenance,
// billets ajoutés. Compté par le site sans cookies ; suit la période choisie en haut. Lu seulement quand la vue s'ouvre.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';

etendre({
  vv_titre: ['Parcours d’achat', 'Purchase funnel'], vv_visites: ['Visites', 'Visits'], vv_ajout: ['Ajouts au panier', 'Added to cart'],
  vv_paiement: ['Paiements ouverts', 'Checkouts opened'], vv_achat: ['Achats', 'Purchases'], vv_inscription: ['Inscriptions reçues : {n}', 'Sign-ups received: {n}'],
  vv_taux: ['{p} de l’étape d’avant', '{p} of the previous step'],
  vv_pages: ['Visites par page', 'Visits by page'], vv_page: ['Page', 'Page'], vv_c_visites: ['Visites', 'Visits'], vv_c_ajouts: ['Panier', 'Cart'], vv_c_paiements: ['Paiement', 'Checkout'],
  vv_sources: ['D’où viennent les visiteurs', 'Where visitors come from'], vv_billets: ['Billets mis au panier', 'Tickets added to cart'],
  vv_tout: ['Voir toutes les pages ({n})', 'See all pages ({n})'],
  vv_vide: ['Aucune visite comptée sur cette période.', 'No visit counted in this period.'],
  vv_aide: ['Compté tout seul, sans cookies. Une visite = une ouverture de page. Seule la période s’applique ici, pas les autres filtres.', 'Counted automatically, without cookies. One visit = one page opening. Only the period applies here, not the other filters.'],
  vv_err: ['Impossible de charger les visites.', 'Could not load visits.'], vv_reessayer: ['Réessayer', 'Try again'],
  vv_s_instagram: ['Instagram', 'Instagram'], vv_s_tiktok: ['TikTok', 'TikTok'], vv_s_whatsapp: ['WhatsApp', 'WhatsApp'], vv_s_facebook: ['Facebook', 'Facebook'], vv_s_google: ['Google', 'Google'],
  vv_s_direct: ['Direct', 'Direct'], vv_s_autre: ['Autre site', 'Other site'],
});

const PAGES_VUES = 10;
const ETAPES = ['visites', 'ajout', 'paiement', 'achat'];
const nombre = n => Number(n || 0).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR');
const pourcent = (n, sur) => (sur ? (100 * n / sur).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR', { maximumFractionDigits: 1 }) + ' %' : '—');

/** Liste « nom … nombre » avec une barre proportionnelle au plus grand. */
export const barres = (titre, lignes) => (lignes.length ? el('div', {}, el('h3', { texte: titre }), el('ul', { class: 'ls-barres' }, ...lignes.map(([nom, n]) => {
  const barre = el('i', { 'aria-hidden': 'true' });
  barre.style.width = `${Math.round(100 * n / lignes[0][1])}%`;
  return el('li', {}, el('span', { texte: nom }), el('b', { texte: nombre(n) }), barre);
}))) : null);

function parcours(p) {
  const etape = (cle, i) => {
    const n = p[cle], avant = i ? p[ETAPES[i - 1]] : 0, barre = el('i', { 'aria-hidden': 'true' });
    barre.style.width = `${p.visites ? Math.min(100, Math.max(n ? 1 : 0, 100 * n / p.visites)) : 0}%`;
    return el('li', { 'data-vv-etape': cle }, el('span', { texte: t('vv_' + cle) }), el('b', { texte: nombre(n) }), barre, i ? el('small', { texte: t('vv_taux', { p: pourcent(n, avant) }) }) : null);
  };
  return el('section', { class: 'ad-carte vv-bloc' }, el('h3', { texte: t('vv_titre') }), el('ol', { class: 'vv-etapes' }, ...ETAPES.map(etape)),
    p.inscription ? el('p', { class: 'ad-meta', texte: t('vv_inscription', { n: nombre(p.inscription) }) }) : null);
}

function tableauPages(pages) {
  const ligne = (x, i) => el('tr', { 'data-vv-page': x.page, hidden: i >= PAGES_VUES }, el('th', { scope: 'row' }, el('span', { texte: x.titre }), x.titre === x.page ? null : el('small', { texte: x.page })),
    ...[x.visites, x.ajouts, x.paiements].map(n => el('td', { class: 'ad-num', texte: nombre(n) })));
  const corps = el('tbody', {}, ...pages.map(ligne));
  return el('section', { class: 'ad-carte vv-bloc' }, el('h3', { texte: t('vv_pages') }),
    el('table', { class: 'vv-table' }, el('thead', {}, el('tr', {}, el('th', { scope: 'col', texte: t('vv_page') }), ...['visites', 'ajouts', 'paiements'].map(k => el('th', { scope: 'col', class: 'ad-num', texte: t('vv_c_' + k) })))), corps),
    pages.length > PAGES_VUES ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vv-tout': true, texte: t('vv_tout', { n: pages.length }), onclick: e => { corps.querySelectorAll('[hidden]').forEach(x => { x.hidden = false; }); e.currentTarget.remove(); } }) : null);
}

/** Bloc de la vue ; `bloc.charger()` lit la période une seule fois. `nomBillet(id)` donne le nom affiché d'un billet. */
export function blocVisiteurs({ fonction, du, au, nomBillet, etat }) {
  const cle = `${du}|${au}`;
  const bloc = el('div', { class: 'vv', 'data-vv': true }, squelette(t('vv_titre'), 'court'));
  const montrer = d => remplir(bloc,
    d.parcours.visites || d.pages.length ? null : el('p', { class: 'ad-meta', texte: t('vv_vide') }),
    parcours(d.parcours), d.pages.length ? tableauPages(d.pages) : null,
    d.sources.length || d.ajouts.length ? el('section', { class: 'ad-carte vv-bloc vv-deux' }, barres(t('vv_sources'), d.sources.map(s => [t('vv_s_' + s.source), s.n])), barres(t('vv_billets'), d.ajouts.slice(0, PAGES_VUES).map(a => [nomBillet(a.billet), a.n]))) : null,
    el('p', { class: 'ad-aide', texte: t('vv_aide') }));
  bloc.charger = async () => {
    if (etat.visiteurs?.cle === cle) return montrer(etat.visiteurs.d);
    try {
      const d = await fonction('admin-site', { query: `?action=passages&du=${du || ''}&au=${au || ''}` });
      etat.visiteurs = { cle, d };
      montrer(d);
    } catch {
      remplir(bloc, el('p', { class: 'ad-err', role: 'alert', texte: t('vv_err') }), el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('vv_reessayer'), onclick: () => bloc.charger() }));
    }
  };
  return bloc;
}
