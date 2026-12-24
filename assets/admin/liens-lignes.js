// Admin › Pages › Links : une ligne par destination ou lien, tout au même endroit :
// poignée (glisser) + ↑↓, interrupteur Visible, ★ soirées mises en avant, ✎ modifier sur place, ✓ valider, 🗑 supprimer (confirmation rouge).
// Les lignes « destination » viennent du serveur (action liens-auto) ; les réglages sont écrits dans le contenu de la page.
import { t, lib, etendre, nomme } from './i18n.js';
import { el, remplir } from './dom.js';
import { auVide } from './ouverture.js';

etendre({
  lk_aff: ['Afficher ou masquer', 'Show or hide'],
  lk_aff_aide: ['Un interrupteur par élément de la page. Allumé : on le voit sur /links.', 'One switch per page element. On: it shows on /links.'],
  lk_nombre: ['Nombre de soirées', 'Number of parties'],
  lk_nombre_aide: ['De 1 à 20. S’il en reste moins, toutes s’affichent.', 'From 1 to 20. If fewer remain, all of them show.'],
  lk_moins: ['Une soirée de moins', 'One party fewer'],
  lk_plus: ['Une soirée de plus', 'One more party'],
  lk_dest: ['Destinations et voyages', 'Destinations and trips'],
  lk_dest_aide: ['Ajoutées toutes seules depuis les pages destination et voyage. Glissez pour trier : la première en vente passe en grand, en haut de /links.', 'Added on their own from destination and trip pages. Drag to sort: the first one on sale is shown large at the top of /links.'],
  lk_groupes: ['Groupes WhatsApp par ville', 'WhatsApp groups by city'],
  lk_groupes_aide: ['Un groupe par ville : nom de la ville, puis son lien d’invitation. Les deux premiers se voient dès l’ouverture. Vide : le lien WhatsApp des liens externes.', 'One group per city: city name, then its invite link. The first two show on opening. Empty: the WhatsApp link from the external links.'],
  lk_externes: ['Liens externes', 'External links'],
  lk_reseaux: ['Réseaux (bas de page)', 'Socials (page bottom)'],
  lk_charge: ['Chargement des destinations…', 'Loading destinations…'],
  lk_err: ['Impossible de charger les destinations.', 'Could not load destinations.'],
  lk_reessayer: ['Réessayer', 'Try again'],
  lk_visible: ['Visible sur /links', 'Visible on /links'],
  lk_etoiles: ['Soirées mises en avant', 'Featured parties'],
  lk_etoiles_aide: ['Les ★ passent en tête, dans l’ordre où vous les touchez. Les prochaines soirées complètent, jusqu’au nombre choisi plus haut.', '★ parties go first, in the order you tap them. The next ones fill in, up to the number chosen above.'],
  lk_passes: ['Pass affichés', 'Passes shown'],
  lk_passes_aide: ['Touchez un pass pour le montrer ou le cacher. Trois au plus dans l’éventail.', 'Tap a pass to show or hide it. Three at most in the fan.'],
  lk_cadrage: ['Cadrage des petites photos', 'Small photo framing'],
  lk_cadrage_aide: ['Partie de la couverture qu’on voit : de gauche à droite.', 'Part of the cover that shows: from left to right.'],
  lk_modifier: ['Modifier', 'Edit'],
  lk_valider: ['Valider', 'Approve'],
  lk_supprimer: ['Supprimer', 'Delete'],
  lk_haut: ['Monter', 'Move up'],
  lk_bas: ['Descendre', 'Move down'],
  lk_glisser: ['Glisser pour trier', 'Drag to sort'],
  lk_conf: ['Supprimer {x} ?', 'Delete {x}?'],
  lk_annuler: ['Annuler', 'Cancel'],
  lk_nom: ['Nom', 'Name'],
  lk_url: ['Adresse', 'Address'],
  lk_url_err: ['Adresse en https:// ou /page.', 'Use an https:// or /page address.'],
  lk_nom_err: ['Donnez un nom.', 'Add a name.'],
  lk_ok: ['Enregistrer la ligne', 'Save row'],
  lk_ajout_annonce: ['Ajouter une annonce', 'Add an announcement'],
  lk_ajout_lien: ['Ajouter un lien', 'Add a link'],
  lk_e_valide: ['Validé', 'Approved'],
  lk_e_attente: ['À valider', 'To approve'],
  lk_e_absente: ['Page absente', 'Page missing'],
  lk_e_passe: ['Passé', 'Past'],
  lk_nouveau: ['Nouveau lien', 'New link'],
});

