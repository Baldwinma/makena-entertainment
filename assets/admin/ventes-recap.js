// Page Ventes : récapitulatif année > destination > Pass / Events, niveaux pliables, colonnes renommables ou masquées.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { argent, sommes, nombre, jour, section } from './ventes-pieces.js';

etendre({
  vt_t_soirees: ['Année par année', 'Year by year'], vt_total: ['Total', 'Total'], vt_sans_annee: ['Sans année', 'No year'],
  vt_type_pass: ['Pass', 'Passes'], vt_type_soirees: ['Soirées', 'Events'],
  vt_c_soiree: ['Soirée', 'Event'], vt_c_date: ['Date', 'Date'], vt_c_prix: ['Prix', 'Price'], vt_c_capacite: ['Capacité', 'Capacity'],
  vt_c_commandes: ['Commandes', 'Orders'], vt_c_billets: ['Billets', 'Tickets'], vt_c_reelle: ['Entrées', 'Entries'], vt_c_encaisse: ['Encaissé', 'Collected'],
  vt_illimitee: ['Illimitée', 'Unlimited'], vt_plier: ['Plier ou déplier {n}', 'Fold or unfold {n}'],
});

/* cle, libellé, numérique, cellule, somme (colonnes cumulables), hors téléphone */
const prix = s => (s.prixMin == null ? '—' : s.prixMin === s.prixMax ? argent(s.prixMin, s.devise) : `${argent(s.prixMin, s.devise)} – ${argent(s.prixMax, s.devise)}`);
const COLONNES = [
  ['soiree', 'vt_c_soiree', 0, s => s.nom],
  ['date', 'vt_c_date', 0, s => (s.date ? jour(s.date) : '—'), null, 1],
  ['prix', 'vt_c_prix', 1, prix, null, 1],
  ['capacite', 'vt_c_capacite', 1, s => (s.capacite == null ? t('vt_illimitee') : nombre(s.capacite)), null, 1],
  ['commandes', 'vt_c_commandes', 1, s => nombre(s.commandes), x => nombre(x.commandes)],
  ['billets', 'vt_c_billets', 1, s => nombre(s.billets), x => nombre(x.billets)],
  ['reelle', 'vt_c_reelle', 1, s => nombre(s.reelle), x => nombre(x.reelle), 1],
  ['encaisse', 'vt_c_encaisse', 1, s => sommes(s.encaisse), x => sommes(x.encaisse)],
];
export const NOMS_COLONNES = COLONNES.map(([k, l]) => [k, l]);

export function recapSoirees(ctx) {
  const { r, vu, nom, etat } = ctx;
  if (!r.soirees.length) return null;
  const cols = COLONNES.filter(([k]) => vu('col.soirees.' + k)).map(([cle, l, num, cellule, somme, horsTel]) => ({ cle, titre: nom('col.soirees.' + cle, t(l)), num, cellule, somme, classe: [num ? 'mka-num' : '', horsTel ? 'mka-vd-hors-tel' : ''].join(' ').trim() || null }));
  if (!cols.length) return null;
  /* une ligne est cachée si un de ses niveaux parents est plié ; au départ, seule la dernière année est ouverte */
  const plies = etat.plies ||= new Set(r.soireesGroupes.slice(1).map(a => 'a:' + (a.annee || 'aucune')));
  const total = (classe, libelle, x, attrs = {}, cle = '', parents = []) => el('tr', { class: classe, 'data-vt-parents': parents.join(' ') || null, ...attrs }, ...cols.map((c, i) => (i
    ? el('td', { class: c.classe, texte: c.somme ? c.somme(x) : '' })
    : el('th', { scope: 'rowgroup' }, cle ? el('button', { type: 'button', class: 'mka-vt-plier', 'data-vt-plier': cle, 'aria-expanded': String(!plies.has(cle)), 'aria-label': t('vt_plier', { n: libelle }), onclick: () => basculer(cle) },
      el('span', { class: 'mka-vt-chevron', 'aria-hidden': 'true' }), el('span', { texte: libelle })) : libelle))));
  const ligne = (s, parents) => el('tr', { 'data-vt-ligne': s.id, 'data-vt-parents': parents.join(' ') }, ...cols.map((c, i) => el(i ? 'td' : 'th', { scope: i ? null : 'row', class: c.classe, texte: c.cellule(s) })));
  const corps = r.soireesGroupes.map(a => {
    const ka = 'a:' + (a.annee || 'aucune');
    return el('tbody', { 'data-vt-annee': a.annee || 'aucune' }, total('mka-vt-annee', a.annee || t('vt_sans_annee'), a.total, {}, ka), ...a.groupes.flatMap(g => {
      const kg = `${ka}|g:${g.id}`;
      return [total('mka-vt-groupe', g.nom, g.total, { 'data-vt-groupe': g.id }, kg, [ka]), ...g.types.flatMap(ty => {
        const kt = `${kg}|t:${ty.type}`;
        return [total('mka-vt-type', t(ty.type === 'pass' ? 'vt_type_pass' : 'vt_type_soirees'), ty.total, {}, kt, [ka, kg]), ...ty.lignes.map(s => ligne(s, [ka, kg, kt]))];
      })];
    }));
  });
  const table = el('table', { class: 'mka-table mka-vt-t' }, el('thead', {}, el('tr', {}, ...cols.map(c => el('th', { scope: 'col', class: c.classe, texte: c.titre }))), total('mka-vt-total', t('vt_total'), r.soireesTotal, { 'data-vt-total': '' })), ...corps);
  const appliquer = () => table.querySelectorAll('tr[data-vt-parents]').forEach(tr => { tr.hidden = tr.dataset.vtParents.split(' ').some(k => plies.has(k)); });
  function basculer(cle) {
    if (plies.has(cle)) plies.delete(cle); else plies.add(cle);
    table.querySelector(`[data-vt-plier="${CSS.escape(cle)}"]`)?.setAttribute('aria-expanded', String(!plies.has(cle)));
    appliquer();
  }
  appliquer();
  const titre = nom('bloc.soirees', t('vt_t_soirees'));
  return section('soirees', titre, { attrs: { 'data-vt-t-soirees': true } }, el('div', { class: 'mka-vt-table', tabindex: '0', role: 'region', 'aria-label': titre }, table));
}
