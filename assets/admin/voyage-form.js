// « Nouveau voyage » : un seul formulaire pour un group trip. Il crée la page du voyage et, s'il se vend tout de suite, sa page de
// réservation et ses prix. Le même formulaire ouvre les réservations d'un voyage déjà en liste d'intérêt. Rend l'id créé, ou null.
import { t, etendre } from './i18n.js';
import { el, remplir, bloquerFond } from './dom.js';
import { auVide, montrer, partir, rester } from './ouverture.js';

etendre({
  vf_titre: ['Nouveau voyage', 'New trip'], vf_ouvrir: ['Ouvrir les réservations', 'Open bookings'],
  vf_intro: ['La page est créée en brouillon : rien n’est en ligne avant « Publier ». Écrivez en anglais, comme sur le site.', 'The page is created as a draft: nothing is live until you publish. Write in English, as on the site.'],
  vf_intro_ouvrir: ['Fixez les prix et l’acompte de {n}. La page est préparée en brouillon : rien ne change en ligne avant « Publier ».', 'Set the prices and the deposit for {n}. The page is prepared as a draft: nothing changes live until you publish.'],
  vf_voyage: ['Le voyage', 'The trip'], vf_nom: ['Nom du voyage', 'Trip name'], vf_accroche: ['Une phrase qui donne envie', 'One line that sells it'], vf_lieu: ['Ville ou région', 'City or area'], vf_pays: ['Pays', 'Country'],
  vf_debut: ['Premier jour', 'First day'], vf_fin: ['Dernier jour', 'Last day'],
  vf_chambres: ['Chambres et prix', 'Rooms and prices'], vf_chambres_x: ['Prix par personne, en dollars.', 'Price per person, in dollars.'], vf_ch_nom: ['Chambre', 'Room'], vf_ch_n: ['Personnes', 'People'], vf_ch_prix: ['Prix ($)', 'Price ($)'],
  vf_ch_plus: ['Ajouter une chambre', 'Add a room'], vf_ch_moins: ['Retirer la chambre {n}', 'Remove room {n}'],
  vf_vente: ['Comment le vendre', 'How to sell it'], vf_interet: ['Liste d’intérêt d’abord', 'Interest list first'], vf_interet_x: ['Les gens laissent leur e-mail. Les prix sont affichés comme estimés, rien n’est payé.', 'People leave their email. Prices show as estimates, nothing is paid.'],
  vf_direct: ['Réservation tout de suite', 'Bookings right away'], vf_direct_x: ['Les gens paient l’acompte ou le total. La page de réservation part en ligne avec le voyage.', 'People pay the deposit or the full price. The booking page goes live with the trip.'],
  vf_acompte: ['Acompte ($/pers.)', 'Deposit ($/person)'], vf_solde: ['Solde à payer avant le', 'Balance due by'],
  vf_plus: ['Programme, inclus, WhatsApp (facultatif)', 'Schedule, what’s included, WhatsApp (optional)'], vf_programme: ['Programme', 'Schedule'], vf_programme_x: ['Une ligne par jour, dans l’ordre : « Titre : ce qui se passe ».', 'One line per day, in order: “Title: what happens”.'],
  vf_inclus: ['Ce qui est inclus', 'What’s included'], vf_non: ['Ce qui n’est pas inclus', 'What’s not included'], vf_ligne: ['Une chose par ligne.', 'One thing per line.'],
  vf_heb: ['Hébergement (dans les e-mails)', 'Accommodation (in emails)'], vf_wa: ['Lien du groupe WhatsApp', 'WhatsApp group link'],
  vf_creer: ['Créer le voyage', 'Create the trip'], vf_preparer: ['Préparer les réservations', 'Prepare bookings'],
  vf_photo: ['La photo et les autres textes se règlent ensuite dans la page.', 'The photo and the other texts are set in the page afterwards.'],
  vf_corriger: ['Corrigez les champs en rouge.', 'Fix the fields in red.'], vf_statut: ['Ce voyage n’est plus en liste d’intérêt. Rechargez la page.', 'This trip is no longer on the interest list. Reload the page.'],
  vf_copier: ['Copier une page existante', 'Copy an existing page'],
});

