// Écran « Billets et prix » : cartes par soirée (À venir / Archivés, destinations, recherche, sélection en masse),
// puis, au clic sur une carte, la liste des soirées à gauche et le panneau d'édition de la soirée choisie à droite.
import { t, etendre, langue } from './i18n.js';
import { el } from './dom.js';
import { arbreBillets, rangerBillets } from './billets-arbre.js';
import { estArchive, etatBillet } from './billets-cartes-calc.js';

etendre({
  bp_avenir: ['À venir · {n}', 'Upcoming · {n}'], bp_archives: ['Archivés · {n}', 'Archived · {n}'], bp_onglets: ['Soirées affichées', 'Events shown'],
  bp_dests: ['Destination', 'Destination'], bp_toutes: ['Toutes', 'All'],
  bp_releases: ['{n} releases', '{n} releases'], bp_release_1: ['1 release', '1 release'],
  bp_s_vente: ['En vente', 'On sale'], bp_s_epuise: ['Épuisé', 'Sold out'], bp_s_archive: ['Archivé', 'Archived'],
  bp_en_cours: ['Release en cours · {r}/{n}', 'Current release · {r}/{n}'], bp_derniere: ['Dernière release · {r}/{n}', 'Last release · {r}/{n}'],
  bp_pct: ['{p} % de la release vendue', '{p}% of the release sold'], bp_illimite: ['Places illimitées', 'Unlimited seats'], bp_ventes_inconnues: ['Ventes indisponibles', 'Sales unavailable'],
  bp_modifier: ['Modifier', 'Edit'], bp_modifier_x: ['Modifier {x}', 'Edit {x}'],
  bp_retour: ['Toutes les soirées', 'All events'], bp_liste: ['Soirées', 'Events'], bp_cherche: ['Chercher', 'Search'],
  bp_voir: ['Voir la page', 'View the page'], bp_renommer: ['Changer le nom', 'Rename'], bp_archives_liste: ['Archivés', 'Archived'], bp_sans_dest: ['Sans destination', 'No destination'],
});

