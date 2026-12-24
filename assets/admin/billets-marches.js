// Billetterie : les phases d'un billet dessinées en escalier. Largeur = places, hauteur = prix, rempli = vendu.
// Une marche part toujours de sa dernière forme : à l'œil, le prix monte ou descend, le vendu avance.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { pousser, compter } from './mouvement.js';
import { argent, nombre } from './ventes-pieces.js';
import { marches } from './billets-calc.js';

etendre({
  bl_phases: ['Phases de prix', 'Price phases'], bl_phase_ajouter: ['Ajouter une phase', 'Add a phase'],
  bl_marche: ['{n}, {p}, {v} vendus sur {k}', '{n}, {p}, {v} sold of {k}'], bl_marche_libre: ['{n}, {p}, {v} vendus, sans limite', '{n}, {p}, {v} sold, no limit'], bl_marche_simple: ['{n}, {p}, {k} places', '{n}, {p}, {k} spots'],
  bl_sans_limite: ['sans limite', 'no limit'],
});

const cle = (b, p, x) => `bl:${b.id}:${p.id}:${x}`;

/** Petit escalier d'une ligne de la liste (décor : le texte de la ligne dit la même chose). */
export function escalier(b, couleur, retard = 0) {
  const formes = marches(b.phases), ouvert = b.etat === 'vente' || b.etat === 'vite';
  return el('span', { class: 'bl-esc' + (b.etat === 'ferme' ? ' bl-esc--ferme' : ''), 'aria-hidden': 'true', style: `--c:${couleur}` }, ...b.phases.map((p, i) => {
    const m = el('i', { class: ouvert && i === b.ici ? 'bl-ici' : null, style: `--l:${formes[i].l}` });
    pousser(m, 'height', formes[i].h + '%', { cle: cle(b, p, 'h'), delai: retard + i * 35 });
    pousser(m, '--p', formes[i].p + '%', { cle: cle(b, p, 'p'), delai: retard + i * 35 });
    return m;
  }));
}

const libelle = (b, p) => {
  const x = { n: p.nom, p: argent(p.prix, b.devise), v: nombre(p.vendus), k: p.cap == null ? t('bl_sans_limite') : nombre(p.cap) };
  return t(p.vendus == null ? 'bl_marche_simple' : p.cap == null ? 'bl_marche_libre' : 'bl_marche', x);
};

/**
 * Grand escalier du panneau : une marche = un bouton. Rend le nœud ; .maj(phases, choisie, ici) fait bouger les marches
 * sans rien redessiner. `ajouter` : dernière marche en pointillé (absente si null).
 */
export function grandEscalier(b, couleur, { choisir, ajouter }) {
  const noeud = el('div', { class: 'bl-escg', role: 'group', 'aria-label': t('bl_phases'), style: `--c:${couleur}` });
  const plus = ajouter ? el('button', { type: 'button', class: 'bl-m bl-m--plus', 'data-rel-ajouter': b.id, 'aria-label': t('bl_phase_ajouter'), onclick: ajouter }, el('i', { 'aria-hidden': 'true', texte: '+' })) : null;
  if (plus) noeud.append(plus);
  const vues = new Map();
  noeud.maj = (phases, choisie, ici) => {
    const formes = marches(phases);
    for (const [id, v] of vues) if (!phases.some(p => p.id === id)) { v.bt.remove(); vues.delete(id); }
    phases.forEach((p, i) => {
      let v = vues.get(p.id);
      if (!v) {
        const prix = el('span'), i2 = el('i');
        v = { prix, i: i2, bt: el('button', { type: 'button', class: 'bl-m', 'data-bi-marche': p.id, onclick: () => choisir(p.id) }, prix, i2) };
        vues.set(p.id, v);
      }
      if (noeud.children[i] !== v.bt) noeud.insertBefore(v.bt, noeud.children[i] || null);
      v.bt.style.setProperty('--l', formes[i].l);
      v.bt.classList.toggle('bl-ici', i === ici);
      v.bt.setAttribute('aria-pressed', String(p.id === choisie));
      v.bt.setAttribute('aria-label', libelle(b, p));
      const fini = p.prix || 0; /* pendant le compte : des prix ronds, pas des centimes qui défilent */
      compter(v.prix, fini, { cle: cle(b, p, 'gprix'), duree: 350, format: x => argent(x === fini ? x : Math.round(x / 100) * 100, b.devise) });
      pousser(v.i, 'height', `calc((100% - 28px)*${(formes[i].h / 100).toFixed(3)})`, { cle: cle(b, p, 'gh'), depart: '0px' });
      pousser(v.i, '--p', formes[i].p + '%', { cle: cle(b, p, 'gp') });
    });
  };
  return noeud;
}