/** Chemin d'image du site : relatif à la racine, pas à /admin. */
const image = s => (!s || /^(https?:|data:|\/)/.test(s) ? s : '/' + s);
const URL_OK = /^(https:\/\/[^\s]+|\/[^\s/][^\s]*|\/)$/;

/** Bouton icône 44 × 44 avec libellé accessible. */
const bouton = (attrs, signe, nom) => el('button', { type: 'button', class: 'lk-ad-bt', 'aria-label': nom, title: nom, ...attrs }, el('span', { 'aria-hidden': 'true', texte: signe }));

/**
 * Une ligne. r : { cle, nom, info, vignette, etat, visible, valide, possibles, avant, edition: ['nom'] | ['nom','url'], supprimable }
 * f : { visible(v), valide(v), renommer(valeurs) → message d'erreur ou '', etoile(id), supprimer(), bouger(d) }
 */
function rang(r, f) {
  const li = el('li', { class: 'lk-ad-rang' + (r.visible ? '' : ' lk-ad-rang--masque'), 'data-lk-rang': r.cle });
  const sw = el('button', { type: 'button', role: 'switch', class: 'lk-ad-sw', 'aria-checked': String(!!r.visible), 'aria-label': nomme(t('lk_visible'), r.nom),
    onclick: () => {
      /* allumer un lien sans adresse : on la demande d'abord, il s'allume une fois saisie */
      if (!r.visible && r.edition.includes('url') && !r.url) { allumer = true; return editer(); }
      basculer();
    } });
  let allumer = false;
  const basculer = () => { r.visible = !r.visible; sw.setAttribute('aria-checked', String(r.visible)); li.classList.toggle('lk-ad-rang--masque', !r.visible); f.visible(r.visible); };
  const val = bouton({ 'data-lk-valider': '', 'aria-pressed': String(!!r.valide), class: 'lk-ad-bt lk-ad-bt--ok' }, '✓', t('lk_valider'));
  val.onclick = () => { r.valide = !r.valide; val.setAttribute('aria-pressed', String(r.valide)); f.valide(r.valide); etat.textContent = r.valide ? t('lk_e_valide') : t('lk_e_attente'); etat.className = 'lk-ad-etat lk-ad-etat--' + (r.valide ? 'ok' : 'att'); };
  const etat = el('span', { class: 'lk-ad-etat lk-ad-etat--' + r.etat[0], texte: r.etat[1] });
  const titre = el('span', { class: 'lk-ad-titre', 'data-lk-titre': '', texte: r.nom || t('lk_nouveau') });
  const nom = el('span', { class: 'lk-ad-nom' }, titre, el('small', { texte: r.info || '' }));
  const err = el('span', { class: 'lk-ad-err', 'data-lk-err': '', role: 'alert' });
  const actions = el('span', { class: 'lk-ad-actions' });
  /* ✎ sur place : Entrée enregistre, Échap annule ; la ligne garde sa hauteur */
  const editer = () => {
    const champs = r.edition.map(k => el('input', { class: 'lk-ad-input', [`data-lk-${k}`]: '', 'aria-label': t('lk_' + k), placeholder: t('lk_' + k), value: (k === 'nom' ? r.nom : r.url) || '' }));
    const fermer = () => remplir(nom, titre, el('small', { texte: r.info || '' }));
    const ok = () => {
      const v = Object.fromEntries(r.edition.map((k, i) => [k, champs[i].value.trim()]));
      const m = f.renommer(v);
      err.textContent = m;
      if (m) return champs[m === t('lk_url_err') ? r.edition.indexOf('url') : 0]?.focus();
      if ('nom' in v) { r.nom = v.nom; titre.textContent = v.nom || t('lk_nouveau'); }
      if ('url' in v) { r.url = v.url; r.info = v.url; }
      fermer(); modif.focus();
      if (allumer) { allumer = false; basculer(); }
    };
    for (const c of champs) c.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } else if (e.key === 'Escape') { e.preventDefault(); err.textContent = ''; allumer = false; fermer(); modif.focus(); } });
    const garder = bouton({ 'data-lk-enregistrer': '' }, '↵', t('lk_ok'));
    garder.onclick = ok;
    remplir(nom, ...champs, garder, err);
    const premier = champs.find(c => !c.value) || champs[0];
    premier.focus(); premier.select();
  };
  const modif = bouton({ 'data-lk-modifier': '' }, '✎', t('lk_modifier'));
  modif.onclick = editer;
  /* ★ : soirées à venir de la destination */
  let panneau = null, finVide = null;
  const fermerEtoiles = () => { finVide?.(); finVide = null; panneau?.remove(); panneau = null; etoiles.setAttribute('aria-expanded', 'false'); };
  const etoiles = r.possibles?.length || r.passes?.length ? bouton({ 'data-lk-etoiles': '', 'aria-expanded': 'false', class: 'lk-ad-bt lk-ad-bt--etoile' }, '★', t('lk_etoiles')) : null;
  if (etoiles) etoiles.onclick = () => {
    if (panneau) { fermerEtoiles(); return; }
    panneau = el('div', { class: 'lk-ad-etoiles' }, r.possibles.length ? el('p', { class: 'mka-aide', texte: t('lk_etoiles_aide') }) : null,
      ...r.possibles.map(s => { const b = el('button', { type: 'button', class: 'lk-ad-soiree', 'data-lk-etoile': s.id, 'aria-pressed': String(r.avant.includes(s.id)), texte: `★ ${s.jour} ${s.mois} · ${s.nom}` });
        b.onclick = () => { f.etoile(s.id); b.setAttribute('aria-pressed', String(r.avant.includes(s.id))); }; return b; }),
      ...(r.passes.length ? [el('p', { class: 'mka-aide' }, el('strong', { texte: t('lk_passes') }), ' · ' + t('lk_passes_aide'))] : []),
      ...r.passes.map(p => { const b = el('button', { type: 'button', class: 'lk-ad-soiree', 'data-lk-pass': p.id, 'aria-pressed': String(!r.masques.includes(p.id)), texte: p.nom });
        b.onclick = () => { f.pass(p.id); b.setAttribute('aria-pressed', String(!r.masques.includes(p.id))); }; return b; }));
    li.append(panneau); etoiles.setAttribute('aria-expanded', 'true');
    finVide = auVide(panneau, fermerEtoiles, etoiles);
  };
  const sup = r.supprimable ? bouton({ 'data-lk-supprimer': '', class: 'lk-ad-bt lk-ad-bt--sup' }, '🗑', t('lk_supprimer')) : null;
  const normales = [sw, etoiles, modif, val, sup].filter(Boolean);
  if (sup) sup.onclick = () => {
    const non = el('button', { type: 'button', class: 'lk-ad-non', 'data-lk-non': '', texte: t('lk_annuler'), onclick: () => { fin(); remplir(actions, ...normales); sup.focus(); } });
    remplir(actions, el('span', { class: 'lk-ad-conf', 'data-lk-conf': '' }, t('lk_conf').replace('{x}', r.nom || t('lk_nouveau'))),
      el('button', { type: 'button', class: 'lk-ad-oui', 'data-lk-oui': '', texte: t('lk_supprimer'), onclick: () => { fin(); li.remove(); f.supprimer(); } }), non);
    const fin = auVide(actions, () => { fin(); remplir(actions, ...normales); });
    non.focus();
  };
  remplir(actions, ...normales);
  const poignee = el('span', { class: 'lk-ad-poignee', 'data-lk-poignee': '', title: t('lk_glisser'), 'aria-hidden': 'true', texte: '⠿' });
  poignee.addEventListener('pointerdown', () => { li.draggable = true; });
  li.addEventListener('dragend', () => { li.draggable = false; });
  const initiale = () => el('span', { 'aria-hidden': 'true', texte: (r.nom || '?').charAt(0).toUpperCase() });
  const vg = el('span', { class: 'lk-ad-vg' }, r.vignette ? el('img', { src: image(r.vignette), alt: '', loading: 'lazy', onerror: e => e.target.replaceWith(initiale()) }) : initiale());
  remplir(li, poignee, bouton({ 'data-lk-haut': '', class: 'lk-ad-bt lk-ad-bt--fl' }, '↑', t('lk_haut')), bouton({ 'data-lk-bas': '', class: 'lk-ad-bt lk-ad-bt--fl' }, '↓', t('lk_bas')), vg, nom, etat, actions);
  li.querySelector('[data-lk-haut]').onclick = () => f.bouger(-1);
  li.querySelector('[data-lk-bas]').onclick = () => f.bouger(1);
  return li;
}

