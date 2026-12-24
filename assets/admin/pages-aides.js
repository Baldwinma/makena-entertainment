// Éditeur : aides de saisie. Google : longueur du titre et de la description, et le résultat tel qu'il sortira.
// Liens : prévient quand l'adresse d'une page du site n'est celle d'aucune page en ligne.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { pousser } from './mouvement.js';

etendre({
  pi_long: ['{n} sur {max}', '{n} of {max}'], pi_trop: ['{n} sur {max} : Google coupera la fin', '{n} of {max}: Google will cut the end'],
  pi_auto: ['Vide : le texte automatique ci-dessous est utilisé.', 'Empty: the automatic text below is used.'],
  pi_google: ['Dans Google', 'On Google'], pi_attente: ['Titre automatique de la page', 'Automatic page title'],
  pi_lien: ['Aucune page en ligne à cette adresse. Vérifiez-la avant de publier.', 'No live page at this address. Check it before publishing.'],
});

const MAX = { seo_titre: 60, seo_description: 155 };
const DOMAINE = 'makenaevents.com';

/** Compteurs et aperçu Google de la section « Google ». Rend rendu(html) : titre et description réels de la page rendue. */
export function aidesGoogle(form, chemin) {
  const champ = c => form.querySelector(`[data-chemin="${c}"]`), titre = champ('seo_titre'), desc = champ('seo_description');
  if (!titre && !desc) return () => {};
  const auto = { seo_titre: '', seo_description: '' };
  const g = { url: el('span'), titre: el('b', { 'data-google-titre': true }), desc: el('p', { 'data-google-desc': true }) };
  const boite = el('div', { class: 'pe-google', 'data-google': true, 'aria-label': t('pi_google'), role: 'group' }, g.url, g.titre, g.desc);
  const jauges = {};
  for (const [c, i] of [['seo_titre', titre], ['seo_description', desc]]) if (i) {
    const texte = el('span', { 'data-compteur': c }), trait = el('i');
    jauges[c] = { texte, trait, bloc: el('div', { class: 'pe-compte' }, el('span', { class: 'pe-compte-b', 'aria-hidden': 'true' }, trait), texte) };
    i.after(jauges[c].bloc);
  }
  const valeur = (c, i) => (i?.value.trim() || auto[c]);
  function maj() {
    for (const [c, i] of [['seo_titre', titre], ['seo_description', desc]]) if (i) {
      const n = i.value.trim().length, max = MAX[c], j = jauges[c];
      j.texte.textContent = n ? t(n > max ? 'pi_trop' : 'pi_long', { n, max }) : t('pi_auto');
      j.bloc.classList.toggle('pe-compte--trop', n > max);
      pousser(j.trait, 'width', Math.min(100, 100 * n / max) + '%', { cle: 'google-' + c });
    }
    g.url.textContent = [DOMAINE, ...String(chemin() || '/').split('/').filter(Boolean)].join(' › ');
    g.titre.textContent = valeur('seo_titre', titre) || t('pi_attente'); g.desc.textContent = valeur('seo_description', desc);
  }
  for (const i of [titre, desc]) i?.addEventListener('input', maj);
  const sec = (titre || desc).closest('.mka-section');
  (sec.querySelector('.mka-champ--image') || sec.lastElementChild).before(el('div', { class: 'pe-google-z' }, el('h3', { texte: t('pi_google') }), boite));
  maj();
  return html => {
    const d = new DOMParser().parseFromString(html, 'text/html');
    auto.seo_titre = d.title || ''; auto.seo_description = d.querySelector('meta[name=description]')?.content || '';
    maj();
  };
}

/** Adresse interne qui n'est celle d'aucune page en ligne (les fichiers et les ancres ne comptent pas). */
export function lienInconnu(valeur, liens) {
  const v = String(valeur || '').trim().replace(/^https?:\/\/(www\.)?makenaevents\.com(?=\/|$)/i, '');
  if (!/^\/(?!\/)/.test(v)) return false;
  const c = v.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  return !/\.[a-z0-9]{2,5}$/i.test(c) && !liens.some(l => l.chemin === c);
}
/** Avertissement sous un champ lien, quand on le quitte ; n'empêche pas d'enregistrer. */
export function aidesLiens(form, liens) {
  if (!liens.length) return;
  const verifier = i => {
    const note = i.parentElement.querySelector(':scope > [data-lien-inconnu]'), oui = lienInconnu(i.value, liens);
    if (oui && !note) i.after(el('p', { class: 'pe-alerte', role: 'status', 'data-lien-inconnu': true, texte: t('pi_lien') })); else if (!oui) note?.remove();
  };
  form.addEventListener('change', ev => { if (ev.target.matches('input[list=mka-liens]')) verifier(ev.target); });
  form.addEventListener('input', ev => { if (ev.target.matches('input[list=mka-liens]')) ev.target.parentElement.querySelector(':scope > [data-lien-inconnu]')?.remove(); });
  form.querySelectorAll('input[list=mka-liens]').forEach(verifier);
}

/** Textes d'une section (ou d'un champ), pour la retrouver dans l'aperçu : valeurs saisies, mise en forme retirée. */
export function textesDe(noeud, champ = null) {
  const lire = i => (i.matches('textarea, input:not([type]), input[type=text]') && !/(^|\.)(seo_|id$|ref$)|_centre$|_alt$/.test(i.dataset.chemin) ? i.value.split('\n')[0].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_#]/g, '').trim().slice(0, 48) : '');
  const tous = [...noeud.querySelectorAll('[data-chemin]')].map(lire).filter(x => x.length > 3);
  const seul = champ ? lire(champ) : '';
  return [...new Set([seul.length > 3 ? seul : null, ...tous].filter(Boolean))].slice(0, 12);
}
