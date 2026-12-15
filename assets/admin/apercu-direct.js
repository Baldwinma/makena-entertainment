// Panneau « En direct » de l'éditeur : la page est rendue par le serveur avec la saisie en cours
// (POST <chemin>?apercu=1, rien n'est enregistré) et redessinée peu après chaque modification.
// Grand écran : colonne à droite du formulaire ; mobile : plein écran, fermé par « Fermer » ou Échap.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';

etendre({
  di_bouton: ['En direct', 'Live view'],
  di_titre: ['Aperçu en direct', 'Live preview'],
  di_aide: ['Ce que vous tapez, sans rien enregistrer.', 'What you type, nothing saved.'],
  di_maj: ['Mise à jour…', 'Updating…'],
  di_ok: ['À jour', 'Up to date'],
  di_fermer: ['Fermer', 'Close'],
  di_format: ['Format de l’aperçu', 'Preview format'],
  di_err: ['Aperçu indisponible. Réessai à la prochaine modification.', 'Preview unavailable. Retrying on the next change.'],
});

const CLE = 'mk-direct';
const ATTENTE_MS = 700;
const LARGEUR = { mobile: 390, ordinateur: 1280 };
const DEFILE = '/assets/admin/apercu-defile.js';

/** chemin : adresse publique de la page ; valeurs() : contenu en cours ; jeton() : session ; refus() : session expirée. */
export function apercuDirect({ chemin, valeurs, jeton, refus = () => {} }) {
  let taille = 'mobile', ouvert = false, minuterie = null, numero = 0, defile = 0;
  try { const m = JSON.parse(localStorage.getItem(CLE) || '{}'); if (m.taille in LARGEUR) taille = m.taille; ouvert = !!m.ouvert; } catch { /* préférence illisible */ }
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify({ ouvert, taille })); } catch { /* rien */ } };

  const cadre = el('iframe', { class: 'ad-direct-cadre', title: t('di_titre'), sandbox: 'allow-scripts' });
  const scene = el('div', { class: 'ad-direct-scene' }); /* l'iframe n'existe que panneau ouvert */
  const etat = el('span', { class: 'ad-meta ad-direct-etat', role: 'status' });
  const choix = l => el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-direct-taille': l, 'aria-pressed': String(l === taille), texte: t(l), onclick: () => {
    taille = l; garder(); poserTaille();
    panneau.querySelectorAll('[data-direct-taille]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.directTaille === l)));
  } });
  const panneau = el('aside', { class: 'ad-direct', 'data-ad-direct': true, hidden: true, 'aria-labelledby': 'ad-direct-t' },
    el('div', { class: 'ad-direct-tete' },
      el('div', { class: 'ad-direct-nom' }, el('h2', { id: 'ad-direct-t', texte: t('di_titre') }), etat),
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-direct-fermer': true, texte: t('di_fermer'), onclick: () => basculer(false) })),
    el('div', { class: 'ad-direct-outils' },
      el('div', { class: 'ad-direct-taille', role: 'group', 'aria-label': t('di_format') }, choix('mobile'), choix('ordinateur')),
      el('p', { class: 'ad-aide ad-direct-aide', texte: t('di_aide') })),
    scene);
  const bouton = el('button', { type: 'button', class: 'ad-bt', 'data-ad-action': 'direct', 'aria-pressed': 'false', 'aria-controls': 'ad-direct', texte: t('di_bouton'), onclick: () => basculer(!ouvert) });
  panneau.id = 'ad-direct';

  /* la page garde sa largeur réelle (mobile 390 px, ordinateur 1280 px), réduite pour tenir dans le panneau */
  function poserTaille() {
    const l = LARGEUR[taille];
    const dispo = scene.clientWidth || l;
    const k = Math.min(1, dispo / l);
    cadre.style.width = l + 'px';
    cadre.style.height = Math.round((scene.clientHeight || 600) / k) + 'px';
    cadre.style.transform = `scale(${k})`;
  }
  const surTaille = new ResizeObserver(() => { if (ouvert) poserTaille(); });
  surTaille.observe(scene);

  /* position de lecture gardée d'un rendu à l'autre (le script injecté la renvoie) */
  const surMessage = e => { if (!panneau.isConnected) return detruire(); if (e.source === cadre.contentWindow && typeof e.data?.mkDefile === 'number') defile = e.data.mkDefile; };
  window.addEventListener('message', surMessage);

  async function rendre() {
    const n = ++numero;
    etat.textContent = t('di_maj');
    let html;
    try {
      const r = await fetch(chemin + '?apercu=1', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${jeton()}` }, body: JSON.stringify({ contenu: valeurs() }) });
      if (r.status === 401) { refus(); return; }
      if (!r.ok) throw new Error(String(r.status));
      html = await r.text();
    } catch { if (n === numero) etat.textContent = t('di_err'); return; }
    if (n !== numero || !ouvert) return; /* une saisie plus récente est déjà partie */
    const outil = `<meta name="mk-defile" content="${Math.max(0, Math.round(defile))}"><script src="${DEFILE}" defer></script>`;
    cadre.srcdoc = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, outil + '</head>') : outil + html;
    etat.textContent = t('di_ok');
  }

  function basculer(oui) {
    ouvert = oui; garder();
    panneau.hidden = !oui;
    bouton.setAttribute('aria-pressed', String(oui));
    if (oui) { scene.append(cadre); poserTaille(); rendre(); panneau.querySelector('[data-direct-fermer]').focus({ preventScroll: true }); }
    else { clearTimeout(minuterie); numero++; cadre.removeAttribute('srcdoc'); cadre.remove(); bouton.focus({ preventScroll: true }); }
  }
  const echap = e => { if (!panneau.isConnected) return detruire(); if (e.key === 'Escape' && ouvert && !document.querySelector('#ad-apercu:not([hidden]), dialog[open]')) basculer(false); };
  document.addEventListener('keydown', echap);

  function detruire() { clearTimeout(minuterie); surTaille.disconnect(); window.removeEventListener('message', surMessage); document.removeEventListener('keydown', echap); }
  return {
    panneau, bouton, detruire,
    /** à appeler à chaque modification du formulaire */
    maj() { if (!ouvert) return; clearTimeout(minuterie); minuterie = setTimeout(rendre, ATTENTE_MS); },
    /** rouvre le panneau si l'utilisateur l'avait laissé ouvert */
    demarrer() { if (ouvert) basculer(true); },
  };
}