/** Liste triable : glisser (souris) ou ↑↓ (clavier) ; apres() reçoit les clés dans l'ordre affiché. */
function triable(ul, apres) {
  let tire = null;
  ul.addEventListener('dragstart', e => { tire = e.target.closest('[data-lk-rang]'); e.dataTransfer.effectAllowed = 'move'; });
  ul.addEventListener('dragover', e => { if (!tire) return; e.preventDefault(); const sur = e.target.closest('[data-lk-rang]'); if (sur && sur !== tire) { const b = sur.getBoundingClientRect(); sur[e.clientY > b.top + b.height / 2 ? 'after' : 'before'](tire); } });
  ul.addEventListener('drop', e => { e.preventDefault(); if (tire) { tire = null; apres(); } });
  return (li, d) => {
    const voisin = d < 0 ? li.previousElementSibling : li.nextElementSibling;
    if (!voisin) return;
    voisin[d < 0 ? 'before' : 'after'](li);
    li.querySelector(d < 0 ? '[data-lk-haut]' : '[data-lk-bas]').focus();
    apres();
  };
}

function bloc(titre, aide, ul, ...apres) {
  return el('div', { class: 'lk-ad' }, el('h2', { texte: titre }), aide ? el('p', { class: 'mka-aide', texte: aide }) : null, ul, ...apres);
}

