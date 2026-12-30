// Aperçu en direct de l'éditeur : la vraie page, rendue par le serveur avec la saisie en cours (POST <chemin>?apercu=1,
// rien n'est enregistré) et redessinée peu après chaque modification. La zone modifiée y est entourée.
// Posé dans l'éditeur (à droite, ou au-dessus des champs au téléphone) ; s'agrandit en plein écran ; peut se masquer.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { rond, immobile, DOUX, picto } from './pages-pieces.js';

etendre({
  di_titre: ['Aperçu en direct', 'Live preview'], di_maj: ['Mise à jour…', 'Updating…'], di_ok: ['À jour', 'Up to date'], di_fermer: ['Fermer', 'Close'],
  di_format: ['Format de l’aperçu', 'Preview format'], di_agrandir: ['Agrandir l’aperçu', 'Enlarge the preview'], di_masquer: ['Masquer l’aperçu', 'Hide the preview'], di_montrer: ['Montrer l’aperçu', 'Show the preview'],
  di_toucher: ['Touchez un texte ou une photo : son champ s’ouvre.', 'Tap a text or a photo: its field opens.'],
  di_err: ['Aperçu indisponible. Nouvel essai à la prochaine modification.', 'Preview unavailable. It will try again on your next change.'],
});

const CLE = 'mk-direct';
const ATTENTE_MS = 700;
const LARGEUR = { mobile: 390, ordinateur: 1280 };
const DEFILE = '/assets/admin/apercu-defile.js';

