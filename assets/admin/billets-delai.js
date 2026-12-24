// Billetterie : délai après la soirée avant l'affichage « complet » (réglage global sold_out_delay_hours).
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { champ, compteur, ligne, pied, refus } from './billets-pieces.js';

etendre({ bl_delai_s: ['{n} h après la fin de la soirée', '{n} h after the event ends'], bl_heures: ['heures', 'hours'] });

export function ligneDelai(regl, { enregistrer, annoncer }) {
  let valeur = (regl.settings || []).find(x => x.key === 'sold_out_delay_hours')?.value ?? '24';
  const sous = el('small'), dire = () => { sous.textContent = t('bl_delai_s', { n: valeur }); };
  function ouvrir() {
    const err = el('p', { class: 'mka-err', id: 'bi-delai-err', role: 'alert' });
    const c = compteur({ id: 'bi-delai', valeur, min: 1, nom: t('bl_heures'), attrs: { inputmode: 'numeric', 'aria-describedby': 'bi-delai-err' }, surSaisie: () => { err.textContent = ''; c.input.removeAttribute('aria-invalid'); } });
    const bt = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-bi-delai': true, texte: t('bi_delai_enr'), onclick: async () => {
      const v = c.input.value.trim();
      if (!/^[1-9]\d*$/.test(v)) { err.textContent = t('bi_delai_err'); c.input.setAttribute('aria-invalid', 'true'); c.input.focus(); return; }
      bt.disabled = true;
      try { await enregistrer({ key: 'sold_out_delay_hours', value: String(Number(v)) }); valeur = String(Number(v)); dire(); fermerPanneau(); annoncer(t('bi_delai_ok', { n: valeur }), { ton: 'ok' }); } catch (e) { if (e?.statut === 401) return fermerPanneau(); err.textContent = refus(e); } finally { bt.disabled = false; }
    } });
    ouvrirPanneau({ titre: t('bi_delai_titre'), cle: 'delai', surFermeture: () => noeud.focus() }, el('p', { texte: t('bi_delai_aide') }), champ(t('bi_delai'), c), pied(err, bt));
  }
  const noeud = ligne({ titre: t('bi_delai_titre'), sous, faire: ouvrir, attrs: { 'data-bi-delai-ouvrir': true } });
  dire();
  return noeud;
}
