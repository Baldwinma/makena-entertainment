// Réglages › Textes : chaque mot de l'interface du site. On le touche dans l'aperçu d'une page, ou on le cherche : son champ s'ouvre.
import { t, lib, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { creerFormulaire } from './formulaire.js';

etendre({
  rg_chercher: ['Chercher un texte', 'Search a text'], rg_chercher_ph: ['Chercher un bouton, un titre, un message', 'Search a button, a title, a message'],
  rg_trouves: ['{n} textes trouvés', '{n} texts found'], rg_trouve_1: ['1 texte trouvé', '1 text found'], rg_rien: ['Aucun texte ne correspond. Essayez un autre mot.', 'No text matches. Try another word.'],
  rg_textes_aide: ['Le texte d’origine est écrit au-dessus de chaque champ. Laissez le champ vide pour le garder. Les mots entre accolades, ex. {city}, sont remplacés à l’affichage ; *mot* s’affiche en couleur.', 'The original text is written above each field. Leave the field empty to keep it. Words in braces, e.g. {city}, are replaced when shown; *word* shows in colour.'],
  rg_tout: ['Voir tous les textes', 'See all texts'], rg_apercu_ko: ['Aperçu indisponible. Les champs marchent toujours.', 'Preview unavailable. The fields still work.'],
  rg_jumeaux: ['Le même texte existe dans : {l}.', 'The same text exists in: {l}.'], rg_partout: ['Changer partout', 'Change everywhere'], rg_partout_ok: ['Changé aussi dans : {l}.', 'Also changed in: {l}.'],
  rg_changes: ['{n} changés', '{n} changed'], rg_change_1: ['1 changé', '1 changed'],
});
const normal = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Garde les champs dont le libellé, l'aide ou la valeur contient le mot (ou les champs donnés : ceux d'un texte touché) ; ouvre leurs groupes, les referme quand la recherche est vidée. */
function chercheur(form, { rien, compte }) {
  const ouverts = new Set();
  return q => {
    const choisis = Array.isArray(q) ? new Set(q) : null, mot = choisis ? 'oui' : normal(q.trim());
    form.querySelectorAll('.mka-rg-hors').forEach(x => x.classList.remove('mka-rg-hors'));
    for (const d of ouverts) d.open = false;
    ouverts.clear();
    if (!mot) { rien.hidden = true; compte.textContent = ''; return; }
    let n = 0;
    for (const c of form.querySelectorAll('.mka-champ')) {
      const champ = c.querySelector('[data-chemin]');
      const texte = normal(c.querySelector('label')?.textContent + ' ' + (c.querySelector('.mka-aide')?.textContent || '') + ' ' + (champ?.type === 'checkbox' ? '' : champ?.value || ''));
      if (choisis ? choisis.has(champ) : texte.includes(mot)) { n++; for (let d = c.closest('details'); d; d = d.parentElement?.closest('details')) if (!d.open) { d.open = true; ouverts.add(d); } }
      else c.classList.add('mka-rg-hors');
    }
    for (const b of [...form.querySelectorAll('.mka-groupe, .mka-element, .mka-section')].reverse()) if (!b.querySelector('.mka-champ:not(.mka-rg-hors)')) b.classList.add('mka-rg-hors');
    rien.hidden = n > 0;
    compte.textContent = n ? (n === 1 ? t('rg_trouve_1') : t('rg_trouves', { n })) : '';
  };
}

