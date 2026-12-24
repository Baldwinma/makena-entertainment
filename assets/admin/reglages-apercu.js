// Réglages › Textes : une vraie page du site à côté des champs. On touche un mot dans la page, son champ s'ouvre ;
// ce qu'on tape se voit tout de suite, sans rien enregistrer (POST <page>?apercu=1 { textes }).
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { feuille } from './mouvement.js';
import { apercuDirect } from './apercu-direct.js';
import { champsTouches, montrerChamp } from './toucher.js';

etendre({
  ra_page: ['Page montrée', 'Page shown'],
  ra_rien: ['Ce texte ne se change pas ici : il vient du contenu de la page. Ouvrez-la dans Pages.', 'This text can’t be changed here: it comes from the page content. Open it in Pages.'],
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
  let chemin = pages.some(p => p.chemin === retenue) ? retenue : pages[0].chemin;

  function toucher(x) {
    /* champ vide : le visiteur voit le texte d'origine, écrit en gris dans le champ */
    const champs = [...form().querySelectorAll('.mka-champ [data-chemin]')].map(input => ({ input, valeur: input.value || input.placeholder }));
    const l = champsTouches(champs, { textes: x.textes });
    if (!l.length) return R.annoncer(t('ra_rien'));
    R.annoncer('');
    surTrouves(l.map(c => c.input));
    l[0].input.focus({ preventScroll: true }); montrerChamp(l[0].input);
  }
  const direct = apercuDirect({ chemin: () => chemin, corps: () => ({ textes: textes() }), jeton, refus, surTouche: toucher });
  const choix = el('select', { id: 'rg-page', 'data-rg-page': true, onchange: () => { chemin = choix.value; try { localStorage.setItem(CLE, chemin); } catch { /* rien */ } direct.changer(); } }, ...pages.map(p => el('option', { value: p.chemin, texte: p.titre })));
  choix.value = chemin;
  return { direct, choix: el('div', { class: 'mka-champ rg-page' }, el('label', { for: 'rg-page', texte: t('ra_page') }), choix) };
}
