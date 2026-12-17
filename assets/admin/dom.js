// Petits outils DOM partagés par les écrans de l'admin : création d'élément sans innerHTML (tout texte est du texte).
export function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texte') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x != null && x !== false) e.append(x);
  return e;
}

/** Remplace les enfants de `parent` en ignorant null/false (replaceChildren écrirait « null »). */
export function remplir(parent, ...enfants) { parent.replaceChildren(...enfants.flat().filter(x => x != null && x !== false)); return parent; }

/** Montant en centimes → « $1,234.50 ». */
export const dollars = c => '$' + (Number(c || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Cellule CSV sûre : guillemets doublés, et une apostrophe devant = + - @ pour qu'un tableur ne lance pas de formule. */
export const celluleCsv = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };

/** Télécharge des lignes en CSV. */
export function telechargerCsv(nom, lignes) {
  const url = URL.createObjectURL(new Blob([lignes.map(l => l.map(celluleCsv).join(',')).join('\n')], { type: 'text/csv' }));
  const a = el('a', { href: url, download: nom });
  document.body.append(a);
  a.click();
  a.replaceWith();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Tableau dans un cadre L1 : en-têtes + lignes (tableaux de cellules : texte ou élément). */
export function tableau(entetes, lignes, { vide = '—', attrs = {} } = {}) {
  const corps = lignes.length
    ? lignes.map(l => el('tr', {}, ...l.map(c => el('td', {}, c instanceof Node ? c : String(c ?? '—')))))
    : [el('tr', {}, el('td', { class: 'ad-vide', colspan: entetes.length, texte: vide }))];
  return el('div', { class: 'ad-cadre', ...attrs }, el('table', { class: 'ad-table ad-table--donnees' },
    el('thead', {}, el('tr', {}, ...entetes.map(h => el('th', { scope: 'col', texte: h })))),
    el('tbody', {}, ...corps)));
}

/** Fenêtre ouverte (images, création, aperçu) : la page derrière ne défile plus et sort du parcours au clavier. */
export function bloquerFond(oui) {
  document.body.classList.toggle('ad-bloque', oui);
  for (const s of ['.ad-saut', '.ad-tete', '#ad-main']) { const x = document.querySelector(s); if (x) x.inert = oui; }
}

/* Squelette de chargement : blocs gris à la forme du contenu attendu (liste, tuiles + liste, grille d'images).
   Lu comme « Chargement… » par les lecteurs d'écran ; pulsation seulement si le mouvement est permis. */
export function squelette(libelle, forme = 'liste') {
  const b = c => el('span', { class: 'ad-sq-b ' + c });
  const lignes = n => Array.from({ length: n }, () => el('div', { class: 'ad-sq-l' }, b('ad-sq-a'), el('span', { class: 'ad-sq-x' }, b('ad-sq-t'), b('ad-sq-s')), b('ad-sq-v')));
  const corps = forme === 'grille' ? [el('div', { class: 'ad-sq-g' }, ...Array.from({ length: 9 }, () => b('ad-sq-c')))]
    : forme === 'tuiles' ? [el('div', { class: 'ad-sq-k' }, ...Array.from({ length: 4 }, () => b('ad-sq-tu'))), ...lignes(4)]
    : forme === 'court' ? lignes(2) : lignes(5);
  return el('div', { class: 'ad-sq', role: 'status', 'aria-busy': 'true', 'aria-label': libelle }, ...corps);
}
