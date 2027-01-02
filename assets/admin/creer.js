// Panneau « Créer une page » : type, page de départ (copie), titre, adresse. Rend l'id créé, ou null si fermé.
import { remplir, bloquerFond } from './dom.js';
import { t } from './i18n.js';
import { auVide, partir, rester } from './ouverture.js';

const CREABLES = ['evenement', 'festival', 'voyage', 'guide', 'simple', 'formulaire'];
const vers = titre => titre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const prefixe = modele => (modele === 'evenement' ? '/events/' : '/');

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texte') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x != null && x !== false) e.append(x);
  return e;
}

/* fermé d'un clic à côté : ce qui était tapé revient à la prochaine ouverture du même formulaire */
let brouillon = null;

/** `api(query, corps)` : appel à admin-site (lève une erreur { statut, corps } en cas de refus). */
/** `modele` et `depuis` présélectionnent le type et la page de départ (ex. « + soirée » sous une destination). */
export function ouvrirCreation({ pages, versionIndex, api, modele: modeleVoulu = '', depuis: depuisVoulu = '', parent = '' }) {
  return new Promise(resoudre => {
    const panneau = document.getElementById('mka-creer');
    const retour = document.activeElement;
    let fini = false, finVide = () => {};
    const fermer = id => {
      if (fini) return; fini = true;
      partir(panneau, () => { panneau.hidden = true; panneau.replaceChildren(); });
      bloquerFond(false);
      document.removeEventListener('keydown', echap, true); finVide();
      if (!id) retour?.focus();
      resoudre(id);
    };
    const cleForm = [modeleVoulu, depuisVoulu, parent].join('|');
    const quitter = () => { brouillon = titre.value.trim() || cheminTouche ? { cle: cleForm, modele: modele.value, depuis: depuis.value, titre: titre.value, chemin: chemin.value, cheminTouche } : null; fermer(null); };
    const echap = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fermer(null); } };

    const champ = (id, libelle, input, aide) => el('div', { class: 'mka-champ' },
      el('label', { for: id }, libelle, input.required ? el('span', { class: 'mka-req', 'aria-hidden': 'true', texte: ' *' }) : null),
      aide ? el('p', { class: 'mka-aide', id: 'aide-' + id, texte: aide }) : null, input, el('p', { class: 'mka-err', id: 'err-' + id }));
    const modele = el('select', { id: 'cr-modele', required: true }, ...CREABLES.map(m => el('option', { value: m, texte: t('modeles.' + m) })));
    const depuis = el('select', { id: 'cr-depuis', 'aria-describedby': 'aide-cr-depuis' });
    const titre = el('input', { id: 'cr-titre', required: true, maxlength: 120, 'aria-describedby': 'err-cr-titre' });
    const chemin = el('input', { id: 'cr-chemin', required: true, maxlength: 80, inputmode: 'url', autocapitalize: 'none', spellcheck: 'false', 'aria-describedby': 'aide-cr-chemin err-cr-chemin' });
    let cheminTouche = false, sansReponse = ''; /* adresse envoyée dont la réponse s'est perdue : la page existe peut-être */
    const erreur = (id, m) => { const e = document.getElementById('err-' + id), i = document.getElementById(id); e.textContent = m || ''; if (m) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); };
    const proposer = () => { if (!cheminTouche) chemin.value = prefixe(modele.value) + vers(titre.value); };
    const remplirDeparts = () => {
      const memes = pages.filter(p => p.modele === modele.value && p.id !== 'commun');
      remplir(depuis, el('option', { value: '', texte: t('cr_vide') }), ...memes.map(p => el('option', { value: p.id, texte: p.titre })));
      if (memes.length) depuis.value = memes.some(p => p.id === depuisVoulu) ? depuisVoulu : memes[0].id;
      proposer();
    };
    modele.addEventListener('change', remplirDeparts);
    titre.addEventListener('input', () => { erreur('cr-titre', ''); proposer(); });
    titre.addEventListener('blur', () => erreur('cr-titre', titre.value.trim() ? '' : t('msg.requis')));
    chemin.addEventListener('input', () => { cheminTouche = true; erreur('cr-chemin', ''); });
    const creer = el('button', { type: 'submit', class: 'mka-bt mka-bt--principal', texte: t('cr_creer') });
    const note = el('p', { class: 'mka-note', role: 'status' });

    const form = el('form', { class: 'mka-img-envoi mka-creer-form', novalidate: true },
      champ('cr-modele', t('type'), modele),
      champ('cr-depuis', t('cr_depuis'), depuis, t('cr_depuis_aide')),
      champ('cr-titre', t('cr_titre'), titre),
      champ('cr-chemin', t('col_adresse'), chemin, t('cr_chemin_aide')),
      note, creer);
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const nom = titre.value.trim();
      if (!nom) { erreur('cr-titre', t('msg.requis')); titre.focus(); return; }
      creer.disabled = true; note.textContent = '';
      try {
        const r = await api('', { action: 'creer', modele: modele.value, depuis: depuis.value || undefined, parent: (modele.value === 'evenement' && parent) || undefined, titre: nom, chemin: chemin.value.trim(), versionIndex });
        fermer(r.id);
      } catch (e) {
        if (sansReponse && sansReponse === chemin.value.trim() && (e.statut === 409 || e.corps?.raison === 'pris')) {
          const faite = (await api('?action=liste').catch(() => null))?.pages?.find(p => p.chemin === sansReponse && !pages.some(x => x.id === p.id));
          if (faite) return fermer(faite.id);
        }
        if (!e.statut || e.statut >= 500) sansReponse = chemin.value.trim();
        if (e.statut === 400 && e.corps?.erreur === 'chemin') { erreur('cr-chemin', t('cr_chemin_' + e.corps.raison)); chemin.focus(); }
        else if (e.statut === 400 && ['titre', 'depuis', 'modele'].includes(e.corps?.erreur)) {
          const id = 'cr-' + e.corps.erreur; erreur(id, t('cr_err_' + e.corps.erreur)); document.getElementById(id).focus();
        }
        else if (e.statut === 409) note.textContent = t('cr_conflit');
        else if (e.statut !== 401) note.textContent = e.statut === 503 ? t('err_base') : t('err_reseau');
      } finally { if (!fini) creer.disabled = false; }
    });

    remplir(panneau, 
      el('div', { class: 'mka-panneau-tete' }, el('h2', { id: 'mka-creer-t', texte: t('cr_titre_panneau') }), el('button', { type: 'button', class: 'mka-bt', texte: t('fermer_panneau'), onclick: () => fermer(null) })),
      el('div', { class: 'mka-panneau-corps mka-panneau-corps--etroit' }, el('p', { class: 'mka-sous', texte: t('cr_intro') }), form));
    if (CREABLES.includes(modeleVoulu)) modele.value = modeleVoulu;
    remplirDeparts();
    if (brouillon?.cle === cleForm) { modele.value = brouillon.modele; remplirDeparts(); depuis.value = brouillon.depuis; titre.value = brouillon.titre; chemin.value = brouillon.chemin; cheminTouche = brouillon.cheminTouche; }
    brouillon = null;
    rester(panneau); panneau.hidden = false;
    bloquerFond(true);
    document.addEventListener('keydown', echap, true); finVide = auVide(panneau, quitter);
    (CREABLES.includes(modeleVoulu) ? titre : modele).focus();
  });
}
