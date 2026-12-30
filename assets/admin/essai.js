// « Envoyer un essai » avant un e-mail groupé : une adresse (retenue dans ce navigateur) et un bouton qui n'écrit qu'à elle.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';

etendre({
  es_libelle: ['Adresse pour l’essai', 'Test address'],
  es_aide: ['Recevez l’e-mail vous-même avant de l’envoyer à tous. Le sujet commence par [TEST].', 'Get the email yourself before sending it to everyone. The subject starts with [TEST].'],
  es_bt: ['Envoyer un essai', 'Send a test'],
  es_err: ['Écrivez une adresse e-mail valide pour l’essai.', 'Write a valid email address for the test.'],
  es_ok: ['Essai envoyé à {a}. Vérifiez-le, puis envoyez à tous.', 'Test sent to {a}. Check it, then send to everyone.'],
  es_requis: ['Envoyez-vous d’abord un essai de ce message, puis envoyez à tous.', 'Send yourself a test of this message first, then send to everyone.'],
  es_echec: ['L’essai n’est pas parti vers {a}.', 'The test was not sent to {a}.'],
});

const CLE = 'mk-admin-essai';
const valide = a => a.length <= 200 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(a);

/** prefixe : 've' ou 'vo' (ids #<p>-essai, bouton [data-<p>-essai]) ; erreur : élément d'erreur du formulaire ;
 *  contenu() : ce qui part ; un mot changé après l'essai en redemande un. fait() : vrai quand ce contenu exact a été essayé, sinon le dit.
 *  ok : clé du message après un essai parti ; aide : clé de l'aide sous l'adresse.
 *  avant() : faux pour bloquer (champs du message manquants) ; envoyer(adresse) → réponse de la fonction. */
export function champEssai({ prefixe, erreur, avant = () => true, contenu = () => '', envoyer, resultat, annoncer, ok: dit = 'es_ok', aide = 'es_aide' }) {
  let essaye = null;
  const input = el('input', { id: prefixe + '-essai', type: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', maxlength: 200, 'aria-describedby': `${prefixe}-essai-aide ${erreur.id}` });
  try { input.value = localStorage.getItem(CLE) || ''; } catch { /* stockage bloqué */ }
  input.addEventListener('input', () => { erreur.textContent = ''; });
  const bouton = el('button', { type: 'button', class: 'mka-bt', ['data-' + prefixe + '-essai']: true, texte: t('es_bt'), onclick: async () => {
    if (!avant()) return;
    const a = input.value.trim();
    if (!valide(a)) { erreur.textContent = t('es_err'); input.focus(); return; }
    try { localStorage.setItem(CLE, a); } catch { /* stockage bloqué */ }
    bouton.disabled = true;
    const fige = contenu();
    try {
      const r = await envoyer(a);
      const ok = r?.sent === 1;
      if (ok) { essaye = fige; erreur.textContent = ''; }
      const texte = t(ok ? dit : 'es_echec', { a });
      resultat.replaceChildren(el('p', { class: ok ? 'mka-note' : 'mka-err', texte }));
      annoncer(texte, { ton: ok ? 'ok' : 'erreur' });
    } catch (e) { erreur.textContent = e.statut === 400 ? t('es_err') : e.corps?.error || t('err_reseau'); } finally { bouton.disabled = false; }
  } });
  const champ = el('div', { class: 'mka-champ' }, el('label', { for: input.id, texte: t('es_libelle') }), el('p', { class: 'mka-aide', id: prefixe + '-essai-aide', texte: t(aide) }), input);
  const fait = () => { if (essaye !== null && essaye === contenu()) return true; erreur.textContent = t('es_requis'); input.focus(); return false; };
  return { champ, bouton, fait };
}
