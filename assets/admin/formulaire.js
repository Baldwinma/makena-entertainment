// Formulaire généré depuis le schéma d'un modèle : un champ par entrée du schéma, groupes et listes compris.
// Chaque saisie met à jour `etat` ; la validation suit les mêmes règles que le serveur (obligatoire, longueur, format).
import { remplir } from './dom.js';
import { t, lib, nomme } from './i18n.js';
import { choisirImage, srcImage } from './images.js';
import { centrerImage, lireCentre, pointSurPhoto } from './centrer.js';
import { retirer } from './mouvement.js';
import { mouvementReduit } from './ventes-graphes.js';
import { montrer } from './ouverture.js';

const TITRES = ['titre', 'nom'];
const MAX = { texte: 300, texte_long: 5000 };
/** Libellé d'une valeur de liste de choix ; la valeur brute si elle n'a pas de traduction. */
const nomChoix = x => { const s = t('choix.' + x); return s === 'choix.' + x ? x : s; };
const normal = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const vide = v => v === undefined || v === null || v === '';
const idDe = chemin => chemin.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-$/, '');
const cles = chemin => chemin.split(/\.|\[(\d+)\]/).filter(x => x !== undefined && x !== '').map(x => (/^\d+$/.test(x) ? Number(x) : x));

function lire(o, chemin) { return cles(chemin).reduce((a, k) => (a == null ? undefined : a[k]), o); }
function ecrire(o, chemin, v) {
  const k = cles(chemin); let a = o;
  for (let i = 0; i < k.length - 1; i++) { if (a[k[i]] == null) a[k[i]] = typeof k[i + 1] === 'number' ? [] : {}; a = a[k[i]]; }
  a[k[k.length - 1]] = v;
}

/** Valeur vide d'un champ (nouvel élément de liste). */
function neuf(c) {
  if (c.type === 'liste') return [];
  if (c.type === 'groupe') return Object.fromEntries(c.champs.map(s => [s.cle, neuf(s)]));
  if (c.type === 'booleen') return 'defaut' in c ? c.defaut : false;
  if ('defaut' in c) return structuredClone(c.defaut);
  return c.type === 'nombre' || c.type === 'date' || c.type === 'heure' ? null : '';
}

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texte') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x) e.append(x);
  return e;
}

/** Erreur d'un champ simple selon les règles du schéma ; '' si correct. */
export function erreurChamp(c, v) {
  if (vide(v)) return c.requis ? t('msg.requis') : '';
  if (c.type === 'texte' || c.type === 'texte_long') {
    if (v.length > (c.max || MAX[c.type])) return t('msg.long');
    if (c.motif && !new RegExp(c.motif).test(v)) return t('msg.motif');
  }
  return '';
}

