// Billetterie : ajouter un billet en un seul panneau. Prix et places repris d'un billet existant (l'escalier les montre) ;
// le billet est créé fermé dans « Billets créés ici » (site:billets), avec le même envoi que le formulaire complet.
import { t, etendre, lib } from './i18n.js';
import { el, remplir } from './dom.js';
import { echanger } from './mouvement.js';
import { argent, nombre } from './ventes-pieces.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { champ, confirmer, pied, refus, segments } from './billets-pieces.js';
import { escalier } from './billets-marches.js';
import { nouvelId } from './billets-calc.js';
import { cleDe } from './billets-arbre.js';

etendre({
  bn_titre: ['Ajouter un billet', 'Add a ticket'], bn_type: ['Type', 'Type'], bn_soiree: ['Soirée', 'Event'], bn_pass: ['Pass', 'Pass'], bn_nom: ['Nom', 'Name'],
  bn_nom_aide: ['Imprimé sur le billet. Ne plus le changer après la première vente.', 'Printed on the ticket. Never change it after the first sale.'],
  bn_dest: ['Destination', 'Destination'], bn_date: ['Date', 'Date'], bn_heures: ['Horaires affichés', 'Times shown'], bn_copie: ['Prix et places repris de', 'Prices and spots copied from'],
  bn_soirees: ['Soirées incluses', 'Events included'], bn_n_soirees: ['{n} choisies', '{n} selected'], bn_resume: ['{n} phases, {k} places', '{n} phases, {k} spots'], bn_resume_libre: ['{n} phases, sans limite', '{n} phases, no limit'], bn_jusque: ['jusqu’à {p}', 'up to {p}'],
  bn_ferme: ['Le billet est créé fermé. Ouvrez-le à la vente dans sa fiche, puis ajoutez-le à la page de sa destination.', 'The ticket is created closed. Open its sales in its panel, then add it to its destination page.'],
  bn_creer: ['Créer le billet', 'Create ticket'], bn_ok: ['{x} créé, vente fermée.', '{x} created, sales closed.'],
  bn_err_nom: ['Donnez un nom au billet.', 'Give the ticket a name.'], bn_err_date: ['Choisissez la date.', 'Pick the date.'], bn_err_pass: ['Choisissez au moins deux soirées.', 'Pick at least two events.'],
  bn_quitter_t: ['Abandonner « {x} » ?', 'Discard “{x}”?'], bn_quitter_p: ['Ce billet n’est pas encore créé.', 'This ticket has not been created yet.'], bn_abandonner: ['Abandonner', 'Discard'], bn_dessai: ['Billet', 'Ticket'],
});

