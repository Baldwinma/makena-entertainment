// Réglages › Textes : une vraie page du site à côté des champs. On touche un mot dans la page, son champ s'ouvre ;
// ce qu'on tape se voit tout de suite, sans rien enregistrer (POST <page>?apercu=1 { textes }).
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { feuille } from './mouvement.js';
import { apercuDirect } from './apercu-direct.js';
import { allerAuTexte, champsTouches, montrerChamp, texteAttendu, trouverAilleurs } from './toucher.js';

etendre({
  ra_page: ['Page montrée', 'Page shown'],
  ra_cherche: ['Recherche de ce texte', 'Looking for this text'], ra_rien: ['Ce texte n’est ni ici, ni dans le contenu de la page.', 'This text is neither here nor in the page content.'],
  ra_vient: ['Ce texte est dans la page « {n} ».', 'This text is in the page “{n}”.'], ra_ouvrir: ['Ouvrir ce texte', 'Open this text'],
});
const CLE = 'mk-textes-page';

/** form() : formulaire des textes ; textes() : valeurs en cours ; surTrouves(champs) : ne laisser voir que ces champs. */
export async function apercuTextes(R, { form, textes, surTrouves }) {
  const { api, jeton, refus } = R.ctx;
  const [d] = await Promise.all([api('?action=liste'), feuille('pages')]);
  const pages = d.pages.filter(p => p.chemin && p.statut === 'publie').sort((a, b) => a.chemin.length - b.chemin.length || a.chemin.localeCompare(b.chemin));
  if (!pages.length) return null;
  let retenue = null;
  try { retenue = localStorage.getItem(CLE); } catch { /* stockage bloqué */ }
  const attendu = texteAttendu();
  if (attendu?.page) retenue = attendu.page;
  let chemin = pages.some(p => p.chemin === retenue) ? retenue : pages[0].chemin;

  /* le texte vient d'une page : on y va, son champ s'ouvre ; s'il reste des changements à enregistrer, on demande d'abord */
  async function ailleurs(x) {
    R.annoncer(t('ra_cherche'));
    const id = pages.find(p => p.chemin === chemin).id, p = await trouverAilleurs({ api, pages: d.pages, id, touche: x });
    if (!form().isConnected) return; /* on a changé d'écran entre-temps */
    if (!p) return R.annoncer(t('ra_rien'));
    const aller = () => allerAuTexte('#/page/' + encodeURIComponent(p.id), x);
    if (R.magasin.sales().length) R.annoncer(t('ra_vient', { n: p.titre || p.id }), { action: { texte: t('ra_ouvrir'), faire: aller } }); else aller();
  }

  function toucher(x) {
    /* champ vide : le visiteur voit le texte d'origine, écrit en gris dans le champ */
    const champs = [...form().querySelectorAll('.mka-champ [data-chemin]')].map(input => ({ input, valeur: input.value || input.placeholder }));
    const l = champsTouches(champs, { textes: x.textes });
    if (!l.length) return ailleurs(x);
    R.annoncer('');
    surTrouves(l.map(c => c.input));
    l[0].input.focus({ preventScroll: true }); montrerChamp(l[0].input);
  }
  const direct = apercuDirect({ chemin: () => chemin, corps: () => ({ textes: textes() }), jeton, refus, surTouche: toucher });
  const choix = el('select', { id: 'rg-page', 'data-rg-page': true, onchange: () => { chemin = choix.value; try { localStorage.setItem(CLE, chemin); } catch { /* rien */ } direct.changer(); } }, ...pages.map(p => el('option', { value: p.chemin, texte: p.titre })));
  choix.value = chemin;
  return { direct, reprendre: () => { if (attendu) toucher(attendu.touche); }, choix: el('div', { class: 'mka-champ rg-page' }, el('label', { for: 'rg-page', texte: t('ra_page') }), choix) };
}
