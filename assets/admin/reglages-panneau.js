// Réglages : panneau qui modifie une partie d'un document (un e-mail, un séjour, un champ seul) avec le formulaire commun.
// Ce qui est tapé va tout de suite dans le document : fermer sans enregistrer ne perd rien, la barre du bas le rappelle.
import { t, lib, etendre } from './i18n.js';
import { el } from './dom.js';
import { creerFormulaire } from './formulaire.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';

etendre({ rp_enregistrer: ['Enregistrer', 'Save'], rp_ko: ['Corrigez les champs signalés, puis réessayez.', 'Fix the highlighted fields, then try again.'] });

/**
 * lire() / ecrire(v) : la partie modifiée (par défaut, tout le document `nom`). prefixe : chemin de cette partie, pour y ranger les refus du serveur.
 * haut(form) : nœuds placés avant les champs ; bas(form) : après ; suivi(v) : à chaque saisie ; bouton : texte du bouton.
 * Rend { form, erreurs(l) } ; `erreurs` y montre des refus du serveur.
 */
export function panneauChamps(R, { nom, titre, sous, cle, schema, prefixe = '', lire = () => R.magasin.doc(nom).contenu, ecrire = v => R.magasin.poser(nom, v), haut, bas, suivi, surFermeture, bouton = t('rp_enregistrer') }) {
  R.annoncer(''); /* un ancien message cacherait le bouton du panneau */
  const depart = lire();
  let origine = null; /* le formulaire complète les champs absents : tant que rien ne change, la valeur d'origine reste */
  const f = creerFormulaire(schema, depart, { surChangement: () => {
    const v = f.valeurs(); ecrire(JSON.stringify(v) === origine ? depart : { ...lire(), ...v }); err.textContent = ''; suivi?.(v);
  } });
  origine = JSON.stringify(f.valeurs());
  const err = el('p', { class: 'mka-err', role: 'alert', 'data-rp-err': true });
  const erreurs = l => {
    const siennes = l.filter(e => !prefixe || String(e.champ || '').startsWith(prefixe)).map(e => ({ ...e, champ: String(e.champ || '').slice(prefixe.length).replace(/^\./, '') }));
    f.erreursServeur(siennes);
    err.textContent = siennes.length === 1 && !document.querySelector('.vz-pan [aria-invalid=true]') ? lib(siennes[0].message) : t('rp_ko');
  };
  const bt = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-ad-action': 'reglage', texte: bouton, onclick: async () => {
    if (!f.verifier()) { err.textContent = t('rp_ko'); return; }
    bt.disabled = true;
    try { if (await R.enregistrer({ nom, prefixe, erreurs })) fermerPanneau(); } finally { bt.disabled = false; }
  } });
  ouvrirPanneau({ titre, sous, cle, surFermeture }, haut?.(f), el('div', { class: 'rg-champs', 'data-rg': nom }, f.element), bas?.(f), el('div', { class: 'rg-pied' }, err, bt));
  return { form: f, erreurs };
}