export async function ongletTextes(R) {
  const { magasin, annoncer } = R, { schema } = await magasin.lire('textes');
  const zone = el('div', { class: 'rg-textes' }), rien = el('p', { class: 'vz-vide', 'data-rg-rien': true, hidden: true, texte: t('rg_rien') }), compte = el('p', { class: 'vz-s rg-compte', 'data-rg-compte': true, 'aria-live': 'polite' });
  let f, filtrer, moi = false, origine, direct = null, touches = null;
  /* chaque groupe dit combien de ses textes ont été changés : on retrouve ses mots sans tout ouvrir */
  const pastilles = () => schema.forEach(g => {
    const s = f.element.querySelector(`[data-chemin^="${g.cle}."]`)?.closest('details')?.querySelector(':scope > summary');
    if (!s) return;
    const v = magasin.valeur('textes', g.cle) || {}, n = g.champs.filter(c => v[c.cle] && v[c.cle] !== lib(c.libelle)).length;
    let p = s.querySelector('.rg-n'); if (!p) s.append(p = el('span', { class: 'rg-n' }));
    p.textContent = n ? t(n === 1 ? 'rg_change_1' : 'rg_changes', { n }) : '';
  });
  /* même texte d'origine à plusieurs endroits du site : proposé sous le champ qu'on change, jamais fait d'office */
  const parTexte = new Map();
  for (const g of schema) for (const c of g.champs) { const k = JSON.stringify(c.libelle); parTexte.set(k, [...(parTexte.get(k) || []), { chemin: g.cle + '.' + c.cle, lieu: lib(g.libelle) }]); }
  const freres = new Map([...parTexte.values()].filter(l => l.length > 1).flatMap(l => l.map(x => [x.chemin, l.filter(y => y !== x)])));
  const lieux = l => [...new Set(l.map(x => x.lieu))].join(', ');
  const champDe = chemin => zone.querySelector(`[data-chemin="${chemin}"]`);
  function proposer(input) {
    zone.querySelector('[data-rg-jumeaux]')?.remove();
    const autres = (freres.get(input.dataset?.chemin) || []).filter(x => (champDe(x.chemin)?.value ?? '') !== input.value);
    if (!autres.length) return;
    input.closest('.mka-champ').append(el('div', { class: 'rg-jumeaux', 'data-rg-jumeaux': true }, el('p', { class: 'vz-s', texte: t('rg_jumeaux', { l: lieux(autres) }) }),
      el('button', { type: 'button', class: 'vz-bt', 'data-rg-partout': true, texte: t('rg_partout'), onclick: () => {
        for (const x of autres) { const i = champDe(x.chemin); i.value = input.value; i.dispatchEvent(new Event('input', { bubbles: true })); }
        zone.querySelector('[data-rg-jumeaux]')?.remove(); input.focus({ preventScroll: true });
        annoncer(t('rg_partout_ok', { l: lieux(autres) }), { ton: 'ok' });
      } })));
  }
  zone.addEventListener('input', e => { if (e.isTrusted) proposer(e.target); });
  zone.addEventListener('focusin', e => { const i = e.target; if (i.dataset?.chemin && i.value && i.value !== i.placeholder) proposer(i); });
  function dessiner() {
    const ouverts = new Set([...zone.querySelectorAll('details[open] [data-chemin]')].map(x => x.dataset.chemin.split('.')[0]));
    const contenu = magasin.doc('textes').contenu;
    f = creerFormulaire(schema, contenu, { surChangement: () => { const v = f.valeurs(); moi = true; try { magasin.poser('textes', JSON.stringify(v) === origine ? contenu : v); } finally { moi = false; } pastilles(); direct?.maj(); } });
    origine = JSON.stringify(f.valeurs()); /* revenir au texte de départ n'est pas un changement */
    remplir(zone, f.element);
    /* texte d'origine montré en gris dans le champ vide : c'est ce que voit le client */
    for (const i of zone.querySelectorAll('.mka-champ [data-chemin]')) if ('placeholder' in i) i.placeholder = i.closest('.mka-champ').querySelector('label')?.textContent || '';
    for (const d of zone.querySelectorAll('details')) if (ouverts.has(d.querySelector('[data-chemin]')?.dataset.chemin.split('.')[0])) d.open = true;
    pastilles(); filtrer = chercheur(f.element, { rien, compte }); touches = null; poserTout(); if (champ.value) filtrer(champ.value); direct?.maj();
  }
  /* texte touché : seuls ses champs restent ; « Voir tous les textes » ramène la liste */
  const tout = el('button', { type: 'button', class: 'vz-bt', 'data-rg-tout': true, hidden: true, texte: t('rg_tout'), onclick: () => { touches = null; filtrer(''); poserTout(); champ.focus(); } });
  const poserTout = () => { tout.hidden = !touches; };
  const champ = el('input', { id: 'rg-chercher', class: 'vz-cherche', type: 'search', 'aria-label': t('rg_chercher'), 'data-rg-chercher': true, placeholder: t('rg_chercher_ph'), autocomplete: 'off', oninput: e => { touches = null; poserTout(); filtrer(e.target.value); } });
  dessiner();
  const cote = el('div', { class: 'rg-cote' });
  /* l'aperçu arrive après les champs : une page du site illisible n'empêche jamais de changer un texte */
  import('./reglages-apercu.js').then(m => m.apercuTextes(R, { form: () => f.element, textes: () => f.valeurs(), surTrouves: l => { champ.value = ''; touches = l; filtrer(l); poserTout(); } })).then(a => {
    if (!a || !cote.isConnected) return;
    direct = a.direct; cote.append(a.choix, direct.panneau); direct.demarrer(); a.reprendre();
  }).catch(() => annoncer(t('rg_apercu_ko'), { ton: 'erreur' }));
  return {
    noeuds: [el('div', { 'data-rg': 'textes', class: 'rg-bloc rg-bloc--deux' }, cote, el('div', { class: 'rg-champs-t' }, el('div', { class: 'rg-cherche' }, champ, compte), tout, el('p', { class: 'vz-s', texte: t('rg_textes_aide', { city: '{city}' }) }), rien, zone))],
    maj(nom) { if (!moi && (nom === 'textes')) dessiner(); },
    juger: () => f.verifier(),
    refuser(n, chemin, message, erreurs) { if (n !== 'textes') return false; f.erreursServeur(erreurs); return true; },
  };
}