export function creerFormulaire(schema, contenu, { surChangement = () => {}, liens = [], references = {}, decouper = false, surMesure = {}, pointer = false, confirmerSuppr = n => window.confirm(t('confirmer_suppr', { n })) } = {}) {
  const etat = structuredClone(contenu);
  const racine = el('div', { class: 'mka-form' });
  const champs = new Map(); // chemin → { c, input }

  const montrer = (chemin, message) => {
    const x = champs.get(chemin); const err = document.getElementById('err-' + idDe(chemin));
    if (err) err.textContent = message || '';
    if (x) { if (message) x.input.setAttribute('aria-invalid', 'true'); else x.input.removeAttribute('aria-invalid'); }
  };
  const conditions = []; /* champs affichés selon un autre champ (« si: [cle, valeur] ») */
  const majConditions = () => { for (const { noeud, voisin, valeur } of conditions) montrer(noeud, lire(etat, voisin) === valeur); };
  const changer = (chemin, v) => { ecrire(etat, chemin, v); majConditions(); surChangement(); };

  function champSimple(c, chemin) {
    const id = 'c-' + idDe(chemin);
    const v = lire(etat, chemin);
    const commun = { id, 'data-chemin': chemin, 'aria-describedby': `err-${idDe(chemin)}${c.aide ? ' aide-' + idDe(chemin) : ''}`, required: !!c.requis };
    let input;
    if (c.type === 'texte_long') input = el('textarea', { ...commun, rows: 4, maxlength: c.max || MAX.texte_long });
    else if (c.type === 'choix') input = el('select', commun, ...(c.requis ? [] : [el('option', { value: '', texte: '—' })]), ...c.valeurs.map(x => el('option', { value: x, texte: nomChoix(x) })));
    else if (c.type === 'ref') {
      /* répertoire de Commun ; une valeur absente du répertoire (supprimée depuis) reste visible pour être corrigée */
      const opts = references[c.source] || [];
      input = el('select', commun, el('option', { value: '', texte: '—' }), ...opts.map(o => el('option', { value: o.id, texte: o.info ? `${o.nom} · ${o.info}` : o.nom })),
        v && !opts.some(o => o.id === v) ? el('option', { value: v, texte: `${v} (${t('ref_inconnue')})` }) : null);
    }
    else if (c.type === 'booleen') input = el('input', { ...commun, type: 'checkbox', role: 'switch' });
    else {
      const type = { date: 'date', heure: 'time', nombre: 'number' }[c.type] || 'text';
      input = el('input', { ...commun, type, ...(type === 'text' ? { maxlength: c.max || MAX.texte } : {}), ...(c.type === 'nombre' ? { step: 'any', inputmode: 'decimal' } : {}), ...(c.type === 'lien' ? { inputmode: 'url', autocapitalize: 'none', spellcheck: 'false', list: liens.length ? 'mka-liens' : null } : {}) });
    }
    if (c.type === 'booleen') input.checked = !!v; else input.value = v ?? '';
    const valeur = () => (c.type === 'booleen' ? input.checked : c.type === 'nombre' ? (input.value === '' ? null : Number(input.value)) : (c.type === 'date' || c.type === 'heure') && input.value === '' ? null : input.value);
    input.addEventListener(c.type === 'booleen' || c.type === 'choix' || c.type === 'ref' ? 'change' : 'input', () => { changer(chemin, valeur()); montrer(chemin, ''); });
    input.addEventListener('blur', () => montrer(chemin, erreurChamp(c, valeur())));
    champs.set(chemin, { c, input, valeur });
    const libelle = el('label', { for: id }, lib(c.libelle), c.requis ? el('span', { class: 'mka-req', 'aria-hidden': 'true', texte: ' *' }) : null);
    const aide = c.aide ? el('p', { class: 'mka-aide', id: 'aide-' + idDe(chemin), texte: lib(c.aide) }) : null;
    const video = c.type === 'video';
    const apercu = c.type === 'image' ? el('img', { class: 'mka-vignette', alt: '', src: v ? srcImage(v) : null, loading: 'lazy' })
      : video ? el('video', { class: 'mka-vignette', src: v ? srcImage(v) : null, muted: true, playsinline: true, preload: 'metadata', 'aria-hidden': 'true' }) : null;
    let choisir = null;
    if (apercu) {
      const maj = () => { if (input.value) apercu.src = srcImage(input.value); else apercu.removeAttribute('src'); };
      input.addEventListener('change', maj);
      choisir = el('button', { type: 'button', class: 'mka-bt mka-bt--petit', [video ? 'data-video-choisir' : 'data-image-choisir']: chemin, texte: t(video ? 'vid_choisir' : 'img_choisir'), onclick: async () => {
        const r = await choisirImage({ video });
        if (!r) return;
        input.value = r.url; input.dispatchEvent(new Event('input')); maj();
        /* description de la photo : champ voisin « <cle>_alt » ou « alt », rempli s'il est vide (une vidéo garde la description de sa photo) */
        if (video) return;
        const base = chemin.replace(/[^.\]]+$/, '');
        const alt = [chemin + '_alt', base + 'alt'].map(k => champs.get(k)).find(Boolean);
        if (r.description && alt && !alt.input.value.trim()) { alt.input.value = r.description; alt.input.dispatchEvent(new Event('input')); }
      } });
    }
    const err = el('p', { class: 'mka-err', id: 'err-' + idDe(chemin) });
    if (c.type === 'booleen') return el('div', { class: 'mka-champ mka-champ--case' }, el('div', { class: 'mka-case mka-case--switch' }, libelle, input), aide, err);
    /* centre de la photo : champ voisin « <cle>_centre », appliqué partout où la photo est affichée */
    let centrer = null, photo = null;
    if (c.type === 'image') {
      const cleCentre = chemin + '_centre';
      const poser = () => { const [x, y] = lireCentre(lire(etat, cleCentre)); apercu.style.objectPosition = `${x}% ${y}%`; };
      poser();
      centrer = el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-image-centrer': chemin, texte: t('img_centrer'), onclick: async () => {
        if (!input.value) return input.focus();
        const r = await centrerImage({ src: srcImage(input.value), centre: lire(etat, cleCentre) });
        if (r) { changer(cleCentre, r); poser(); }
      } });
      /* éditeur de page : le point à garder visible se pose directement sur la photo */
      if (pointer) photo = pointSurPhoto(apercu, { lire: () => lire(etat, cleCentre), poser: r => { changer(cleCentre, r); poser(); } });
    }
    if (apercu) return el('div', { class: 'mka-champ mka-champ--image' }, libelle, aide, el('div', { class: 'mka-image-ligne' }, photo || apercu, el('div', { class: 'mka-image-saisie' }, input, el('div', { class: 'mka-image-boutons' }, choisir, centrer))), err);
    /* champ court (nombre, date, heure) : deux par ligne sur téléphone */
    const court = ['nombre', 'date', 'heure'].includes(c.type);
    return el('div', { class: 'mka-champ' + (c.type === 'texte_long' ? ' mka-champ--large' : '') + (court ? ' mka-champ--court' : '') }, libelle, aide, input, err);
  }

  function groupe(c, chemin) {
    if (lire(etat, chemin) == null) ecrire(etat, chemin, neuf(c));
    const aide = c.aide ? el('p', { class: 'mka-aide', texte: lib(c.aide) }) : null;
    /* groupe long (ex. textes du site) : replié, titre cliquable ; s'ouvre seul sur une erreur */
    if (c.replie) return el('details', { class: 'mka-groupe mka-groupe--replie' }, el('summary', { texte: lib(c.libelle) }), aide, ...c.champs.map(s => champ(s, `${chemin}.${s.cle}`)));
    return el('fieldset', { class: 'mka-groupe' }, el('legend', { texte: lib(c.libelle) }), aide, ...c.champs.map(s => champ(s, `${chemin}.${s.cle}`)));
  }

  function nomElement(c, item, i) {
    const premier = c.champs.find(s => s.type === 'texte' && !vide(item?.[s.cle]));
    return premier ? String(item[premier.cle]).slice(0, 60) : `${t('element')} ${i + 1}`;
  }

  /** Résumé d'un élément replié : son nom, puis sa date s'il en a une. */
  function resumeElement(c, item, i) {
    const date = ['date', 'debut', 'quand', 'dates'].map(k => item?.[k]).find(v => typeof v === 'string' && v);
    const r = date ? `${nomElement(c, item, i)} · ${date}` : nomElement(c, item, i);
    return masquable(c) && item?.masque ? `${r} · ${t('masque_etat')}` : r;
  }

  /* même règle que le serveur (champs.mjs) : grands éléments (2 champs ou plus), sauf répertoires */
  const masquable = c => c.type === 'liste' && c.masquable !== false && c.champs.length >= 2;
  const REPLIER_DES = 4; /* une liste de 4 éléments ou plus s'affiche repliée : on voit les titres, on ouvre celui à modifier */
  function liste(c, chemin) {
    if (!Array.isArray(lire(etat, chemin))) ecrire(etat, chemin, []);
    const boite = el('div', { class: 'mka-liste', 'data-liste': chemin });
    const ouverts = new WeakSet(); /* éléments ouverts par l'utilisateur, gardés ouverts quand la liste se redessine */
    /* téléphone : dès 2 éléments, chacun replié sous son nom (on ouvre celui à modifier) */
    const n = lire(etat, chemin).length;
    const replier = n >= REPLIER_DES || (n >= 2 && window.matchMedia?.('(max-width: 767.98px)').matches);
    /* élément déplacé, ajouté : chacun glisse de son ancienne place à la nouvelle */
    const glisser = faire => {
      const avant = new Map([...boite.children].map(x => [x.mvItem, x.getBoundingClientRect().top]));
      faire();
      if (mouvementReduit()) return;
      for (const x of boite.children) {
        const a = avant.get(x.mvItem), d = a === undefined ? null : a - x.getBoundingClientRect().top;
        if (d === null) x.animate?.([{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
        else if (Math.abs(d) > 1) x.animate?.([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    };
    const dessiner = () => {
      for (const k of [...champs.keys()]) if (k.startsWith(chemin + '[')) champs.delete(k);
      const items = lire(etat, chemin);
      remplir(boite, ...items.map((item, i) => {
        const bouger = (d) => { const j = i + d; [items[i], items[j]] = [items[j], items[i]]; surChangement(); glisser(dessiner); boite.querySelector(`[data-element]:nth-child(${j + 1}) [data-element-${d < 0 ? 'haut' : 'bas'}]`)?.focus(); };
        const outils = el('div', { class: 'mka-el-outils' },
          el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-element-haut': true, disabled: i === 0, onclick: () => bouger(-1), texte: t('monter') }),
          el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-element-bas': true, disabled: i === items.length - 1, onclick: () => bouger(1), texte: t('descendre') }),
          el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-element-dupliquer': true, texte: t('dupliquer'), onclick: () => {
            const copie = structuredClone(item);
            if (c.unique && copie && typeof copie === 'object') copie[c.unique] = ''; /* identifiant unique : à ressaisir */
            items.splice(i + 1, 0, copie); ouverts.add(copie); surChangement(); glisser(dessiner);
            boite.querySelector(`[data-element]:nth-child(${i + 2}) input, [data-element]:nth-child(${i + 2}) textarea`)?.focus();
          } }),
          masquable(c) ? el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-element-masquer': true, 'aria-pressed': String(!!item.masque), texte: t(item.masque ? 'afficher' : 'masquer'), onclick: () => {
            item.masque = !item.masque; ouverts.add(item); surChangement(); dessiner();
            boite.querySelector(`[data-element]:nth-child(${i + 1}) [data-element-masquer]`)?.focus();
          } }) : null,
          el('button', { type: 'button', class: 'mka-bt mka-bt--petit mka-bt--danger', 'data-element-suppr': true, texte: t('supprimer'), onclick: async () => {
            if (!await confirmerSuppr(nomElement(c, item, i))) return;
            const n = boite.children[i];
            items.splice(i, 1); surChangement();
            if (n) await retirer(n, 1);
            dessiner();
            /* le focus va à l'élément suivant (ou au précédent), sinon au bouton « Ajouter » */
            const voisin = boite.querySelector(`[data-element]:nth-child(${Math.min(i + 1, items.length)})`);
            (voisin ? voisin.querySelector(':scope > summary') || voisin.querySelector('input, textarea, select, button') : ajouter)?.focus();
          } }));
        const champsEl = el('div', { class: 'mka-el-champs' }, ...c.champs.map(s => champ(s, `${chemin}[${i}].${s.cle}`)));
        const cls = 'mka-element' + (masquable(c) && item?.masque ? ' mka-element--masque' : '');
        if (!replier) return el('fieldset', { class: cls, 'data-element': true }, el('legend', { texte: resumeElement(c, item, i) }), outils, champsEl);
        const d = el('details', { class: cls + ' mka-element--replie', 'data-element': true, open: ouverts.has(item) },
          el('summary', { texte: resumeElement(c, item, i) }), outils, champsEl);
        d.addEventListener('toggle', () => { if (d.open) ouverts.add(item); else ouverts.delete(item); });
        return d;
      }));
      [...boite.children].forEach((x, i) => { x.mvItem = items[i]; });
    };
    const ajouter = el('button', { type: 'button', class: 'mka-bt', 'data-liste-ajout': chemin, texte: nomme(t('ajouter'), lib(c.libelle).toLowerCase()), onclick: () => {
      const nouveau = neuf({ type: 'groupe', champs: c.champs });
      lire(etat, chemin).push(nouveau); ouverts.add(nouveau); surChangement(); glisser(dessiner);
      boite.lastElementChild?.querySelector('input, textarea, select')?.focus();
    } });
    dessiner();
    return el('fieldset', { class: 'mka-groupe mka-groupe--liste' }, el('legend', { texte: lib(c.libelle) }), c.aide ? el('p', { class: 'mka-aide', texte: lib(c.aide) }) : null, boite, ajouter);
  }

  /** Cases à cocher : identifiants choisis dans une liste fournie par l'écran (references[c.source] : { id, nom, groupe? }).
   *  Rangées par groupe (repliable), avec recherche quand la liste est longue ; un identifiant inconnu reste visible. */
  function cases(c, chemin) {
    const id = 'c-' + idDe(chemin);
    if (!Array.isArray(lire(etat, chemin))) ecrire(etat, chemin, []);
    const choisis = new Set(lire(etat, chemin));
    const opts = [...(references[c.source] || [])];
    for (const x of choisis) if (!opts.some(o => o.id === x)) opts.push({ id: x, nom: `${x} (${t('ref_inconnue')})` });
    const compte = el('span', { class: 'mka-meta', 'aria-live': 'polite' });
    const valeur = () => opts.map(o => o.id).filter(x => choisis.has(x));
    const majCompte = () => { compte.textContent = choisis.size === 1 ? t('cases_choisi_1') : t('cases_choisis', { n: choisis.size }); };
    const caseDe = o => el('label', { class: 'mka-case', 'data-nom': normal(`${o.nom} ${o.detail || ''} ${o.id}`) },
      el('input', { type: 'checkbox', value: o.id, 'data-case': chemin, checked: choisis.has(o.id), onchange: e => {
        if (e.target.checked) choisis.add(o.id); else choisis.delete(o.id);
        majCompte(); changer(chemin, valeur()); montrer(chemin, '');
      } }), el('span', { class: 'mka-case-nom', texte: o.nom }), o.detail ? el('span', { class: 'mka-meta mka-case-detail', texte: o.detail }) : null);
    const groupes = [...new Set(opts.map(o => o.groupe || ''))];
    const corps = groupes.length > 1
      ? groupes.map(g => { const liste = opts.filter(o => (o.groupe || '') === g); return el('details', { class: 'mka-cases-groupe', open: liste.some(o => choisis.has(o.id)) },
        el('summary', {}, el('span', { texte: g || t('cases_autres') }), el('span', { class: 'mka-meta', texte: String(liste.length) })), el('div', { class: 'mka-cases-liste' }, ...liste.map(caseDe))); })
      : [el('div', { class: 'mka-cases-liste' }, ...opts.map(caseDe))];
    let cherche = null;
    if (opts.length > 8) {
      cherche = el('input', { id: id + '-cherche', type: 'search', autocomplete: 'off', oninput: () => {
        const q = normal(cherche.value.trim());
        for (const l of boite.querySelectorAll('[data-nom]')) l.hidden = !!q && !l.dataset.nom.includes(q);
        for (const d of boite.querySelectorAll('.mka-cases-groupe')) { const n = d.querySelectorAll('[data-nom]:not([hidden])').length; d.hidden = n === 0; if (q && n) d.open = true; }
      } });
    }
    const boite = el('div', { class: 'mka-cases' }, ...corps);
    const err = el('p', { class: 'mka-err', id: 'err-' + idDe(chemin) });
    const fs = el('fieldset', { class: 'mka-champ mka-champ--large mka-champ--cases', id, 'data-chemin': chemin, 'aria-describedby': 'err-' + idDe(chemin) },
      el('legend', {}, lib(c.libelle), ' ', compte),
      c.aide ? el('p', { class: 'mka-aide', texte: lib(c.aide) }) : null,
      cherche ? el('div', { class: 'mka-champ' }, el('label', { for: cherche.id, texte: t('cases_chercher') }), cherche) : null,
      opts.length ? boite : el('p', { class: 'mka-aide', texte: t('cases_vide') }), err);
    majCompte();
    champs.set(chemin, { c, input: fs, valeur });
    return fs;
  }

  function champ(c, chemin) {
    let noeud;
    if (c.type === 'groupe') noeud = groupe(c, chemin);
    else if (c.type === 'liste') noeud = liste(c, chemin);
    else if (c.type === 'cases') noeud = cases(c, chemin);
    else noeud = champSimple(c, chemin);
    if (Array.isArray(c.si)) {
      const voisin = chemin.replace(/[^.\]]+$/, '') + c.si[0];
      conditions.push({ noeud, voisin, valeur: c.si[1] });
      montrer(noeud, lire(etat, voisin) === c.si[1]);
    }
    return noeud;
  }

  /* Sections : ce qui change souvent d'abord (textes, photos, dates), puis un bloc par groupe ou liste, le technique (« avance ») et Google à la fin. */
  const seo = schema.filter(c => c.cle.startsWith('seo_'));
  const avances = decouper ? schema.filter(c => c.avance) : [];
  const simples = schema.filter(c => !seo.includes(c) && !avances.includes(c) && c.type !== 'groupe' && c.type !== 'liste');
  const blocs = schema.filter(c => c.type === 'groupe' || c.type === 'liste');
  /* le titre d'abord : c'est lui qu'on vient changer */
  if (decouper) simples.sort((a, b) => TITRES.includes(b.cle) - TITRES.includes(a.cle));
  const section = (titre, ...contenu) => el('section', { class: 'mka-section' }, el('h2', { texte: titre }), ...contenu);
  /* éditeur de page : « Contenu principal » long coupé en blocs plus courts (texte, date et options, médias) */
  const familles = { image: 'medias', video: 'medias', texte: 'essentiel', texte_long: 'essentiel', lien: 'essentiel' };
  if (decouper && simples.length + avances.length >= 6) {
    for (const f of ['essentiel', 'medias', 'date']) {
      const liste = simples.filter(c => (familles[c.type] || 'date') === f);
      if (liste.length) racine.append(section(t('section_' + f), ...liste.map(c => champ(c, c.cle))));
    }
  } else if (simples.length) racine.append(section(t('section_page'), ...simples.map(c => champ(c, c.cle))));
  /* surMesure[cle](acces) : éditeur propre à un bloc (null = bloc géré par un autre éditeur, rien d'affiché) */
  const acces = { lire: ch => lire(etat, ch), ecrire: (ch, v) => { ecrire(etat, ch, v); surChangement(); }, preparer: (ch, v) => ecrire(etat, ch, v) };
  for (const c of blocs) {
    const n = surMesure[c.cle] ? surMesure[c.cle](acces, c) : champ(c, c.cle);
    if (n) racine.append(el('section', { class: 'mka-section' }, n));
  }
  if (avances.length) racine.append(section(t('section_avance'), el('p', { class: 'mka-aide', texte: t('section_avance_x') }), ...avances.map(c => champ(c, c.cle))));
  if (seo.length) racine.append(section(t('section_seo'), ...seo.map(c => champ(c, c.cle))));

  /** Contenu à envoyer : groupes facultatifs entièrement vides → null. */
  function valeurs() {
    const net = (sch, o) => {
      const r = { ...o };
      for (const c of sch) {
        const v = o?.[c.cle];
        if (c.type === 'groupe' && v) {
          const g = net(c.champs, v);
          r[c.cle] = !c.requis && c.champs.every(s => vide(g[s.cle]) || s.type === 'booleen' || (Array.isArray(g[s.cle]) && !g[s.cle].length)) ? null : g;
        } else if (c.type === 'liste' && Array.isArray(v)) r[c.cle] = v.map(x => net(c.champs, x));
      }
      return r;
    };
    return net(schema, etat);
  }

  /** Ouvre le groupe replié qui contient le champ, puis lui donne le focus. */
  function ouvrir(input) {
    if (!input) return;
    for (let d = input.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
    /* l'éditeur affiche d'abord la section qui contient le champ */
    input.dispatchEvent(new CustomEvent('mka-montrer', { bubbles: true }));
    input.focus();
  }

  /** Vérifie tous les champs visibles ; place le focus sur le premier en erreur. */
  function verifier() {
    racine.querySelectorAll('[data-err-serveur]').forEach(x => x.remove());
    let premier = null;
    const net = valeurs();
    for (const [chemin, x] of champs) {
      const m = chemin.match(/^(.*)\.[^.[\]]+$/);
      const groupeVide = m && !lire(net, m[1]);
      const e = groupeVide ? '' : erreurChamp(x.c, x.valeur());
      montrer(chemin, e);
      if (e && !premier) premier = x.input;
    }
    ouvrir(premier);
    return !premier;
  }

  /** Erreurs renvoyées par le serveur : [{ champ, message: {fr, en} }]. */
  function erreursServeur(erreurs) {
    racine.querySelectorAll('[data-err-serveur]').forEach(x => x.remove());
    let premier = null;
    for (const e of erreurs) { montrer(e.champ, lib(e.message)); premier = premier || champs.get(e.champ)?.input; }
    /* erreur sur une liste entière ou un élément (pas un champ) : message juste avant la liste la plus proche */
    const restes = erreurs.filter(e => !champs.has(e.champ));
    for (const e of restes) {
      let c = String(e.champ || ''), boite = null;
      while (c && !(boite = racine.querySelector(`[data-liste="${CSS.escape(c)}"]`))) c = c.replace(/(\[\d+\]|\.[^.[\]]+)$/, '') === c ? '' : c.replace(/(\[\d+\]|\.[^.[\]]+)$/, '');
      const msg = el('p', { class: 'mka-err', role: 'alert', 'data-err-serveur': true, texte: lib(e.message) });
      if (boite) boite.before(msg); else racine.prepend(msg);
      premier = premier || boite?.querySelector('input, textarea, select, button') || null;
    }
    ouvrir(premier);
    return restes;
  }

  if (liens.length) racine.append(el('datalist', { id: 'mka-liens' }, ...liens.map(l => el('option', { value: l.chemin, label: l.titre || '' }))));
  return { element: racine, valeurs, verifier, erreursServeur, ouvrir };
}
