// Écran « Pages » (maquette 8) : arbre à gauche, fiche de la page choisie au centre (sections de la page, chaque
// ligne ouvre l'éditeur sur son bloc), aperçu téléphone à droite. Moins de 1200 px : aperçu sur bouton ;
// moins de 900 px : l'arbre, puis la fiche à sa place avec un retour.
import { t, etendre, langue } from './i18n.js';
import { el, remplir } from './dom.js';
import { creerFormulaire } from './formulaire.js';

etendre({
  pg_sections: ['Sections de la page', 'Page sections'],
  pg_modifier: ['Modifier', 'Edit'],
  pg_modifier_aria: ['Modifier la section {x}', 'Edit the {x} section'],
  pg_editeur: ["Ouvrir l'éditeur", 'Open the editor'],
  pg_voir: ['Voir en ligne', 'View live'],
  pg_retour: ['Toutes les pages', 'All pages'],
  pg_tel: ['Aperçu téléphone', 'Phone preview'],
  pg_tel_masquer: ["Masquer l'aperçu", 'Hide the preview'],
  pg_tel_titre: ['Aperçu de {x} sur téléphone', 'Phone preview of {x}'],
  pg_tel_rien: ["Cette page n'a pas d'adresse : pas d'aperçu.", 'This page has no address: no preview.'],
  pg_tel_err: ['Aperçu indisponible pour le moment.', 'Preview unavailable for now.'],
  pg_err: ['Impossible de charger cette page.', 'Could not load this page.'],
  pg_reessayer: ['Réessayer', 'Try again'],
});