const prix = (c, devise) => (c == null ? '' : new Intl.NumberFormat(langue === 'en' ? 'en-US' : 'fr-FR', { style: 'currency', currency: String(devise || 'usd').toUpperCase(), maximumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100));
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const statutTexte = s => t('bp_s_' + s);

/** Une carte (maquette 1) : nom, date, statut, release en cours, prix, jauge de la release, « Modifier ». */
function carte(tk, auj, ouvrir, marque) {
  const e = etatBillet(tk, auj);
  const n = tk.tiers.length;
  const rel = e.release;
  const bas = e.pct != null
    ? [el('div', { class: 'ad-bp-jauge', role: 'img', 'aria-label': t('bp_pct', { p: e.pct }) }, el('span', { style: `width:${e.pct}%` })), el('span', { class: 'ad-meta', texte: t('bp_pct', { p: e.pct }) })]
    : [el('span', { class: 'ad-meta', texte: rel && rel.effectiveCapacity == null && Number.isFinite(rel.vendues) ? t('bp_illimite') : t('bp_ventes_inconnues') })];
  return el('article', { class: 'ad-bp-carte', 'data-bp-carte': tk.id, 'data-statut': e.statut },
    el('div', { class: 'ad-bp-carte-tete' }, el('span', { 'data-ba-place': true }),
      el('div', { class: 'ad-bp-carte-titre' }, el('h3', {}, el('button', { type: 'button', class: 'ad-bp-ouvrir', 'data-bp-modifier': tk.id, onclick: () => ouvrir(tk.id) }, tk.name)),
        el('p', { class: 'ad-meta', texte: [tk.date, t(n === 1 ? 'bp_release_1' : 'bp_releases', { n })].filter(Boolean).join(' · ') }), marque(tk)),
      el('span', { class: 'ad-bp-statut', 'data-s': e.statut, texte: statutTexte(e.statut) })),
    rel ? el('div', { class: 'ad-bp-rel' },
      el('div', {}, el('p', { class: 'ad-meta', texte: t(e.statut === 'vente' ? 'bp_en_cours' : 'bp_derniere', { r: e.rang, n: e.total }) }), el('p', { class: 'ad-bp-rel-nom', texte: rel.name })),
      el('p', { class: 'ad-bp-prix', texte: prix(e.prix, tk.currency) })) : null,
    el('div', { class: 'ad-bp-pied' }, el('div', { class: 'ad-bp-vendu' }, ...bas),
      el('span', { class: 'ad-bp-lien', 'aria-hidden': 'true', texte: t('bp_modifier') + ' →' })));
}

/**
 * tickets, rangement, destinations : données de l'écran ; panneau(ticket) : contenu d'édition (tableau des releases, lieu) ;
 * ouvert : soirée à rouvrir en édition (après un enregistrement) ; apres : sections affichées sous les cartes ;
 * avecVue(v) : prévient l'écran du changement de vue ; le reste va à arbreBillets (changements en masse, ajout).
 */
export function ecranBillets({ tickets, rangement = {}, destinations = [], panneau, ouvert = null, apres = [], cherche, avecVue = () => {}, marque = () => null, ...masse }) {
  const auj = aujourdhui();
  const archive = new Set(tickets.filter(tk => estArchive(tk, auj)).map(tk => tk.id));
  const etat = { onglet: ouvert && archive.has(ouvert) ? 'archives' : 'avenir', dest: '', q: '' };
  const groupes = rangerBillets(tickets, rangement, destinations);
  const destDe = new Map(groupes.flatMap(g => g.tickets.map(tk => [tk.id, g])));
  const cheminDe = new Map(destinations.map(d => [d.id, d.chemin]));

  /* — vue cartes — */
  const cartes = new Map(tickets.map(tk => [tk.id, carte(tk, auj, id => montrer(id), marque)]));
  const arbre = arbreBillets({ tickets, rangement, destinations, cartes, ...masse });
  const nAvenir = tickets.length - archive.size;
  const onglet = (v, texte) => el('button', { type: 'button', class: 'ad-arbre-filtre', 'data-bp-onglet': v, 'aria-pressed': String(etat.onglet === v), texte, onclick: () => { etat.onglet = v; filtrer(); } });
  const onglets = el('div', { class: 'ad-arbre-filtres', role: 'group', 'aria-label': t('bp_onglets') }, onglet('avenir', t('bp_avenir', { n: nAvenir })), onglet('archives', t('bp_archives', { n: archive.size })));
  const puce = (id, texte) => el('button', { type: 'button', class: 'ad-arbre-filtre', 'data-bp-dest': id, 'aria-pressed': String(etat.dest === id), texte, onclick: () => { etat.dest = id; filtrer(); } });
  const puces = groupes.length > 1 ? el('div', { class: 'ad-arbre-filtres ad-bp-dests', role: 'group', 'aria-label': t('bp_dests') }, puce('', t('bp_toutes')), ...groupes.map(g => puce(g.id || 'autres', g.id ? g.titre : t('bp_sans_dest')))) : null;
  cherche.addEventListener('input', () => { etat.q = cherche.value.trim().toLowerCase(); filtrer(); });
  function filtrer() {
    onglets.querySelectorAll('[data-bp-onglet]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bpOnglet === etat.onglet)));
    puces?.querySelectorAll('[data-bp-dest]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bpDest === etat.dest)));
    arbre.filtrer(tk => (etat.onglet === 'archives') === archive.has(tk.id)
      && (!etat.dest || (destDe.get(tk.id).id || 'autres') === etat.dest)
      && (!etat.q || `${tk.name} ${tk.id}`.toLowerCase().includes(etat.q)));
  }
  const vueCartes = el('div', { class: 'ad-bp-cartes', 'data-bp-vue': 'cartes' },
    el('div', { class: 'ad-bp-outils' }, onglets, el('div', { class: 'ad-champ ad-bp-cherche' }, el('label', { for: cherche.id, texte: t('bi_cherche') }), cherche)),
    puces, arbre, ...apres);

  /* — vue édition : liste des soirées + panneau — */
  const vueEdition = el('div', { class: 'ad-bp-edition', 'data-bp-vue': 'edition', hidden: true });
  function montrer(id) {
    const tk = tickets.find(x => x.id === id);
    if (!tk) return;
    const q = el('input', { id: 'bp-liste-q', type: 'search', autocomplete: 'off', placeholder: t('bp_cherche') });
    const item = x => {
      const e = etatBillet(x, auj);
      return el('li', {}, el('button', { type: 'button', class: 'ad-bp-item', 'data-bp-item': x.id, 'aria-current': x.id === id ? 'true' : null, 'data-nom': `${x.name} ${x.id}`.toLowerCase(), onclick: () => montrer(x.id) },
        el('span', { class: 'ad-bp-item-nom' }, el('span', { texte: x.name }), el('span', { class: 'ad-meta', texte: [x.date, statutTexte(e.statut)].filter(Boolean).join(' · ') }), marque(x)),
        el('span', { class: 'ad-bp-item-prix', texte: prix(e.prix, x.currency) })));
    };
    const bloc = (cle, titre, liste, ouvrir) => el('details', { class: 'ad-bp-groupe', 'data-bp-groupe': cle, open: ouvrir },
      el('summary', {}, el('span', { texte: titre }), el('span', { class: 'ad-meta', texte: String(liste.length) })), el('ul', { class: 'ad-bp-items' }, ...liste.map(item)));
    const blocs = [
      ...groupes.map(g => ({ g, l: g.tickets.filter(x => !archive.has(x.id)) })).filter(x => x.l.length)
        .map(({ g, l }) => bloc(g.id || 'autres', g.id ? g.titre : t('bp_sans_dest'), l, l.some(x => x.id === id))),
      archive.size ? bloc('archives', t('bp_archives_liste'), tickets.filter(x => archive.has(x.id)), archive.has(id)) : null,
    ];
    q.addEventListener('input', () => {
      const v = q.value.trim().toLowerCase();
      vueEdition.querySelectorAll('[data-bp-item]').forEach(b => { b.parentElement.hidden = !!v && !b.dataset.nom.includes(v); });
      vueEdition.querySelectorAll('[data-bp-groupe]').forEach(d => { const n = d.querySelectorAll('li:not([hidden])').length; d.hidden = !n; if (v && n) d.open = true; });
    });
    const g = destDe.get(id);
    const chemin = g?.id ? cheminDe.get(g.id) : null;
    const meta = [tk.date, g?.id ? g.titre : null].filter(Boolean).join(' · ');
    const retour = el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-bp-retour', 'data-bp-retour': true, onclick: () => fermer(id) }, '‹ ' + t('bp_retour'));
    vueEdition.replaceChildren(retour, el('div', { class: 'ad-bp-split' },
      el('nav', { class: 'ad-bp-liste', 'aria-label': t('bp_liste') }, el('div', { class: 'ad-champ' }, el('label', { for: 'bp-liste-q', class: 'ad-cache', texte: t('bp_cherche') }), q), ...blocs),
      el('section', { class: 'ad-bp-panneau', 'data-bp-panneau': id, 'aria-labelledby': 'bp-titre' },
        el('h2', { id: 'bp-titre', tabindex: '-1', texte: tk.name }),
        el('p', { class: 'ad-meta ad-bp-meta' }, meta, chemin ? [meta ? ' · ' : '', el('a', { href: chemin, target: '_blank', rel: 'noopener', class: 'ad-bp-voir', 'data-bp-voir': true }, t('bp_voir') + ' ↗')] : null,
          /* le nom affiché d'une soirée ou d'un pass vit dans la page de sa destination (programme, packages) */
          g?.id ? [' · ', el('a', { href: '#/page/' + encodeURIComponent(g.id), class: 'ad-bp-voir', 'data-bp-renommer': true }, t('bp_renommer'))] : null),
        panneau(tk))));
    vueCartes.hidden = true; vueEdition.hidden = false; avecVue('edition');
    vueEdition.querySelector('#bp-titre').focus({ preventScroll: true });
    vueEdition.scrollIntoView?.({ block: 'start' });
  }
  function fermer(id) {
    vueEdition.hidden = true; vueEdition.replaceChildren(); vueCartes.hidden = false; avecVue('cartes');
    cartes.get(id)?.querySelector('[data-bp-modifier]')?.focus();
  }

  filtrer();
  const racine = el('div', { class: 'ad-bp' }, vueCartes, vueEdition);
  if (ouvert) queueMicrotask(() => montrer(ouvert));
  racine.cartes = () => { if (!vueEdition.hidden) fermer(null); };
  return racine;
}
