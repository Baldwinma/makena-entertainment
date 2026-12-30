// Réglages › Séjours : un séjour par section (dates, prix par chambre, acompte) ; « Modifier » ouvre tous ses champs dans un panneau.
import { t, etendre, enDollars } from './i18n.js';
import { el, remplir } from './dom.js';
import { section } from './ventes-pieces.js';
import { compter, reordonner } from './mouvement.js';
import { fermerPanneau } from './ventes-panneau.js';
import { panneauChamps } from './reglages-panneau.js';

etendre({
  rs_modifier: ['Modifier', 'Edit'], rs_modifier_n: ['Modifier {n}', 'Edit {n}'], rs_ajouter: ['Ajouter un séjour', 'Add a trip'], rs_nouveau: ['Nouveau séjour', 'New trip'],
  rs_acompte: ['Acompte par personne', 'Deposit per person'], rs_sous: ['Prix par personne, en dollars', 'Price per person, in dollars'],
  rs_masque: ['Masqué', 'Hidden'], rs_passe: ['Passé', 'Past'], rs_ranger: ['Ranger', 'Arrange'], rs_enregistrer: ['Enregistrer le séjour', 'Save the trip'],
  rs_monter: ['Monter', 'Move up'], rs_descendre: ['Descendre', 'Move down'], rs_dupliquer: ['Dupliquer', 'Duplicate'], rs_masquer: ['Masquer', 'Hide'], rs_afficher: ['Afficher', 'Show'],
  rs_supprimer: ['Supprimer le séjour', 'Delete the trip'], rs_confirmer: ['Supprimer {n} ? Le séjour ne sera plus réservable dès que vous aurez enregistré.', 'Delete {n}? The trip can no longer be booked once you save.'],
  rs_passes: ['Passés', 'Past'],
  rs_vide: ['Aucun séjour pour l’instant.', 'No trip yet.'],
  rs_aide: ['Pour vendre un nouveau voyage, passez par Pages › Voyages › Ajouter un voyage : la page, la réservation et ces prix se créent ensemble. Un séjour masqué n’est plus réservable.', 'To sell a new trip, go to Pages › Trips › Add a trip: the page, the booking page and these prices are created together. A hidden trip can no longer be booked.'],
});

const prix = v => enDollars(v);
const D_ABORD = ['nom', 'dates', 'acompte', 'solde_limite', 'personnes_max', 'chambres', 'colocation', 'nombre_choisi', 'destination', 'hebergement', 'code', 'produit'];
const rang = cle => (D_ABORD.includes(cle) ? D_ABORD.indexOf(cle) : D_ABORD.length);
/** Séjour vide : mêmes valeurs de départ que le schéma. */
const neuf = champs => Object.fromEntries(champs.map(c => [c.cle, 'defaut' in c ? structuredClone(c.defaut) : c.type === 'liste' ? [] : c.type === 'booleen' ? false : c.type === 'nombre' ? null : '']));

const passe = s => !!s.fin && s.fin < new Date().toISOString().slice(0, 10);