const LARGEUR_TEL = 390;
const LARGE = '(min-width: 900px)';
const dateLongue = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(langue === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const statutDe = p => (p.statut === 'archive' ? 'archive' : p.statut === 'brouillon' ? 'brouillon' : 'publie');

/** Titres des sections telles que l'éditeur les découpe (même formulaire, jamais affiché). */
export function sectionsDe(schema, contenu) {
  const f = creerFormulaire(schema, contenu, { decouper: true });
  return [...f.element.querySelectorAll(':scope > .ad-section')]
    .map(s => s.querySelector(':scope > h2, :scope > fieldset > legend')?.textContent || '');
}

/** Téléphone : la page rendue (brouillon compris) à 390 px, réduite pour tenir dans le cadre. */
function telephone(jeton) {
  const ecran = el('div', { class: 'ad-pg-tel-ecran' });
  const cadre = el('div', { class: 'ad-pg-tel-cadre' }, ecran);
  let numero = 0;
  const ajuster = () => {
    const f = ecran.querySelector('iframe');
    if (!f) return;
    const k = Math.min(1, (ecran.clientWidth || LARGEUR_TEL) / LARGEUR_TEL);
    f.style.width = LARGEUR_TEL + 'px';
    f.style.height = Math.round((ecran.clientHeight || 640) / k) + 'px';
    f.style.transform = `scale(${k})`;
  };
  new ResizeObserver(ajuster).observe(ecran);
  async function montrer(page) {
    const n = ++numero;
    if (!page.chemin || page.id === 'commun') { remplir(ecran, el('p', { class: 'ad-pg-tel-msg', texte: t('pg_tel_rien') })); return; }
    const f = el('iframe', { title: t('pg_tel_titre', { x: page.titre }), sandbox: 'allow-scripts', tabindex: '-1' });
    remplir(ecran, f);
    ajuster();
    try {
      const r = await fetch(page.chemin + '?apercu=1', { headers: { Authorization: `Bearer ${jeton()}` } });
      if (!r.ok) throw new Error(String(r.status));
      const html = await r.text();
      if (n === numero) f.srcdoc = html;
    } catch { if (n === numero) remplir(ecran, el('p', { class: 'ad-pg-tel-msg', texte: t('pg_tel_err') })); }
  }
  return { element: cadre, montrer };
}

/**
 * pages : liste de admin-site ; arbre({ courante, surChoisir }) construit l'arbre ;
 * api(query) lit une page ; jeton() pour l'aperçu ; etat : { choisie } gardé entre deux visites.
 */
export function ecranPages({ pages, arbre, api, jeton, etat }) {
  const large = matchMedia(LARGE).matches;
  const parId = new Map(pages.map(p => [p.id, p]));
  if (!parId.has(etat.choisie)) etat.choisie = null;
  const premiere = etat.choisie || (large ? (parId.has('accueil') ? 'accueil' : pages[0]?.id) : null);

  const tel = telephone(jeton);
  const colTel = el('aside', { class: 'ad-pg-tel', 'data-pg-tel': true, 'aria-label': t('pg_tel') }, tel.element);
  const fiche = el('section', { class: 'ad-pg-fiche', 'data-pg-fiche': '', 'aria-live': 'polite' });
  const racine = el('div', { class: 'ad-pg', 'data-vue': 'arbre', 'data-tel': 'non' });
  let numero = 0;

  const retour = el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--discret ad-pg-retour', 'data-pg-retour': true, onclick: () => {
    racine.dataset.vue = 'arbre';
    racine.querySelector('[data-ad-ligne] a[aria-current="page"]')?.focus();
  } }, '‹ ' + t('pg_retour'));
  const btTel = el('button', { type: 'button', class: 'ad-bt ad-pg-btel', 'data-pg-tel-bouton': true, 'aria-pressed': 'false', 'aria-controls': 'ad-pg-tel', onclick: () => {
    const oui = racine.dataset.tel !== 'oui';
    racine.dataset.tel = oui ? 'oui' : 'non';
    btTel.setAttribute('aria-pressed', String(oui));
    btTel.textContent = t(oui ? 'pg_tel_masquer' : 'pg_tel');
    if (oui) colTel.scrollIntoView?.({ block: 'nearest' });
  } }, t('pg_tel'));
  colTel.id = 'ad-pg-tel';

  async function choisir(id, { vue = true } = {}) {
    const page = parId.get(id);
    if (!page) return;
    etat.choisie = id;
    if (vue) racine.dataset.vue = 'fiche';
    const n = ++numero;
    fiche.dataset.pgFiche = id;
    const s = statutDe(page);
    const tete = [
      el('h2', { class: 'ad-pg-titre', texte: page.titre }),
      page.chemin ? el('p', { class: 'ad-mono ad-pg-chemin', texte: page.chemin }) : null,
      el('p', { class: 'ad-meta-ligne ad-pg-meta' },
        el('span', { class: 'ad-statut ad-statut--' + s, texte: t(s) }),
        page.brouillon && s !== 'brouillon' ? el('span', { class: 'ad-statut ad-statut--brouillon', texte: t('modifs_attente') }) : null,
        el('span', { class: 'ad-meta', texte: [page.date ? dateLongue(page.date) : null, t('modeles.' + page.modele)].filter(Boolean).join(' · ') })),
    ];
    const actions = el('div', { class: 'ad-pg-actions' },
      el('a', { class: 'ad-bt ad-bt--principal', href: '#/page/' + encodeURIComponent(id), 'data-pg-editer': true, texte: t('pg_editeur') }),
      page.chemin && s === 'publie' && id !== 'commun'
        ? el('a', { class: 'ad-bt', href: page.chemin, target: '_blank', rel: 'noopener', 'data-pg-voir': true }, t('pg_voir'), el('span', { 'aria-hidden': 'true', texte: ' ↗' }))
        : null,
      btTel);
    remplir(fiche, retour, ...tete, el('p', { class: 'ad-sous', texte: t('chargement') }), actions);
    tel.montrer(page);
    let titres;
    try {
      const d = await api('?action=page&id=' + encodeURIComponent(id));
      titres = sectionsDe(d.schema, d.contenu);
    } catch {
      if (n !== numero) return;
      remplir(fiche, retour, ...tete, el('p', { class: 'ad-err', role: 'alert' }, t('pg_err') + ' ',
        el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('pg_reessayer'), onclick: () => choisir(id) })), actions);
      return;
    }
    if (n !== numero) return;
    const liste = el('ol', { class: 'ad-pg-secs', role: 'list' }, ...titres.map((x, i) => el('li', {},
      el('a', { class: 'ad-pg-sec', href: `#/page/${encodeURIComponent(id)}/${i + 1}`, 'data-pg-section': String(i + 1), 'aria-label': t('pg_modifier_aria', { x }) },
        el('span', { class: 'ad-pg-sec-t', texte: x }), el('span', { class: 'ad-pg-sec-m', 'aria-hidden': 'true', texte: t('pg_modifier') })))));
    remplir(fiche, retour, ...tete, el('h3', { class: 'ad-pg-secs-t', texte: t('pg_sections') }), liste, actions);
  }

  const colArbre = el('div', { class: 'ad-pg-arbre' }, arbre({ courante: premiere, surChoisir: id => choisir(id) }));
  remplir(racine, colArbre, fiche, colTel);
  if (premiere) choisir(premiere, { vue: false });
  return racine;
}
