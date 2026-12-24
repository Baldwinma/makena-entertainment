// Admin › Pages › Links : statistiques de /links (visites, clics par lien, provenance), comptées par le site sans cookies.
// Fermé : les chiffres des 7 derniers jours sur une ligne. Ouvert : période, chiffres, clics et provenance.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { nomSource } from './sources.js';

etendre({
  ls_titre: ['Statistiques', 'Statistics'],
  ls_resume: ['{v} visites · {c} clics (7 jours)', '{v} visits · {c} clicks (7 days)'],
  ls_p_1: ['Aujourd’hui', 'Today'], ls_p_7: ['7 jours', '7 days'], ls_p_30: ['30 jours', '30 days'], ls_p_90: ['90 jours', '90 days'],
  ls_periode: ['Période', 'Period'],
  ls_vues: ['Visites', 'Visits'], ls_billets: ['Clics billets', 'Ticket clicks'], ls_groupe: ['Clics groupe', 'Group clicks'],
  ls_clics: ['Clics par lien', 'Clicks by link'], ls_sources: ['D’où viennent les visites', 'Where visits come from'],
  ls_vide: ['Aucune visite comptée sur cette période.', 'No visits in this period.'],
  ls_aide: ['Compté tout seul, sans cookies. Une visite = une ouverture de la page.', 'Counted automatically, without cookies. One visit = one page opening.'],
  ls_err: ['Impossible de charger les statistiques.', 'Could not load statistics.'], ls_reessayer: ['Réessayer', 'Try again'],
  ls_c_liens_billets: ['Bouton billets', 'Ticket button'], ls_c_liens_groupe: ['Groupe', 'Group'], ls_c_liens_soiree: ['Soirée', 'Party'], ls_c_liens_pass: ['Pass', 'Passes'],
  ls_c_liens_plus: ['Lieu', 'Place'], ls_c_liens_ouvrir: ['Lieu', 'Place'], ls_c_liens_site: ['Site', 'Website'], ls_c_liens_externe: ['Lien', 'Link'], ls_c_liens_reseau: ['Réseau', 'Social'],
});

const PERIODES = [1, 7, 30, 90];
const majuscule = s => s.charAt(0).toUpperCase() + s.slice(1);

const nombre = n => Number(n || 0).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR');

/** Liste « nom … nombre » avec une barre proportionnelle au plus grand. */
const barres = (titre, lignes) => (lignes.length ? el('div', {}, el('h3', { texte: titre }), el('ul', { class: 'ls-barres' }, ...lignes.map(([nom, n]) => {
  const barre = el('i', { 'aria-hidden': 'true' });
  barre.style.width = `${Math.round(100 * n / lignes[0][1])}%`;
  return el('li', {}, el('span', { texte: nom }), el('b', { texte: nombre(n) }), barre);
}))) : null);

export function statsLiens({ api }) {
  const resume = el('span', { class: 'mka-meta', 'data-ls-resume': true });
  const corps = el('div', { 'data-ls-corps': true, 'aria-live': 'polite' }, squelette(t('ls_titre'), 'court'));
  let demande = 0;
  const boutons = PERIODES.map(n => el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-ls-jours': n, 'aria-pressed': 'false', texte: t('ls_p_' + n), onclick: () => charger(n) }));
  const montrer = d => remplir(corps,
    el('dl', { class: 'ls-chiffres' }, ...[['ls_vues', d.vues], ['ls_billets', d.billets], ['ls_groupe', d.groupe]].map(([k, n]) => el('div', { 'data-ls': k.slice(3) }, el('dt', { texte: t(k) }), el('dd', { texte: String(n) })))),
    d.vues || d.clics.length ? null : el('p', { class: 'mka-meta', texte: t('ls_vide') }),
    barres(t('ls_clics'), d.clics.map(c => [[t('ls_c_' + c.type), c.type === 'liens_site' ? '' : majuscule(c.cible)].filter(Boolean).join(' · '), c.n])),
    barres(t('ls_sources'), d.sources.map(s => [nomSource(s.source), s.n])),
    el('p', { class: 'mka-aide', texte: t('ls_aide') }));
  async function charger(jours) {
    const moi = ++demande;
    boutons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.lsJours) === jours)));
    try {
      const d = await api('?action=liens-stats&jours=' + jours);
      if (jours === 7) resume.textContent = t('ls_resume', { v: d.vues, c: d.clicsTotal });
      if (moi === demande) montrer(d);
    } catch {
      if (moi === demande) remplir(corps, el('p', { class: 'mka-err', role: 'alert', texte: t('ls_err') }), el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('ls_reessayer'), onclick: () => charger(jours) }));
    }
  }
  charger(7);
  return el('details', { class: 'mka-historique ls-bloc', 'data-ls': 'bloc' }, el('summary', {}, el('span', { texte: t('ls_titre') }), resume),
    el('div', { class: 'mka-historique-corps' }, el('div', { class: 'ls-periodes', role: 'group', 'aria-label': t('ls_periode') }, ...boutons), corps));
}