export async function ongletSejours(R) {
  const { magasin } = R, { schema } = await magasin.lire('sejours');
  /* ce qu'on change le plus souvent d'abord : nom, dates, prix ; le reste suit dans l'ordre du schéma */
  const champs = [...schema[0].champs].sort((a, b) => rang(a.cle) - rang(b.cle)), liste = () => magasin.valeur('sejours', 'sejours') || [];
  const zone = el('div', { 'data-rg': 'sejours' }), actuels = el('div'), rangs = el('div', { class: 'vz-pli-corps' }), compte = el('span');
  /* terminés : en bas, repliés ; l'ordre enregistré ne change pas */
  const passes = el('details', { class: 'vz-pli rg-passes', 'data-rg-passes': true }, el('summary', {}, compte), rangs);
  const ids = new WeakMap(); let suivant = 0;
  const id = s => { if (!ids.has(s)) ids.set(s, 's' + ++suivant); return ids.get(s); };
  const poser = l => magasin.poser('sejours', { ...magasin.doc('sejours').contenu, sejours: l });
  const nomDe = s => s.nom || t('rs_nouveau');

  function ouvrir(i, erreurs) {
    const lire = () => liste()[i];
    const cle = id(lire());
    const p = panneauChamps(R, { nom: 'sejours', titre: nomDe(lire()), sous: t('rs_sous'), cle: 'sejour', schema: champs, prefixe: `sejours[${i}]`, lire, bouton: t('rs_enregistrer'),
      ecrire: v => { ids.set(v, cle); poser(liste().map((x, j) => (j === i ? v : x))); }, bas: () => ranger(i) });
    /* le formulaire range les listes à la fin : les chambres et leurs prix remontent sous l'acompte */
    const ch = p.form.element.querySelector('[data-liste="chambres"]')?.closest('fieldset'), apres = p.form.element.querySelector('[data-chemin="personnes_max"]')?.closest('.mka-champ');
    if (ch && apres) { const vieux = ch.parentElement; apres.after(ch); if (!vieux.querySelector('.mka-champ,fieldset')) vieux.remove(); }
    for (const d of p.form.element.querySelectorAll('[data-liste="chambres"] > details')) d.open = true; /* les prix se voient sans rien ouvrir */
    if (erreurs) p.erreurs(erreurs);
  }

  /** Ordre, copie, masquage, suppression : comme avant dans la liste des séjours. */
  function ranger(i) {
    const s = () => liste()[i], n = liste().length;
    const bt = (cle, texte, faire, extra = {}) => el('button', { type: 'button', class: 'vz-bt', ['data-element-' + cle]: true, texte, onclick: faire, ...extra });
    /* voisin du même groupe : à venir avec à venir, passé avec passé */
    const voisin = d => { for (let j = i + d; j >= 0 && j < n; j += d) if (passe(liste()[j]) === passe(s())) return j; return -1; };
    const bouger = d => { const l = [...liste()], j = voisin(d); [l[i], l[j]] = [l[j], l[i]]; fermerPanneau(); poser(l); };
    const masquer = bt('masquer', t(s().masque ? 'rs_afficher' : 'rs_masquer'), () => { const v = { ...s(), masque: !s().masque }; ids.set(v, id(s())); poser(liste().map((x, j) => (j === i ? v : x))); masquer.textContent = t(v.masque ? 'rs_afficher' : 'rs_masquer'); masquer.setAttribute('aria-pressed', String(v.masque)); }, { 'aria-pressed': String(!!s().masque) });
    return el('div', { class: 'rg-ranger' }, el('h3', { texte: t('rs_ranger') }),
      el('div', { class: 'rg-duo' }, bt('haut', t('rs_monter'), () => bouger(-1), { disabled: voisin(-1) < 0 }), bt('bas', t('rs_descendre'), () => bouger(1), { disabled: voisin(1) < 0 }),
        /* code vidé : il est unique, à ressaisir */
        bt('dupliquer', t('rs_dupliquer'), () => { const c = { ...structuredClone(s()), code: '' }; poser([...liste().slice(0, i + 1), c, ...liste().slice(i + 1)]); ouvrir(i + 1); }), masquer),
      el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-element-suppr': true, texte: t('rs_supprimer'), onclick: () => {
        if (!window.confirm(t('rs_confirmer', { n: nomDe(s()) }))) return;
        const l = liste().filter((_, j) => j !== i); fermerPanneau(); poser(l);
      } }));
  }

  const sections = new Map();
  function creer(s) {
    const x = section('sejour', '', { attrs: { 'data-rg-sejour': id(s), 'data-mv': id(s) }, lien: { texte: t('rs_modifier'), faire: () => ouvrir(liste().findIndex(y => id(y) === x.dataset.rgSejour)), cle: 'sejour' } }, el('p', { class: 'vz-s' }), el('dl', { class: 'rg-prix' }));
    const h = x.querySelector('h2'); h.id = 'rg-sj-' + id(s); x.setAttribute('aria-labelledby', h.id);
    return x;
  }
  function peindre(x, s) {
    const h = x.querySelector('h2'), b = x.querySelector('.vz-lien');
    h.textContent = nomDe(s); b.setAttribute('aria-label', t('rs_modifier_n', { n: nomDe(s) }));
    x.querySelector('.vz-s').textContent = [s.dates, s.destination, s.hebergement, passe(s) ? t('rs_passe') : null, s.masque ? t('rs_masque') : null].filter(Boolean).join(', ');
    x.classList.toggle('rg-sejour--masque', !!s.masque); x.dataset.rgCode = s.code || '';
    const prixDe = (cle, nom, v, petit) => { const dd = el('dd', { class: petit ? null : 'vz-num' }); compter(dd, Number(v) || 0, { format: prix, cle: `rg-prix-${s.code || id(s)}-${cle}` }); return el('div', {}, el('dt', { texte: nom }), dd); };
    remplir(x.querySelector('dl'), ...(s.chambres || []).map((c, i) => prixDe(i, c.libelle_email || c.libelle || c.id, c.prix)), prixDe('acompte', t('rs_acompte'), s.acompte, true));
  }
  function maj() {
    const l = liste();
    reordonner(zone, () => {
      for (const [k, x] of sections) if (!l.some(s => id(s) === k)) { x.remove(); sections.delete(k); }
      for (const s of l) { if (!sections.has(id(s))) sections.set(id(s), creer(s)); const x = sections.get(id(s)); (passe(s) ? rangs : actuels).append(x); peindre(x, s); }
      const n = l.filter(passe).length; compte.textContent = `${t('rs_passes')} (${n})`; passes.hidden = !n;
      actuels.querySelector('.vz-vide')?.remove();
      if (n === l.length) actuels.append(el('p', { class: 'vz-vide', texte: t('rs_vide') }));
    });
  }
  maj();
  zone.append(actuels, el('section', { class: 'vz-sec' }, el('button', { type: 'button', class: 'vz-bt', 'data-liste-ajout': 'sejours', texte: t('rs_ajouter'), onclick: () => { poser([...liste(), neuf(champs)]); ouvrir(liste().length - 1); } }), el('p', { class: 'vz-s rg-apres', texte: t('rs_aide') })), passes);
  return {
    noeuds: [zone],
    maj,
    refuser(n, chemin, message, erreurs) { const m = /^sejours\[(\d+)\]/.exec(chemin); if (n !== 'sejours' || !m) return false; ouvrir(Number(m[1]), erreurs); return true; },
  };
}
