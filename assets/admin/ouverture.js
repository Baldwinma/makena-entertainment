// Ouvertures et fermetures de l'Admin : ce qui s'ouvre arrive, ce qui se ferme repart par où il est venu.
// Le mouvement est dans admin.css (classe mka-sort). Mouvement réduit : tout est posé d'un coup.
const DOUX = 'cubic-bezier(.2,.8,.2,1)', PART = 'cubic-bezier(.4,0,.9,.5)', ATTENTE_MS = 420;
const immobile = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sorties = new WeakMap(); // nœud -> annule sa sortie en cours

/** Rejoue la sortie de `noeud`, puis `fin()` : une seule fois, même si l'animation ne se termine jamais. */
export function partir(noeud, fin) {
  if (immobile()) return fin();
  if (sorties.has(noeud)) return;
  const nettoyer = () => { clearTimeout(minuterie); noeud.removeEventListener('animationend', finie); noeud.classList.remove('mka-sort'); sorties.delete(noeud); };
  const conclure = () => { nettoyer(); fin(); }, finie = e => { if (e.target === noeud && !e.pseudoElement) conclure(); };
  const minuterie = setTimeout(conclure, ATTENTE_MS);
  noeud.addEventListener('animationend', finie);
  sorties.set(noeud, nettoyer);
  noeud.classList.add('mka-sort');
}
/** Le nœud est rouvert avant d'avoir fini de partir : il reste. */
export const rester = noeud => sorties.get(noeud)?.();

/* data-occupe : un envoi est en cours, le dialogue attend sa fin */
/** Ferme un dialogue en le faisant repartir ; son évènement « close » arrive à la fin. */
export function fermerDoux(d) { if (d?.open && !d.dataset.occupe) partir(d, () => d.close()); }
/** Dialogue qui se ferme en douceur : voile touché et touche Échap. */
export function sortieDouce(d) {
  let dedans = false; /* texte sélectionné jusque dehors : l'appui a commencé dans la fenêtre, elle reste */
  d.addEventListener('pointerdown', e => { dedans = e.target !== d; });
  d.addEventListener('click', e => { if (e.target === d && !dedans) fermerDoux(d); });
  d.addEventListener('cancel', e => { if (e.target === d && (d.dataset.occupe || !immobile())) { e.preventDefault(); fermerDoux(d); } });
  return d;
}

/**
 * Bulle ou panneau sans voile : toucher le vide à côté de `noeud` appelle `fermer()`. Rend la fonction qui arrête l'écoute.
 * L'appui doit commencer dehors, après l'ouverture : ni le clic qui ouvre, ni un texte sélectionné jusque dehors ne ferment.
 * `sauf` : bouton qui ouvre et ferme lui-même.
 */
export function auVide(noeud, fermer, sauf = null) {
  let dehors = false;
  const appui = e => { if (!noeud.isConnected) return arreter(); dehors = !noeud.contains(e.target) && !sauf?.contains(e.target) && !e.target.closest?.('#mka-connexion'); };
  const clic = () => { if (dehors) { dehors = false; fermer(); } };
  const arreter = () => { document.removeEventListener('pointerdown', appui, true); document.removeEventListener('click', clic); };
  document.addEventListener('pointerdown', appui, true); document.addEventListener('click', clic);
  return arreter;
}

const poses = new WeakSet(); // nœuds dont le premier état est posé
/** Montre ou cache `noeud` en hauteur : ce qui est dessous descend ou remonte avec lui. Le premier appel pose l'état de départ, sans mouvement. */
export function montrer(noeud, oui) {
  if (!poses.has(noeud)) { poses.add(noeud); noeud.hidden = !oui; return; }
  const vers = noeud.adVers ?? !noeud.hidden;
  if (vers === !!oui) return;
  const depart = noeud.hidden ? 0 : noeud.offsetHeight;
  noeud.adAnim?.cancel();
  if (immobile() || !noeud.animate || !noeud.isConnected) { noeud.hidden = !oui; return; }
  noeud.hidden = false; noeud.adVers = !!oui;
  const plein = noeud.offsetHeight;
  noeud.style.overflow = 'hidden';
  const a = noeud.adAnim = noeud.animate([{ height: depart + 'px', opacity: oui ? 0 : 1 }, { height: (oui ? plein : 0) + 'px', opacity: oui ? 1 : 0 }], { duration: oui ? 280 : 200, easing: oui ? DOUX : PART });
  const ranger = () => { if (noeud.adAnim !== a) return; noeud.style.overflow = ''; noeud.adAnim = null; noeud.adVers = undefined; }; /* une plus récente a pris la suite */
  a.onfinish = () => { ranger(); noeud.hidden = !oui; };
  a.oncancel = ranger;
}

/** Tous les <details> de l'Admin : la hauteur s'anime dans les deux sens. Natif si un écran gère déjà le clic. */
export function animerVolets(doc = document) {
  const encours = new WeakMap();
  doc.addEventListener('click', e => {
    const titre = e.target.closest?.('summary'), volet = titre?.parentElement;
    if (e.defaultPrevented || volet?.tagName !== 'DETAILS' || immobile() || !volet.animate) return;
    const commande = e.target.closest('a,button,input,select,textarea,label');
    if (commande && titre.contains(commande)) return; /* un bouton posé dans le titre garde son rôle */
    e.preventDefault();
    const avant = encours.get(volet), ouvrir = avant ? !avant.ouvre : !volet.open, de = volet.offsetHeight;
    avant?.cancel();
    volet.open = true;
    const plein = volet.offsetHeight, cs = getComputedStyle(volet), px = k => parseFloat(cs[k]) || 0;
    const plie = titre.offsetHeight + px('paddingTop') + px('paddingBottom') + px('borderTopWidth') + px('borderBottomWidth');
    volet.style.overflow = 'hidden';
    const a = volet.animate([{ height: de + 'px' }, { height: (ouvrir ? plein : plie) + 'px' }], { duration: Math.min(420, 200 + Math.abs(plein - plie) * .3), easing: DOUX });
    a.ouvre = ouvrir; encours.set(volet, a);
    const ranger = () => { if (encours.get(volet) !== a) return; encours.delete(volet); volet.style.overflow = ''; };
    a.onfinish = () => { ranger(); if (!ouvrir) volet.open = false; };
    a.oncancel = ranger;
  });
}
