// Adresse d'une page, modifiable sur place (fiche de la liste, dernière section de l'éditeur) : l'ancienne redirige.
// L'accueil et la partie commune n'en changent pas.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { echanger } from './mouvement.js';

etendre({
  pg_adr: ["Changer l'adresse", 'Change the address'],
  pg_adr_champ: ['Nouvelle adresse', 'New address'],
  pg_adr_aide: ["L'ancienne adresse redirigera vers la nouvelle : les liens déjà partagés marchent toujours.", 'The old address will redirect to the new one: links already shared keep working.'],
  pg_adr_ok: ["Enregistrer l'adresse", 'Save the address'],
  pg_adr_fait: ['Adresse changée : {x}', 'Address changed: {x}'],
  pg_adr_fixe: ["L'adresse de cette page ne peut pas changer.", "This page's address cannot change."],
  pg_adr_conflit: ['La liste des pages vient de changer. Rechargez la page puis recommencez.', 'The page list just changed. Reload the page, then try again.'],
  pg_adr_err: ["Impossible d'enregistrer l'adresse. Réessayez.", 'Could not save the address. Try again.'],
});

/** page : { id, chemin } mis à jour sur place ; index : { versionIndex } ; surChange(chemin) après un changement. */
export function blocAdresse({ page, index, api, annoncer, surChange = () => {} }) {
  const texte = el('p', { class: 'pg-chemin', 'data-pg-chemin': true, texte: page.chemin });
  const zone = el('div', { class: 'pg-adr' }, texte);
  if (!page.chemin || page.chemin === '/' || page.id === 'commun') return zone;
  const ouvrir = el('button', { type: 'button', class: 'vz-lien', 'data-pg-adresse': true, texte: t('pg_adr'), onclick: formulaire });
  zone.append(ouvrir);
  const fermer = () => { echanger(zone, -1, texte, ouvrir); ouvrir.focus({ preventScroll: true }); };
  function formulaire() {
    const champ = el('input', { id: 'pg-adr', type: 'text', value: page.chemin, inputmode: 'url', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false',
      'aria-describedby': 'pg-adr-aide pg-adr-err', 'data-pg-adresse-champ': true, oninput: () => { err.textContent = ''; champ.removeAttribute('aria-invalid'); } });
    const err = el('p', { class: 'mka-err', id: 'pg-adr-err', role: 'alert', 'data-pg-adresse-err': true });
    const ok = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-pg-adresse-ok': true, texte: t('pg_adr_ok'), onclick: envoyer });
    champ.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); envoyer(); } if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fermer(); } });
    async function envoyer() {
      const chemin = champ.value.trim();
      if (chemin === page.chemin) return fermer();
      ok.disabled = true;
      try {
        const r = await api('', { action: 'adresse', id: page.id, chemin, versionIndex: index.versionIndex ?? null });
        index.versionIndex = r.versionIndex; page.chemin = r.chemin; texte.textContent = r.chemin;
        fermer(); surChange(r.chemin); annoncer(t('pg_adr_fait', { x: r.chemin }), { ton: 'ok' });
      } catch (e) {
        ok.disabled = false;
        const raison = e?.corps?.raison;
        err.textContent = e?.statut === 409 ? t('pg_adr_conflit') : e?.statut === 400 && raison === 'fixe' ? t('pg_adr_fixe') : e?.statut === 400 && raison ? t('cr_chemin_' + raison) : t('pg_adr_err');
        champ.setAttribute('aria-invalid', 'true'); champ.focus();
      }
    }
    echanger(zone, 1, el('div', { class: 'mka-champ' }, el('label', { for: 'pg-adr', texte: t('pg_adr_champ') }), champ, el('p', { class: 'mka-aide', id: 'pg-adr-aide', texte: t('pg_adr_aide') }), err),
      el('div', { class: 'pg-deux' }, el('button', { type: 'button', class: 'vz-bt', texte: t('pg_annuler'), onclick: fermer }), ok));
    champ.focus({ preventScroll: true }); champ.select();
  }
  return zone;
}