/** chemin() : adresse de la page ; corps() : ce qui est rendu (contenu, ou textes, en cours) ; surTouche({ textes, images }) : élément touché ; jeton() : session ; refus() : session expirée ; surRendu(html) : page rendue. */
export function apercuDirect({ chemin, corps, jeton, surTouche = null, refus = () => {}, surRendu = () => {} }) {
  let taille = 'mobile', ouvert = true, grand = false, minuterie = null, numero = 0, defile = 0, cible = () => [];
  try { const m = JSON.parse(localStorage.getItem(CLE) || '{}'); if (m.taille in LARGEUR) taille = m.taille; ouvert = m.masque !== true; } catch { /* préférence illisible */ }
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify({ masque: !ouvert, taille })); } catch { /* rien */ } };

  const cadre = el('iframe', { title: t('di_titre'), sandbox: 'allow-scripts' });
  const scene = el('div', { class: 'pe-direct-s' }, cadre);
  const etat = el('span', { class: 'vz-s', role: 'status', 'data-direct-etat': true });
  const choix = l => el('button', { type: 'button', 'data-direct-taille': l, 'aria-pressed': String(l === taille), texte: t(l), onclick: () => {
    taille = l; garder(); poserTaille(true);
    panneau.querySelectorAll('[data-direct-taille]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.directTaille === l)));
  } });
  const fermer = el('button', { type: 'button', class: 'vz-bt', 'data-direct-fermer': true, texte: t('di_fermer'), onclick: () => agrandir(false) });
  const btGrand = rond('agrandir', t('di_agrandir'), { 'data-direct-agrandir': true, onclick: () => agrandir(true) });
  const btMasquer = rond('fermer', t('di_masquer'), { 'data-direct-masquer': true, onclick: () => basculer(false) });
  const btMontrer = el('button', { type: 'button', class: 'pe-direct-m', 'data-ad-action': 'direct', onclick: () => basculer(true) }, picto('oeil'), t('di_montrer'));
  const panneau = el('aside', { class: 'pe-direct', id: 'mka-direct', 'data-ad-direct': 'pose', 'aria-label': t('di_titre') },
    el('div', { class: 'pe-direct-t' }, el('div', { class: 'pe-direct-n' }, el('h2', { texte: t('di_titre') }), etat), el('div', { class: 'pe-direct-f', role: 'group', 'aria-label': t('di_format') }, choix('mobile'), choix('ordinateur')), fermer),
    scene, el('div', { class: 'pe-direct-b' }, btGrand, btMasquer), surTouche ? el('p', { class: 'pe-direct-a vz-s', 'data-direct-toucher': true, texte: t('di_toucher') }) : null, btMontrer);

  panneau.addEventListener('click', e => { if (grand && e.target === panneau) agrandir(false); }); /* le vide autour du téléphone */

  /* la page garde sa largeur réelle (téléphone 390 px, ordinateur 1280 px), réduite pour tenir dans le cadre */
  function poserTaille() {
    const l = LARGEUR[grand ? taille : 'mobile'], k = Math.min(1, (scene.clientWidth || l) / l);
    scene.classList.toggle('pe-direct-s--tel', grand && taille === 'mobile');
    cadre.style.width = l + 'px'; cadre.style.height = Math.round((scene.clientHeight || 600) / k) + 'px'; cadre.style.transform = `scale(${k})`;
  }
  const surTaille = new ResizeObserver(poserTaille); surTaille.observe(scene);

  /* position de lecture gardée d'un rendu à l'autre, zone modifiée entourée (script injecté dans la page) */
  const viserLa = bouger => cadre.contentWindow?.postMessage({ mkViser: cible(), mkBouger: bouger }, '*');
  const surMessage = e => {
    if (!panneau.isConnected) return detruire();
    if (e.source !== cadre.contentWindow) return;
    if (typeof e.data?.mkDefile === 'number') defile = e.data.mkDefile;
    if (e.data?.mkPret) viserLa(!defile);
    const x = e.data?.mkTouche;
    if (x && surTouche) { const liste = l => (Array.isArray(l) ? l : []).slice(0, 12).map(String); agrandir(false); surTouche({ textes: liste(x.textes), images: liste(x.images), photo: x.photo === true }); }
  };
  window.addEventListener('message', surMessage);

  async function rendre() {
    const n = ++numero;
    etat.textContent = t('di_maj'); panneau.classList.add('pe-direct--maj');
    let html;
    try {
      const r = await fetch(chemin() + '?apercu=1', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${jeton()}` }, body: JSON.stringify(corps()) });
      if (r.status === 401) { refus(); throw new Error('401'); } /* session vérifiée par refus() ; l'aperçu dit qu'il n'est pas à jour */
      if (!r.ok) throw new Error(String(r.status));
      html = await r.text();
    } catch { if (n === numero) { etat.textContent = t('di_err'); panneau.classList.remove('pe-direct--maj'); if (!cadre.srcdoc) scene.dataset.vide = t('di_err'); } return; }
    if (n !== numero || !ouvert) return; /* une saisie plus récente est déjà partie */
    delete scene.dataset.vide;
    const outil = `<meta name="mk-defile" content="${Math.max(0, Math.round(defile))}"><script src="${DEFILE}" defer></script>`;
    cadre.srcdoc = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, outil + '</head>') : outil + html;
    etat.textContent = t('di_ok'); panneau.classList.remove('pe-direct--maj');
    surRendu(html);
  }

  const dire = () => { panneau.dataset.adDirect = grand ? 'grand' : ouvert ? 'pose' : 'masque'; };
  function basculer(oui) {
    ouvert = oui; garder(); dire();
    if (oui) { poserTaille(); rendre(); btMasquer.focus({ preventScroll: true }); } else { clearTimeout(minuterie); numero++; cadre.removeAttribute('srcdoc'); btMontrer.focus({ preventScroll: true }); }
  }
  /* plein écran : tout le reste sort du parcours au clavier */
  let endormis = [];
  function agrandir(oui) {
    if (grand === oui) return;
    grand = oui; dire();
    document.body.classList.toggle('vz-fige', oui);
    for (const x of endormis) x.inert = false;
    endormis = [];
    if (oui) for (let x = panneau; x !== document.body && x.parentElement; x = x.parentElement) for (const f of x.parentElement.children) if (f !== x && !f.inert && !f.matches('script,[data-ad-etat]')) { f.inert = true; endormis.push(f); }
    for (const [k, v] of [['role', 'dialog'], ['aria-modal', 'true']]) if (oui) panneau.setAttribute(k, v); else panneau.removeAttribute(k);
    poserTaille();
    if (!immobile()) panneau.animate([{ opacity: .4, transform: oui ? 'scale(.94)' : 'scale(1.03)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: DOUX });
    (oui ? fermer : btGrand).focus({ preventScroll: true });
  }
  const echap = e => { if (!panneau.isConnected) return detruire(); if (e.key === 'Escape' && grand && !document.querySelector('dialog[open]')) agrandir(false); };
  document.addEventListener('keydown', echap);

  function detruire() { if (grand) { document.body.classList.remove('vz-fige'); for (const x of endormis) x.inert = false; } clearTimeout(minuterie); surTaille.disconnect(); window.removeEventListener('message', surMessage); document.removeEventListener('keydown', echap); }
  dire();
  return {
    panneau, detruire, agrandir,
    /** À appeler à chaque modification du formulaire. */
    maj() { if (!ouvert) return; clearTimeout(minuterie); minuterie = setTimeout(rendre, ATTENTE_MS); },
    /** Autre page : rendue tout de suite, depuis le haut. */
    changer() { clearTimeout(minuterie); defile = 0; if (ouvert) rendre(); },
    /** Textes et adresses de la zone modifiée, du plus précis au plus large : la page défile jusqu'à elle. */
    /* textes : fonction, relue à chaque rendu (la saisie a pu changer) */
    viser(textes, bouger = true) { cible = textes; if (ouvert) viserLa(bouger); },
    demarrer() { if (ouvert) { poserTaille(); rendre(); } },
  };
}