const langue = () => (document.documentElement.lang === 'en' ? 'en' : 'fr');
/* fermé sans créer : la saisie revient à la prochaine ouverture du même formulaire */
const gardes = new Map();
let suite = 0;

/** Chambres d'un voyage en liste d'intérêt, prêtes à confirmer : prix sans « ~ », nombre de personnes lu dans son texte. */
export const chambresDe = contenu => (contenu.tarifs?.liste || []).map(x => {
  const n = /(\d+)\s+(?:people|guests)/i.exec(x.details || '')?.[1] || (/private|single/i.test(`${x.nom} ${x.details}`) ? '1' : '');
  return { id: x.valeur, nom: x.nom, personnes: n, prix: String(x.prix || '').replace(/[^\d.]/g, '') };
});

function champ(cle, libelle, input, aide) {
  const id = 'vf-' + cle; input.id = id; input.dataset.vf = cle; input.setAttribute('aria-describedby', `err-${id}${aide ? ` aide-${id}` : ''}`);
  return el('div', { class: 'mka-champ' }, el('label', { for: id }, libelle, input.required ? el('span', { class: 'mka-req', 'aria-hidden': 'true', texte: ' *' }) : null),
    aide ? el('p', { class: 'mka-aide', id: 'aide-' + id, texte: aide }) : null, input, el('p', { class: 'mka-err', id: 'err-' + id }));
}
const saisie = (attrs = {}) => el('input', { autocomplete: 'off', ...attrs });
const zone = (rows, attrs = {}) => el('textarea', { rows, ...attrs });

/** Lignes de chambres : nom, personnes, prix. Porte .lire() et .poser(). */
function chambres(depart) {
  const liste = el('div', { class: 'vf-chs' });
  const rang = (c = {}) => {
    const n = ++suite, r = el('div', { class: 'vf-ch', 'data-vf-chambre': c.id || '' },
      ...[['nom', t('vf_ch_nom'), saisie({ maxlength: 40, value: c.nom || '', placeholder: 'Double share' })], ['personnes', t('vf_ch_n'), saisie({ type: 'number', min: 1, max: 10, inputmode: 'numeric', value: c.personnes || '' })], ['prix', t('vf_ch_prix'), saisie({ type: 'number', min: 1, step: 'any', inputmode: 'decimal', value: c.prix || '' })]]
        .map(([k, nom, i]) => { i.id = `vf-ch-${k}-${n}`; i.dataset.vfCh = k; return el('div', { class: 'mka-champ vf-ch-' + k }, el('label', { for: i.id, texte: nom }), i); }));
    r.append(el('button', { type: 'button', class: 'vz-lien vf-moins', 'data-vf-moins': true, texte: '×', onclick: () => { const v = r.nextElementSibling || r.previousElementSibling; r.remove(); numeroter(); v?.querySelector('input')?.focus(); } }));
    return r;
  };
  const numeroter = () => { const l = [...liste.children]; l.forEach((r, i) => { const b = r.querySelector('[data-vf-moins]'); b.hidden = l.length === 1; b.setAttribute('aria-label', t('vf_ch_moins', { n: i + 1 })); }); plus.hidden = l.length >= 6; };
  const plus = el('button', { type: 'button', class: 'vz-bt', 'data-vf-plus': true, texte: t('vf_ch_plus'), onclick: () => { const r = rang(); liste.append(r); numeroter(); r.querySelector('input').focus(); } });
  const lire = () => [...liste.children].map(r => ({ id: r.dataset.vfChambre, ...Object.fromEntries([...r.querySelectorAll('[data-vf-ch]')].map(i => [i.dataset.vfCh, i.value.trim()])) }));
  const poser = l => { remplir(liste, ...(l.length ? l : [{}]).map(rang)); numeroter(); };
  poser(depart);
  return { noeud: el('div', { id: 'vf-chambres', tabindex: '-1', role: 'group', 'aria-describedby': 'err-vf-chambres' }, liste, el('p', { class: 'mka-err', id: 'err-vf-chambres' }), plus), lire, poser };
}