export function ouvrirAjout(ctx) {
  const dests = ctx.destinations(), modeles = ctx.modeles();
  const n = { type: 'soiree', nom: '', dest: dests.some(d => d.id === ctx.etat.onglet) ? ctx.etat.onglet : dests[0]?.id || '', date: '', heure: '', copie: '', inclut: new Set() };
  let fini = false, envoi = false;
  const de = d => modeles.filter(b => (ctx.destDe(b.id)?.id || '') === d);
  const modele = () => modeles.find(b => b.id === n.copie);
  const err = el('p', { class: 'mka-err', id: 'bn-err', role: 'alert' });
  const saisie = (id, cle, attrs = {}) => { const i = el('input', { id, class: 'bl-f', autocomplete: 'off', 'aria-describedby': 'bn-err', ...attrs }); i.addEventListener('input', () => { n[cle] = i.value; err.textContent = ''; i.removeAttribute('aria-invalid'); if (cle === 'nom') ctx.salir(!!n.nom.trim()); }); return i; };
  const nom = saisie('bn-nom', 'nom', { maxlength: 200 }), date = saisie('bn-date', 'date', { type: 'date' }), heure = saisie('bn-heure', 'heure', { maxlength: 80, placeholder: '10 PM - 3 AM' });
  const dest = el('select', { id: 'bn-dest', class: 'bl-f' }, ...dests.map(d => el('option', { value: d.id, texte: d.titre }))); dest.value = n.dest;
  const copie = el('select', { id: 'bn-copie', class: 'bl-f' }), apercu = el('div', { class: 'bl-apercu' }), inclus = el('div');
  dest.addEventListener('change', () => { n.dest = dest.value; n.inclut.clear(); choisirModele(); });
  copie.addEventListener('change', () => { n.copie = copie.value; dessiner(); });

  function choisirModele() {
    const pass = n.type === 'pass', ici = [...de(n.dest)].sort((a, b) => (b.pass === pass) - (a.pass === pass)), autres = modeles.filter(b => !ici.includes(b));
    n.copie = (ici[0] || autres[0])?.id || '';
    remplir(copie, ...[...ici, ...autres].map(b => el('option', { value: b.id, texte: ici.includes(b) ? b.nom : `${b.nom}, ${ctx.destDe(b.id)?.titre || ''}` })));
    copie.value = n.copie; dessiner(); choisirSoirees();
  }
  function dessiner() {
    const m = modele(); if (!m) return remplir(apercu);
    const k = m.phases.some(p => p.cap == null) ? null : m.phases.reduce((s, p) => s + p.cap, 0);
    remplir(apercu, escalier({ ...m, id: 'neuf', etat: 'ferme', phases: m.phases.map((p, i) => ({ ...p, id: i, vendus: 0, epuisee: false })) }, ctx.couleurDest(n.dest)),
      el('div', { class: 'bl-l' }, el('small', { texte: argent(m.phases[0]?.prix, m.devise) }), el('small', { texte: k == null ? t('bn_resume_libre', { n: m.phases.length }) : t('bn_resume', { n: m.phases.length, k: nombre(k) }) }), el('small', { texte: t('bn_jusque', { p: argent(m.phases.at(-1)?.prix, m.devise) }) })));
  }
  function choisirSoirees() {
    if (n.type !== 'pass') return remplir(inclus);
    const compte = el('small', { role: 'status' }), dire = () => { compte.textContent = t('bn_n_soirees', { n: n.inclut.size }); };
    remplir(inclus, el('fieldset', { class: 'bl-cases' }, el('legend', {}, t('bn_soirees'), ' ', compte), ...de(n.dest).filter(b => !b.pass).map(b => el('label', { class: 'bl-li' }, el('span', { class: 'bl-li-t', texte: b.nom }), el('input', { type: 'checkbox', 'data-bn-inclut': b.id, onchange: e => { n.inclut[e.target.checked ? 'add' : 'delete'](b.id); err.textContent = ''; dire(); } })))));
    dire();
  }
  const faute = (cle, input) => { err.textContent = cle; input?.setAttribute('aria-invalid', 'true'); input?.focus(); };
  async function creer() {
    if (envoi) return;
    const titre = n.nom.trim(), m = modele();
    if (!titre) return faute(t('bn_err_nom'), nom);
    if (!n.date) return faute(t('bn_err_date'), date);
    if (n.type === 'pass' && n.inclut.size < 2) return faute(t('bn_err_pass'), inclus.querySelector('input'));
    /* même préfixe que les billets de la destination : le nouveau se range avec eux */
    const prefixe = cleDe(ctx.dejaRange(n.dest) || n.dest);
    const billet = { id: nouvelId(prefixe, titre, ctx.site.ids()), nom: titre, description: '', devise: m?.devise === 'eur' ? 'eur' : 'usd', date: n.date, heure: n.heure.trim(), lieu: de(n.dest).map(b => ctx.lieux.get(b.id)?.defaultLocation).find(Boolean) || '', /* lieu de la destination : l'heure de fin en dépend */ actif: false,
      inclut: n.type === 'pass' ? [...n.inclut].map(billet => ({ billet })) : [], paliers: (m?.phases || []).map(p => ({ nom: p.nom, prix: (p.prix || 0) / 100, capacite: p.cap, seuil: 10 })) };
    envoi = true; bouton.disabled = true;
    try {
      if (await ctx.site.ajouter(billet) === false) return;
      fini = true; ctx.salir(false); fermerPanneau();
      ctx.etat.onglet = n.dest || ctx.etat.onglet; await ctx.recharger();
      ctx.annoncer(t('bn_ok', { x: titre }), { ton: 'ok' });
    } catch (e) {
      if (e?.statut === 401) { fini = true; return fermerPanneau(); }
      const x = e?.statut === 400 && e.corps?.erreurs?.[0];
      if (x) faute(lib(x.message), /\.nom$/.test(x.champ) ? nom : null); else if (e?.statut === 409) { fini = true; fermerPanneau(); ctx.signaler(e); } else faute(refus(e));
    } finally { envoi = false; bouton.disabled = false; }
  }
  const bouton = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-bn-creer': true, texte: t('bn_creer'), onclick: creer });
  const type = segments({ liste: [['soiree', t('bn_soiree')], ['pass', t('bn_pass')]], actif: 'soiree', nom: t('bn_type'), attr: 'data-bn-type', surChoix: v => { n.type = v; choisirModele(); echanger(inclus, v === 'pass' ? 1 : -1, ...inclus.childNodes); } });
  const corps = el('div', { class: 'bl-fiche-v', 'data-bn': true }, type, champ(t('bn_nom'), nom, el('p', { class: 'vz-s', texte: t('bn_nom_aide') })), champ(t('bn_dest'), dest), el('div', { class: 'bl-duo' }, champ(t('bn_date'), date), champ(t('bn_heures'), heure)),
    inclus, champ(t('bn_copie'), copie, apercu), el('p', { class: 'vz-s', texte: t('bn_ferme') }), pied(err, bouton));
  const ouvrir = () => ouvrirPanneau({ titre: t('bn_titre'), cle: 'ajout', surFermeture: async () => {
    if (fini || !n.nom.trim() || !ctx.actif() || await confirmer({ titre: t('bn_quitter_t', { x: n.nom.trim() }), texte: t('bn_quitter_p'), action: t('bn_abandonner') })) { fini = true; ctx.salir(false); } else ouvrir();
  } }, corps);
  ouvrir(); choisirModele();
}