const MIN = 1, MAX = 20;
/** Un interrupteur par élément de la page, et le nombre de soirées sous « Soirées ». Absent du contenu = affiché. */
function affichage(acces, c) {
  const lire = () => acces.lire('affichage') || {};
  const defaut = c.champs.find(x => x.cle === 'nombre').defaut;
  /* le nombre est toujours écrit : un groupe fait seulement d'interrupteurs est jugé vide et jeté à l'enregistrement */
  const mettre = (k, v) => acces.ecrire('affichage', { ...lire(), nombre: lire().nombre ?? defaut, [k]: v });
  const ul = el('ul', { class: 'lk-ad-liste lk-ad-liste--aff' });
  const nombre = () => {
    let n = lire().nombre ?? defaut;
    const champ = el('input', { type: 'text', inputmode: 'numeric', maxlength: 2, class: 'lk-ad-input lk-ad-n', 'data-lk-nombre': '', 'aria-label': t('lk_nombre'), value: n });
    const poser = v => { n = Math.min(MAX, Math.max(MIN, v)); champ.value = n; moins.disabled = n <= MIN; plus.disabled = n >= MAX; };
    const changer = v => { poser(v); if (lire().nombre !== n) mettre('nombre', n); };
    const moins = bouton({ 'data-lk-moins': '', onclick: () => changer(n - 1) }, '−', t('lk_moins'));
    const plus = bouton({ 'data-lk-plus': '', onclick: () => changer(n + 1) }, '+', t('lk_plus'));
    champ.addEventListener('change', () => changer(/^\d+$/.test(champ.value.trim()) ? Number(champ.value) : n));
    poser(n);
    return el('li', { class: 'lk-ad-el lk-ad-el--n' }, el('span', { class: 'lk-ad-el-t' }, t('lk_nombre'), el('small', { texte: t('lk_nombre_aide') })), el('span', { class: 'lk-ad-pas' }, moins, champ, plus));
  };
  const cadrage = () => {
    const champ = el('input', { type: 'range', min: 0, max: 100, step: 1, class: 'lk-ad-curseur', 'data-lk-cadrage': '', 'aria-label': t('lk_cadrage'), value: lire().cadrage ?? c.champs.find(x => x.cle === 'cadrage').defaut });
    champ.addEventListener('input', () => mettre('cadrage', Number(champ.value)));
    return el('li', { class: 'lk-ad-el lk-ad-el--n' }, el('span', { class: 'lk-ad-el-t' }, t('lk_cadrage'), el('small', { texte: t('lk_cadrage_aide') })), champ);
  };
  for (const x of c.champs.filter(y => y.type === 'booleen')) {
    const nom = lib(x.libelle);
    const sw = el('button', { type: 'button', role: 'switch', class: 'lk-ad-sw', 'data-lk-element': x.cle, 'aria-checked': String(lire()[x.cle] !== false), 'aria-label': nom });
    const basculer = () => { const v = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', String(v)); mettre(x.cle, v); };
    sw.onclick = e => { e.stopPropagation(); basculer(); };
    ul.append(el('li', { class: 'lk-ad-el', onclick: basculer }, el('span', { class: 'lk-ad-el-t', texte: nom }), sw));
    if (x.cle === 'soirees') ul.append(nombre());
    if (x.cle === 'vignettes') ul.append(cadrage());
  }
  return bloc(t('lk_aff'), t('lk_aff_aide'), ul);
}

/** Destinations, voyages et annonces mêlés, triés ensemble. */
function destinations({ api }, acces) {
  const ul = el('ul', { class: 'lk-ad-liste', 'data-lk-liste': 'destinations' });
  const statut = el('p', { class: 'mka-aide', role: 'status', texte: t('lk_charge') });
  const ajout = el('button', { type: 'button', class: 'lk-ad-ajout', 'data-lk-ajouter': 'annonces', texte: '+ ' + t('lk_ajout_annonce') });
  const objets = new Map(); /* clé de ligne → objet du contenu qu'elle règle */
  const liste = k => { const v = acces.lire(k); return Array.isArray(v) ? v : []; };
  const reglage = ref => {
    if (objets.has(ref)) return objets.get(ref);
    const d = liste('destinations');
    let o = d.find(x => x.ref === ref);
    if (!o) { o = { ref }; d.push(o); acces.preparer('destinations', d); } /* afficher la liste n'est pas une modification */
    objets.set(ref, o); return o;
  };
  const sauver = () => { acces.ecrire('destinations', liste('destinations')); acces.ecrire('annonces', liste('annonces')); };
  const renumeroter = () => { [...ul.children].forEach((li, i) => { reglage(li.dataset.lkRang).ordre = i + 1; }); sauver(); };
  const bouger = triable(ul, renumeroter);
  const ligneDe = (row, annonce) => {
    const o = annonce || reglage(row.ref);
    if (annonce) objets.set(row.ref, annonce);
    const r = {
      cle: row.ref, nom: row.nom, url: annonce ? annonce.lien : row.lien, info: [row.dates, row.sous_titre].filter(Boolean).join(' · '), vignette: row.photos?.[0] || '',
      visible: o.visible !== false && !row.passe, valide: o.valide === true,
      etat: row.absente ? ['abs', t('lk_e_absente')] : row.passe ? ['passe', t('lk_e_passe')] : o.valide ? ['ok', t('lk_e_valide')] : ['att', t('lk_e_attente')],
      possibles: row.possibles || [], avant: Array.isArray(o.avant) ? o.avant : (o.avant = []),
      passes: row.passes_possibles || [], masques: Array.isArray(o.passes_masques) ? o.passes_masques : [],
      edition: annonce ? ['nom', 'url'] : ['nom'], supprimable: !!annonce || !!row.absente,
    };
    const li = rang(r, {
      visible: v => { o.visible = v; sauver(); },
      valide: v => { o.valide = v; sauver(); },
      renommer: v => {
        if (annonce && !v.nom) return t('lk_nom_err');
        if (annonce && !URL_OK.test(v.url)) return t('lk_url_err');
        o.nom = v.nom; if (annonce) o.lien = v.url; sauver(); return '';
      },
      etoile: id => { const i = o.avant.indexOf(id); if (i < 0) o.avant.push(id); else o.avant.splice(i, 1); r.avant = o.avant; sauver(); },
      pass: id => { r.masques = r.masques.includes(id) ? r.masques.filter(x => x !== id) : [...r.masques, id]; o.passes_masques = r.masques; sauver(); },
      supprimer: () => {
        if (annonce) { const a = liste('annonces'); a.splice(a.indexOf(annonce), 1); }
        else { const d = liste('destinations'); const i = d.indexOf(o); if (i >= 0) d.splice(i, 1); }
        objets.delete(row.ref); sauver();
      },
      bouger: d => bouger(li, d),
    });
    return li;
  };
  const charger = async () => {
    remplir(statut, t('lk_charge'));
    try {
      const d = await api('?action=liens-auto');
      const annonces = liste('annonces');
      remplir(ul, ...d.destinations.map(row => {
        const m = /^annonce-(\d+)$/.exec(row.ref);
        return ligneDe(row, m ? annonces[Number(m[1])] : null);
      }).filter(Boolean));
      statut.hidden = true;
    } catch {
      remplir(statut, t('lk_err'), ' ', el('button', { type: 'button', class: 'mka-lien', texte: t('lk_reessayer'), onclick: charger }));
    }
  };
  ajout.onclick = () => {
    const a = liste('annonces');
    const nouvelle = { nom: '', lien: '', visible: true, valide: false, ordre: ul.children.length + 1 };
    a.push(nouvelle); acces.ecrire('annonces', a);
    const li = ligneDe({ ref: 'annonce-n' + a.length, nom: '', photos: [] }, nouvelle);
    ul.append(li); li.querySelector('[data-lk-modifier]').click();
  };
  charger();
  return bloc(t('lk_dest'), t('lk_dest_aide'), ul, statut, ajout);
}

/** Groupes, liens externes ou réseaux : liste simple du contenu, triée par sa position. */
function liensSimples(cle, titre, aide = () => null, propose = []) {
  return acces => {
    const ul = el('ul', { class: 'lk-ad-liste', 'data-lk-liste': cle });
    const items = () => { const v = acces.lire(cle); return Array.isArray(v) ? v : []; };
    const sauver = () => acces.ecrire(cle, items());
    const renumeroter = () => {
      const tous = items(); const par = new Map([...ul.children].map((li, i) => [li._item, i]));
      tous.sort((a, b) => (par.get(a) ?? 1e9) - (par.get(b) ?? 1e9)).forEach((x, i) => { x.ordre = i + 1; });
      sauver();
    };
    const bouger = triable(ul, renumeroter);
    const ligne = (x, cleLigne) => {
      /* lien proposé d'office : entre dans le contenu au premier réglage */
      const garder = () => { const a = items(); if (!a.includes(x)) { a.push(x); acces.ecrire(cle, a); } else sauver(); };
      const r = { cle: cleLigne || cle + '-' + items().indexOf(x), nom: x.nom || '', url: x.url || '', info: x.url || '', vignette: '', visible: x.visible !== false, valide: x.valide === true,
        etat: x.valide ? ['ok', t('lk_e_valide')] : ['att', t('lk_e_attente')], edition: ['nom', 'url'], supprimable: !cleLigne };
      const li = rang(r, {
        visible: v => { x.visible = v; garder(); },
        valide: v => { x.valide = v; garder(); },
        renommer: v => { if (!v.nom) return t('lk_nom_err'); if (!URL_OK.test(v.url)) return t('lk_url_err'); x.nom = v.nom; x.url = v.url; garder(); return ''; },
        supprimer: () => { const a = items(); a.splice(a.indexOf(x), 1); sauver(); },
        bouger: d => bouger(li, d),
      });
      li._item = x;
      return li;
    };
    remplir(ul, ...[...items()].sort((a, b) => (a.ordre ?? 1e9) - (b.ordre ?? 1e9)).map(x => ligne(x)));
    for (const p of propose) if (!items().some(x => p.hote.test(x.url || ''))) ul.append(ligne({ nom: p.nom, url: '', icone: p.cle, visible: false, valide: true, ordre: items().length + 1 }, `${cle}-${p.cle}`));
    const ajout = el('button', { type: 'button', class: 'lk-ad-ajout', 'data-lk-ajouter': cle, texte: '+ ' + t('lk_ajout_lien'), onclick: () => {
      const a = items(); const x = { nom: '', url: '', icone: 'lien', visible: true, valide: false, ordre: a.length + 1 };
      a.push(x); sauver();
      const li = ligne(x); ul.append(li); li.querySelector('[data-lk-modifier]').click();
    } });
    return bloc(titre(), aide(), ul, ajout);
  };
}

/** Éditeurs à brancher sur le formulaire de la page Links (option surMesure de creerFormulaire). */
export function editeursLiens({ api }) {
  return {
    affichage,
    destinations: acces => destinations({ api }, acces),
    annonces: () => null, /* mêlées aux destinations */
    groupes: liensSimples('groupes', () => t('lk_groupes'), () => t('lk_groupes_aide')),
    externes: liensSimples('externes', () => t('lk_externes')),
    reseaux: liensSimples('reseaux', () => t('lk_reseaux'), () => null, [{ cle: 'snapchat', nom: 'Snapchat', hote: /\/\/([\w-]+\.)*snapchat\.com\//i }]),
  };
}