/** voyage : { id, titre, contenu } pour ouvrir les réservations ; sinon nouveau voyage. surCopier : aller au formulaire de copie. */
export function ouvrirVoyage({ api, versionIndex, voyage = null, surCopier = null }) {
  return new Promise(resoudre => {
    const panneau = document.getElementById('mka-creer'), retour = document.activeElement, cle = voyage?.id || '';
    let fini = false, finVide = () => {};
    const fermer = id => {
      if (fini) return; fini = true;
      if (id) gardes.delete(cle); else gardes.set(cle, valeurs());
      partir(panneau, () => { panneau.hidden = true; panneau.replaceChildren(); });
      bloquerFond(false); document.removeEventListener('keydown', echap, true); finVide();
      if (!id) retour?.focus();
      resoudre(id);
    };
    const echap = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fermer(null); } };

    const ch = chambres(voyage ? chambresDe(voyage.contenu) : []);
    const acompte = champ('acompte', t('vf_acompte'), saisie({ type: 'number', min: 1, step: 'any', inputmode: 'decimal', required: true })), solde = champ('solde_avant', t('vf_solde'), saisie({ type: 'date', required: true }));
    const paiement = el('div', { class: 'vf-deux' }, acompte, solde);
    const radio = (v, nom, aide, coche) => el('label', { class: 'vf-choix' }, el('input', { type: 'radio', name: 'vf-vente', value: v, checked: coche, onchange: () => montrer(paiement, v === 'direct') }), el('span', {}, el('b', { texte: nom }), el('small', { texte: aide })));
    const wa = champ('whatsapp', t('vf_wa'), saisie({ type: 'url', inputmode: 'url', placeholder: 'https://chat.whatsapp.com/…' })), heb = champ('hebergement', t('vf_heb'), saisie({ maxlength: 120 }));
    const plus = el('details', { class: 'vf-plus' }, el('summary', { texte: t('vf_plus') }), el('div', {},
      champ('programme', t('vf_programme'), zone(5, { placeholder: 'Arrival: Check-in and welcome drinks.' }), t('vf_programme_x')), champ('inclus', t('vf_inclus'), zone(4), t('vf_ligne')), champ('non_inclus', t('vf_non'), zone(2), t('vf_ligne')), heb, wa));
    const note = el('p', { class: 'mka-note', role: 'status' }), envoyer = el('button', { type: 'submit', class: 'mka-bt mka-bt--principal', texte: t(voyage ? 'vf_preparer' : 'vf_creer') });
    const legende = x => el('h3', { class: 'vf-h', texte: x });
    const form = el('form', { class: 'mka-img-envoi mka-creer-form vf', novalidate: true, 'data-vf-form': cle || 'nouveau' },
      voyage ? null : el('section', {}, legende(t('vf_voyage')), champ('nom', t('vf_nom'), saisie({ required: true, maxlength: 40, placeholder: 'Ghana' })), champ('accroche', t('vf_accroche'), zone(2, { required: true, maxlength: 300 })),
        el('div', { class: 'vf-deux' }, champ('lieu', t('vf_lieu'), saisie({ required: true, maxlength: 80 })), champ('pays', t('vf_pays'), saisie({ required: true, maxlength: 60 })), champ('debut', t('vf_debut'), saisie({ type: 'date', required: true })), champ('fin', t('vf_fin'), saisie({ type: 'date', required: true })))),
      el('section', {}, legende(t('vf_chambres')), el('p', { class: 'mka-aide', texte: t('vf_chambres_x') }), ch.noeud),
      el('section', {}, voyage ? null : el('fieldset', { class: 'vf-vente' }, el('legend', { class: 'vf-h', texte: t('vf_vente') }), radio('interet', t('vf_interet'), t('vf_interet_x'), true), radio('direct', t('vf_direct'), t('vf_direct_x'), false)), paiement, ...(voyage ? [heb, wa] : [])),
      voyage ? null : plus, voyage ? null : el('p', { class: 'mka-aide', texte: t('vf_photo') }), note, envoyer,
      !voyage && surCopier ? el('button', { type: 'button', class: 'vz-lien', 'data-vf-copier': true, texte: t('vf_copier'), onclick: () => { fermer(null); surCopier(); } }) : null);

    const direct = () => !!voyage || form.querySelector('[name=vf-vente]:checked').value === 'direct';
    function valeurs() { return { ...Object.fromEntries([...form.querySelectorAll('[data-vf]')].map(i => [i.dataset.vf, i.value.trim()])), chambres: ch.lire(), vente: direct() }; }
    const montrerErreurs = (e = {}) => {
      for (const p of form.querySelectorAll('.mka-err')) {
        const k = p.id.replace(/^err-vf-/, ''), i = document.getElementById('vf-' + k); p.textContent = e[k]?.[langue()] || '';
        if (e[k]) i?.setAttribute('aria-invalid', 'true'); else i?.removeAttribute('aria-invalid');
      }
      const premier = form.querySelector('[aria-invalid=true]'); if (premier) { const v = premier.closest('details'); if (v) v.open = true; premier.focus(); premier.scrollIntoView({ block: 'center' }); }
    };
    form.addEventListener('input', ev => { const k = ev.target.dataset.vf || (ev.target.dataset.vfCh && 'chambres'); if (k) { document.getElementById('err-vf-' + k).textContent = ''; document.getElementById('vf-' + k).removeAttribute('aria-invalid'); } });
    form.addEventListener('submit', async ev => {
      ev.preventDefault(); envoyer.disabled = true; envoyer.setAttribute('aria-busy', 'true'); note.textContent = ''; montrerErreurs();
      try {
        const r = await api('', { ...valeurs(), action: direct() ? 'voyage-vente' : 'voyage', id: voyage?.id, versionIndex });
        fermer(r.id);
      } catch (e) {
        if (e.statut === 400 && e.corps?.erreur === 'saisie') { note.textContent = t('vf_corriger'); montrerErreurs(e.corps.erreurs); }
        else if (e.statut === 400 && e.corps?.erreur === 'statut') note.textContent = t('vf_statut');
        else if (e.statut === 403) note.textContent = t('pas_acces');
        else if (e.statut === 409) note.textContent = t('cr_conflit');
        else if (e.statut !== 401) note.textContent = t(e.statut === 503 ? 'err_base' : 'err_reseau');
      } finally { if (!fini) { envoyer.disabled = false; envoyer.removeAttribute('aria-busy'); } }
    });

    const v = gardes.get(cle);
    if (v) { for (const i of form.querySelectorAll('[data-vf]')) i.value = v[i.dataset.vf] || ''; ch.poser(v.chambres); if (!voyage && v.vente) form.querySelector('[value=direct]').checked = true; }
    montrer(paiement, direct());
    remplir(panneau, el('div', { class: 'mka-panneau-tete' }, el('h2', { id: 'mka-creer-t', texte: t(voyage ? 'vf_ouvrir' : 'vf_titre') }), el('button', { type: 'button', class: 'mka-bt', texte: t('fermer_panneau'), onclick: () => fermer(null) })),
      el('div', { class: 'mka-panneau-corps mka-panneau-corps--etroit' }, el('p', { class: 'mka-sous', texte: voyage ? t('vf_intro_ouvrir', { n: voyage.titre }) : t('vf_intro') }), form));
    rester(panneau); panneau.hidden = false; bloquerFond(true);
    document.addEventListener('keydown', echap, true); finVide = auVide(panneau, () => fermer(null));
    form.querySelector('input').focus({ preventScroll: true }); panneau.scrollTop = 0;
  });
}
